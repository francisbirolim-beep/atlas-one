import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenantCentral as autenticarTenant } from '@/lib/atlasChatEntradaServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { validarRecesso } from '@/lib/whatsappAutomacao'

export const dynamic = 'force-dynamic'
const erro = (error: string, status = 400) => NextResponse.json({ error }, { status })
const semCache = { headers: { 'Cache-Control': 'private, no-store' } }

async function dados(empresa: string) {
  const [c, d] = await Promise.all([
    supabaseAdmin.from('atendimento_whatsapp_canais').select('id,gateway_status,horario_semanal,horario_atendimento_ativo,horario_timezone,recesso_inicio,recesso_fim,recesso_mensagem').eq('empresa_id', empresa).eq('principal', true).eq('ativo', true).maybeSingle(),
    supabaseAdmin.from('atendimento_whatsapp_distribuicao').select('ativo,fora_horario_ativo,responsavel_fora_horario_id').eq('empresa_id', empresa).maybeSingle(),
  ])
  if (c.error || d.error) throw c.error || d.error
  const id = d.data?.ativo && d.data.fora_horario_ativo ? d.data.responsavel_fora_horario_id : null
  const u = id ? await supabaseAdmin.from('usuarios').select('nome').eq('empresa_id', empresa).eq('id', id).maybeSingle() : null
  return { canal: c.data, quemRecebe: u?.data?.nome || null }
}

export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req); if (u?.role !== 'master') return erro('Somente o Master pode configurar o recesso.', 403)
  try {
    const { canal: c, quemRecebe } = await dados(u.empresa_id)
    return NextResponse.json({ temCanal: !!c, conectado: c?.gateway_status === 'connected', quemRecebe, horario: c?.horario_atendimento_ativo ? c.horario_semanal : null, recesso: c?.recesso_inicio ? { inicio: c.recesso_inicio, fim: c.recesso_fim, mensagem: c.recesso_mensagem } : null }, semCache)
  } catch (e) { console.error('Recesso GET', e); return erro('Não foi possível consultar o recesso.', 500) }
}

// Só guarda o período. Quem responde é a rotina de minuto, e apenas a quem escrever dentro dele.
export async function PUT(req: NextRequest) {
  const u = await autenticarTenant(req); if (u?.role !== 'master') return erro('Somente o Master pode configurar o recesso.', 403)
  try {
    const b = await req.json().catch(() => null), { canal, quemRecebe } = await dados(u.empresa_id)
    if (!canal) return erro('Número principal não encontrado.', 404)
    let campos: Record<string, string | null> = { recesso_inicio: null, recesso_fim: null, recesso_mensagem: null }
    if (b?.desligar !== true) {
      const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: canal.horario_timezone || 'America/Sao_Paulo' }).format(new Date()), v = validarRecesso(b, hoje)
      if (!v.recesso) return erro(v.erro!)
      if (!quemRecebe) return erro('Antes, ligue "Fora do horário e fim de semana" e escolha quem recebe as conversas.', 409)
      campos = { recesso_inicio: v.recesso.inicio, recesso_fim: v.recesso.fim, recesso_mensagem: v.recesso.mensagem }
    }
    const r = await supabaseAdmin.from('atendimento_whatsapp_canais').update({ ...campos, updated_at: new Date().toISOString() }).eq('empresa_id', u.empresa_id).eq('id', canal.id)
    if (r.error) throw r.error
    return NextResponse.json({ ok: true }, semCache)
  } catch (e) { console.error('Recesso PUT', e); return erro('Não foi possível salvar o recesso.', 500) }
}
