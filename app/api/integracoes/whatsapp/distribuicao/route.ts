import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenantCentral as autenticarTenant } from '@/lib/atlasChatEntradaServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { obterDistribuicaoWhatsApp } from '@/lib/whatsappEscalonamento'
import { normalizarHorario } from '@/lib/whatsappAutomacao'

const CAMPOS_HORARIO = 'id,horario_atendimento_ativo,horario_timezone,horario_semanal,mensagem_fora_horario'
async function canalPrincipal(empresaId: string) {
  const { data, error } = await supabaseAdmin.from('atendimento_whatsapp_canais').select(CAMPOS_HORARIO)
    .eq('empresa_id', empresaId).eq('principal', true).eq('ativo', true).maybeSingle()
  if (error) throw error
  return data
}

export const dynamic = 'force-dynamic'
async function autenticarMaster(req: NextRequest) {
  const usuario = await autenticarTenant(req)
  return usuario?.role === 'master' ? usuario : null
}
export async function GET(req: NextRequest) {
  const usuario = await autenticarMaster(req)
  if (!usuario) return NextResponse.json({ error: 'Somente o Master pode configurar a distribuição.' }, { status: 403 })
  try {
    const [distribuicao, canal] = await Promise.all([obterDistribuicaoWhatsApp(usuario.empresa_id), canalPrincipal(usuario.empresa_id)])
    return NextResponse.json({ ok: true, distribuicao, horario: canal ? {
      ativo: canal.horario_atendimento_ativo === true, semanal: canal.horario_semanal || {}, mensagem: canal.mensagem_fora_horario || '',
    } : null })
  } catch {
    return NextResponse.json({ error: 'Não foi possível consultar a distribuição.' }, { status: 500 })
  }
}
export async function PUT(req: NextRequest) {
  const usuario = await autenticarMaster(req)
  if (!usuario) return NextResponse.json({ error: 'Somente o Master pode alterar a distribuição.' }, { status: 403 })
  try {
    const body = await req.json()
    const principalId = typeof body.principalId === 'string' ? body.principalId : ''
    const secundariosIds = Array.isArray(body.secundariosIds)
      ? [...new Set(body.secundariosIds.filter((v: unknown): v is string => typeof v === 'string'))] : []
    const prazoMinutos = Number(body.prazoMinutos)
    const ativo = body.ativo === true
    const repasseAutomatico = body.repasseAutomatico === true
    const foraHorarioAtivo = body.foraHorarioAtivo === true
    const foraHorarioId = typeof body.foraHorarioId === 'string' && body.foraHorarioId ? body.foraHorarioId : null
    if (foraHorarioAtivo && !foraHorarioId)
      return NextResponse.json({ error: 'Escolha quem recebe as conversas fora do horário.' }, { status: 400 })
    // O primeiro secundário é o reserva que recebe o repasse automático.
    if (repasseAutomatico && secundariosIds.length === 0)
      return NextResponse.json({ error: 'Escolha o reserva para o repasse automático.' }, { status: 400 })
    const horario = body.horario && typeof body.horario === 'object' ? body.horario : null
    const semanal = horario ? normalizarHorario(horario.semanal) : null
    if (horario && !semanal) return NextResponse.json({ error: 'Horário de atendimento inválido.' }, { status: 400 })
    const mensagemFora = horario ? String(horario.mensagem ?? '').trim().slice(0, 1000) : ''
    if (foraHorarioAtivo && horario && (!horario.ativo || !mensagemFora))
      return NextResponse.json({ error: 'Para usar fora do horário, ligue o horário de atendimento e escreva a mensagem automática.' }, { status: 400 })
    if (!Number.isInteger(prazoMinutos) || prazoMinutos < 1 || prazoMinutos > 1440)
      return NextResponse.json({ error: 'Prazo deve ser de 1 a 1440 minutos.' }, { status: 400 })
    if (ativo && (!principalId || secundariosIds.length === 0))
      return NextResponse.json({ error: 'Escolha um atendente principal e ao menos um secundário.' }, { status: 400 })
    if (principalId && secundariosIds.includes(principalId))
      return NextResponse.json({ error: 'O atendente principal não pode ser secundário.' }, { status: 400 })
    const ids = [...new Set([principalId, ...secundariosIds, foraHorarioId].filter(Boolean))] as string[]
    if (ids.length) {
      const { data: autorizados, error } = await supabaseAdmin.from('usuarios')
        .select('id').eq('empresa_id', usuario.empresa_id).in('id', ids)
      if (error) throw error
      if ((autorizados || []).length !== ids.length)
        return NextResponse.json({ error: 'Há usuários que não pertencem à empresa.' }, { status: 400 })
    }
    // A configuração fica desativada inicialmente; nenhuma conversa existente é transferida.
    const { error: salvarError } = await supabaseAdmin.from('atendimento_whatsapp_distribuicao').upsert({
      empresa_id: usuario.empresa_id,
      usuario_principal_id: principalId || null,
      secundarios_ids: secundariosIds,
      prazo_minutos: prazoMinutos,
      ativo,
      repasse_automatico: repasseAutomatico,
      fora_horario_ativo: foraHorarioAtivo,
      responsavel_fora_horario_id: foraHorarioId,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'empresa_id' })
    if (salvarError) throw salvarError
    if (horario && semanal) {
      const canal = await canalPrincipal(usuario.empresa_id)
      if (!canal) return NextResponse.json({ error: 'Número principal não encontrado para gravar o horário.' }, { status: 400 })
      const { error: horarioError } = await supabaseAdmin.from('atendimento_whatsapp_canais').update({
        horario_atendimento_ativo: horario.ativo === true, horario_semanal: semanal, mensagem_fora_horario: mensagemFora || null,
        horario_timezone: canal.horario_timezone || 'America/Sao_Paulo', updated_at: new Date().toISOString(),
      }).eq('id', canal.id).eq('empresa_id', usuario.empresa_id)
      if (horarioError) throw horarioError
    }
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Falha ao salvar distribuição.' }, { status: 400 })
  }
}
