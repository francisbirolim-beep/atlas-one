import { NextRequest, NextResponse } from 'next/server'
import { avisarComissoes, fecharComissoesDoMes } from '@/lib/comissaoFechamento'
import { apurarParceiros, apurarPremios, retirarRecebimentosCancelados } from '@/lib/comissaoExtras'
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
  // Prêmio por linha e comissão de parceiro. Separado: falha aqui não impede a comissão do vendedor.
  const [pr, rt] = await Promise.all(['comercial_premios_linha', 'comercial_rt_regras'].map(t => supabaseAdmin.from(t).select('empresa_id').limit(5000)))
  if (pr.error || rt.error) { console.error('Prêmios e parceiros', pr.error || rt.error); falhas++ }
  for (const empresa of new Set([...pr.data || [], ...rt.data || []].map(x => x.empresa_id as string))) {
    try {
      await retirarRecebimentosCancelados(empresa)
      const novos = [...await apurarPremios(empresa, mes), ...(await apurarParceiros(empresa)).criadas]
      criadas += novos.length
      await avisarComissoes(empresa, hojeBrasil().slice(0, 7), novos, 'extras').catch(e => console.error('Prêmios e parceiros: aviso não enviado', e))
    } catch (e) { console.error('Prêmios e parceiros', empresa, e); falhas++ }
  }
  return NextResponse.json({ ok: falhas === 0, mes, criadas, falhas }, { status: falhas ? 500 : 200 })
}
