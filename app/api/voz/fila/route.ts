import { NextRequest, NextResponse } from 'next/server'
import { processarFilaVoz } from '@/lib/voz/fila'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 200
// Cron da Vercel a cada minuto: gera o próximo áudio da fila. Sem nada na fila, não chama a voz e não gasta.
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET || ''
  if (!segredo || req.headers.get('authorization') !== `Bearer ${segredo}`) return NextResponse.json({ erro: 'Não autorizado' }, { status: 401 })
  const token = String(process.env.AI_GATEWAY_API_KEY || req.headers.get('x-vercel-oidc-token') || process.env.VERCEL_OIDC_TOKEN || '').trim()
  if (!token) return NextResponse.json({ erro: 'Voz sem acesso configurado' }, { status: 503 })
  try { return NextResponse.json({ ok: true, ...await processarFilaVoz(token) }, { headers: { 'Cache-Control': 'no-store' } }) }
  catch (e) { console.error('fila de voz', e); return NextResponse.json({ erro: 'Falha na fila de voz' }, { status: 500 }) }
}
