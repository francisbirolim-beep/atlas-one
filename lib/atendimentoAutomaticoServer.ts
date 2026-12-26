// Executor de minuto do atendimento automático. Só age no número principal e no que chegou depois de ligar cada parte.
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { nomeConversa, PRIORIDADES, preencher } from '@/lib/atendimentoCentral'
import { lerNota, MENSAGEM_AVALIACAO, proximoRodizio, regraCombina, type AcaoRegra, type CondicoesRegra } from '@/lib/atendimentoAutomatico'
import { dentroDoHorario, recessoAtivo, type HorarioSemanal, type Recesso } from '@/lib/whatsappAutomacao'

const ok = <T extends { error: any }>(r: T) => { if (r.error) throw r.error; return r }
const H = 3600000, ROBO = 'Regra automática', CONVERSA = 'id,telefone,contato_nome,responsavel_id,status,ultima_entrada_em,ultima_saida_em,adiada_em,whatsapp_chat_tipo,created_at'
const evento = async (E: string, c: string, tipo: string, dados: Record<string, unknown>, sessao: string | null = null) => { ok(await db.from('atendimento_eventos').insert({ empresa_id: E, conversa_id: c, sessao_id: sessao, tipo, usuario_id: null, usuario_nome: ROBO, dados })) }

async function enviar(E: string, canal: string, c: any, texto: string, automacao: string) {
  const payload = { transporte: 'qr_gateway', status: 'pendente', chatTipo: 'contato', chatJid: null, automacao }
  const m = ok(await db.from('atendimento_mensagens').insert({ empresa_id: E, conversa_id: c.id, direcao: 'saida', tipo: 'texto', texto, usuario_id: null, usuario_nome: 'Mensagem automática', provider_timestamp: new Date().toISOString(), payload }).select('id').single())
  ok(await db.from('atendimento_fila_saida').insert({ empresa_id: E, conversa_id: c.id, mensagem_id: m.data!.id, telefone: c.telefone, tipo: 'text', texto, payload, status: 'pendente', whatsapp_canal_id: canal }))
}
/** Horário da última resposta de uma pessoa em cada conversa. Mensagem automática não é resposta. */
async function respostasHumanas(E: string, ids: string[], desde: number) {
  const r = new Map<string, number>(); if (!ids.length) return r
  const l = ok(await db.from('atendimento_mensagens').select('conversa_id,created_at,texto,payload,usuario_nome').eq('empresa_id', E).in('conversa_id', ids).eq('direcao', 'saida').gte('created_at', new Date(desde).toISOString()).order('created_at', { ascending: false }).limit(1000)).data || []
  const auto = (m: any) => !!m.payload?.automacao || m.usuario_nome === 'Mensagem automática', t = (m: any) => `${m.conversa_id}|${String(m.texto || '').trim()}`, robo = new Set(l.filter(auto).map(t))
  // O celular devolve uma cópia do que o Atlas mandou: o mesmo texto automático não vira resposta de gente.
  for (const m of l) if (!auto(m) && !robo.has(t(m))) r.set(m.conversa_id, Math.max(r.get(m.conversa_id) || 0, Date.parse(m.created_at)))
  return r
}
async function encerrar(E: string, c: any, agora: string, tipo: string, dados: Record<string, unknown>) {
  // Se o cliente ou alguém escreveu depois da leitura, não encerra.
  let q = db.from('atendimento_conversas').update({ status: 'finalizado', nao_lidas: 0, updated_at: agora }).eq('id', c.id).eq('empresa_id', E).neq('status', 'finalizado')
  q = c.ultima_entrada_em ? q.eq('ultima_entrada_em', c.ultima_entrada_em) : q.is('ultima_entrada_em', null)
  if (!ok(await q.select('id')).data?.length) return false
  const s = ok(await db.from('atendimento_sessoes').update({ status: 'finalizado', closed_at: agora }).eq('conversa_id', c.id).is('closed_at', null).select('id')).data
  await evento(E, c.id, tipo, dados, s?.[0]?.id || null); return true
}

