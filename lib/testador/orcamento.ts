// Testador de orçamento: responde as perguntas como um vendedor, usa o código real do Atlas e confere o resultado.
// Recebe os dados já lidos do banco; nada é gravado em produção.
import { criarBanco } from './bancoMemoria'
import { criarAtlas } from './atlas.gerado'

const TABELAS = ['engenharia_tipologia_formulas_corte', 'produtos', 'configuracoes_precificacao', 'configuracoes_gerais', 'catalogo_custos_tecnicos']
export type CenarioOrcamento = {
  id: string; nome: string; contramarco: 'com' | 'sem'; largura: number; altura: number; quantidade?: number; cor: string; vidro: string
  margem_pct: number; respostas: Record<string, string>; wvetro?: any
}

export async function testarOrcamento(dados: any, cenario: CenarioOrcamento) {
  const banco = criarBanco(Object.fromEntries(TABELAS.map(t => [t, dados[t]])))
const num = (v: any) => v == null ? null : Number(v)
const referencias: Record<string, { componentes: any[] }> = { [dados.tipologia.id]: { componentes: (dados.referencias || []).map((c: any) => ({
  tipo: c.tipo, produtoId: c.produto_atlas_id, codigo: c.codigo || c.codigo_wvetro, codigoWvetro: c.codigo_wvetro, nome: c.nome,
  custoUltimo: num(c.custo_ultimo), custoMin: num(c.custo_min), custoMax: num(c.custo_max), medidaMin: num(c.medida_min), medidaMax: num(c.medida_max),
  quantidadeMin: num(c.quantidade_min), quantidadeMax: num(c.quantidade_max), ultimoCustoEm: c.ultimo_custo_em })) } }
  // O pacote recebe window/fetch próprios, sem mexer no servidor do Atlas.
  const atlas = criarAtlas({
    trocas: {
      'lib/supabase.ts': { supabase: banco.cliente },
      'lib/auth.ts': { usuarioAtual: async () => ({ id: 'testador', nome: 'Testador automático', role: 'master' }) },
    },
    window: {},
    fetch: async (url: string) => {
      if (String(url) !== '/api/orcamento/wvetro-referencias') throw new Error(`Testador: chamada não prevista ${url}`)
      return { ok: true, json: async () => ({ ok: true, referencias }) }
    },
  })
  const { gerarBasePrecificacao, carregarPrecificacaoOrcamento, valorM2Vidro } = atlas('lib/orcamentoPrecificacao.ts')
  const regrasLib = atlas('lib/engenhariaRegrasTipologia.ts')
  const nFolhas = Number(/(\d+)\s*folhas?/i.exec(dados.tipologia.label)?.[1]) || 1

function responder() {
  const perguntas = dados.variaveis.filter((v: any) => v.ativo && v.chave !== 'folhas')
  const comOpcoes = perguntas.filter((v: any) => v.opcoes?.length)
  const opcoes = Object.fromEntries(comOpcoes.map((v: any) => [v.chave, v.opcoes.map((o: any) => o.chave)]))
  let r = regrasLib.aplicarRegrasNasRespostas(dados.regras, { [regrasLib.CHAVE_CONTRAMARCO]: cenario.contramarco, ...cenario.respostas }, opcoes)
  const semPadrao: string[] = []
  for (const v of comOpcoes) {
    const e = r.estados[v.chave]
    if (e?.oculta || r.respostas[v.chave]) continue
    const validas = opcoes[v.chave].filter((o: any) => regrasLib.opcaoPermitida(e, o))
    const escolha = validas.find((o: any) => !regrasLib.opcaoNaoValidada(e, o)) || validas[0]
    r = regrasLib.aplicarRegrasNasRespostas(dados.regras, { ...r.respostas, [v.chave]: escolha }, opcoes)
    semPadrao.push(v.chave)
  }
  const trocadas = Object.entries(cenario.respostas || {}).filter(([k, v]: any) => r.respostas[k] !== v).map(([k]: any) => k)
  const lista = perguntas.filter((v: any) => !r.estados[v.chave]?.oculta).map((v: any) => {
    const chave = r.respostas[v.chave]
    return {
      chave: v.chave, pergunta: r.estados[v.chave]?.rotulo || v.label,
      resposta: v.opcoes?.length ? v.opcoes.find((o: any) => o.chave === chave)?.label || '' : '4 mm (padrão do cálculo)',
      origem: cenario.respostas?.[v.chave] === chave && chave ? 'pedido no teste' : semPadrao.includes(v.chave) ? 'escolhida pelo testador (sem padrão no cadastro)' : v.opcoes?.length ? 'padrão do cadastro' : 'padrão do cálculo',
      naoValidada: !!chave && regrasLib.opcaoNaoValidada(r.estados[v.chave], chave),
    }
  })
  const { [regrasLib.CHAVE_CONTRAMARCO]: _, ...respostas } = r.respostas
  return { respostas, lista, trocadas }
}

  const id = `teste-${cenario.id}`
  const q = responder()
  const inserir = await banco.cliente.from('orcamentos').insert({
    id, cliente_nome: 'TESTE AUTOMÁTICO', contramarco: cenario.contramarco, acabamento: cenario.cor, margem_padrao_pct: cenario.margem_pct,
    cobrar_sobra_padrao: false, modo_entrada: 'sob_medida',
    itens: [{ id: 'item-1', tipologia_id: dados.tipologia.id, descricao: dados.tipologia.label, largura_mm: cenario.largura, altura_mm: cenario.altura,
      quantidade: cenario.quantidade || 1, cor: cenario.cor, folhas: nFolhas, vidro: cenario.vidro, variaveis: q.respostas }],
  })
  if (inserir.error) throw new Error(inserir.error.message)
  const base = await gerarBasePrecificacao(id)
  if (!base.ok) return { cenario, perguntas: q, erro: base.error, falhas: [base.error] }
  const p = await carregarPrecificacaoOrcamento(id)
  const comps = p.componentes.filter((c: any) => !c.excluido)
  const politica = p.politicas[0]
  const custo = comps.reduce((s: number, c: any) => s + Number(c.custo_total), 0)
  const pendentes = comps.filter((c: any) => c.custo_pendente)
  const falhas: string[] = []
  // Quanto falta no custo: peso do perfil × corte × preço do kg, para mostrar o tamanho do problema.
  const cfg = Object.fromEntries(dados.configuracoes_precificacao.map((c: any) => [c.chave, Number(c.valor)]))
  const semEspaco = (v: any) => String(v || '').replace(/\s+/g, '').toUpperCase()
  const faltante = pendentes.reduce((s: number, c: any) => {
    const prod = dados.produtos.find((x: any) => semEspaco(x.codigo) === semEspaco(c.codigo))
    const corte = Number(p.materiais.find((m: any) => m.id === c.material_id)?.comprimento_corte_mm || 0)
    return s + (c.categoria === 'perfil' ? Number(prod?.peso_kg_m || 0) * corte / 1000 * Number(c.quantidade) * (cfg.preco_kg_aluminio + cfg.custo_pintura_kg) : 0)
  }, 0)
  // Preço do vidro escolhido, pela referência dele mesmo.
  const vidroComp = comps.find((c: any) => c.categoria === 'vidro')
  const vidroCerto = referencias[dados.tipologia.id].componentes.find((c: any) => c.tipo === 'vidro' && c.nome === cenario.vidro)
  const vidroM2Certo = vidroCerto ? valorM2Vidro(vidroCerto).valor || null : null
  const ajusteVidro = vidroComp && vidroM2Certo ? (vidroM2Certo - Number(vidroComp.custo_unitario)) * Number(vidroComp.quantidade) : 0
  if (q.trocadas.length) falhas.push(`As regras trocaram a resposta pedida em: ${q.trocadas.join(', ')}`)
  if (pendentes.length) falhas.push(`${pendentes.length} peça(s) ficaram SEM CUSTO: ${[...new Set(pendentes.map((c: any) => c.codigo || c.descricao))].join(', ')}`)
  if (vidroComp && vidroM2Certo && !vidroComp.custo_pendente && Math.abs(Number(vidroComp.custo_unitario) - vidroM2Certo) > 0.01)
    falhas.push(`Vidro "${cenario.vidro}": usado ${Number(vidroComp.custo_unitario).toFixed(2)}/m², esperado ${vidroM2Certo.toFixed(2)}/m²`)
  const esperado = custo * (1 + cenario.margem_pct / 100) + (politica.cobrar_sobra ? Number(politica.custo_sobra) : 0)
  if (Math.abs(esperado - Number(politica.preco_venda)) > 0.01) falhas.push(`Venda calculada ${politica.preco_venda}, esperado ${esperado}`)
  // Conferência com o W.Vetro quando existe amostra da mesma configuração.
  const soma = (l: any[]) => { const m: Record<string, number> = {}; for (const [k, v] of l) m[k] = (m[k] || 0) + v; return m }
  let comparacao: any = null
  if (cenario.wvetro) {
    const mat = p.materiais.filter((m: any) => !m.excluido)
    const at = soma(mat.filter((m: any) => ['perfil', 'contramarco'].includes(m.categoria)).map((m: any) => [`${m.codigo} ${m.comprimento_corte_mm}`, m.quantidade_ajustada]))
    const wv = soma(cenario.wvetro.perfis.map((x: any) => [`${x.codigo} ${x.tamanho}`, x.qtde]))
    const atA = soma(mat.filter((m: any) => m.categoria === 'acessorio').map((m: any) => [m.codigo, m.quantidade_ajustada]))
    const wvA = soma(cenario.wvetro.acessorios.map((x: any) => [x.codigo, x.qtde]))
    const dif = (a: Record<string, number>, b: Record<string, number>, t: number) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k: any) => Math.abs((a[k] || 0) - (b[k] || 0)) > t).map((k: any) => ({ item: k, atlas: a[k] || 0, wvetro: b[k] || 0 }))
    comparacao = { perfis: dif(at, wv, 0), acessorios: dif(atA, wvA, 0.0006), totalPerfis: Object.keys(wv).length, totalAcessorios: Object.keys(wvA).length }
    if (comparacao.perfis.length || comparacao.acessorios.length) falhas.push(`Diferença com o W.Vetro: ${[...comparacao.perfis, ...comparacao.acessorios].map(d => `${d.item} (Atlas ${d.atlas}, W.Vetro ${d.wvetro})`).join('; ')}`)
  }
  return {
    cenario: { ...cenario, wvetro: undefined }, perguntas: q, falhas, comparacao,
    resumo: { custo, sobra: Number(politica.custo_sobra), cobrarSobra: !!politica.cobrar_sobra, venda: Number(politica.preco_venda), faltante, vidroM2Usado: Number(vidroComp?.custo_unitario || 0), vidroM2Certo, ajusteVidro, custoEstimado: custo + faltante + ajusteVidro, pendentes: pendentes.length, barras: p.barras.length },
    componentes: comps.map((c: any) => ({ categoria: c.categoria, codigo: c.codigo, descricao: c.descricao, unidade: c.unidade, quantidade: Number(c.quantidade), corte: p.materiais.find((m: any) => m.id === c.material_id)?.comprimento_corte_mm ?? null, unitario: Number(c.custo_unitario), total: Number(c.custo_total), pendente: !!c.custo_pendente, motivo: c.observacoes })),
  }
}
