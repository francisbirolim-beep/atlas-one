import { NextRequest, NextResponse } from 'next/server'
import { chaveLembretes, lembretesAgora, lerConfigLembretes, textoLembrete, type ConfigLembretes, type Lembrete } from '@/lib/pontoLembretes'
import { chaveAviso, enviarAviso, type Aparelho } from '@/lib/pontoAvisosServer'
import { fecharMesDeTodos } from '@/lib/rhFechamentoServer'
import { mesAnterior } from '@/lib/rhFechamento'
import { somarDias } from '@/lib/rhAfastamento'
import { hojeBrasil, jornadaNaData, type Jornada } from '@/lib/rhJornada'
import { minutoLocal } from '@/lib/rhPonto'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60
const partes = <T,>(l: T[], n: number) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n))

// Rotina da Vercel a cada minuto. Só olha quem ligou o lembrete no celular, participa do ponto, trabalha hoje e não está em dia parado.
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET || ''
  if (!segredo || req.headers.get('authorization') !== `Bearer ${segredo}`) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const hoje = hojeBrasil(), agora = minutoLocal(new Date().toISOString()), semana = new Date(hoje + 'T12:00:00Z').getUTCDay()
  // Dia 1º, de madrugada: fecha o mês anterior de quem não tem nada a resolver. Repetir não duplica.
  if (hoje.endsWith('-01') && agora >= 60 && agora < 63) { try { await fecharMesDeTodos(mesAnterior(hoje)) } catch (e) { console.error('Ponto fechamento automático', e) } }
  try {
    if (agora === 180) await supabaseAdmin.from('rh_ponto_lembretes').delete().lt('data', somarDias(hoje, -60))
    const aparelhos: Aparelho[] = []
    for (let i = 0; ; i += 1000) {
      const r = await supabaseAdmin.from('rh_ponto_aparelhos').select('id,empresa_id,usuario_id,endpoint,p256dh,auth').eq('ativo', true).order('id').range(i, i + 999)
      if (r.error) throw r.error
      aparelhos.push(...((r.data || []) as Aparelho[]))
      if ((r.data || []).length < 1000) break
    }
    if (!aparelhos.length) return NextResponse.json({ ok: true, enviados: 0 })
    const configs = new Map<string, ConfigLembretes>()
    for (const p of partes([...new Set(aparelhos.map(a => a.empresa_id))], 100)) {
      const r = await supabaseAdmin.from('configuracoes_gerais').select('empresa_id,valor').in('chave', p.map(chaveLembretes))
      if (r.error) throw r.error
      for (const id of p) configs.set(id, lerConfigLembretes(r.data?.find(x => x.empresa_id === id)?.valor))
    }
    const ligados = aparelhos.filter(a => configs.get(a.empresa_id)!.ativo), chave = await chaveAviso(); let enviados = 0
    for (const us of partes([...new Set(ligados.map(a => a.usuario_id))], 50)) {
      const pr = await supabaseAdmin.from('rh_ponto_participantes').select('empresa_id,rh_pessoa_id,usuario_id').eq('ativo', true).in('usuario_id', us)
      if (pr.error) throw pr.error
      const gente = pr.data || [], ids = gente.map(g => g.rh_pessoa_id); if (!ids.length) continue
      const [j, f, m] = await Promise.all([
        supabaseAdmin.from('rh_jornadas').select('rh_pessoa_id,vigente_desde,dias').is('cancelada_em', null).lte('vigente_desde', hoje).in('rh_pessoa_id', ids).order('vigente_desde', { ascending: false }).limit(1000),
        supabaseAdmin.from('rh_afastamentos').select('rh_pessoa_id').is('cancelado_em', null).lte('inicio', hoje).gte('fim', hoje).in('rh_pessoa_id', ids).limit(1000),
        supabaseAdmin.from('rh_ponto_marcacoes').select('rh_pessoa_id,marcado_em').eq('data_local', hoje).in('rh_pessoa_id', ids).order('nsr').limit(1000),
      ])
      if (j.error || f.error || m.error) throw j.error || f.error || m.error
      const fila: { g: (typeof gente)[number]; l: Lembrete }[] = []
      for (const g of gente) {
        if (f.data!.some(x => x.rh_pessoa_id === g.rh_pessoa_id)) continue
        const jornada = jornadaNaData((j.data as unknown as Jornada[]).filter(x => x.rh_pessoa_id === g.rh_pessoa_id), hoje); if (!jornada) continue
        const batidas = m.data!.filter(x => x.rh_pessoa_id === g.rh_pessoa_id).map(x => minutoLocal(x.marcado_em))
        for (const l of lembretesAgora(agora, jornada.dias[semana], batidas, configs.get(g.empresa_id) || lerConfigLembretes(null))) fila.push({ g, l })
      }
      if (!fila.length) continue
      // Reserva antes de enviar: se duas execuções se cruzarem, só uma recebe a linha de volta.
      const r = await supabaseAdmin.from('rh_ponto_lembretes').upsert(fila.map(({ g, l }) => ({ empresa_id: g.empresa_id, rh_pessoa_id: g.rh_pessoa_id, data: hoje, indice: l.indice, etapa: l.etapa })), { onConflict: 'rh_pessoa_id,data,indice,etapa', ignoreDuplicates: true }).select('rh_pessoa_id,indice,etapa')
      if (r.error) throw r.error
      const novos = fila.filter(({ g, l }) => r.data!.some(x => x.rh_pessoa_id === g.rh_pessoa_id && x.indice === l.indice && x.etapa === l.etapa))
      const n = await Promise.all(novos.map(({ g, l }) => enviarAviso(ligados.filter(a => a.usuario_id === g.usuario_id && a.empresa_id === g.empresa_id), textoLembrete(l), chave, `ponto-${hoje}-${l.indice}`)))
      enviados += n.reduce((x, y) => x + y, 0)
    }
    return NextResponse.json({ ok: true, enviados }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) { console.error('Ponto lembretes', e); return NextResponse.json({ error: 'Falha nos lembretes' }, { status: 500 }) }
}
