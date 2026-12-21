import { temAcessoTotal } from './perfilAcesso'
import type { NivelPermissao } from './tipos'
import { moduloDaAcaoPermissao } from './permissoesBlocos'

export const CLIENTE_360_RECURSOS = [
  ['cadastro', 'Cadastro do cliente'], ['visao', 'Visão geral'],
  ['orcamentos', 'Orçamentos'], ['vendas', 'Vendas'], ['obras', 'Obras'],
  ['financeiro', 'Financeiro'], ['medicoes', 'Medição final'],
  ['assistencias', 'Assistências'], ['compras', 'Compras'], ['romaneios', 'Romaneios'],
  ['documentos', 'Documentos'], ['historico', 'Histórico'], ['observacoes', 'Observações'],
  ['pedido_orcamento', 'Pedir orçamento'], ['orcamento_sob_medida', 'Elaborar orçamento sob medida'],
  ['balcao', 'Orçamento / venda balcão'], ['abrir_assistencia', 'Abrir assistência'],
  ['pedido_compra', 'Solicitar compra'], ['receber', 'Registrar recebimento / haver'],
  ['assistente', 'Assistente do cliente (ver o botão) · começa oculto'],
  ['assistente_financeiro', 'Assistente: perguntas de financeiro (em aberto, pagamentos, recibo) · começa oculto'],
  ['assistente_obra', 'Assistente: orçamentos e andamento da obra (etapa, prazo, vidro) · começa oculto'],
  ['assistente_tecnico', 'Assistente: tipologias, perfis, acessórios, cortes e compra · começa oculto'],
  ['assistente_custos', 'Assistente: custos e CMV da obra · começa oculto'],
] as const
export type RecursoCliente360 = typeof CLIENTE_360_RECURSOS[number][0]
export type MatrizCliente360 = Partial<Record<RecursoCliente360, NivelPermissao>>
export type ContextoCliente360 = { role: string; setores: Record<string, NivelPermissao>; acoes: Record<string, NivelPermissao>; modulos?: Record<string, NivelPermissao>; cliente360?: MatrizCliente360 }
const pesos: Record<NivelPermissao, number> = { oculto:0, consulta:1, edicao:2 }
const bases: Partial<Record<RecursoCliente360, [string, string][]>> = {
  orcamentos: [['orcamentos','comercial.pedido_orcamento.consultar'],['fazer-orcamento-msanfyvj','comercial.orcamento.consultar']],
  vendas: [['orcamentos','comercial.pedido_orcamento.consultar'],['fazer-orcamento-msanfyvj','comercial.orcamento.consultar']],
  financeiro: [['financeiro','financeiro.geral.consultar'],['caixa-balcao','financeiro.contas_receber.consultar']],
  medicoes: [['medida-final-msdwtt9y','producao.medida_final.consultar']],
  assistencias: [['assistencia-painel','clientes.assistencia.consultar']],
  compras: [['compras','compras.geral.consultar'],['compras','compras.geral.ver_proprios']],
  romaneios: [['compras','compras.geral.consultar'],['compras','compras.geral.ver_proprios']],
  pedido_orcamento: [['orcamentos','comercial.pedido_orcamento.criar']],
  orcamento_sob_medida: [['fazer-orcamento-msanfyvj','comercial.orcamento.criar']],
  balcao: [['venda-balcao','comercial.balcao.orcamento']],
  abrir_assistencia: [['assistencia-abrir','clientes.assistencia.abrir']],
  pedido_compra: [['compras','compras.geral.solicitar']],
  receber: [['financeiro','financeiro.contas_receber.receber'],['caixa-balcao','financeiro.contas_receber.receber'],['recebimento-vendas','financeiro.recebimento_vendas.registrar']],
}
// Assistente do Cliente 360 (regra do Francis, 21/12/2026): só o Master vê por padrão.
// Os outros usuários só veem o que o Master liberar um a um na tela de Permissões.
export const RECURSOS_ASSISTENTE_360 = ['assistente', 'assistente_financeiro', 'assistente_obra', 'assistente_tecnico', 'assistente_custos'] as const
export function recursoDoAssistente360(r: string): boolean { return (RECURSOS_ASSISTENTE_360 as readonly string[]).includes(r) }
export function nivelValido360(v: unknown): v is NivelPermissao { return v==='oculto'||v==='consulta'||v==='edicao' }
export function normalizarMatrizCliente360(v: unknown): MatrizCliente360 | undefined {
  if (!v || typeof v!=='object' || Array.isArray(v)) return undefined
  return Object.fromEntries(CLIENTE_360_RECURSOS.flatMap(([id]) => {
    const nivel=(v as Record<string, unknown>)[id]
    return nivelValido360(nivel) ? [[id,nivel]] : []
  }))
}
export function nivelCliente360(ctx: ContextoCliente360, recurso: RecursoCliente360): NivelPermissao {
  if (recursoDoAssistente360(recurso)) {
    if (ctx.role === 'master') return 'edicao'
    const portalAssist = ctx.setores['portal-cliente']
    if (portalAssist === 'oculto' || ctx.modulos?.['portal-cliente'] === 'oculto') return 'oculto'
    return ctx.cliente360?.[recurso] || 'oculto'
  }
  if (temAcessoTotal(ctx.role)) return 'edicao'
  // O setor Portal do Cliente explicitamente oculto bloqueia TODO o
  // Cliente 360, inclusive financeiro, documentos, compras e subrotas.
  // Usuários legados sem registro neste setor mantêm sua regra anterior.
  const portal=ctx.setores['portal-cliente']
  if(portal==='oculto'||ctx.modulos?.['portal-cliente']==='oculto')return 'oculto'
  const entradas=bases[recurso]
  let base: NivelPermissao = entradas ? 'oculto' : 'edicao'
  for(const [setor,acao] of entradas || []){
    const setorNivel=ctx.setores[setor]||'oculto'
    const modulo=moduloDaAcaoPermissao(acao)
    const moduloNivel=modulo?.setorId===setor?ctx.modulos?.[modulo.id]:undefined
    const teto=moduloNivel&&pesos[moduloNivel]<pesos[setorNivel]?moduloNivel:setorNivel
    const acaoNivel=ctx.acoes[acao]||(acao==='compras.geral.ver_proprios'?'oculto':teto)
    const efetivo=pesos[acaoNivel]<pesos[teto]?acaoNivel:teto
    if(pesos[efetivo]>pesos[base])base=efetivo
  }
  const explicito=ctx.cliente360?.[recurso]
  if(explicito&&pesos[explicito]<pesos[base])base=explicito
  return portal&&pesos[portal]<pesos[base]?portal:base
}
export function podeCliente360(ctx: ContextoCliente360, recurso: RecursoCliente360, editar=false) {
  return pesos[nivelCliente360(ctx,recurso)] >= (editar ? 2 : 1)
}
// "Liberar tudo" / "Somente leitura" não liberam o assistente: ele é liberado item a item pelo Master.
// "Bloquear tudo" bloqueia também o assistente. O que já estava liberado no assistente é mantido.
export function matrizCompletaCliente360(nivel: NivelPermissao, atual?: MatrizCliente360): MatrizCliente360 {
  return Object.fromEntries(CLIENTE_360_RECURSOS.flatMap(([id]) => {
    if (!recursoDoAssistente360(id) || nivel === 'oculto') return [[id, nivel]]
    const anterior = atual?.[id]
    return anterior ? [[id, anterior]] : []
  }))
}