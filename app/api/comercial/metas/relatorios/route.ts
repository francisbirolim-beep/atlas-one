import { NextRequest, NextResponse } from 'next/server'
import { executarAgendaMetas } from '@/lib/metasRelatoriosServer'

export const dynamic = 'force-dynamic'
// Cron da Vercel (seg/qua/sex). Só aceita o segredo do cron; gera mensagens no outbox, sem envio real.
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET || ''
  if (!segredo || req.headers.get('authorization') !== `Bearer ${segredo}`) return NextResponse.json({ erro: 'Não autorizado' }, { status: 401 })
  try { return NextResponse.json(await executarAgendaMetas(), { headers: { 'Cache-Control': 'no-store' } }) }
  catch { return NextResponse.json({ erro: 'Falha ao gerar relatórios' }, { status: 500 }) }
}
