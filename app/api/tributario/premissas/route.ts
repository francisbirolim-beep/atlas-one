import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { PREMISSAS_PADRAO } from '@/lib/tributario/motor'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const H = { 'Cache-Control': 'private, no-store' }
const ATIV = ['industria', 'comercio', 'servico'], ANX = ['I', 'II', 'III', 'IV', 'V'], REG = ['simples', 'hibrido', 'presumido', 'real']
function limpar(b: any) {
  const o: any = { ...PREMISSAS_PADRAO }
  for (const k of Object.keys(PREMISSAS_PADRAO) as (keyof typeof PREMISSAS_PADRAO)[]) {
    if (b?.[k] === undefined) continue
    if (k === 'atividade') { if (ATIV.includes(b[k])) o[k] = b[k] } else if (k === 'anexo') { if (ANX.includes(b[k])) o[k] = b[k] } else if (k === 'regimeAtual') { if (REG.includes(b[k])) o[k] = b[k] }
    else { const x = Number(b[k]); if (Number.isFinite(x) && x >= 0 && x < 1e12) o[k] = x }
  }
  return o
}
async function mestre(req: NextRequest) {
  const u = await autenticarCompras(req)
  if (!u) return { r: NextResponse.json({ error: 'Sessão inválida.' }, { status: 401, headers: H }) }
  if (u.role !== 'master') return { r: NextResponse.json({ error: 'Acesso reservado ao Master.' }, { status: 403, headers: H }) }
  return { u }
}
export async function GET(req: NextRequest) {
  const m = await mestre(req); if (!m.u) return m.r
  const { data, error } = await supabaseAdmin.from('tributario_premissas').select('dados,atualizado_em').eq('empresa_id', m.u.empresa_id).maybeSingle()
  if (error) return NextResponse.json({ error: 'Falha ao ler premissas.' }, { status: 500, headers: H })
  return NextResponse.json({ ok: true, premissas: limpar(data?.dados), salvo: !!data, atualizado_em: data?.atualizado_em || null }, { headers: H })
}
export async function PUT(req: NextRequest) {
  const m = await mestre(req); if (!m.u) return m.r
  const b = await req.json().catch(() => ({}))
  const { error } = await supabaseAdmin.from('tributario_premissas').upsert({ empresa_id: m.u.empresa_id, dados: limpar(b), atualizado_em: new Date().toISOString(), atualizado_por: m.u.id })
  if (error) return NextResponse.json({ error: 'Falha ao salvar premissas.' }, { status: 500, headers: H })
  return NextResponse.json({ ok: true }, { headers: H })
}
