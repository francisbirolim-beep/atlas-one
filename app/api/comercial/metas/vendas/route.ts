import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'

export const dynamic = 'force-dynamic'
const r = (b: unknown, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'private, no-store' } })
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

// Vendas confirmadas (últimos 120 dias) para o Master validar valor final e vendedor.
export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  const desde = new Date(Date.now() - 120 * 86400_000 - 3 * 3600_000).toISOString().slice(0, 10)
  const v = await db.from('vendas_obras_data_comercial').select('id,numero,cliente_id,orcamento_id,valor_venda,data_comercial').eq('empresa_id', u.empresa_id).is('excluida_em', null).not('confirmado_em', 'is', null).eq('status', 'ativa').gte('data_comercial', desde).order('data_comercial', { ascending: false }).limit(300)
  if (v.error) return r({ erro: 'Vendas indisponíveis' }, 503)
  const vendas = v.data || []
  const ids = vendas.map(x => x.id as string), cids = [...new Set(vendas.map(x => x.cliente_id as string).filter(Boolean))]
  const [va, cl, us] = await Promise.all([
    ids.length ? db.from('metas_vendas_validacao').select('venda_id,vendedor_id,valor_centavos,revisao,validado_em').eq('empresa_id', u.empresa_id).in('venda_id', ids) : { data: [], error: null },
    cids.length ? db.from('clientes').select('id,nome').eq('empresa_id', u.empresa_id).in('id', cids) : { data: [], error: null },
    db.from('usuarios').select('id,nome').eq('empresa_id', u.empresa_id).order('nome'),
  ])
  if (va.error || cl.error || us.error) return r({ erro: 'Consulta indisponível' }, 503)
  const vm = new Map((va.data || []).map(x => [x.venda_id as string, x])), cm = new Map((cl.data || []).map(x => [x.id as string, x.nome as string]))
  return r({
    usuarios: us.data,
    vendas: vendas.map(x => { const val = vm.get(x.id as string); return { id: x.id, numero: x.numero, cliente: cm.get(x.cliente_id as string) || null, data: x.data_comercial, valorConfirmado: Math.round(Number(x.valor_venda) * 100), validacao: val ? { vendedorId: val.vendedor_id, valorCentavos: Number(val.valor_centavos), revisao: val.revisao, em: val.validado_em } : null } }),
  })
}

// Master confirma o valor final (com descontos) e o vendedor responsável. Reedições ficam no histórico.
export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  let b: { vendaId?: unknown; vendedorId?: unknown; valor?: unknown }
  try { b = await req.json() } catch { return r({ erro: 'JSON inválido' }, 400) }
  const centavos = typeof b.valor === 'number' ? Math.round(b.valor * 100) : NaN
  if (!uuid(b.vendaId) || !uuid(b.vendedorId) || !Number.isSafeInteger(centavos) || centavos < 0) return r({ erro: 'Entrada inválida' }, 400)
  const x = await db.rpc('metas_vendas_validar', { p_empresa: u.empresa_id, p_venda: b.vendaId, p_vendedor: b.vendedorId, p_valor: centavos, p_usuario: u.id })
  if (x.error) return r({ erro: /inválid/i.test(x.error.message) ? x.error.message : 'Não foi possível validar' }, 400)
  return r({ ok: true, revisao: x.data })
}
