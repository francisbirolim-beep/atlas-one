import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarTenantCentral as autenticarTenant } from '@/lib/atlasChatEntradaServer'
import { filtrarConfiguracoesDeGruposVisiveis, filtrarGruposDosCanaisConectados, idsCanaisWhatsAppConectados } from '@/lib/whatsappGruposSessaoAtiva'

export const dynamic = 'force-dynamic'

async function autenticarMaster(req: NextRequest) {
  const usuario = await autenticarTenant(req)
  return usuario?.role === 'master' ? usuario : null
}

export async function GET(req: NextRequest) {
  const usuario = await autenticarMaster(req)
  if (!usuario) {
    return NextResponse.json({ error: 'Acesso restrito ao Master.' }, { status: 403 })
  }

  const [
    configResp,
    regrasResp,
    usuariosResp,
    gruposResp,
    gruposAutomacaoResp,
    canaisResp,
    permissoesResp,
    gruposPermissoesResp,
  ] = await Promise.all([
    supabaseAdmin
      .from('atendimento_configuracoes')
      .select('empresa_id,numero_principal,setor_padrao,usuario_padrao_id,ativo,modo_integracao,gateway_status,gateway_qr_data_url,gateway_qr_updated_at,gateway_connected_jid,gateway_last_seen_at,gateway_device_name')
      .eq('empresa_id', usuario.empresa_id)
      .maybeSingle(),
    supabaseAdmin
      .from('atendimento_regras_roteamento')
      .select('*')
      .eq('empresa_id', usuario.empresa_id)
      .order('prioridade'),
    supabaseAdmin
      .from('usuarios')
      .select('id,nome,role')
      .eq('empresa_id', usuario.empresa_id)
      .order('nome'),
    supabaseAdmin
      .from('atendimento_whatsapp_grupos')
      .select('id,whatsapp_canal_id,grupo_jid,nome,participantes,ativo,sincronizado_em')
      .eq('empresa_id', usuario.empresa_id)
      .eq('ativo', true)
      .order('nome'),
    supabaseAdmin
      .from('atendimento_whatsapp_grupo_automacoes')
      .select('id,grupo_id,tipo,responsavel_id,ativo,criar_rascunho,criar_tarefa,janela_agregacao_minutos,separar_conversa')
      .eq('empresa_id', usuario.empresa_id)
      .eq('tipo', 'orcamento'),
    supabaseAdmin
      .from('atendimento_whatsapp_canais')
      .select('id,nome,numero_declarado,numero_conectado,principal,gateway_status')
      .eq('empresa_id', usuario.empresa_id)
      .eq('ativo', true),
    supabaseAdmin
      .from('atendimento_whatsapp_permissoes')
      .select('id,canal_id,usuario_id,pode_visualizar,pode_atender,pode_transferir,pode_supervisionar,pode_gerenciar_conexao')
      .eq('empresa_id', usuario.empresa_id)
      .order('created_at'),
    supabaseAdmin
      .from('atendimento_whatsapp_grupo_permissoes')
      .select('id,grupo_id,usuario_id,nivel,responsavel_principal')
      .eq('empresa_id', usuario.empresa_id)
      .order('created_at'),
  ])

  const erro =
    configResp.error ||
    regrasResp.error ||
    usuariosResp.error ||
    gruposResp.error ||
    gruposAutomacaoResp.error ||
    canaisResp.error ||
    permissoesResp.error ||
    gruposPermissoesResp.error

  if (erro) {
    return NextResponse.json({ error: erro.message }, { status: 500 })
  }

  // Grupos de canais desconectados ficam ocultos, jamais apagados do banco.
  const canaisConectados = idsCanaisWhatsAppConectados(canaisResp.data || [])
  const gruposVisiveis = filtrarGruposDosCanaisConectados(gruposResp.data || [], canaisConectados)
  const idsGruposVisiveis = new Set(gruposVisiveis.map(g => g.id))

  return NextResponse.json({
    ok: true,
    configuracao: configResp.data || null,
    regras: regrasResp.data || [],
    usuarios: usuariosResp.data || [],
    grupos: gruposVisiveis,
    gruposAutomacao: filtrarConfiguracoesDeGruposVisiveis(gruposAutomacaoResp.data || [], idsGruposVisiveis),
    canais: canaisResp.data || [],
    permissoes: permissoesResp.data || [],
    gruposPermissoes: filtrarConfiguracoesDeGruposVisiveis(gruposPermissoesResp.data || [], idsGruposVisiveis),
  })
}

