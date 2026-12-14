import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { diagnosticoEmpresa } from '@/lib/tributario/diagnostico'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const H = { 'Cache-Control': 'private, no-store' }
async function mestre(req: NextRequest) {
  const u = await autenticarCompras(req)
  if (!u) return { r: NextResponse.json({ error: 'Sessão inválida.' }, { status: 401, headers: H }) }
  if (u.role !== 'master') return { r: NextResponse.json({ error: 'Acesso reservado ao Master.' }, { status: 403, headers: H }) }
  return { u }
}
// GET: últimos diagnósticos. POST: roda agora para a empresa do Master.
export async function GET(req: NextRequest) {
  const m = await mestre(req); if (!m.u) return m.r
  const { data, error } = await supabaseAdmin.from('tributario_diagnosticos').select('data,resultado,alertas').eq('empresa_id', m.u.empresa_id).order('data', { ascending: false }).limit(14)
  if (error) return NextResponse.json({ error: 'Falha ao ler diagnósticos.' }, { status: 500, headers: H })
  return NextResponse.json({ ok: true, diagnosticos: data || [] }, { headers: H })
}
export async function POST(req: NextRequest) {
  const m = await mestre(req); if (!m.u) return m.r
  try {
    const { data } = await supabaseAdmin.from('tributario_premissas').select('dados').eq('empresa_id', m.u.empresa_id).maybeSingle()
    return NextResponse.json({ ok: true, ...(await diagnosticoEmpresa(m.u.empresa_id, (data?.dados || {}) as any)) }, { headers: H })
  } catch (e) { console.error('tributario/diagnostico', e); return NextResponse.json({ error: 'Falha ao gerar diagnóstico.' }, { status: 500, headers: H }) }
}
