import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarTenantCentral } from '@/lib/atlasChatEntradaServer'
import { ehMaster } from '@/lib/perfilAcesso'
import { ehUuid, lerFiltro, validarMacro } from '@/lib/atendimentoCentral'
import { aplicar, conversaParaAgir, criarNota, ErroAtendimento, executarMacro } from '@/lib/atendimentoCentralServer'
import { conversaAcessivel, listarAcessosCanaisAtendimento, listarConversasAtendimento } from '@/lib/whatsappServer'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
const json = (c: any, status = 200) => NextResponse.json(c, { status, headers: { 'Cache-Control': 'no-store' } })
const falha = (e: any) => { if (!(e instanceof Error) || e.constructor === TypeError) console.error('atendimento', e); return json({ error: e instanceof Error ? e.message : 'Não foi possível concluir. Tente de novo.' }, e instanceof ErroAtendimento ? e.status : e instanceof Error ? 400 : 500) }
const ok = <T extends { error: any }>(r: T) => { if (r.error) throw r.error; return r }

export async function GET(req: NextRequest) {
  const u = await autenticarTenantCentral(req); if (!u) return json({ error: 'Não autenticado.' }, 401)
  const E = u.empresa_id, id = req.nextUrl.searchParams.get('conversaId')
  try {
    if (id) {
      const c = ehUuid(id) ? await conversaAcessivel(id, u, true) : null
      if (!c) return json({ error: 'Conversa não disponível.' }, 403)
      const de = (t: string, s: string) => supabaseAdmin.from(t).select(s).eq('empresa_id', E).eq('conversa_id', id)
      const [n, ev, s, p] = await Promise.all([
        de('atendimento_notas', 'id,usuario_id,usuario_nome,texto,created_at').order('created_at', { ascending: false }).limit(200),
        de('atendimento_eventos', 'id,tipo,usuario_nome,dados,created_at').not('tipo', 'like', 'mensagem_%').not('tipo', 'in', '(conversa_visualizada,midia_enfileirada_qr)').order('created_at', { ascending: false }).limit(300),
        de('atendimento_sessoes', 'id,status,responsavel_nome,queued_at,closed_at').order('queued_at', { ascending: false }).limit(20),
        de('atendimento_acompanhamentos', 'usuario_id'),
      ])
      for (const r of [n, ev, s, p]) ok(r)
      return json({ notas: n.data, eventos: ev.data, sessoes: s.data, acompanhantes: (p.data as any[]).map(x => x.usuario_id) })
    }
    const acessos = await listarAcessosCanaisAtendimento(u), meus = acessos.map(a => a.canal_id), ativo = (t: string, s: string) => supabaseAdmin.from(t).select(s).eq('empresa_id', E).eq('ativo', true)
    // Mesma regra da tela atual: só o Master enxerga a caixa inteira; os demais, o que já podem ver hoje.
    const conversas = await listarConversasAtendimento(u, { modo: ehMaster(u) ? 'monitoramento' : 'minhas', acessos })
    const [etq, eq, mb, mc, fl, rp, us, cn] = await Promise.all([
      ativo('atendimento_etiquetas', 'id,nome,cor').order('nome'), ativo('atendimento_equipes', 'id,nome,descricao').order('nome'),
      supabaseAdmin.from('atendimento_equipe_membros').select('equipe_id,usuario_id').eq('empresa_id', E),
      supabaseAdmin.from('atendimento_macros').select('id,nome,visibilidade,acoes,criado_por_id').eq('empresa_id', E).or(`visibilidade.eq.todos,criado_por_id.eq.${u.id}`).order('nome'),
      supabaseAdmin.from('atendimento_filtros').select('id,nome,condicoes').eq('empresa_id', E).eq('usuario_id', u.id).order('nome'),
      ativo('atendimento_mensagens_rapidas', 'id,titulo,mensagem,atalho').order('titulo'),
      supabaseAdmin.from('usuarios').select('id,nome').eq('empresa_id', E).order('nome'),
      meus.length ? ativo('atendimento_whatsapp_canais', 'id,nome,numero_conectado,principal').in('id', meus) : Promise.resolve({ data: [], error: null }),
    ])
    for (const r of [etq, eq, mb, mc, fl, rp, us, cn]) ok(r as any)
    const vinc = new Map<string, string[]>()
    for (let i = 0; ; i += 1000) {
      const { data } = ok(await supabaseAdmin.from('atendimento_conversa_etiquetas').select('conversa_id,etiqueta_id').eq('empresa_id', E).order('conversa_id').order('etiqueta_id').range(i, i + 999))
      for (const v of data || []) vinc.set(v.conversa_id, [...(vinc.get(v.conversa_id) || []), v.etiqueta_id])
      if ((data || []).length < 1000) break
    }
    return json({
      eu: { id: u.id, nome: u.nome, master: ehMaster(u) }, conversas: conversas.map(c => ({ ...c, etiquetas: vinc.get(c.id) || [] })), etiquetas: etq.data, usuarios: us.data, canais: cn.data, macros: mc.data, filtros: fl.data, rapidas: rp.data,
      equipes: (eq.data as any[]).map(e => ({ ...e, membros: (mb.data || []).filter(m => m.equipe_id === e.id).map(m => m.usuario_id) })),
    })
  } catch (e) { return falha(e) }
}

