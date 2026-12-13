import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { visitasDuplicadas } from '@/lib/metasVisitas'

export const dynamic = 'force-dynamic'
const r = (b: unknown, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'private, no-store' } })
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const dia = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)
const diaSP = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10)

// Visitas (prospecções) do período: contam automaticamente com foto + localização/endereço, sem duplicidade.
// O Master pode rejeitar (com motivo) ou restaurar uma visita; tudo fica no histórico.
export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  const de = req.nextUrl.searchParams.get('inicio'), ate = req.nextUrl.searchParams.get('fim')
  if (!dia(de) || !dia(ate)) return r({ erro: 'Período inválido' }, 400)
  const p = await db.from('prospeccoes').select('id,nome_cliente,nome_obra,endereco,latitude,longitude,created_at,responsavel_id,responsavel_nome').eq('empresa_id', u.empresa_id).gte('created_at', de + 'T00:00:00-03:00').lte('created_at', ate + 'T23:59:59.999-03:00').order('created_at', { ascending: false }).limit(400)
  if (p.error) return r({ erro: 'Visitas indisponíveis' }, 503)
  const rows = p.data || [], ids = rows.map(x => x.id as string)
  const [f, rj] = await Promise.all([
    ids.length ? db.from('prospeccao_fotos').select('prospeccao_id').in('prospeccao_id', ids) : { data: [], error: null },
    ids.length ? db.from('metas_visitas_validacao').select('prospeccao_id,motivo').eq('empresa_id', u.empresa_id).eq('status', 'rejeitada').in('prospeccao_id', ids) : { data: [], error: null },
  ])
  if (f.error || rj.error) return r({ erro: 'Consulta indisponível' }, 503)
  const fotos = new Set((f.data || []).map(x => x.prospeccao_id as string)), rej = new Map((rj.data || []).map(x => [x.prospeccao_id as string, (x.motivo as string) || '']))
  const dup = visitasDuplicadas(rows.map(x => ({ id: x.id as string, vendedor: x.responsavel_id as string, dia: diaSP(x.created_at as string), criado: x.created_at as string, lat: x.latitude === null ? null : Number(x.latitude), lon: x.longitude === null ? null : Number(x.longitude), endereco: (x.endereco as string) || '' })))
  return r({ visitas: rows.map(x => {
    const id = x.id as string, local = x.latitude !== null || !!String(x.endereco || '').trim()
    const motivo = rej.has(id) ? 'rejeitada' : dup.has(id) ? 'duplicada' : !fotos.has(id) ? 'sem foto' : !local ? 'sem localização' : null
    return { id, cliente: x.nome_cliente || x.nome_obra, endereco: x.endereco, data: diaSP(x.created_at as string), vendedor: x.responsavel_nome, conta: motivo === null, motivoNaoConta: motivo, rejeitada: rej.has(id), motivoRejeicao: rej.get(id) || null }
  }) })
}

export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  let b: { prospeccaoId?: unknown; acao?: unknown; motivo?: unknown }
  try { b = await req.json() } catch { return r({ erro: 'JSON inválido' }, 400) }
  const motivo = typeof b.motivo === 'string' ? b.motivo.trim().slice(0, 200) : ''
  if (!uuid(b.prospeccaoId) || (b.acao !== 'rejeitar' && b.acao !== 'restaurar') || (b.acao === 'rejeitar' && !motivo)) return r({ erro: 'Informe o motivo da rejeição.' }, 400)
  try {
    const x = await db.from('prospeccoes').select('id').eq('empresa_id', u.empresa_id).eq('id', b.prospeccaoId).maybeSingle()
    if (x.error || !x.data) return r({ erro: 'Visita não encontrada' }, 404)
    const w = b.acao === 'rejeitar'
      ? await db.from('metas_visitas_validacao').upsert({ prospeccao_id: b.prospeccaoId, empresa_id: u.empresa_id, status: 'rejeitada', motivo, alterado_por: u.id, alterado_em: new Date().toISOString() })
      : await db.from('metas_visitas_validacao').delete().eq('empresa_id', u.empresa_id).eq('prospeccao_id', b.prospeccaoId)
    if (w.error) throw Error()
    await db.from('metas_visitas_validacao_hist').insert({ prospeccao_id: b.prospeccaoId, empresa_id: u.empresa_id, acao: b.acao, motivo: motivo || null, alterado_por: u.id })
    return r({ ok: true })
  } catch { return r({ erro: 'Não foi possível salvar' }, 500) }
}
