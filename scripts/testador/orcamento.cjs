// Testador de orçamento: faz o orçamento como um vendedor faria, usando o código real do Atlas,
// e confere o resultado. Uso: node scripts/testador/orcamento.cjs <dados.json> <cenarios.json> <saida.json>
// Só lê os dados extraídos do banco; nada é gravado em produção.
const fs = require('node:fs')
const { criarBanco } = require('./bancoMemoria.cjs')
const { prepararAtlas } = require('./carregarAtlas.cjs')
const [, , arqDados, arqCenarios, arqSaida] = process.argv
const dados = JSON.parse(fs.readFileSync(arqDados, 'utf8'))
const cenarios = JSON.parse(fs.readFileSync(arqCenarios, 'utf8'))
const TABELAS = ['engenharia_tipologia_formulas_corte', 'produtos', 'configuracoes_precificacao', 'configuracoes_gerais', 'catalogo_custos_tecnicos']
const banco = criarBanco(Object.fromEntries(TABELAS.map(t => [t, dados[t]])))
const atlas = prepararAtlas(banco.cliente)

// Mesmo formato que /api/orcamento/wvetro-referencias entrega para a tela.
const num = v => v == null ? null : Number(v)
const referencias = { [dados.tipologia.id]: { componentes: (dados.referencias || []).map(c => ({
  tipo: c.tipo, produtoId: c.produto_atlas_id, codigo: c.codigo || c.codigo_wvetro, codigoWvetro: c.codigo_wvetro, nome: c.nome,
  custoUltimo: num(c.custo_ultimo), medidaMin: num(c.medida_min), medidaMax: num(c.medida_max),
  quantidadeMin: num(c.quantidade_min), quantidadeMax: num(c.quantidade_max), ultimoCustoEm: c.ultimo_custo_em })) } }
global.window = global.window || {}
global.fetch = async url => {
  if (String(url) !== '/api/orcamento/wvetro-referencias') throw new Error(`Testador: chamada não prevista ${url}`)
  return { ok: true, json: async () => ({ ok: true, referencias }) }
}
const { gerarBasePrecificacao, carregarPrecificacaoOrcamento } = atlas('lib/orcamentoPrecificacao.ts')
const regrasLib = atlas('lib/engenhariaRegrasTipologia.ts')

function responder(cenario) {
  const perguntas = dados.variaveis.filter(v => v.ativo && v.chave !== 'folhas')
  const comOpcoes = perguntas.filter(v => v.opcoes?.length)
  const opcoes = Object.fromEntries(comOpcoes.map(v => [v.chave, v.opcoes.map(o => o.chave)]))
  let r = regrasLib.aplicarRegrasNasRespostas(dados.regras, { [regrasLib.CHAVE_CONTRAMARCO]: cenario.contramarco, ...cenario.respostas }, opcoes)
  const semPadrao = []
  for (const v of comOpcoes) {
    const e = r.estados[v.chave]
    if (e?.oculta || r.respostas[v.chave]) continue
    const validas = opcoes[v.chave].filter(o => regrasLib.opcaoPermitida(e, o))
    const escolha = validas.find(o => !regrasLib.opcaoNaoValidada(e, o)) || validas[0]
    r = regrasLib.aplicarRegrasNasRespostas(dados.regras, { ...r.respostas, [v.chave]: escolha }, opcoes)
    semPadrao.push(v.chave)
  }
  const trocadas = Object.entries(cenario.respostas || {}).filter(([k, v]) => r.respostas[k] !== v).map(([k]) => k)
  const lista = perguntas.filter(v => !r.estados[v.chave]?.oculta).map(v => {
    const chave = r.respostas[v.chave]
    return {
      chave: v.chave, pergunta: r.estados[v.chave]?.rotulo || v.label,
      resposta: v.opcoes?.length ? v.opcoes.find(o => o.chave === chave)?.label || '' : '4 mm (padrão do cálculo)',
      origem: cenario.respostas?.[v.chave] === chave && chave ? 'pedido no teste' : semPadrao.includes(v.chave) ? 'escolhida pelo testador (sem padrão no cadastro)' : v.opcoes?.length ? 'padrão do cadastro' : 'padrão do cálculo',
      naoValidada: !!chave && regrasLib.opcaoNaoValidada(r.estados[v.chave], chave),
    }
  })
  const { [regrasLib.CHAVE_CONTRAMARCO]: _, ...respostas } = r.respostas
  return { respostas, lista, trocadas }
}

