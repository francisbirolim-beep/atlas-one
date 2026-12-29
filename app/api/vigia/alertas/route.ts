import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { rodarVigia } from '@/lib/vigia/servidor'
import { limpar } from '@/lib/vigia/fontes'
import { analisar } from '@/lib/vigia/perfil'
import { perfilEmpresa } from '@/lib/vigia/avisosServidor'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120
const json = (d: unknown, status = 200) => NextResponse.json(d, { status, headers: { 'Cache-Control': 'private, no-store' } })
async function master(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return { r: json({ error: 'Sessão inválida.' }, 401) }
  if (u.role !== 'master') return { r: json({ error: 'Acesso reservado ao Master.' }, 403) }
  return { u }
}
export async function GET(req: NextRequest) {
  const m = await master(req); if (!m.u) return m.r
  const [perfil, a, r] = await Promise.all([
    perfilEmpresa(m.u.empresa_id).catch(() => null),
    supabaseAdmin.from('vigia_alertas').select('id,fonte,titulo,url,resumo,publicado_em,areas,regimes,nivel,situacao,anotacao,atualizado_por_nome,atualizado_em,created_at').eq('empresa_id', m.u.empresa_id).order('publicado_em', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).limit(200),
    supabaseAdmin.from('vigia_rodadas').select('data,fontes,updated_at').order('data', { ascending: false }).limit(1).maybeSingle(),
  ])
  if (!perfil || a.error || r.error) return json({ error: 'Não foi possível carregar os alertas.' }, 500)
  return json({ ok: true, perfil, alertas: (a.data || []).map(x => { const y = { ...x, titulo: limpar(x.titulo), resumo: x.resumo ? limpar(x.resumo) : null }; return { ...y, analise: analisar(y, perfil) } }), rodada: r.data || null })
}
// POST: consulta as fontes agora. PATCH: andamento do alerta com o contador ou advogado.
export async function POST(req: NextRequest) {
  const m = await master(req); if (!m.u) return m.r
  try { return json({ ok: true, ...(await rodarVigia(m.u.empresa_id)) }) } catch (e) { console.error('vigia agora', e); return json({ error: 'Não foi possível consultar as fontes agora.' }, 500) }
}
export async function PATCH(req: NextRequest) {
  const m = await master(req); if (!m.u) return m.r
  const b = await req.json().catch(() => ({}))
  if (!/^[0-9a-f-]{36}$/i.test(String(b?.id || '')) || !['novo', 'levado', 'validado', 'descartado'].includes(b?.situacao)) return json({ error: 'Dados inválidos.' }, 400)
  const { data, error } = await supabaseAdmin.from('vigia_alertas').update({ situacao: b.situacao, ...(typeof b.anotacao === 'string' ? { anotacao: b.anotacao.trim().slice(0, 2000) || null } : {}), atualizado_por_id: m.u.id, atualizado_por_nome: m.u.nome, atualizado_em: new Date().toISOString() })
    .eq('id', b.id).eq('empresa_id', m.u.empresa_id).select('id').maybeSingle()
  if (error) return json({ error: 'Não foi possível salvar.' }, 500)
  return data ? json({ ok: true }) : json({ error: 'Alerta não encontrado.' }, 404)
}
