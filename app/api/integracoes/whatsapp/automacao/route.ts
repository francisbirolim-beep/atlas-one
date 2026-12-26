import { NextRequest, NextResponse } from 'next/server'
import { acordarAdiadas } from '@/lib/atendimentoCentralServer'
import { antesDaFila, depoisDaFila, prepararAutomatico } from '@/lib/atendimentoAutomaticoServer'
import { executarAutomacaoWhatsApp } from '@/lib/whatsappAutomacaoServer'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
// Cron da Vercel a cada minuto: repasse por demora, fora do horário e devolução na abertura.
// Só faz algo nas empresas que ligaram as regras em Configuração do WhatsApp.
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET || ''
  if (!segredo || req.headers.get('authorization') !== `Bearer ${segredo}`) return NextResponse.json({ erro: 'Não autorizado' }, { status: 401 })
  // As adiadas voltam mesmo que as regras automáticas falhem, e o contrário também.
  const adiadas = await acordarAdiadas().catch(e => { console.error('conversas adiadas', e); return -1 })
  // Nota, regras e rodízio antes do repasse. Falha aqui não para as regras de sempre.
  const partes = await prepararAutomatico(new Date()).catch(e => { console.error('atendimento automatico', e); return [] })
  await antesDaFila(partes)
  try { const resultados = await executarAutomacaoWhatsApp(); await depoisDaFila(partes); return NextResponse.json({ ok: true, resultados, adiadas, automatico: partes.map(p => ({ empresa: p.E, ...p.r })) }, { headers: { 'Cache-Control': 'no-store' } }) }
  catch (e) { console.error('automacao whatsapp', e); return NextResponse.json({ erro: 'Falha na automação' }, { status: 500 }) }
}
