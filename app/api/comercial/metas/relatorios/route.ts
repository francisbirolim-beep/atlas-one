import { NextRequest, NextResponse } from 'next/server'
import { executarEntregaAutomaticaMetas } from '@/lib/metasPdfEnvio'

export const dynamic = 'force-dynamic'
// Cron da Vercel (seg/qua/sex). Só aceita o segredo do cron; gera a fila e entrega os PDFs (só para empresas com a programação ativada).
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET || ''
  if (!segredo || req.headers.get('authorization') !== `Bearer ${segredo}`) return NextResponse.json({ erro: 'Não autorizado' }, { status: 401 })
  try { return NextResponse.json(await executarEntregaAutomaticaMetas(), { headers: { 'Cache-Control': 'no-store' } }) }
  catch { return NextResponse.json({ erro: 'Falha ao gerar relatórios' }, { status: 500 }) }
}
