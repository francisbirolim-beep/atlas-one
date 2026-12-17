import { NextRequest, NextResponse } from 'next/server'
import { executarAutomacaoWhatsApp } from '@/lib/whatsappAutomacaoServer'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
// Cron da Vercel a cada minuto: repasse por demora, fora do horário e devolução na abertura.
// Só faz algo nas empresas que ligaram as regras em Configuração do WhatsApp.
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET || ''
  if (!segredo || req.headers.get('authorization') !== `Bearer ${segredo}`) return NextResponse.json({ erro: 'Não autorizado' }, { status: 401 })
  try { return NextResponse.json({ ok: true, resultados: await executarAutomacaoWhatsApp() }, { headers: { 'Cache-Control': 'no-store' } }) }
  catch (e) { console.error('automacao whatsapp', e); return NextResponse.json({ erro: 'Falha na automação' }, { status: 500 }) }
}
