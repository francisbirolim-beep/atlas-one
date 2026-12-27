import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarTenantCentral } from '@/lib/atlasChatEntradaServer'
import { ehMaster } from '@/lib/perfilAcesso'

export const dynamic = 'force-dynamic'
const json = (c: any, status = 200) => NextResponse.json(c, { status, headers: { 'Cache-Control': 'no-store' } })
export async function GET(req: NextRequest) {
  const u = await autenticarTenantCentral(req); if (!u) return json({ error: 'Não autenticado.' }, 401)
  if (!ehMaster(u)) return json({ error: 'O relatório mostra todas as conversas e é só do Master.' }, 403)
  const dias = Number(req.nextUrl.searchParams.get('dias')); if (![7, 30, 90].includes(dias)) return json({ error: 'Período inválido.' }, 400)
  const { data: canal } = await supabaseAdmin.from('atendimento_whatsapp_canais').select('horario_timezone').eq('empresa_id', u.empresa_id).eq('principal', true).limit(1).maybeSingle()
  const tz = canal?.horario_timezone || 'America/Sao_Paulo', fim = new Date()
  // Começa à meia-noite do primeiro dia, no fuso da empresa.
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(fim), local = new Date(fim.toLocaleString('en-US', { timeZone: tz })).getTime() - new Date(fim.toLocaleString('en-US', { timeZone: 'UTC' })).getTime()
  const inicio = new Date(Date.parse(hoje + 'T00:00:00Z') - Math.round(local / 60000) * 60000 - (dias - 1) * 86400000)
  const { data, error } = await supabaseAdmin.rpc('atendimento_relatorio', { p_empresa: u.empresa_id, p_inicio: inicio.toISOString(), p_fim: fim.toISOString(), p_tz: tz })
  if (error) { console.error('relatorio atendimento', error); return json({ error: 'Não foi possível montar o relatório.' }, 500) }
  const av = await supabaseAdmin.from('atendimento_avaliacoes').select('nota').eq('empresa_id', u.empresa_id).gte('pedida_em', inicio.toISOString()).limit(5000)
  const notas = (av.data || []).flatMap(x => x.nota ? [Number(x.nota)] : [])
  return json({ dias, relatorio: { ...data, avaliacao: { pedidas: av.data?.length || 0, notas: notas.length, media: notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null } } })
}
