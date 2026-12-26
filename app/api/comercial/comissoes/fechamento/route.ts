import { NextRequest, NextResponse } from 'next/server'
import { avisarComissoes, fecharComissoesDoMes } from '@/lib/comissaoFechamento'
import { somarMes } from '@/lib/comissaoPagamento'
import { hojeBrasil } from '@/lib/rhJornada'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Rotina diária da Vercel: deixa pronta para aprovar a comissão do mês que já fechou. Repetir não duplica.
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET || ''
  if (!segredo || req.headers.get('authorization') !== `Bearer ${segredo}`) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const mes = somarMes(hojeBrasil().slice(0, 7), -1), limite = mes + '-31'
  const p = await supabaseAdmin.from('comercial_politicas_comissao').select('empresa_id').eq('estado', 'aprovada').lte('inicio', limite).limit(5000)
  if (p.error) return NextResponse.json({ error: 'Regras indisponíveis' }, { status: 503 })
  let criadas = 0, falhas = 0
  for (const empresa of new Set((p.data || []).map(x => x.empresa_id as string))) {
    try {
      const r = await fecharComissoesDoMes(empresa, mes)
      criadas += r.criadas.length; falhas += r.falhas
      await avisarComissoes(empresa, mes, r.criadas).catch(e => console.error('Comissão: aviso não enviado', e))
    } catch (e) { console.error('Fechamento de comissão', empresa, e); falhas++ }
  }
  return NextResponse.json({ ok: falhas === 0, mes, criadas, falhas }, { status: falhas ? 500 : 200 })
}
