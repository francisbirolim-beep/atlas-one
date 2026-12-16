import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { revisaoDiaria } from '@/lib/cloneWvetroServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Cron diário da Vercel (depois da atualização diária do W.Vetro): só aceita o segredo do cron.
// Reaprende as tipologias em rascunho, testa nos orçamentos já importados e grava o histórico.
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET || ''
  if (!segredo || req.headers.get('authorization') !== `Bearer ${segredo}`) return NextResponse.json({ erro: 'Não autorizado' }, { status: 401 })
  try {
    const { data: empresas, error } = await supabaseAdmin.from('pacotes_tecnicos').select('empresa_id').not('empresa_id', 'is', null).limit(1000)
    if (error) throw error
    const ids = [...new Set((empresas || []).map((e: any) => e.empresa_id as string))]
    const resultados = []
    const inicio = Date.now()
    for (const id of ids) {
      const restante = 270_000 - (Date.now() - inicio)
      if (restante < 20_000) break
      resultados.push(await revisaoDiaria(id, 'diaria', restante - 15_000))
    }
    return NextResponse.json({ ok: true, resultados }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ erro: 'Falha na revisão diária do clone W.Vetro' }, { status: 500 })
  }
}
