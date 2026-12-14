import { NextRequest, NextResponse } from 'next/server'
import { executarDiagnosticoDiario } from '@/lib/tributario/diagnostico'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
// Cron diário da Vercel: só aceita o segredo do cron. Só roda para empresas que já salvaram Premissas.
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET || ''
  if (!segredo || req.headers.get('authorization') !== `Bearer ${segredo}`) return NextResponse.json({ erro: 'Não autorizado' }, { status: 401 })
  try { return NextResponse.json(await executarDiagnosticoDiario(), { headers: { 'Cache-Control': 'no-store' } }) }
  catch { return NextResponse.json({ erro: 'Falha no diagnóstico tributário' }, { status: 500 }) }
}
