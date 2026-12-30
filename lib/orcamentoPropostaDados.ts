import { supabase } from './supabase'
import { gerarBasePrecificacao } from './orcamentoPrecificacao'
import { lerDadosEmpresa } from './configGeral'
import { tokenAtual, usuarioAtual } from './auth'
import { calcularDesconto, itensNaoVendidos, lerPadrao, numeroDaVersao, motivoDaTrava, orcamentoTravado, telefoneBR, type PadraoProposta, type Proposta } from './orcamentoProposta'

const CHAVE_PADRAO = 'proposta_padrao'
export type ContextoProposta = { padrao: PadraoProposta; empresa: Awaited<ReturnType<typeof lerDadosEmpresa>>; vendedor: { nome: string; telefone: string; semNumero: boolean }; master: boolean }

export async function carregarContextoProposta(orcamento: any): Promise<ContextoProposta> {
  const vendedorId = orcamento?.vendedor_id || orcamento?.criado_por_id || null
  const [empresa, cfg, vend, usuario] = await Promise.all([
    lerDadosEmpresa(), supabase.from('configuracoes_gerais').select('valor').eq('chave', CHAVE_PADRAO).maybeSingle(),
    vendedorId ? supabase.from('usuarios').select('nome,whatsapp').eq('id', vendedorId).maybeSingle() : Promise.resolve({ data: null } as any), usuarioAtual(),
  ])
  const proprio = telefoneBR(vend.data?.whatsapp)
  // Vendedor sem número próprio atende pelo número da empresa.
  return { padrao: lerPadrao(cfg.data?.valor), empresa, vendedor: { nome: vend.data?.nome || '', telefone: proprio || telefoneBR(empresa?.tel), semNumero: !proprio }, master: usuario?.role === 'master' }
}

export async function salvarPadraoProposta(patch: Partial<PadraoProposta>) {
  const { data } = await supabase.from('configuracoes_gerais').select('valor').eq('chave', CHAVE_PADRAO).maybeSingle()
  const { error } = await supabase.from('configuracoes_gerais').upsert({ chave: CHAVE_PADRAO, valor: JSON.stringify({ ...lerPadrao(data?.valor), ...patch }), updated_at: new Date().toISOString() })
  return !error
}

export async function salvarProposta(orcamentoId: string, patch: Partial<Proposta>, itens?: Record<string, { descricao_proposta?: string | null; observacao_cliente?: string | null }>) {
  const [{ data: o }, { data: politicas }] = await Promise.all([
    supabase.from('orcamentos').select('status,itens,proposta,valor_estimado,updated_at').eq('id', orcamentoId).maybeSingle(),
    supabase.from('orcamento_item_precificacao').select('item_ref,preco_venda').eq('orcamento_id', orcamentoId),
  ])
  if (!o) return { ok: false as const, error: 'Orçamento não encontrado.' }
  if (orcamentoTravado(o)) return { ok: false as const, error: motivoDaTrava(o) }
  const antes: Proposta = o.proposta || {}, nova: Proposta = { ...antes, ...patch }
  const bruto = Number(o.valor_estimado || 0) + Number(antes.desconto_aplicado || 0)
  const d = calcularDesconto(nova, bruto, new Map((politicas || []).map((p: any) => [String(p.item_ref), Number(p.preco_venda || 0)])))
  nova.desconto_aplicado = d.total
  const lista = Array.isArray(o.itens) ? o.itens : []
  let g = supabase.from('orcamentos').update({
    proposta: nova, ...(patch.forma_pagamento !== undefined ? { forma_pagamento: patch.forma_pagamento } : {}), ...(o.valor_estimado !== null && d.total !== Number(antes.desconto_aplicado || 0) ? { valor_estimado: d.liquido } : {}),
    ...(itens ? { itens: lista.map((i: any, x: number) => ({ ...i, ...(itens[String(i?.id || `item-${x + 1}`)] || {}) })) } : {}),
  }).eq('id', orcamentoId)
  g = o.updated_at ? g.eq('updated_at', o.updated_at) : g
  const { data, error } = await g.select('id').maybeSingle()
  if (error || !data) return { ok: false as const, error: error ? 'Não foi possível salvar. Tente de novo.' : 'O orçamento mudou em outra tela. Recarregue a página e tente de novo.' }
  return { ok: true as const }
}

/** Depois que o cliente recebe a proposta, ela não muda mais: qualquer alteração vira 737/1, 737/2. */
export async function travarProposta(orcamentoId: string) {
  const { data: o } = await supabase.from('orcamentos').select('status,proposta,revisao_criada_em,created_at').eq('id', orcamentoId).maybeSingle()
  if (!o || orcamentoTravado(o)) return !!o
  const agora = new Date().toISOString(), { data } = await supabase.from('orcamentos').update({ proposta: { emitida_em: agora, ...(o.proposta || {}), travada_em: agora } }).eq('id', orcamentoId).select('id')
  return !!data?.length
}
export async function novaVersao(orcamentoId: string, motivo: string) {
  const { data, error } = await supabase.rpc('criar_versao_orcamento_v1', { p_orcamento_id: orcamentoId, p_motivo: motivo.trim() || 'Alteração pedida' })
  if (error || !data) return { ok: false as const, error: 'Não foi possível criar a nova versão.' }
  // A versão nova já abre com os preços de hoje.
  const r = await gerarBasePrecificacao(String(data))
  return { ok: true as const, id: String(data), aviso: r.ok ? '' : r.error }
}
const DIAS_LEMBRETE = 7
async function lembrarDoRestante(orcamento: any, vendidos: { ref: string; quantidade: number }[]) {
  const responsavel = orcamento.vendedor_id || orcamento.criado_por_id, resto = itensNaoVendidos(orcamento, vendidos); if (!responsavel || !resto.length) return
  const quando = new Date(); quando.setDate(quando.getDate() + DIAS_LEMBRETE); quando.setHours(9, 0, 0, 0)
  await fetch('/api/tarefas/equipe', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await tokenAtual() || ''}` }, body: JSON.stringify({ titulo: `Retomar com ${orcamento.cliente_nome || 'o cliente'} o que ficou do orçamento ${numeroDaVersao(orcamento)}`.slice(0, 300), descricao: `Não entraram na venda: ${resto.join('; ')}.`.slice(0, 2000), responsaveisIds: [responsavel], modo: 'individual', dataHora: quando.toISOString() }) })
}
/** Venda de uma parte: mesmos preços da proposta. Desconto em reais entra na proporção do que foi vendido. */
export async function versaoDaVendaParcial(orcamento: any, itens: { ref: string; quantidade: number }[], semServicos: string[], desconto: number) {
  const { data, error } = await supabase.rpc('criar_versao_orcamento_v1', { p_orcamento_id: orcamento.id, p_motivo: 'Venda parcial', p_itens: itens, p_sem_servicos: semServicos })
  if (error || !data) return { ok: false as const, error: error?.message || 'Não foi possível separar os itens vendidos.' }
  const id = String(data), r = await salvarProposta(id, { desconto: desconto > 0 ? { tipo: 'valor', valor: desconto } : null, descontos_itens: {} })
  if (!r.ok) return { ok: false as const, error: r.error }
  await travarProposta(id)
  // O que não foi vendido vira tarefa do vendedor. Se o aviso falhar, a venda segue do mesmo jeito.
  await lembrarDoRestante(orcamento, itens).catch(() => {})
  return { ok: true as const, id }
}
