// Executor das regras automáticas do número principal (chamado pelo cron a cada minuto).
// Por empresa, a partir da configuração de distribuição; sem nomes fixos.
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { mensagemParaConhecido, nomeDeTratamento } from '@/lib/nomeDeTratamento'
import { decidir, deveMandarForaHorario, soCortesia, dentroDoHorario, inicioRecesso, minutosDesdeAbertura, montarMensagemForaHorario, montarMensagemRecesso, recessoAtivo, recessoDoMomento, type ConfigAutomacao, type HorarioSemanal, type Recesso } from '@/lib/whatsappAutomacao'

const EVENTO_FORA = 'automacao_fora_horario'
const EVENTO_DEVOLVIDA = 'automacao_devolvida_principal'
const EVENTO_REPASSE = 'automacao_repasse'
const EVENTO_MENSAGEM = 'automacao_mensagem_fora_horario'
const JANELA_MS = 3 * 86400000
// Fechada, conversa que já está com alguém da equipe também vai para o plantão, se ninguém responder neste prazo.
const ESPERA_EM_ATENDIMENTO_MS = 10 * 60000

type Resultado = { empresa: string; repasses: number; foraHorario: number; devolvidas: number; mensagens: number; erros: number; plantao?: number }

async function nomeUsuario(id: string) {
  const { data } = await supabaseAdmin.from('usuarios').select('nome').eq('id', id).maybeSingle()
  return data?.nome || null
}

async function notificar(empresa: string, usuarioId: string, tipo: string, titulo: string, mensagem: string, conversaId: string, agora: string) {
  await supabaseAdmin.from('notificacoes').insert({
    empresa_id: empresa, usuario_id: usuarioId, categoria: 'chat', tipo, titulo, mensagem,
    href: `/whatsapp?conversaId=${conversaId}`, origem_tipo: tipo, origem_id: `${conversaId}:${agora}`, push_status: 'pendente',
  })
}