type Contexto = { E: string; cfg: any; canal: any; aberto: boolean; agora: Date; r: Record<string, number> }
async function contextos(agora: Date): Promise<Contexto[]> {
  const [cs, rs] = await Promise.all([db.from('atendimento_automatico').select('*').or('rodizio_ativo.eq.true,encerrar_ativo.eq.true,avaliacao_ativa.eq.true'), db.from('atendimento_regras_automaticas').select('empresa_id').eq('ativo', true)])
  ok(cs); ok(rs); const out: Contexto[] = []
  for (const E of new Set([...(cs.data || []), ...(rs.data || [])].map((x: any) => x.empresa_id as string))) {
    const canal = ok(await db.from('atendimento_whatsapp_canais').select('id,gateway_status,horario_atendimento_ativo,horario_timezone,horario_semanal,fechado_manual,recesso_inicio,recesso_fim').eq('empresa_id', E).eq('principal', true).eq('ativo', true).maybeSingle()).data
    if (!canal || canal.gateway_status !== 'connected') continue
    const tz = canal.horario_timezone || 'America/Sao_Paulo', outros = ok(await db.from('atendimento_recessos').select('inicio,fim,mensagem').eq('empresa_id', E)).data || []
    const parado = [canal.recesso_inicio ? { inicio: canal.recesso_inicio, fim: canal.recesso_fim, mensagem: '' } : null, ...outros].some(x => recessoAtivo(x as Recesso | null, agora, tz))
    out.push({ E, canal, agora, r: { notas: 0, regras: 0, rodizio: 0, encerradas: 0, pedidas: 0 }, cfg: (cs.data || []).find((x: any) => x.empresa_id === E) || {}, aberto: !parado && !canal.fechado_manual && dentroDoHorario(canal.horario_atendimento_ativo ? canal.horario_semanal as HorarioSemanal : null, agora, tz) })
  }
  return out
}

// 1. Nota do cliente. Vem primeiro: um "5" não pode virar conversa nova na fila.
async function notas({ E, agora, r }: Contexto) {
  const l = ok(await db.from('atendimento_avaliacoes').select('id,conversa_id,pedida_em').eq('empresa_id', E).eq('encerrada', false).limit(300)).data || []
  for (const a of l) {
    const m = ok(await db.from('atendimento_mensagens').select('texto,tipo,created_at').eq('empresa_id', E).eq('conversa_id', a.conversa_id).eq('direcao', 'entrada').gt('created_at', a.pedida_em).order('created_at').limit(2)).data || []
    const vencida = agora.getTime() - Date.parse(a.pedida_em) > 48 * H; if (!m.length && !vencida) continue
    const nota = m.length ? lerNota(m[0].texto) : null
    if (!ok(await db.from('atendimento_avaliacoes').update({ encerrada: true, nota, respondida_em: nota ? m[0].created_at : null }).eq('id', a.id).eq('encerrada', false).select('id')).data?.length || !nota) continue
    r.notas++
    const c = ok(await db.from('atendimento_conversas').select(CONVERSA).eq('id', a.conversa_id).eq('empresa_id', E).maybeSingle()).data as any
    // Só volta a encerrar se o cliente mandou apenas a nota.
    if (c && m.length === 1 && c.status !== 'finalizado' && await encerrar(E, c, agora.toISOString(), 'avaliacao_recebida', { nota })) continue
    await evento(E, a.conversa_id, 'avaliacao_recebida', { nota })
  }
}