async function rodar(cenario) {
  const id = `teste-${cenario.id}`
  const q = responder(cenario)
  const inserir = await banco.cliente.from('orcamentos').insert({
    id, cliente_nome: 'TESTE AUTOMÁTICO', contramarco: cenario.contramarco, acabamento: cenario.cor, margem_padrao_pct: cenario.margem_pct,
    cobrar_sobra_padrao: false, modo_entrada: 'sob_medida',
    itens: [{ id: 'item-1', tipologia_id: dados.tipologia.id, descricao: dados.tipologia.label, largura_mm: cenario.largura, altura_mm: cenario.altura,
      quantidade: cenario.quantidade || 1, cor: cenario.cor, folhas: 4, vidro: cenario.vidro, variaveis: q.respostas }],
  })
  if (inserir.error) throw new Error(inserir.error.message)
  const base = await gerarBasePrecificacao(id)
  if (!base.ok) return { cenario, perguntas: q, erro: base.error, falhas: [base.error] }
  const p = await carregarPrecificacaoOrcamento(id)
  const comps = p.componentes.filter(c => !c.excluido)
  const politica = p.politicas[0]
  const custo = comps.reduce((s, c) => s + Number(c.custo_total), 0)
  const pendentes = comps.filter(c => c.custo_pendente)
  const falhas = []
  // Quanto falta no custo: peso do perfil × corte × preço do kg, para mostrar o tamanho do problema.
  const cfg = Object.fromEntries(dados.configuracoes_precificacao.map(c => [c.chave, Number(c.valor)]))
  const semEspaco = v => String(v || '').replace(/\s+/g, '').toUpperCase()
  const faltante = pendentes.reduce((s, c) => {
    const prod = dados.produtos.find(x => semEspaco(x.codigo) === semEspaco(c.codigo))
    const corte = Number(p.materiais.find(m => m.id === c.material_id)?.comprimento_corte_mm || 0)
    return s + (c.categoria === 'perfil' ? Number(prod?.peso_kg_m || 0) * corte / 1000 * Number(c.quantidade) * (cfg.preco_kg_aluminio + cfg.custo_pintura_kg) : 0)
  }, 0)
  // Preço do vidro escolhido, pela referência dele mesmo.
  const vidroComp = comps.find(c => c.categoria === 'vidro')
  const vidroCerto = referencias[dados.tipologia.id].componentes.find(c => c.tipo === 'vidro' && c.nome === cenario.vidro)
  const vidroM2Certo = vidroCerto ? vidroCerto.custoUltimo / vidroCerto.medidaMax : null
  const ajusteVidro = vidroComp && vidroM2Certo ? (vidroM2Certo - Number(vidroComp.custo_unitario)) * Number(vidroComp.quantidade) : 0
  if (q.trocadas.length) falhas.push(`As regras trocaram a resposta pedida em: ${q.trocadas.join(', ')}`)
  if (pendentes.length) falhas.push(`${pendentes.length} peça(s) ficaram SEM CUSTO: ${[...new Set(pendentes.map(c => c.codigo || c.descricao))].join(', ')}`)
  const vidroRef = referencias[dados.tipologia.id].componentes.find(c => c.tipo === 'vidro')
  if (vidroRef && comps.some(c => c.categoria === 'vidro') && vidroRef.nome !== cenario.vidro)
    falhas.push(`Vidro: escolhido "${cenario.vidro}", mas o preço usado foi o de "${vidroRef.nome}"`)
  const esperado = custo * (1 + cenario.margem_pct / 100) + (politica.cobrar_sobra ? Number(politica.custo_sobra) : 0)
  if (Math.abs(esperado - Number(politica.preco_venda)) > 0.01) falhas.push(`Venda calculada ${politica.preco_venda}, esperado ${esperado}`)
  // Conferência com o W.Vetro quando existe amostra da mesma configuração.
  const soma = l => { const m = {}; for (const [k, v] of l) m[k] = (m[k] || 0) + v; return m }
  let comparacao = null
  if (cenario.wvetro) {
    const mat = p.materiais.filter(m => !m.excluido)
    const at = soma(mat.filter(m => ['perfil', 'contramarco'].includes(m.categoria)).map(m => [`${m.codigo} ${m.comprimento_corte_mm}`, m.quantidade_ajustada]))
    const wv = soma(cenario.wvetro.perfis.map(x => [`${x.codigo} ${x.tamanho}`, x.qtde]))
    const atA = soma(mat.filter(m => m.categoria === 'acessorio').map(m => [m.codigo, m.quantidade_ajustada]))
    const wvA = soma(cenario.wvetro.acessorios.map(x => [x.codigo, x.qtde]))
    const dif = (a, b, t) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => Math.abs((a[k] || 0) - (b[k] || 0)) > t).map(k => ({ item: k, atlas: a[k] || 0, wvetro: b[k] || 0 }))
    comparacao = { perfis: dif(at, wv, 0), acessorios: dif(atA, wvA, 0.0006), totalPerfis: Object.keys(wv).length, totalAcessorios: Object.keys(wvA).length }
    if (comparacao.perfis.length || comparacao.acessorios.length) falhas.push(`Diferença com o W.Vetro: ${[...comparacao.perfis, ...comparacao.acessorios].map(d => `${d.item} (Atlas ${d.atlas}, W.Vetro ${d.wvetro})`).join('; ')}`)
  }
  return {
    cenario: { ...cenario, wvetro: undefined }, perguntas: q, falhas, comparacao,
    resumo: { custo, sobra: Number(politica.custo_sobra), cobrarSobra: !!politica.cobrar_sobra, venda: Number(politica.preco_venda), faltante, vidroM2Usado: Number(vidroComp?.custo_unitario || 0), vidroM2Certo, ajusteVidro, custoEstimado: custo + faltante + ajusteVidro, pendentes: pendentes.length, barras: p.barras.length },
    componentes: comps.map(c => ({ categoria: c.categoria, codigo: c.codigo, descricao: c.descricao, unidade: c.unidade, quantidade: Number(c.quantidade), corte: p.materiais.find(m => m.id === c.material_id)?.comprimento_corte_mm ?? null, unitario: Number(c.custo_unitario), total: Number(c.custo_total), pendente: !!c.custo_pendente, motivo: c.observacoes })),
  }
}
(async () => {
  const resultados = []
  for (const c of cenarios) { try { resultados.push(await rodar(c)) } catch (e) { resultados.push({ cenario: { ...c, wvetro: undefined }, falhas: [`Erro: ${e.message}`], erro: e.message }) } }
  fs.writeFileSync(arqSaida, JSON.stringify({ tipologia: dados.tipologia.label, foto: dados.tipologia.foto_url, extraidoEm: dados.extraido_em, resultados }, null, 1))
  for (const r of resultados) console.log(r.falhas.length ? 'FALHOU' : 'OK', r.cenario.nome, JSON.stringify(r.resumo || {}), '\n  ', r.falhas.join('\n   '))
})()
