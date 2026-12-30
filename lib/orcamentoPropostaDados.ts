import { supabase } from './supabase'
import { lerDadosEmpresa } from './configGeral'
import { usuarioAtual } from './auth'
import { calcularDesconto, lerPadrao, telefoneBR, type PadraoProposta, type Proposta } from './orcamentoProposta'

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

const VENDIDO = ['vendido', 'convertido']
export async function salvarProposta(orcamentoId: string, patch: Partial<Proposta>, itens?: Record<string, { descricao_proposta?: string | null; observacao_cliente?: string | null }>) {
  const [{ data: o }, { data: politicas }] = await Promise.all([
    supabase.from('orcamentos').select('status,itens,proposta,valor_estimado,updated_at').eq('id', orcamentoId).maybeSingle(),
    supabase.from('orcamento_item_precificacao').select('item_ref,preco_venda').eq('orcamento_id', orcamentoId),
  ])
  if (!o) return { ok: false as const, error: 'Orçamento não encontrado.' }
  if (VENDIDO.includes(String(o.status))) return { ok: false as const, error: 'Este orçamento já foi vendido. Para mudar, crie uma nova versão.' }
  const antes: Proposta = o.proposta || {}, nova: Proposta = { ...antes, ...patch }
  const bruto = Number(o.valor_estimado || 0) + Number(antes.desconto_aplicado || 0)
  const d = calcularDesconto(nova, bruto, new Map((politicas || []).map((p: any) => [String(p.item_ref), Number(p.preco_venda || 0)])))
  nova.desconto_aplicado = d.total
  const lista = Array.isArray(o.itens) ? o.itens : []
  let g = supabase.from('orcamentos').update({
    proposta: nova, ...(o.valor_estimado !== null && d.total !== Number(antes.desconto_aplicado || 0) ? { valor_estimado: d.liquido } : {}),
    ...(itens ? { itens: lista.map((i: any, x: number) => ({ ...i, ...(itens[String(i?.id || `item-${x + 1}`)] || {}) })) } : {}),
  }).eq('id', orcamentoId)
  g = o.updated_at ? g.eq('updated_at', o.updated_at) : g
  const { data, error } = await g.select('id').maybeSingle()
  if (error || !data) return { ok: false as const, error: error ? 'Não foi possível salvar. Tente de novo.' : 'O orçamento mudou em outra tela. Recarregue a página e tente de novo.' }
  return { ok: true as const }
}