// 2. Regras escritas pelo Master.
async function regras({ E, canal, aberto, agora, r }: Contexto) {
  const l = ok(await db.from('atendimento_regras_automaticas').select('id,nome,condicoes,acoes,desde').eq('empresa_id', E).eq('ativo', true).order('created_at')).data || []; if (!l.length) return
  const ms = ok(await db.from('atendimento_mensagens').select('conversa_id,texto,created_at').eq('empresa_id', E).eq('direcao', 'entrada').gte('created_at', new Date(agora.getTime() - 10 * 60000).toISOString()).order('created_at').limit(500)).data || []; if (!ms.length) return
  const cs = ok(await db.from('atendimento_conversas').select(CONVERSA).eq('empresa_id', E).eq('whatsapp_canal_id', canal.id).in('id', [...new Set(ms.map(m => m.conversa_id))]).or('whatsapp_chat_tipo.is.null,whatsapp_chat_tipo.neq.grupo')).data as any[] || []
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: canal.horario_timezone || 'America/Sao_Paulo' }).format(agora)
  for (const g of l) for (const c of cs) {
    const novo = Date.parse(c.created_at) >= agora.getTime() - 15 * 60000
    if (!ms.some(m => m.conversa_id === c.id && Date.parse(m.created_at) >= Date.parse(g.desde || agora.toISOString()) && regraCombina(g.condicoes as CondicoesRegra, { texto: m.texto || '', aberto, novo }))) continue
    const f = await db.from('atendimento_regras_feitas').insert({ regra_id: g.id, conversa_id: c.id, dia, empresa_id: E }); if (f.error?.code === '23505') continue; ok(f)
    const feitas: string[] = []
    for (const a of g.acoes as AcaoRegra[]) try {
      const muda = async (v: Record<string, unknown>) => { ok(await db.from('atendimento_conversas').update({ ...v, updated_at: agora.toISOString() }).eq('id', c.id).eq('empresa_id', E)) }
      const achar = async (t: string) => ok(await db.from(t).select('id,nome').eq('empresa_id', E).eq('id', a.valor).maybeSingle()).data as { id: string; nome: string } | null
      if (a.tipo === 'mensagem') { await enviar(E, canal.id, c, preencher(a.valor, { contato: nomeConversa(c) }), 'regra'); feitas.push('respondeu') }
      else if (a.tipo === 'prioridade') { await muda({ prioridade: a.valor }); feitas.push('prioridade ' + PRIORIDADES[a.valor as 'alta']) }
      else if (a.tipo === 'equipe') { const e = await achar('atendimento_equipes'); if (e) { await muda({ equipe_id: e.id }); feitas.push('equipe ' + e.nome) } }
      else if (a.tipo === 'etiqueta_mais') { const e = await achar('atendimento_etiquetas'); if (e) { ok(await db.from('atendimento_conversa_etiquetas').upsert({ empresa_id: E, conversa_id: c.id, etiqueta_id: e.id }, { onConflict: 'conversa_id,etiqueta_id', ignoreDuplicates: true })); feitas.push('etiqueta ' + e.nome) } }
      // Só muda o dono de quem ainda está na fila: não tira a conversa de quem já atende.
      else if (c.status === 'aguardando') { const p = await achar('usuarios'); if (p && await passar(E, c, p, agora, 'regra')) feitas.push('passou para ' + p.nome) }
    } catch (e) { console.error('regra de atendimento', g.id, a.tipo, e) }
    await evento(E, c.id, 'regra_aplicada', { regra: g.nome, feitas }); r.regras++
  }
}
async function passar(E: string, c: any, p: { id: string; nome: string }, agora: Date, origem: string) {
  if (c.responsavel_id !== p.id) {
    let q = db.from('atendimento_conversas').update({ responsavel_id: p.id, responsavel_nome: p.nome, updated_at: agora.toISOString() }).eq('id', c.id).eq('empresa_id', E).eq('status', 'aguardando')
    q = c.responsavel_id ? q.eq('responsavel_id', c.responsavel_id) : q.is('responsavel_id', null)
    if (!ok(await q.select('id')).data?.length) return false
    c.responsavel_id = p.id
  }
  ok(await db.from('notificacoes').insert({ empresa_id: E, usuario_id: p.id, categoria: 'chat', tipo: 'atendimento_' + origem, titulo: 'Atendimento · conversa para você', mensagem: `${nomeConversa(c)} escreveu e a conversa ficou com você.`, href: `/atendimento?conversaId=${c.id}`, origem_tipo: 'atendimento_' + origem, origem_id: `${c.id}:${agora.getTime()}`, push_status: 'pendente' }))
  return true
}

// 3. Rodízio: só conversa nova na fila, no horário aberto, sem ninguém ter respondido nas últimas 12 horas.
async function rodizio({ E, cfg, canal, aberto, agora, r }: Contexto) {
  if (!cfg.rodizio_ativo || !aberto || !cfg.rodizio_desde) return
  const pessoas = ok(await db.from('usuarios').select('id,nome').eq('empresa_id', E).in('id', cfg.rodizio_usuarios)).data || [], fila = (cfg.rodizio_usuarios as string[]).filter(i => pessoas.some(p => p.id === i)); if (!fila.length) return
  const principal = ok(await db.from('atendimento_whatsapp_distribuicao').select('usuario_principal_id').eq('empresa_id', E).maybeSingle()).data?.usuario_principal_id
  const desde = Math.max(Date.parse(cfg.rodizio_desde), agora.getTime() - 3 * 24 * H)
  // Quem já tem outro dono (regra, transferência, pedido com @) fica com ele.
  const l = (ok(await db.from('atendimento_conversas').select(CONVERSA).eq('empresa_id', E).eq('whatsapp_canal_id', canal.id).eq('status', 'aguardando').gte('ultima_entrada_em', new Date(desde).toISOString()).or('whatsapp_chat_tipo.is.null,whatsapp_chat_tipo.neq.grupo').order('ultima_entrada_em').limit(100)).data as any[] || []).filter(c => !c.responsavel_id || c.responsavel_id === principal); if (!l.length) return
  const ids = l.map(c => c.id), hum = await respostasHumanas(E, ids, desde - 12 * H)
  const ja = new Set((ok(await db.from('atendimento_eventos').select('conversa_id').eq('empresa_id', E).in('conversa_id', ids).in('tipo', ['regra_rodizio', 'automacao_repasse']).gte('created_at', new Date(agora.getTime() - 24 * H).toISOString())).data || []).map(e => e.conversa_id))
  let ultimo = cfg.rodizio_ultimo as string | null
  for (const c of l) {
    if (ja.has(c.id) || (hum.get(c.id) || 0) > Date.parse(c.ultima_entrada_em) - 12 * H) continue
    const p = pessoas.find(x => x.id === proximoRodizio(fila, ultimo))!
    if (!await passar(E, c, p, agora, 'rodizio')) continue
    ultimo = p.id; await evento(E, c.id, 'regra_rodizio', { para: p.nome }); r.rodizio++
    ok(await db.from('atendimento_automatico').update({ rodizio_ultimo: ultimo }).eq('empresa_id', E))
  }
}

