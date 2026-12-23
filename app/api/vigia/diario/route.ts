import { NextRequest, NextResponse } from 'next/server'
import { rodarVigia } from '@/lib/vigia/servidor'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120
// Cron diário da Vercel: só aceita o segredo do cron.
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET || ''
  if (!segredo || req.headers.get('authorization') !== `Bearer ${segredo}`) return NextResponse.json({ erro: 'Não autorizado' }, { status: 401 })
  try { return NextResponse.json(await rodarVigia(), { headers: { 'Cache-Control': 'no-store' } }) }
  catch (e) { console.error('vigia diario', e); return NextResponse.json({ erro: 'Falha no vigia de leis' }, { status: 500 }) }
}