export async function executarAutomacaoWhatsApp(agoraData = new Date()): Promise<Resultado[]> {
  const agora = agoraData.getTime()
  const agoraIso = agoraData.toISOString()
  const { data: configs, error } = await supabaseAdmin.from('atendimento_whatsapp_distribuicao')
    .select('empresa_id,usuario_principal_id,secundarios_ids,prazo_minutos,ativo,repasse_automatico,fora_horario_ativo,responsavel_fora_horario_id,updated_at')
    .eq('ativo', true)
  if (error) throw error
  const resultados: Resultado[] = []
  for (const d of configs || []) {
    if (!d.repasse_automatico && !d.fora_horario_ativo) continue
    const r: Resultado = { empresa: d.empresa_id, repasses: 0, foraHorario: 0, devolvidas: 0, mensagens: 0, erros: 0 }
    resultados.push(r)
    try {
      const { data: canal } = await supabaseAdmin.from('atendimento_whatsapp_canais')
        .select('id,numero_declarado,gateway_status,horario_atendimento_ativo,horario_timezone,horario_semanal,mensagem_fora_horario,fechado_manual,recesso_inicio,recesso_fim,recesso_mensagem')
        .eq('empresa_id', d.empresa_id).eq('principal', true).eq('ativo', true).maybeSingle()
      if (!canal) continue
      const tz = canal.horario_timezone || 'America/Sao_Paulo'
      const horario = canal.horario_atendimento_ativo ? (canal.horario_semanal as HorarioSemanal) : null
      // Recesso e outros dias sem atendimento. Se a lista falhar, vale o recesso de sempre.
      const { data: outros } = await supabaseAdmin.from('atendimento_recessos').select('inicio,fim,mensagem').eq('empresa_id', d.empresa_id).gte('fim', new Date(agora - 5 * 86400000).toISOString().slice(0, 10))
      const recesso: Recesso | null = recessoDoMomento([canal.recesso_inicio ? { inicio: canal.recesso_inicio, fim: canal.recesso_fim, mensagem: canal.recesso_mensagem } : null, ...((outros || []) as Recesso[])], agoraData, tz)
      const emRecesso = !!d.fora_horario_ativo && recessoAtivo(recesso, agoraData, tz), comecoRecesso = d.fora_horario_ativo ? inicioRecesso(recesso, agoraData, tz) : null
      const aberto = !emRecesso && !canal.fechado_manual && dentroDoHorario(horario, agoraData, tz)
      const cfg: ConfigAutomacao = {
        aberto, minutosAberto: aberto ? minutosDesdeAbertura(horario, agoraData, tz) : null,
        principalId: d.usuario_principal_id, reservaId: (d.secundarios_ids || [])[0] || null,
        prazoMinutos: Number(d.prazo_minutos) || 5, repasseAutomatico: !!d.repasse_automatico,
        foraHorarioAtivo: !!d.fora_horario_ativo && (emRecesso || !!canal.horario_atendimento_ativo), foraHorarioId: d.responsavel_fora_horario_id,
      }
      const inicioBusca = Math.min(agora - JANELA_MS, comecoRecesso ?? Infinity)
      // Só mensagens que chegaram depois de salvar as regras: ligar não mexe no que já estava na fila.
      const desde = new Date(Math.max(inicioBusca, Date.parse(d.updated_at || '') || 0)).toISOString()
      const { data: conversas, error: e1 } = await supabaseAdmin.from('atendimento_conversas')
        .select('id,telefone,contato_nome,responsavel_id,status,ultima_entrada_em,ultima_saida_em,whatsapp_chat_tipo')
        .eq('empresa_id', d.empresa_id).eq('whatsapp_canal_id', canal.id).in('status', aberto ? ['aguardando'] : ['aguardando', 'em_atendimento'])
        .gte('ultima_entrada_em', desde).or('whatsapp_chat_tipo.is.null,whatsapp_chat_tipo.neq.grupo').limit(300)
      if (e1) throw e1
      // Fechada: quem já está em atendimento só entra se a mensagem chegou com a empresa fechada e passou do prazo sem resposta.
      const chegouFechada = (t: number) => recessoAtivo(recesso, new Date(t), tz) || !!canal.fechado_manual || !dentroDoHorario(horario, new Date(t), tz)
      const lista = (conversas || []).filter(c => c.ultima_entrada_em && (c.status !== 'em_atendimento'
        || c.responsavel_id !== cfg.foraHorarioId && agora - Date.parse(c.ultima_entrada_em) >= ESPERA_EM_ATENDIMENTO_MS && chegouFechada(Date.parse(c.ultima_entrada_em))))
      // Fechada: quem está de plantão recebe no particular, se ligou isso para si.
      const avisarPlantao = async () => {
        if (aberto || !cfg.foraHorarioAtivo || !cfg.foraHorarioId) return
        const { data: n, error: e } = await supabaseAdmin.rpc('atlas_plantao_avisar', { p_empresa: d.empresa_id, p_canal: canal.id, p_usuario: cfg.foraHorarioId })
        if (e) { r.erros++; console.error('aviso de plantao', d.empresa_id, e) } else r.plantao = n || 0
      }
      if (!lista.length) { await avisarPlantao(); continue }
      const ids = lista.map(c => c.id)
      // Últimas ações automáticas e respostas de saída de cada conversa.
      const [{ data: eventos }, { data: saidas }] = await Promise.all([
        supabaseAdmin.from('atendimento_eventos').select('conversa_id,tipo,created_at,dados')
          .eq('empresa_id', d.empresa_id).in('conversa_id', ids).like('tipo', 'automacao_%').gte('created_at', desde).order('created_at', { ascending: false }),
        supabaseAdmin.from('atendimento_mensagens').select('conversa_id,created_at,texto,payload')
          .eq('empresa_id', d.empresa_id).in('conversa_id', ids).eq('direcao', 'saida').gte('created_at', new Date(inicioBusca - 12 * 3600000).toISOString()),
      ])
      const evPor = new Map<string, any[]>()
      for (const e of eventos || []) evPor.set(e.conversa_id, [...(evPor.get(e.conversa_id) || []), e])
      const textosAuto = new Set((eventos || []).filter(e => e.tipo === EVENTO_MENSAGEM).map(e => String(e.dados?.texto || '').trim()))
      const humanas = (saidas || []).filter(s => !(s.payload as any)?.automacao && !textosAuto.has(String(s.texto || '').trim()))
      for (const c of lista) {
        try {
          const entrada = Date.parse(c.ultima_entrada_em!)
          const minhas = humanas.filter(s => s.conversa_id === c.id).map(s => Date.parse(s.created_at))
          const respondida = minhas.some(t => t >= entrada)
          const respondidaRecente = minhas.some(t => t < entrada && t >= entrada - 12 * 3600000)
          const evs = evPor.get(c.id) || []
          const ultimaAcao = evs.find(e => e.tipo !== EVENTO_MENSAGEM)
          // Na abertura, volta para quem estava com o cliente.
          const antes = ultimaAcao?.tipo === EVENTO_FORA && ultimaAcao.dados?.em_atendimento ? ultimaAcao.dados.de as string | null : null
          // No meio de uma conversa com a equipe, o cliente não recebe a mensagem automática de fechado.
          const emAtendimento = c.status === 'em_atendimento'
          const meioDeConversa = emAtendimento || ultimaAcao?.tipo === EVENTO_FORA && !!ultimaAcao.dados?.em_atendimento
          const dec = decidir({ responsavel_id: c.responsavel_id, ultima_entrada_em: c.ultima_entrada_em, respondida, respondidaRecente, movidaForaHorario: ultimaAcao?.tipo === EVENTO_FORA }, cfg, agora)
          const nomeContato = c.contato_nome || c.telefone || 'cliente'
          if (dec.acao !== 'nada') {
            const para = dec.acao === 'devolver_principal' && antes ? antes : dec.para
            const paraNome = await nomeUsuario(para)
            // Grava só se a conversa ainda está como foi lida (sem corrida com quem está atendendo).
            const { data: mudou, error: e2 } = await supabaseAdmin.from('atendimento_conversas')
              .update({ responsavel_id: para, responsavel_nome: paraNome, status: 'aguardando', updated_at: agoraIso })
              .eq('id', c.id).eq('empresa_id', d.empresa_id).eq('status', c.status).eq('ultima_entrada_em', c.ultima_entrada_em!)
              .filter('responsavel_id', c.responsavel_id ? 'eq' : 'is', c.responsavel_id ?? null)
              .select('id')
            if (e2) throw e2
            if (!mudou?.length) continue
            const tipo = dec.acao === 'repasse' ? EVENTO_REPASSE : dec.acao === 'fora_horario' ? EVENTO_FORA : EVENTO_DEVOLVIDA
            await supabaseAdmin.from('atendimento_eventos').insert({
              empresa_id: d.empresa_id, conversa_id: c.id, tipo, usuario_id: null, usuario_nome: 'Regra automática',
              dados: { de: c.responsavel_id, para, prazo_minutos: cfg.prazoMinutos, ...(emAtendimento ? { em_atendimento: true } : {}) },
            })
            if (dec.acao === 'repasse') {
              r.repasses++
              await notificar(d.empresa_id, para, 'whatsapp_repasse_automatico', 'WhatsApp · conversa passou para você',
                `${nomeContato} está esperando há ${cfg.prazoMinutos} min sem resposta. A conversa passou para você.`, c.id, agoraIso)
              if (c.responsavel_id) await notificar(d.empresa_id, c.responsavel_id, 'whatsapp_repasse_automatico', 'WhatsApp · conversa repassada',
                `${nomeContato} ficou ${cfg.prazoMinutos} min sem resposta e passou para ${paraNome || 'o reserva'}.`, c.id, agoraIso)
            } else if (dec.acao === 'fora_horario') {
              r.foraHorario++
              await notificar(d.empresa_id, para, 'whatsapp_fora_horario', 'WhatsApp · mensagem fora do horário',
                `${nomeContato} mandou mensagem fora do horário.`, c.id, agoraIso)
            } else {
              r.devolvidas++
              await notificar(d.empresa_id, para, 'whatsapp_devolvida_abertura', 'WhatsApp · conversa da noite',
                `${nomeContato} mandou mensagem fora do horário e ainda não teve resposta.`, c.id, agoraIso)
            }
          }
          // No recesso, uma mensagem só por conversa, e nenhuma para quem já está falando com uma pessoa.
          const modeloFora = emRecesso ? recesso!.mensagem : canal.mensagem_fora_horario
          const jaAvisado = emRecesso
            ? entrada < comecoRecesso! || minhas.some(t => t >= comecoRecesso!) || evs.some(e => e.tipo === EVENTO_MENSAGEM && e.dados?.recesso === recesso!.inicio)
            : !deveMandarForaHorario({ entrada, chegouFechada: chegouFechada(entrada), automaticas: evs.filter(e => e.tipo === EVENTO_MENSAGEM).map(e => Date.parse(e.created_at)), agora })
          // Mensagem automática ao cliente fora do horário: só responde o que chegou com a empresa fechada, sem repetir se o cliente não escreveu de novo.
          if (!cfg.aberto && cfg.foraHorarioAtivo && modeloFora && canal.gateway_status === 'connected' && !respondida && !meioDeConversa) {
            // A equipe respondeu há pouco e o cliente só agradeceu ou se despediu: conversa encerrada, sem mensagem automática.
            let encerrada = false
            if (!jaAvisado && respondidaRecente) {
              const { data: ultimas, error: e5 } = await supabaseAdmin.from('atendimento_mensagens').select('texto')
                .eq('empresa_id', d.empresa_id).eq('conversa_id', c.id).eq('direcao', 'entrada')
                .gte('created_at', new Date(Math.max(...minhas.filter(t => t < entrada))).toISOString()).limit(20)
              if (e5) throw e5
              encerrada = soCortesia((ultimas || []).map(m => m.texto))
            }
            if (!jaAvisado && !encerrada) {
              const modelo = emRecesso ? montarMensagemRecesso(recesso!, horario) : montarMensagemForaHorario(modeloFora, canal.horario_semanal as HorarioSemanal, agoraData, tz)
              // Já conversou antes: chama pelo nome, sem a apresentação de primeiro contato.
              const [{ data: antigas }, { data: agenda }] = await Promise.all([
                supabaseAdmin.from('atendimento_mensagens').select('id,payload').eq('empresa_id', d.empresa_id).eq('conversa_id', c.id)
                  .lt('created_at', new Date(entrada - 3600000).toISOString()).limit(30),
                supabaseAdmin.from('atendimento_whatsapp_contatos').select('nome').eq('empresa_id', d.empresa_id).eq('whatsapp_canal_id', canal.id).eq('telefone', c.telefone).limit(1),
              ])
              const conhecido = (antigas || []).some(m => !(m.payload as any)?.automacao)
              const texto = modelo && conhecido ? mensagemParaConhecido(modelo, nomeDeTratamento(agenda?.[0]?.nome) || nomeDeTratamento(c.contato_nome)) : modelo
              if (texto && c.telefone) {
                const payload = { transporte: 'qr_gateway', status: 'pendente', chatTipo: 'contato', chatJid: null, automacao: 'fora_horario' }
                const { data: msg, error: e3 } = await supabaseAdmin.from('atendimento_mensagens').insert({
                  empresa_id: d.empresa_id, conversa_id: c.id, direcao: 'saida', tipo: 'texto', texto,
                  usuario_id: null, usuario_nome: 'Mensagem automática', provider_timestamp: agoraIso, payload,
                }).select('id').single()
                if (e3) throw e3
                const { error: e4 } = await supabaseAdmin.from('atendimento_fila_saida').insert({
                  empresa_id: d.empresa_id, conversa_id: c.id, mensagem_id: msg.id, telefone: c.telefone, tipo: 'text',
                  texto, payload, status: 'pendente', whatsapp_canal_id: canal.id,
                })
                if (e4) throw e4
                await supabaseAdmin.from('atendimento_eventos').insert({
                  empresa_id: d.empresa_id, conversa_id: c.id, tipo: EVENTO_MENSAGEM, usuario_id: null, usuario_nome: 'Regra automática',
                  dados: { texto, mensagem_id: msg.id, ...(emRecesso ? { recesso: recesso!.inicio } : {}) },
                })
                r.mensagens++
              }
            }
          }
        } catch (e) { r.erros++; console.error('automacao whatsapp conversa', c.id, e) }
      }
      await avisarPlantao()
    } catch (e) { r.erros++; console.error('automacao whatsapp empresa', d.empresa_id, e) }
  }
  return resultados
}
