// Testador do fluxo inteiro: orçamento → venda → comissão → projeto → medição → compra → chegada → custo da obra → produção → instalação → finalização.
// Usa as telas e rotas reais do Atlas sobre uma cópia VAZIA do banco em memória, com as regras e gatilhos reais. Nada é gravado em produção.
// Quando a corrente quebra, o passo fica marcado, o testador faz à mão o que falta e continua, para mostrar todas as quebras de uma vez.
import * as nextServer from 'next/server'
import * as nodeCrypto from 'node:crypto'
import { criarBancoPostgres, ESQUEMA_DE } from './bancoPostgres'
import { criarAtlas } from './atlas.gerado'
import type { PassoTeste } from './financeiroPagar'

export type PassoFluxo = PassoTeste & { etapa: string; manual?: boolean }
export type ConfigFluxo = { workflow_automacoes: any[]; setor_kanban_colunas: any[]; kanban_colunas: any[]; setores: any[]; medicao_colunas: any[] }
export type OpcoesFluxo = { vendedor?: string; valor?: number; comissaoPct?: number; vencimentoComissao?: string }

type Banco = Awaited<ReturnType<typeof criarBancoPostgres>>
/** `migrations`: SQL aplicado sobre a cópia. `antes`: depois de montar a empresa, antes do primeiro passo. `depois`: com o fluxo pronto. */
export type GanchosFluxo = { migrations?: string[]; antes?: (b: Banco, master: { id: string; empresa_id: string }) => Promise<void>; depois?: (b: Banco) => Promise<void> }

export async function testarFluxoCompleto(config: ConfigFluxo, opcoes: OpcoesFluxo = {}, ganchos: GanchosFluxo = {}) {
  const banco = await criarBancoPostgres(ganchos.migrations)
  try { const r = await percorrer(banco, config, opcoes, ganchos); await ganchos.depois?.(banco); return r } finally { await banco.fechar() }
}