export async function POST(req: NextRequest) {
  const u = await autenticarTenantCentral(req); if (!u) return json({ error: 'Não autenticado.' }, 401)
  const E = u.empresa_id
  try {
    const b = await req.json().catch(() => null) || {}, acao = String(b.acao || ''), texto = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
    if (acao === 'nota') return json({ ok: true, ...await criarNota(await conversaParaAgir(b.conversaId, u), u, String(b.texto || ''), b.mencoes) })
    if (acao === 'macro') return json({ ok: true, ...await executarMacro(String(b.conversaId), b.macroId, u, Math.abs(Number(b.fuso)) <= 840 ? Number(b.fuso) : 180) })
    if (['prioridade', 'adiar', 'reabrir', 'equipe', 'etiqueta_mais', 'etiqueta_menos', 'atribuir', 'resolver'].includes(acao)) {
      const ids = [...new Set(Array.isArray(b.ids) ? b.ids : [b.conversaId])].filter(ehUuid)
      if (!ids.length || ids.length > 50) throw new ErroAtendimento('Escolha de 1 a 50 conversas.')
      const falhas: { id: string; erro: string }[] = []
      for (let i = 0; i < ids.length; i += 5) await Promise.all(ids.slice(i, i + 5).map(id => aplicar(id, u, acao, b.valor).catch(e => { if (!(e instanceof Error)) console.error('atendimento', e); falhas.push({ id, erro: e instanceof Error ? e.message : 'Falha ao gravar.' }) })))
      if (falhas.length === ids.length) throw new ErroAtendimento(falhas[0].erro)
      return json({ ok: true, feitas: ids.length - falhas.length, falhas })
    }
    if (acao === 'filtro_salvar') {
      const nome = texto(b.nome, 60); if (nome.length < 2) throw new ErroAtendimento('Dê um nome para o filtro.')
      ok(await supabaseAdmin.from('atendimento_filtros').insert({ empresa_id: E, usuario_id: u.id, nome, condicoes: lerFiltro(b.condicoes) })); return json({ ok: true })
    }
    if (acao === 'filtro_apagar') { ok(await supabaseAdmin.from('atendimento_filtros').delete().eq('empresa_id', E).eq('usuario_id', u.id).eq('id', b.id)); return json({ ok: true }) }
    if (acao === 'macro_salvar') {
      const { macro, erro } = validarMacro(b); if (!macro) throw new ErroAtendimento(erro!)
      if (macro.visibilidade === 'todos' && !ehMaster(u)) throw new ErroAtendimento('Só o Master cria macro para todos.', 403)
      if (!b.id) { ok(await supabaseAdmin.from('atendimento_macros').insert({ ...macro, empresa_id: E, criado_por_id: u.id, criado_por_nome: u.nome })); return json({ ok: true }) }
      const q = supabaseAdmin.from('atendimento_macros').update({ ...macro, updated_at: new Date().toISOString() }).eq('empresa_id', E).eq('id', b.id)
      if (!ok(await (ehMaster(u) ? q.or(`visibilidade.eq.todos,criado_por_id.eq.${u.id}`) : q.eq('criado_por_id', u.id).eq('visibilidade', 'pessoal')).select('id')).data?.length) throw new ErroAtendimento('Macro não encontrada.', 404)
      return json({ ok: true })
    }
    if (acao === 'macro_apagar') {
      const q = supabaseAdmin.from('atendimento_macros').delete().eq('empresa_id', E).eq('id', b.id)
      ok(await (ehMaster(u) ? q.or(`visibilidade.eq.todos,criado_por_id.eq.${u.id}`) : q.eq('criado_por_id', u.id).eq('visibilidade', 'pessoal'))); return json({ ok: true })
    }
    if (!ehMaster(u)) throw new ErroAtendimento('Só o Master muda equipes, etiquetas e respostas prontas.', 403)
    if (acao === 'equipe_salvar') {
      const nome = texto(b.nome, 60), membros = [...new Set(Array.isArray(b.membros) ? b.membros : [])].filter(ehUuid).slice(0, 200)
      if (nome.length < 2) throw new ErroAtendimento('Dê um nome para a equipe.')
      const deCasa = membros.length ? ok(await supabaseAdmin.from('usuarios').select('id').eq('empresa_id', E).in('id', membros)).data || [] : []
      const t = supabaseAdmin.from('atendimento_equipes'), campos = { nome, descricao: texto(b.descricao, 200) || null }
      const r = await (b.id ? t.update(campos).eq('empresa_id', E).eq('id', b.id).select('id').maybeSingle() : t.insert({ ...campos, empresa_id: E }).select('id').single())
      if (r.error?.code === '23505') throw new ErroAtendimento('Já existe uma equipe com esse nome.')
      const id = ok(r).data?.id; if (!id) throw new ErroAtendimento('Equipe não encontrada.', 404)
      if (deCasa.length) ok(await supabaseAdmin.from('atendimento_equipe_membros').upsert(deCasa.map(x => ({ equipe_id: id, usuario_id: x.id, empresa_id: E })), { onConflict: 'equipe_id,usuario_id', ignoreDuplicates: true }))
      const d = supabaseAdmin.from('atendimento_equipe_membros').delete().eq('empresa_id', E).eq('equipe_id', id)
      ok(await (deCasa.length ? d.not('usuario_id', 'in', `(${deCasa.map(x => x.id).join(',')})`) : d)); return json({ ok: true })
    }
    // Sai das listas, mas o histórico continua mostrando.
    const TABELAS: Record<string, string> = { equipe_apagar: 'atendimento_equipes', etiqueta_apagar: 'atendimento_etiquetas', rapida_apagar: 'atendimento_mensagens_rapidas' }
    if (Object.prototype.hasOwnProperty.call(TABELAS, acao)) {
      ok(await supabaseAdmin.from(TABELAS[acao]).update({ ativo: false }).eq('empresa_id', E).eq('id', b.id))
      if (acao === 'equipe_apagar') ok(await supabaseAdmin.from('atendimento_conversas').update({ equipe_id: null }).eq('empresa_id', E).eq('equipe_id', b.id))
      return json({ ok: true })
    }
    if (acao === 'etiqueta_salvar') {
      const campos = { nome: texto(b.nome, 40), cor: /^#[0-9a-f]{6}$/i.test(b.cor) ? b.cor : '#64748b' }, t = supabaseAdmin.from('atendimento_etiquetas')
      if (campos.nome.length < 2) throw new ErroAtendimento('Dê um nome para a etiqueta.')
      const r = await (b.id ? t.update(campos).eq('empresa_id', E).eq('id', b.id) : t.insert({ ...campos, empresa_id: E, created_by: u.id }))
      if (r.error?.code === '23505') throw new ErroAtendimento('Já existe uma etiqueta com esse nome.'); ok(r); return json({ ok: true })
    }
    if (acao === 'rapida_salvar') {
      const campos = { titulo: texto(b.titulo, 80), mensagem: texto(b.mensagem, 4000), atalho: texto(b.atalho, 30).replace(/^\/+|\s/g, '').toLowerCase() || null }, t = supabaseAdmin.from('atendimento_mensagens_rapidas')
      if (!campos.titulo || !campos.mensagem) throw new ErroAtendimento('Preencha o título e a mensagem.')
      ok(await (b.id ? t.update(campos).eq('empresa_id', E).eq('id', b.id) : t.insert({ ...campos, empresa_id: E, created_by: u.id }))); return json({ ok: true })
    }
    throw new ErroAtendimento('Ação inválida.')
  } catch (e) { return falha(e) }
}