// 4. Encerra o que parou depois da resposta de uma pessoa. Cliente esperando nunca é encerrado.
async function encerramento({ E, cfg, canal, aberto, agora, r }: Contexto) {
  if (!cfg.encerrar_ativo || !aberto || !cfg.encerrar_desde) return
  const limite = agora.getTime() - cfg.encerrar_horas * H, desde = Date.parse(cfg.encerrar_desde)
  const l = (ok(await db.from('atendimento_conversas').select(CONVERSA).eq('empresa_id', E).eq('whatsapp_canal_id', canal.id).neq('status', 'finalizado').is('adiada_em', null).gte('ultima_saida_em', new Date(desde).toISOString()).lte('ultima_saida_em', new Date(limite).toISOString()).or('whatsapp_chat_tipo.is.null,whatsapp_chat_tipo.neq.grupo').order('ultima_saida_em').limit(50)).data as any[] || []); if (!l.length) return
  const hum = await respostasHumanas(E, l.map(c => c.id), desde)
  for (const c of l) {
    const h = hum.get(c.id) || 0; if (!h || h < Date.parse(c.ultima_entrada_em || 0) || h > limite) continue
    if (!await encerrar(E, c, agora.toISOString(), 'conversa_finalizada', { automatico: true, horas: cfg.encerrar_horas })) continue
    r.encerradas++; if (cfg.encerrar_mensagem) await enviar(E, canal.id, c, preencher(cfg.encerrar_mensagem, { contato: nomeConversa(c) }), 'encerramento')
  }
}

// 5. Pede a nota quando a conversa é resolvida. No máximo um pedido por cliente a cada 7 dias.
async function pedirNota({ E, cfg, canal, agora, r }: Contexto) {
  if (!cfg.avaliacao_ativa || !cfg.avaliacao_desde) return
  const desde = Math.max(Date.parse(cfg.avaliacao_desde), agora.getTime() - 15 * 60000)
  const ev = ok(await db.from('atendimento_eventos').select('conversa_id,usuario_id,created_at').eq('empresa_id', E).eq('tipo', 'conversa_finalizada').gte('created_at', new Date(desde).toISOString()).order('created_at', { ascending: false }).limit(100)).data || []; if (!ev.length) return
  const ids = [...new Set(ev.map(e => e.conversa_id))]
  const cs = ok(await db.from('atendimento_conversas').select(CONVERSA).eq('empresa_id', E).eq('whatsapp_canal_id', canal.id).eq('status', 'finalizado').in('id', ids).or('whatsapp_chat_tipo.is.null,whatsapp_chat_tipo.neq.grupo')).data as any[] || []
  const ja = new Set((ok(await db.from('atendimento_avaliacoes').select('conversa_id').eq('empresa_id', E).in('conversa_id', ids).gte('pedida_em', new Date(agora.getTime() - 7 * 24 * H).toISOString())).data || []).map(a => a.conversa_id))
  const hum = await respostasHumanas(E, ids, agora.getTime() - 30 * 24 * H)
  for (const c of cs) {
    // Sem conversa com uma pessoa não há o que avaliar.
    if (ja.has(c.id) || !hum.get(c.id) || !c.ultima_entrada_em) continue
    ok(await db.from('atendimento_avaliacoes').insert({ empresa_id: E, conversa_id: c.id, usuario_id: c.responsavel_id, pedida_em: agora.toISOString() }))
    await enviar(E, canal.id, c, preencher(cfg.avaliacao_mensagem || MENSAGEM_AVALIACAO, { contato: nomeConversa(c) }), 'avaliacao'); await evento(E, c.id, 'avaliacao_pedida', {}); r.pedidas++
  }
}

/** Uma parte com erro não derruba as outras. */
async function rodar(cs: Contexto[], partes: [string, (c: Contexto) => Promise<void>][]) { for (const c of cs) for (const [n, f] of partes) try { await f(c) } catch (e) { console.error('atendimento automatico', n, c.E, e); c.r.erros = (c.r.erros || 0) + 1 } }
export const prepararAutomatico = contextos
/** Antes das regras de repasse e fora do horário. */
export const antesDaFila = (cs: Contexto[]) => rodar(cs, [['notas', notas], ['regras', regras], ['rodizio', rodizio]])
export const depoisDaFila = (cs: Contexto[]) => rodar(cs, [['encerramento', encerramento], ['pedirNota', pedirNota]])