export async function PUT(req: NextRequest) {
  const usuario = await autenticarMaster(req)
  if (!usuario) {
    return NextResponse.json({ error: 'Acesso restrito ao Master.' }, { status: 403 })
  }

  try {
    const body = await req.json()
    const numeroPrincipal = String(
      body?.numeroPrincipal ||
      process.env.WHATSAPP_BUSINESS_PHONE_E164 ||
      '5517996355667',
    ).replace(/\D/g, '')

    const { error: configError } = await supabaseAdmin
      .from('atendimento_configuracoes')
      .upsert({
        empresa_id: usuario.empresa_id,
        numero_principal: numeroPrincipal,
        setor_padrao: body?.setorPadrao ? String(body.setorPadrao) : null,
        usuario_padrao_id: body?.usuarioPadraoId || null,
        modo_integracao: 'qr',
        ativo: body?.ativo !== false,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'empresa_id' })

    if (configError) throw configError

    const regras = Array.isArray(body?.regras) ? body.regras : []
    const { error: deleteError } = await supabaseAdmin
      .from('atendimento_regras_roteamento')
      .delete()
      .eq('empresa_id', usuario.empresa_id)
    if (deleteError) throw deleteError

    if (regras.length) {
      const linhas = regras
        .filter((r: any) => String(r?.nome || '').trim())
        .map((r: any, indice: number) => ({
          empresa_id: usuario.empresa_id,
          nome: String(r.nome).trim().slice(0, 120),
          prioridade: Number.isFinite(Number(r.prioridade)) ? Number(r.prioridade) : (indice + 1) * 10,
          palavras_chave: Array.isArray(r.palavrasChave)
            ? r.palavrasChave.map((p: unknown) => String(p).trim()).filter(Boolean)
            : String(r.palavrasChave || '').split(',').map((p: string) => p.trim()).filter(Boolean),
          setor: r?.setor ? String(r.setor).trim() : null,
          usuario_id: r?.usuarioId || null,
          ativo: r?.ativo !== false,
        }))

      const { error: regrasError } = await supabaseAdmin
        .from('atendimento_regras_roteamento')
        .insert(linhas)
      if (regrasError) throw regrasError
    }

    const gruposAutomacao = Array.isArray(body?.gruposAutomacao) ? body.gruposAutomacao : []
    // Atualizar apenas os grupos recebidos na tela de numeros conectados.
    // Nunca excluir automacoes de grupos ocultos ou de outro canal.
    const { data: canaisAtivos, error: canaisAtivosError } = await supabaseAdmin
      .from('atendimento_whatsapp_canais')
      .select('id,gateway_status')
      .eq('empresa_id', usuario.empresa_id)
      .eq('ativo', true)
    if (canaisAtivosError) throw canaisAtivosError
    const idsCanaisConectados = [...idsCanaisWhatsAppConectados(canaisAtivos || [])]
    const { data: gruposPermitidos, error: gruposPermitidosError } = idsCanaisConectados.length
      ? await supabaseAdmin
          .from('atendimento_whatsapp_grupos')
          .select('id')
          .eq('empresa_id', usuario.empresa_id)
          .eq('ativo', true)
          .in('whatsapp_canal_id', idsCanaisConectados)
      : { data: [] as { id: string }[], error: null }
    if (gruposPermitidosError) throw gruposPermitidosError
    const idsPermitidos = new Set((gruposPermitidos || []).map(g => g.id))
    const idsParaAtualizar: string[] = [...new Set<string>(gruposAutomacao
      .map((item: any) => String(item?.grupoId || ''))
      .filter((id: string) => idsPermitidos.has(id)))]
    // Atualiza no lugar: apagar a automação apagava junto os pedidos do grupo ligados a ela, até os que ainda iam virar card.
    const { data: automacoesAtuais, error: automacoesAtuaisError } = idsParaAtualizar.length
      ? await supabaseAdmin.from('atendimento_whatsapp_grupo_automacoes').select('id,grupo_id')
          .eq('empresa_id', usuario.empresa_id).eq('tipo', 'orcamento').in('grupo_id', idsParaAtualizar)
      : { data: [] as { id: string; grupo_id: string }[], error: null }
    if (automacoesAtuaisError) throw automacoesAtuaisError
    const automacaoDoGrupo = new Map((automacoesAtuais || []).map(a => [a.grupo_id as string, a.id as string]))
    const agoraAutomacao = new Date().toISOString()
    for (const grupoId of idsParaAtualizar) {
      const item = gruposAutomacao.find((x: any) => String(x?.grupoId || '') === grupoId), atualId = automacaoDoGrupo.get(grupoId)
      if (item?.ativo !== true) {
        if (!atualId) continue
        const { error } = await supabaseAdmin.from('atendimento_whatsapp_grupo_automacoes')
          .update({ ativo: false, updated_at: agoraAutomacao }).eq('empresa_id', usuario.empresa_id).eq('id', atualId)
        if (error) throw error
        continue
      }
      const responsavelId = item?.responsavelId ? String(item.responsavelId) : null
      const janela = Number(item?.janelaAgregacaoMinutos || 1)
      const linha = {
        responsavel_id: responsavelId,
        ativo: true,
        criar_rascunho: item?.criarRascunho !== false,
        criar_tarefa: item?.criarTarefa !== false && Boolean(responsavelId),
        janela_agregacao_minutos: Math.max(1, Math.min(120, Number.isFinite(janela) ? janela : 1)),
        separar_conversa: item?.separarConversa !== false,
        updated_at: agoraAutomacao,
      }
      const { error } = atualId
        ? await supabaseAdmin.from('atendimento_whatsapp_grupo_automacoes').update(linha).eq('empresa_id', usuario.empresa_id).eq('id', atualId)
        : await supabaseAdmin.from('atendimento_whatsapp_grupo_automacoes').insert({ ...linha, empresa_id: usuario.empresa_id, grupo_id: grupoId, tipo: 'orcamento', created_by: usuario.id })
      if (error) throw error
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao salvar configuracao.'
    return NextResponse.json({ error: mensagem }, { status: 400 })
  }
}