async function percorrer(banco: Banco, config: ConfigFluxo, opcoes: OpcoesFluxo, ganchos: GanchosFluxo) {
  const novo = banco.novoId, E = novo(), OUTRA = novo(), eu = { id: novo(), nome: 'MASTER TESTE', role: 'master', empresa_id: E }, vend = { id: novo(), nome: opcoes.vendedor?.trim() || 'VENDEDOR TESTE' }
  const valor = opcoes.valor || 10000, pct = opcoes.comissaoPct ?? 3, hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()), mes = hoje.slice(0, 7)
  const venceComissao = opcoes.vencimentoComissao || new Date(Date.parse(hoje) + 30 * 86400000).toISOString().slice(0, 10)
  const adm = banco.cliente(null), tela = banco.cliente(eu.id)
  const passos: PassoFluxo[] = []; let etapa = ''
  const passo = (titulo: string, comoFazer: string, esperado: string, obtido: string, ok: boolean, manual = false) => { passos.push({ etapa, titulo, comoFazer, esperado, obtido: obtido.slice(0, 400), ok, ...(manual ? { manual } : {}) }); return ok }
  const R = (v: any) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')
  const ler = async (t: string, f: Record<string, any> = {}, s = '*'): Promise<any[]> => { const r = await adm.from(t).select(s).match(f); if (r.error) throw new Error(`${t}: ${r.error.message}`); return r.data }
  const por = async (t: string, d: any) => { const r = await adm.from(t).insert(d).select('*'); if (r.error) throw new Error(`Preparar ${t}: ${r.error.message}`); return r.data[0] }

  // Empresa fictícia, com a configuração (colunas e automações) da empresa que pediu o teste. Pessoas viram pessoas de teste.
  await banco.sql('set session_replication_role = replica')
  await por('empresas', [{ id: E, nome: 'EMPRESA TESTE', slug: 'empresa-teste' }, { id: OUTRA, nome: 'OUTRA EMPRESA TESTE', slug: 'outra-empresa-teste' }])
  await banco.sql(`insert into auth.users(id) values ('${eu.id}'), ('${vend.id}')`)
  await por('usuarios', [{ ...eu, email: 'master@teste.invalid' }, { ...vend, email: 'vendedor@teste.invalid', role: 'funcionario', empresa_id: E }])
  if (config.setores.length) await por('setores', config.setores)
  await por('kanban_colunas', config.kanban_colunas.map(c => ({ ...c, empresa_id: E })))
  await por('setor_kanban_colunas', config.setor_kanban_colunas.map(c => ({ ...c, empresa_id: E })))
  if (config.medicao_colunas.length) await por('medicao_colunas', config.medicao_colunas)
  const pessoas = (a: any) => ({ ...a, responsavel_usuario_id: a.responsavel_usuario_id ? eu.id : null, notificar_usuario_ids: a.notificar_usuario_ids?.length ? [eu.id] : [] })
  await por('workflow_automacoes', config.workflow_automacoes.map(a => ({ ...pessoas(a), empresa_id: E })))
  // A segunda empresa tem a mesma automação de venda ligada: não pode receber nada da primeira.
  const deVenda = config.workflow_automacoes.find(a => a.evento_chave === 'venda_confirmada' && a.acao_tipo === 'criar_card_setor' && a.ativo && config.setor_kanban_colunas.some(c => c.id === a.destino_coluna_id)), autoOutra = novo(), colOutra = novo()
  let semOutra = ''
  if (deVenda) {
    await por('setor_kanban_colunas', { ...config.setor_kanban_colunas.find(c => c.id === deVenda.destino_coluna_id), id: colOutra, empresa_id: OUTRA })
    const r = await adm.from('workflow_automacoes').insert({ ...pessoas(deVenda), id: autoOutra, destino_coluna_id: colOutra, empresa_id: OUTRA }); semOutra = r.error?.message || ''
  }
  const rh = await por('rh_pessoas', { empresa_id: E, nome: vend.nome, tipo: 'funcionario', ativo: true })
  const benef = await por('comercial_beneficiarios', { empresa_id: E, tipo: 'vendedor', categoria: 'funcionario', nome: vend.nome, usuario_id: vend.id, rh_pessoa_id: rh.id, ativo: true, criado_por: eu.id })
  const forn = await por('fornecedores', { empresa_id: E, nome: 'FORNECEDOR TESTE', ativo: true })
  const unidade = await por('unidades_operacionais', { empresa_id: E, codigo: 'MATRIZ', nome: 'Matriz' }); await por('estoque_locais', { empresa_id: E, unidade_id: unidade.id, codigo: 'GERAL', nome: 'Geral' })
  const MATERIAIS = [['perfil', 'PERFIL TESTE', 'BR', 4, 150], ['acessorio', 'ROLDANA TESTE', 'UN', 8, 25], ['vidro', 'VIDRO TESTE', 'M2', 5, 120]] as const
  const produtos: any[] = []
  for (const [categoria, nome, unidadeP] of MATERIAIS) produtos.push(await por('produtos', { empresa_id: E, categoria, nome, codigo: nome.replace(' ', '-'), unidade: unidadeP, preco: 0, ativo: true, foto_url: 'https://teste.invalid/foto.png' }))
  await banco.sql('set session_replication_role = default')
  await ganchos.antes?.(banco, eu)

  // O código do Atlas chama as próprias rotas pelo endereço: aqui o endereço cai na rota real, sobre o banco de ensaio.
  const sim = async () => true, rotas: Record<string, string> = {}
  const chamar = async (rota: string, metodo: string, corpo?: any, params: any = {}, consulta = '') => {
    const m = atlas(`app/api/${rota}/route.ts`), form = corpo instanceof FormData
    const r = await m[metodo](new nextServer.NextRequest('http://teste/api' + consulta, { method: metodo, headers: { authorization: 'Bearer ' + eu.id, ...(form ? {} : { 'Content-Type': 'application/json' }) }, ...(corpo === undefined ? {} : { body: form ? corpo : JSON.stringify(corpo) }) } as any), { params })
    return { status: r.status as number, ok: r.status < 300, j: await r.json().catch(() => ({})) }
  }
  const atlas: (a: string) => any = criarAtlas({
    trocas: {
      'lib/supabase.ts': { supabase: tela }, 'lib/supabaseAdmin.ts': { supabaseAdmin: adm },
      'lib/auth.ts': { usuarioAtual: async () => eu, tokenAtual: async () => eu.id },
      'lib/tenantServer.ts': { autenticarTenant: async () => eu }, 'lib/comprasServer.ts': { autenticarCompras: async () => eu, limiteSeguro: (v: any, p: number) => Number(v) || p },
      'lib/acessoUsuarioServer.ts': { usuarioPodeAcaoServer: sim, usuarioTemDelegacaoExplicitaServer: sim }, 'lib/nfEntradaAcessoServer.ts': { podeLancarNF: sim },
      'lib/financeiroTelasPermissao.ts': { ACOES_FINANCEIRO_TELAS: {}, podeFinanceiroTela: sim }, 'lib/comprasPermissoesServer.ts': { obterComprasAcessos: async () => new Proxy({}, { get: () => true }) },
      'lib/upload.ts': { uploadFoto: async () => null, uploadArquivo: async () => null }, 'lib/ai/aprendizadoAtlas.ts': { registrarConfiguracaoTecnicaAtlas: sim, registrarEventoAprendizadoAtlas: sim },
    },
    externos: { 'next/server': nextServer, crypto: nodeCrypto, 'node:crypto': nodeCrypto, uuid: { v4: novo } }, window: undefined,
    fetch: async (url: string, o: any = {}) => {
      const u = new URL(String(url), 'http://teste'), rota = u.pathname.replace(/^\/api\//, '')
      if (rota === 'orcamento/wvetro-referencias') return new Response(JSON.stringify({ ok: true, referencias: {} }))
      rotas[rota] = 'usada'
      const r = await chamar(rota, o.method || 'GET', o.body ? JSON.parse(o.body) : undefined, {}, u.search)
      return new Response(JSON.stringify(r.j), { status: r.status })
    },
  })
  const { criarOrcamentoNoServidor } = atlas('lib/orcamentos.ts'), { iniciarProcessoVenda } = atlas('lib/vendas.ts'), { moverItemSetor } = atlas('lib/setorKanban.ts'), med = atlas('lib/medicaoFinalV2.ts'), lista = atlas('lib/medicaoChecklistV2.ts')
  const cartoes = async () => { const c = await ler('setor_kanban_colunas', { empresa_id: E }), k = await ler('setor_kanban_itens', { orcamento_id: orcId }); return k.map(x => { const col = c.find(y => y.id === x.coluna_id); return { ...x, setor: col?.setor_id, coluna: col?.nome } }) }
  const coluna = async (setor: string, nome: RegExp) => (await ler('setor_kanban_colunas', { empresa_id: E, setor_id: setor })).find(c => nome.test(c.nome))
  const mover = async (setor: string, nome: RegExp) => { const c = (await cartoes()).find(x => x.setor === setor), d = await coluna(setor, nome); if (!c || !d) return `sem ${c ? 'coluna' : 'cartão'} em ${setor}`; let erro = ''; const ok = await moverItemSetor(c.id, d.id, (m: string) => { erro = m }); return ok ? '' : erro || 'recusado' }

  etapa = 'Orçamento'
  const orc = await criarOrcamentoNoServidor({
    clienteNome: 'CLIENTE TESTE', clienteWhatsapp: '00000000000', cidade: 'Cidade Teste', origem: 'outros', temperatura: '', acabamento: 'preto', acabamentoOutroTexto: '', contramarco: 'sem', tipoMedida: 'comum', arquitetoNome: '', arquitetoContato: '', fotos: [], arquivos: [],
    vendedorId: vend.id, obraNome: 'OBRA TESTE', obraEndereco: 'Rua do Teste, 1', obraBairro: 'Centro', obraCidade: 'Cidade Teste',
    itens: [{ id: 'peca-1', tipo: 'janela_correr', tipoOutroTexto: '', folhas: '2', largura: '2000', altura: '1200', quantidade: '1', descricao: 'Janela de teste', cor: 'PRETO', fotos: [], tipoMedida: 'comum', larguraBaixo: '', larguraMeio: '', larguraCima: '', alturaDireita: '', alturaMeio: '', alturaEsquerda: '' }],
  })
  const orcId: string = orc.id
  const o0 = orc.ok ? (await ler('orcamentos', { id: orcId }))[0] : null
  if (!passo('Criar orçamento, cliente e obra', 'Orçamento › Novo: cliente fictício, obra e uma janela de 2000 × 1200 mm.', 'orçamento salvo com cliente e obra', o0 ? `orçamento salvo; cliente ${o0.cliente_id ? 'ligado' : 'FALTANDO'}; obra ${o0.obra_id ? 'ligada' : 'FALTANDO'}` : orc.error || 'não salvou', !!o0?.cliente_id && !!o0?.obra_id)) return fim()
  // O cálculo do preço tem teste próprio (Orçamento sob medida). Aqui o valor vem pronto.
  await adm.from('orcamentos').update({ valor_estimado: valor, custo_estimado: valor / 2 }).eq('id', orcId)
  const escolhido = (await ler('orcamentos', { id: orcId }))[0]?.vendedor_id
  passo('Preencher o vendedor no orçamento', `Orçamento › Novo: escolher ${vend.nome}.`, 'orçamento com o vendedor', escolhido === vend.id ? `vendedor ${vend.nome}` : 'orçamento salvo sem o vendedor', escolhido === vend.id)

  etapa = 'Venda'
  const v0 = await iniciarProcessoVenda(orcId, eu, [])
  const venda = (await ler('vendas_obras', { orcamento_id: orcId }))[0], o1 = (await ler('orcamentos', { id: orcId }))[0]
  if (!passo('Marcar como vendido', 'Vendas › Confirmar venda.', `venda de ${R(valor)} e orçamento na coluna Vendido`, venda ? `venda de ${R(venda.valor_venda)}; orçamento ${o1.status}; coluna ${config.kanban_colunas.find(c => c.id === o1.coluna_id)?.nome || 'sem coluna'}` : v0.error || 'venda não foi criada', !!venda && Number(venda.valor_venda) === valor && o1.status === 'vendido')) return fim()
  const ligado = await ler('obra_responsavel_comercial', { obra_id: o0.obra_id })
  passo('Venda leva o vendedor para a obra', 'Automático ao confirmar a venda.', `obra ligada a ${vend.nome}`, ligado.length ? `ligada a ${ligado[0].vendedor_nome}` : 'obra sem vendedor', ligado[0]?.vendedor_id === vend.id)
  const rec = await ler('financeiro_contas_receber', { venda_obra_id: venda.id })
  passo('Financeiro recebe a venda', 'Financeiro › Contas a receber.', `uma conta em aberto de ${R(valor)}`, rec.length ? `${rec.length} conta(s), total ${R(rec.reduce((s, x) => s + Number(x.valor), 0))}, vencimento ${rec[0].vencimento || 'em branco, para o Financeiro preencher'}` : 'nenhuma conta criada', rec.length === 1 && Number(rec[0].valor) === valor)
  passo('Engenharia recebe o projeto', 'Engenharia › Conferir projeto.', 'um cartão da obra esperando conferência', (await cartoes()).filter(c => c.setor === 'engenharia-projeto').map(c => c.coluna).join(', ') || 'nenhum cartão', (await cartoes()).some(c => c.setor === 'engenharia-projeto'))
  if (deVenda) { const vaz = await ler('setor_kanban_itens', { coluna_id: colOutra }), exec = await ler('workflow_execucoes', { automacao_id: autoOutra }); passo('Outra empresa do Atlas não recebe esta venda', 'Conferência automática: uma segunda empresa com a mesma automação ligada.', 'nada na outra empresa', semOutra ? 'a segunda empresa nem consegue ter a própria automação: o banco aceita uma só para o sistema inteiro' : vaz.length + exec.length ? `a automação da outra empresa também rodou (${vaz.length} cartão, ${exec.length} execução)` : 'nada na outra empresa', !semOutra && !vaz.length && !exec.length) }

  etapa = 'Comissão'
  await adm.from('rh_pessoas').update({ usuario_id: vend.id }).eq('id', rh.id)
  const ap = await chamar('rh/comissao', 'POST', { rh_pessoa_id: rh.id, mes, modo: 'faixa_total', faixas: [{ deCentavos: 0, ateCentavos: null, bps: Math.round(pct * 100) }], diaPagamento: 10 })
  passo('Regra de comissão do vendedor', `RH › Cadastro › Comissão de vendedor: ${pct}% sobre a venda.`, 'regra valendo', ap.ok ? `${pct}% valendo desde ${mes.split('-').reverse().join('/')}` : ap.j.error, ap.ok)
  const certa = Math.round(valor * pct) / 100
  await atlas('lib/comissaoFechamento.ts').fecharComissoesDoMes(E, mes)
  const autom = await ler('comercial_apuracoes_comissao', { beneficiario_id: benef.id })
  passo('Comissão aparece sozinha para aprovar', 'CRM › Comissões › Demonstrativo, quando o mês fecha (rotina de toda manhã).', `${R(certa)} esperando aprovação`, autom.length ? `${R(autom[0].valor_centavos / 100)} (${autom[0].estado})` : 'não aparece sozinha: alguém precisa abrir o mês e registrar a apuração', autom.length === 1)
  if (!autom.length) { const r = await chamar('comercial/comissoes', 'POST', { acao: 'registrar_apuracao', beneficiarioId: benef.id, competencia: mes }); passo('Registrar a comissão do mês', 'CRM › Comissões › Apuração: registrar.', 'apuração registrada', r.ok ? 'registrada' : r.j.error, r.ok, true) }
  const apu = (await ler('comercial_apuracoes_comissao', { beneficiario_id: benef.id }))[0]
  passo('Valor da comissão', `Conferir ${pct}% de ${R(valor)}.`, R(certa), apu ? R(apu.valor_centavos / 100) : 'sem apuração', !!apu && apu.valor_centavos === Math.round(certa * 100))
  const sem = apu ? await chamar('comercial/comissoes', 'POST', { acao: 'aprovar_apuracao', id: apu.id, confirmo: true }) : null
  passo('Sem data não aprova', 'Aprovar a comissão sem informar o vencimento.', 'pedir a data', sem?.ok ? 'aprovou sem data' : sem?.j.error || 'sem apuração', !!sem && !sem.ok)
  const com = apu ? await chamar('comercial/comissoes', 'POST', { acao: 'aprovar_apuracao', id: apu.id, confirmo: true, vencimento: venceComissao }) : null
  const cp = apu ? (await ler('financeiro_contas_pagar', { id: apu.id }))[0] : null
  passo('Só colocar a data e aprovar', `Informar o vencimento ${venceComissao.split('-').reverse().join('/')} e aprovar.`, `conta a pagar de ${R(certa)} para ${vend.nome}`, cp ? `conta de ${R(cp.valor)} para ${cp.fornecedor_nome}, vence ${String(cp.vencimento).split('-').reverse().join('/')}, ${cp.status}` : com?.j.error || 'conta não foi criada', !!cp && Number(cp.valor) === certa && cp.vencimento === venceComissao)
  const fx = await chamar('financeiro/fluxo-caixa', 'GET', undefined, {}, `?inicio=${venceComissao.slice(0, 7)}-01&fim=${venceComissao}`)
  passo('Comissão no fluxo de caixa', 'Financeiro › Fluxo de caixa, no mês do vencimento.', `saída prevista de ${R(certa)}`, fx.ok ? `previsto ${R(fx.j.resumo.saidasPrevistas)}` : fx.j.error, fx.ok && fx.j.resumo.saidasPrevistas === certa)

  etapa = 'Projeto e medição'
  let e = await mover('engenharia-projeto', /^projeto conferido$/i); const c1 = await cartoes(), tem = (s: string) => c1.some(c => c.setor === s)
  const setoresCompra = ['compras-perfis', 'compras-acessorios', 'compras-outros', 'producao']
  passo('Conferir o projeto', 'Engenharia › Conferir projeto: mover para Projeto conferido.', 'abre Perfis, Acessórios, Outros materiais e Produção', e || setoresCompra.map(s => `${s} ${tem(s) ? 'ok' : 'FALTOU'}`).join('; '), !e && setoresCompra.every(tem))
  const ops = await ler('ordens_producao', { venda_obra_id: venda.id })
  passo('Ordem de produção é criada', 'Produção: ver a ordem da peça.', 'uma ordem, bloqueada até a medição e os materiais', ops.length ? `${ops.length} ordem(ns), ${ops[0].bloqueada ? 'bloqueada' : 'LIBERADA'}` : 'nenhuma ordem criada', ops.length === 1 && ops[0].bloqueada)
  const m0 = (await ler('medicoes_finais', { orcamento_id: orcId })).filter(m => m.tipo_medicao === 'tipologia')
  if (passo('Medição final criada', 'Produção › Medição final.', 'uma medição da obra', `${m0.length} medição(ões)`, m0.length === 1)) {
    const mid = m0[0].id, medir = async () => {
      const lib = await med.liberarMedicaoFinal(mid, eu); if (lib && lib.ok === false) return lib.mensagem
      const ini = await med.iniciarMedicaoFinal(mid, eu); if (!ini.ok) return ini.mensagem
      for (const it of await ler('medicao_itens', { medicao_id: mid })) if (!await lista.salvarMedidasFixasItemV2(mid, it.id, { largura_baixo_mm: 1995, largura_meio_mm: 1996, largura_cima_mm: 1997, altura_direita_mm: 1195, altura_meio_mm: 1196, altura_esquerda_mm: 1197 }, eu)) return 'as medidas não foram salvas'
      // Responde o que a medição da peça exige, como o medidor na obra.
      for (let volta = 0; volta < 5; volta++) {
        const { faltantes } = await lista.validarChecklistObrigatorioV2(mid); if (!faltantes.length) break
        for (const x of faltantes) { const d = await lista.carregarChecklistMedicaoV2(mid), it = d.itens.find((i: any) => i.id === x.itemId), c = it && lista.camposDoItemV2(d.campos, it, d.respostas).find((y: any) => y.nome === x.campo); if (c) await lista.salvarRespostaChecklistV2(mid, it, c, c.tipo_valor === 'foto' ? 'https://teste.invalid/vao.png' : c.opcoes?.length ? c.opcoes[c.opcoes.length - 1] : c.tipo_valor === 'numero' ? 1000 : 'sim', eu) }
      }
      const fimM = await med.concluirMedicaoFinal(mid); return fimM.ok ? '' : fimM.mensagem
    }
    e = await medir(); passo('Medir na obra e concluir', 'Medição final: liberar, iniciar, informar as seis medidas e concluir.', 'medição concluída', e || `medição ${(await ler('medicoes_finais', { id: mid }))[0].status_operacional}`, !e)
    let erroAp = ''; for (const it of await ler('medicao_itens', { medicao_id: mid })) { const r = await chamar('medicao-final/[id]/conferencia', 'POST', { action: 'aprovar', itemId: it.id }, Promise.resolve({ id: mid })); if (!r.ok) erroAp = r.j.error }
    const stm = (await ler('medicoes_finais', { id: mid }))[0].status_operacional
    passo('Aprovar a medição', 'Medição final › Conferência: aprovar a peça.', 'medição aprovada e cartão de Vidros aberto', erroAp || `medição ${stm}; vidros ${(await cartoes()).some(c => c.setor === 'compras-vidros') ? 'ok' : 'FALTOU'}`, stm === 'aprovado' && (await cartoes()).some(c => c.setor === 'compras-vidros'))
    const pac = (await ler('pacotes_tecnicos', { orcamento_id: orcId })).filter(p => p.origem === 'medicao_final' && p.status !== 'substituido')
    passo('Lista de materiais pela medida final', 'Produção: lista de corte e materiais da peça.', 'lista gerada quando a medição é aprovada', pac.length ? `lista ${pac[0].status}` : 'não sai na aprovação: só quando alguém libera o cartão da obra no quadro da Produção', !!pac.length)
  }

  etapa = 'Compra'
  const nec = [...await ler('compras_solicitacoes', { empresa_id: E }), ...await ler('compras_necessidades', { empresa_id: E })]
  passo('Pedido de compra nasce da obra', 'Compras › Solicitações, depois do projeto conferido.', 'pedido com perfil, acessório e vidro da obra', nec.length ? `${nec.length} pedido(s)` : 'nenhum pedido: só abre os cartões. Alguém precisa digitar o pedido', !!nec.length)
  const f1 = new FormData(); f1.set('payload', JSON.stringify({ itens: MATERIAIS.map(([categoria, descricao, un, q], i) => ({ categoria, descricao, unidade: un, quantidade_necessaria: q, destino: 'obra', cliente_id: venda.cliente_id, obra_id: venda.obra_id, produto_id: produtos[i].id })) }))
  const sol = await chamar('compras/solicitacoes', 'POST', f1), itensSol = (await ler('compras_solicitacao_itens', { empresa_id: E })).sort((a, b) => a.ordem - b.ordem)
  passo('Pedir perfil, acessório e vidro', 'Compras › Nova solicitação: três itens com destino na obra.', '3 itens ligados à obra', sol.ok ? `${itensSol.length} itens` : sol.j.error, sol.ok && itensSol.length === 3, !nec.length)
  let carrinho = '', erroC = ''
  for (const [i, it] of itensSol.entries()) { const r = await chamar('compras/carrinhos', 'POST', { itemId: it.id, fornecedorId: forn.id, carrinhoId: carrinho || undefined, quantidadeObra: MATERIAIS[i][3], quantidadeEstoque: 0, precoUnitario: MATERIAIS[i][4] }); if (r.ok) carrinho = r.j.carrinhoId; else erroC = r.j.error }
  const emit = carrinho && !erroC ? await chamar('compras/carrinhos', 'PATCH', { carrinhoId: carrinho }) : null, total = MATERIAIS.reduce((s, m) => s + m[3] * m[4], 0)
  passo('Fechar o pedido com o fornecedor', 'Compras › Carrinho: fornecedor, preços e confirmar compra.', `pedido de ${R(total)}`, emit?.ok ? `pedido de ${R(emit.j.total)}` : erroC || emit?.j.error || 'pedido não fechou', !!emit?.ok && emit.j.total === total)

  etapa = 'Chegada'
  const f2 = new FormData(); f2.set('payload', JSON.stringify({ origem: 'manual', numero: '1', dataEmissao: hoje, fornecedorId: forn.id, fornecedorNome: forn.nome, valorProdutos: total, valorTotal: total, gerarContasPagar: true, pagamentos: [{ numero: '1', vencimento: venceComissao, valor: total, forma: 'boleto' }], itens: MATERIAIS.map(([, descricao, un, q, p], i) => ({ descricao, unidade: un, unidadeEstoque: un, quantidade: q, valorUnitario: p, valorTotal: q * p, produtoId: produtos[i].id, fatorConversao: 1 })) }))
  const nf = await chamar('compras/nf-entrada/confirmar', 'POST', f2), contaNf = nf.ok ? await ler('financeiro_contas_pagar', { nf_id: nf.j.nfId }) : []
  passo('Lançar a nota', 'Compras › Entrada de nota: três itens e uma parcela.', `nota lançada e conta a pagar de ${R(total)}`, nf.ok ? `${nf.j.itensRegistrados} itens; conta de ${R(contaNf[0]?.valor)}` : nf.j.error, nf.ok && Number(contaNf[0]?.valor) === total)
  const nfItens = nf.ok ? await ler('compras_nf_itens', { nf_id: nf.j.nfId }) : [], f3 = new FormData(); f3.set('payload', JSON.stringify({ itens: nfItens.map(i => ({ nfItemId: i.id, quantidadeRecebida: Number(i.quantidade), quantidadeAvariada: 0 })) }))
  const rc = nf.ok ? await chamar('compras/recebimentos/[nfId]', 'POST', f3, { nfId: nf.j.nfId }) : null, saldo = await ler('estoque_saldos', { empresa_id: E })
  passo('Conferir o que chegou', 'Compras › Recebimento: perfil, acessório e vidro completos.', '3 itens conferidos e no estoque', rc?.ok ? rc.j.mensagem : rc?.j.error || 'sem nota', !!rc?.ok && rc.j.estoqueMovimentados === 3 && saldo.length === 3)
  const ri = rc?.ok ? await ler('compras_recebimento_itens', { recebimento_id: rc.j.recebimentoId }) : [], ci = await ler('compras_carrinho_itens', { empresa_id: E }); let erroD = ''
  passo('Nota já sabe para qual obra vai', 'Entrada de nota: escolher a obra item por item.', 'destino escolhido na própria entrada', (await ler('compras_recebimento_destinos', { empresa_id: E })).length ? 'destino gravado' : 'a entrada não pergunta o destino: é outra tela, depois da conferência', !!(await ler('compras_recebimento_destinos', { empresa_id: E })).length)
  for (const r of ri) { const s = itensSol.find(x => x.produto_id === r.produto_id), l = ci.find(x => x.item_id === s?.id); const x = await chamar('compras/recebimento-integrado', 'POST', { recebimentoItemId: r.id, carrinhoItemId: l?.id, quantidadeObra: Number(r.quantidade_recebida), quantidadeEstoque: 0 }); if (!x.ok) erroD = x.j.error }
  passo('Dar destino à obra', 'Compras › Recebimento integrado: ligar cada item ao pedido da obra.', 'pedido recebido por completo', erroD || `pedido ${(await ler('compras_carrinhos', { id: carrinho }))[0]?.status}`, !erroD && (await ler('compras_carrinhos', { id: carrinho }))[0]?.status === 'recebido', true)
  const saldo2 = await ler('estoque_saldos', { empresa_id: E }), parado = saldo2.filter(s => Number(s.quantidade) - Number(s.quantidade_reservada || 0) > 0).length
  passo('Material da obra não fica livre no estoque', 'Estoque: saldo disponível depois do destino.', 'reservado ou baixado para a obra', parado ? `${parado} material(is) da obra continuam livres no estoque, podendo ser usados em outra` : 'reservado para a obra', !parado)
  const liberado = async () => (await cartoes()).filter(c => ['compras-perfis', 'compras-acessorios', 'compras-vidros'].includes(c.setor || '')).every(c => /^liberado$/i.test(c.coluna || ''))
  passo('Quadro de Perfis, Acessórios e Vidros anda sozinho', 'Quadros de compra depois da chegada.', 'cartões em Liberado', (await liberado()) ? 'liberados' : 'continuam em Pendente: alguém precisa arrastar um por um', await liberado())
  const errosM: string[] = []; for (const s of ['compras-perfis', 'compras-acessorios', 'compras-outros', 'compras-vidros']) { const x = await mover(s, /^liberado$/i); if (x) errosM.push(x) }
  passo('Liberar os quatro quadros', 'Arrastar Perfis, Acessórios, Outros materiais e Vidros para Liberado.', 'os quatro liberados', errosM.join('; ') || 'liberados', !errosM.length, true)

  etapa = 'Custo da obra'
  const cmv = await chamar('vendas/cmv', 'GET', undefined, {}, `?vendaId=${venda.id}`), rcmv = await chamar('vendas/cmv/recebimentos', 'GET', undefined, {}, `?vendaId=${venda.id}`)
  const comprado = (cmv.j.lancamentos || []).reduce((s: number, l: any) => s + Number(l.valor), 0)
  passo('Compra entra no custo da obra', 'Venda › CMV: custo comprado.', `comprado ${R(total)}`, cmv.ok ? `comprado ${R(comprado)}${comprado ? '' : '. O que foi comprado e recebido não passa para o custo: é digitado de novo'}` : cmv.j.error, cmv.ok && comprado === total)
  passo('Chegada entra no custo da obra', 'Venda › CMV: recebidos.', '3 materiais recebidos', rcmv.ok ? `${(rcmv.j.recebimentos || []).length} material(is)` : rcmv.j.error, rcmv.ok && (rcmv.j.recebimentos || []).length === 3)
  let erroCmv = ''
  if (!comprado) for (const [cat, descricao, , q, p] of MATERIAIS) { const f = new FormData(); for (const [k, x] of Object.entries({ vendaId: venda.id, categoria: cat === 'perfil' ? 'perfil' : cat === 'vidro' ? 'vidro' : 'acessorio', origem: 'compra', descricao, valor: String(q * p), quantidade: String(q), unidade: 'UN', data: hoje, fornecedor: forn.nome, documento: 'NF 1' })) f.set(k, x); const r = await chamar('vendas/cmv', 'POST', f); if (!r.ok) erroCmv = r.j.error }
  if (!comprado) { const d = await chamar('vendas/cmv', 'GET', undefined, {}, `?vendaId=${venda.id}`), t = (d.j.lancamentos || []).reduce((s: number, l: any) => s + Number(l.valor), 0); passo('Digitar o custo na obra', 'Venda › CMV: lançar perfil, acessório e vidro.', `comprado ${R(total)}`, erroCmv || `comprado ${R(t)}`, !erroCmv && t === total, true) }

  etapa = 'Produção'
  const op1 = (await ler('ordens_producao', { venda_obra_id: venda.id }))[0]
  passo('Produção é liberada', 'Produção: ordem da peça depois da medição aprovada e dos materiais liberados.', 'ordem liberada', op1 ? `ordem ${op1.status}${op1.bloqueada ? ', bloqueada' : ''}` : 'sem ordem', op1?.status === 'liberada' && !op1.bloqueada)
  let erroP = ''; for (const destino of ['liberada', 'em_producao', 'concluida']) { const r = await chamar('producao/kanban/movimentar', 'POST', { vendaId: venda.id, itemRef: 'peca-1', destino }); if (!r.ok) erroP = r.j.error }
  const op2 = (await ler('ordens_producao', { venda_obra_id: venda.id }))[0]
  passo('Produzir e concluir a peça', 'Produção › Kanban da venda: Em produção e Concluída.', 'ordem concluída', erroP || `no quadro a peça está concluída; na ordem de produção está "${op2?.status}"`, op2?.status === 'concluida')
  if (op2 && op2.status !== 'concluida') {
    // Caminho técnico: só existe com o acompanhamento inicial desligado pelo Master.
    await chamar('producao/kanban/movimentar', 'POST', { vendaId: venda.id, acao: 'configurar_modo_inicial', habilitado: false }); let erroT = ''
    for (const [destino, quantidade] of [['em_producao'], ['conferencia'], ['concluida', 1]] as any[]) { const r = await chamar('producao/kanban/movimentar', 'POST', { vendaId: venda.id, itemRef: 'peca-1', destino, quantidade }); if (!r.ok) erroT = r.j.error }
    const op3 = (await ler('ordens_producao', { venda_obra_id: venda.id }))[0]
    passo('Concluir a ordem pelo processo técnico', 'Master desliga o acompanhamento inicial; Produção: Em produção, Conferência e Concluída.', 'ordem concluída', erroT || `ordem ${op3.status}`, op3.status === 'concluida', true)
    if (op3.status !== 'concluida') {
      let erroO = ''; for (let n = 0, at = op3.status; n < 3 && at !== 'concluida'; n++) { const prox = at === 'liberada' ? 'em_producao' : at === 'em_producao' ? 'conferencia' : 'concluida', r = await chamar('producao/operacoes', 'POST', { acao: 'avancar_ordem', ordemId: op3.id, status: prox }); if (!r.ok) { erroO = r.j.error; break } at = prox }
      const op4 = (await ler('ordens_producao', { venda_obra_id: venda.id }))[0]
      passo('Concluir pela lista de ordens', 'Produção › Ordens: avançar a ordem até Concluída.', 'ordem concluída', erroO || `ordem ${op4.status}`, op4.status === 'concluida', true)
    }
  }

  etapa = 'Instalação'
  const ci1 = (await cartoes()).find(c => c.setor === 'instalacao')
  passo('Instalação é aberta', 'Instalação: cartão da obra depois da produção concluída e do vidro liberado.', 'cartão em A instalar', ci1 ? `cartão em ${ci1.coluna}` : 'nenhum cartão', !!ci1)
  const pr = await chamar('vendas/instalacao/preparar', 'POST', { vendaId: venda.id }), peca = pr.j.itens?.[0]; let erroI = pr.ok ? '' : pr.j.error
  const inst = async (c: any) => { const r = await chamar('vendas/instalacao/item', 'POST', { vendaId: venda.id, itemId: peca?.id, ...c }); if (!r.ok) erroI = r.j.error; return r }
  const f0 = await mover('instalacao', /^conclu[ií]d[ao]$/i)
  passo('Não deixa finalizar antes da hora', 'Instalação: mover para Concluída sem instalar.', 'recusar', f0 ? `recusou: ${f0}` : 'aceitou', !!f0)
  for (const chave of ['nivelamento', 'vedacao', 'acabamento', 'limpeza']) await inst({ acao: 'checklist', chave, marcado: true })
  await inst({ acao: 'status', status: 'instalado', confirmadoInstalado: true })
  const pi = (await ler('venda_instalacao_itens', { venda_obra_id: venda.id }))[0]
  passo('Instalar a peça e conferir', 'Venda › Instalação: checklist e confirmar instalada.', 'peça instalada e conferida', erroI || `peça ${pi?.status}`, !erroI && pi?.status === 'instalado')

  etapa = 'Finalização'
  const f4 = await mover('instalacao', /^conclu[ií]d[ao]$/i)
  passo('Não finaliza com saldo a receber', 'Instalação: mover para Concluída antes de o cliente pagar.', 'recusar por causa do financeiro', f4 ? `recusou: ${f4}` : 'aceitou', /financeiro/i.test(f4))
  const pg = rec[0] ? await chamar('financeiro/cliente-recebimento', 'POST', { clienteId: venda.cliente_id, dataRecebimento: hoje, forma: 'pix', alocacoes: [{ conta_receber_id: rec[0].id, valor }] }) : null
  passo('Cliente paga', 'Financeiro › Receber do cliente: valor total no Pix.', 'conta paga', pg?.ok ? `conta ${(await ler('financeiro_contas_receber', { id: rec[0].id }))[0].status}` : pg?.j.error || 'sem conta', !!pg?.ok && (await ler('financeiro_contas_receber', { id: rec[0].id }))[0].status === 'pago')
  const f5 = await mover('instalacao', /^conclu[ií]d[ao]$/i), obra = (await ler('obras', { id: venda.obra_id }))[0]
  passo('Finalizar a obra', 'Instalação: mover para Concluída.', 'obra concluída', f5 || `obra ${obra.status}`, !f5 && obra.status === 'concluida')
  return fim()

  function fim() { return { passos, vendedor: vend.nome, regrasDe: ESQUEMA_DE } }
}
