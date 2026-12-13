import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'

export const dynamic = 'force-dynamic'
const r = (b: unknown, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'private, no-store' } })
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const dia = (v: string | null) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)

// Orçamentos enviados/vendidos do período, para o Master escolher ou transferir o vendedor (a meta acompanha).
export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  const de = req.nextUrl.searchParams.get('inicio'), ate = req.nextUrl.searchParams.get('fim')
  if (!dia(de) || !dia(ate)) return r({ erro: 'Período inválido' }, 400)
  const o = await db.from('orcamentos').select('id,cliente_nome,valor_estimado,status,created_at,vendedor_id,criado_por_nome').eq('empresa_id', u.empresa_id).in('status', ['enviado', 'vendido']).gt('valor_estimado', 0).or('eh_assistencia.is.null,eh_assistencia.eq.false').or('modo_entrada.is.null,modo_entrada.not.in.(assistencia,balcao)').gte('created_at', de + 'T00:00:00-03:00').lte('created_at', ate + 'T23:59:59.999-03:00').order('created_at', { ascending: false }).limit(300)
  const v = await db.from('metas_comerciais_vendedores').select('usuario_id').eq('empresa_id', u.empresa_id).eq('ativo', true)
  const us = await db.from('usuarios').select('id,nome').eq('empresa_id', u.empresa_id).order('nome')
  if (o.error || v.error || us.error) return r({ erro: 'Consulta indisponível' }, 503)
  const ativos = new Set((v.data || []).map(x => x.usuario_id as string))
  return r({
    vendedores: (us.data || []).filter(x => ativos.has(x.id as string)),
    orcamentos: (o.data || []).map(x => ({ id: x.id, cliente: x.cliente_nome, valor: Number(x.valor_estimado), status: x.status, data: String(x.created_at).slice(0, 10), vendedorId: x.vendedor_id, abertoPor: x.criado_por_nome })),
  })
}

export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  let b: { orcamentoId?: unknown; vendedorId?: unknown }
  try { b = await req.json() } catch { return r({ erro: 'JSON inválido' }, 400) }
  if (!uuid(b.orcamentoId) || (b.vendedorId !== null && !uuid(b.vendedorId))) return r({ erro: 'Entrada inválida' }, 400)
  try {
    if (b.vendedorId) { const x = await db.from('usuarios').select('id').eq('empresa_id', u.empresa_id).eq('id', b.vendedorId).maybeSingle(); if (x.error || !x.data) return r({ erro: 'Vendedor inválido' }, 400) }
    const atual = await db.from('orcamentos').select('id,vendedor_id').eq('empresa_id', u.empresa_id).eq('id', b.orcamentoId).maybeSingle()
    if (atual.error || !atual.data) return r({ erro: 'Orçamento não encontrado' }, 404)
    if ((atual.data.vendedor_id ?? null) === b.vendedorId) return r({ ok: true })
    const up = await db.from('orcamentos').update({ vendedor_id: b.vendedorId }).eq('empresa_id', u.empresa_id).eq('id', b.orcamentoId)
    if (up.error) throw Error()
    await db.from('metas_orcamentos_vendedor_hist').insert({ orcamento_id: b.orcamentoId, empresa_id: u.empresa_id, vendedor_anterior: atual.data.vendedor_id ?? null, vendedor_novo: b.vendedorId, alterado_por: u.id })
    return r({ ok: true })
  } catch { return r({ erro: 'Não foi possível salvar' }, 500) }
}
