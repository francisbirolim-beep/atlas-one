import { supabaseAdmin } from '@/lib/supabaseAdmin'
import type { UsuarioTenant } from '@/lib/tenantServer'
import { ehPrioridade, ehUuid, nomeConversa, PRIORIDADES, preencher, quandoVolta, validarAdiar, type AcaoMacro, type Adiar } from '@/lib/atendimentoCentral'
import { acessoGrupoWhatsApp, assumirConversa, conversaAcessivel, enviarTextoWhatsApp, finalizarConversa, registrarEvento, transferirConversa } from '@/lib/whatsappServer'

export class ErroAtendimento extends Error { constructor(m: string, public status = 400) { super(m) } }
const falhou = <T extends { error: any }>(r: T) => { if (r.error) throw r.error; return r }

/** Mesma permissão da tela atual: quem só acompanha um grupo vê, mas não mexe. */
export async function conversaParaAgir(id: string, u: UsuarioTenant) {
  if (!ehUuid(id)) throw new ErroAtendimento('Conversa inválida.')
  const c = await conversaAcessivel(id, u, true)
  if (!c) throw new ErroAtendimento('Conversa não disponível.', 403)
  if (c.whatsapp_chat_tipo === 'grupo' && u.role !== 'master' && !(await acessoGrupoWhatsApp(c, u)).atender) throw new ErroAtendimento('Você pode acompanhar este grupo, mas não mexer nele.', 403)
  return c
}
type Conversa = Awaited<ReturnType<typeof conversaParaAgir>>
const mudar = async (c: Conversa, u: UsuarioTenant, campos: Record<string, unknown>, tipo: string, dados: Record<string, unknown>) => {
  falhou(await supabaseAdmin.from('atendimento_conversas').update(campos).eq('empresa_id', u.empresa_id).eq('id', c.id))
  await registrarEvento({ empresaId: u.empresa_id, conversaId: c.id, tipo, usuarioId: u.id, usuarioNome: u.nome, dados })
}
async function daEmpresa(tabela: 'atendimento_equipes' | 'atendimento_etiquetas', id: unknown, empresa: string) {
  if (!ehUuid(id)) return null
  return falhou(await supabaseAdmin.from(tabela).select('id,nome').eq('empresa_id', empresa).eq('id', id).eq('ativo', true).maybeSingle()).data as { id: string; nome: string } | null
}

export async function criarNota(c: Conversa, u: UsuarioTenant, texto: string, mencoes: unknown) {
  const corpo = texto.trim(); if (!corpo || corpo.length > 4000) throw new ErroAtendimento('Escreva a nota, com até 4.000 letras.')
  const ids = (Array.isArray(mencoes) ? [...new Set(mencoes)] : []).filter(ehUuid).filter(x => x !== u.id).slice(0, 20)
  const pessoas = ids.length ? falhou(await supabaseAdmin.from('usuarios').select('id,nome,role,empresa_id').eq('empresa_id', u.empresa_id).in('id', ids)).data || [] : []
  falhou(await supabaseAdmin.from('atendimento_notas').insert({ empresa_id: u.empresa_id, conversa_id: c.id, usuario_id: u.id, usuario_nome: u.nome, texto: corpo }))
  // Chamar alguém numa nota não dá acesso à conversa: quem não pode ver não recebe o aviso.
  const semAcesso: string[] = []
  for (const p of pessoas) {
    if (!await conversaAcessivel(c.id, p as UsuarioTenant, true)) { semAcesso.push(p.nome); continue }
    falhou(await supabaseAdmin.from('notificacoes').insert({ empresa_id: u.empresa_id, usuario_id: p.id, categoria: 'chat', tipo: 'atendimento_mencao', titulo: `${u.nome} chamou você em uma nota`, mensagem: `${nomeConversa(c as any)}: ${corpo.slice(0, 160)}`, href: `/atendimento?conversaId=${c.id}`, origem_tipo: 'atendimento_mencao', origem_id: `${c.id}:${Date.now()}:${p.id}`, push_status: 'pendente' }))
  }
  return { semAcesso }
}

export async function aplicar(id: string, u: UsuarioTenant, acao: string, valor: unknown): Promise<void> {
  const c = await conversaParaAgir(id, u)
  if (acao === 'prioridade') {
    if (valor && !ehPrioridade(valor)) throw new ErroAtendimento('Prioridade inválida.')
    return mudar(c, u, { prioridade: valor || null }, 'prioridade_alterada', { para: valor ? PRIORIDADES[valor as 'alta'] : 'Nenhuma' })
  }
  if (acao === 'adiar') {
    if (c.status === 'finalizado') throw new ErroAtendimento('A conversa já está resolvida.')
    const v = validarAdiar(valor); if ('erro' in v) throw new ErroAtendimento(v.erro)
    return mudar(c, u, { adiada_em: new Date().toISOString(), adiada_ate: v.ate, adiada_por: u.id }, 'conversa_adiada', { ate: v.ate })
  }
  if (acao === 'reabrir') {
    if (c.status === 'finalizado') await assumirConversa(id, u)
    return mudar(c, u, { adiada_em: null, adiada_ate: null, adiada_por: null }, 'conversa_reaberta', {})
  }
  if (acao === 'equipe') {
    const e = valor ? await daEmpresa('atendimento_equipes', valor, u.empresa_id) : null
    if (valor && !e) throw new ErroAtendimento('Equipe não encontrada.', 404)
    return mudar(c, u, { equipe_id: e?.id || null }, 'equipe_alterada', { para: e?.nome || 'Nenhuma' })
  }
  if (acao === 'etiqueta_mais' || acao === 'etiqueta_menos') {
    const e = await daEmpresa('atendimento_etiquetas', valor, u.empresa_id); if (!e) throw new ErroAtendimento('Etiqueta não encontrada.', 404)
    const t = supabaseAdmin.from('atendimento_conversa_etiquetas')
    if (acao === 'etiqueta_mais') falhou(await t.upsert({ empresa_id: u.empresa_id, conversa_id: id, etiqueta_id: e.id, created_by: u.id }, { onConflict: 'conversa_id,etiqueta_id', ignoreDuplicates: true }))
    else falhou(await t.delete().eq('empresa_id', u.empresa_id).eq('conversa_id', id).eq('etiqueta_id', e.id))
    return registrarEvento({ empresaId: u.empresa_id, conversaId: id, tipo: 'etiqueta_alterada', usuarioId: u.id, usuarioNome: u.nome, dados: { etiqueta: e.nome, colocada: acao === 'etiqueta_mais' } })
  }
  if (acao === 'atribuir') {
    if (valor === 'eu' || valor === u.id) { if (c.responsavel_id !== u.id || c.status !== 'em_atendimento') await assumirConversa(id, u); return }
    if (!ehUuid(valor)) throw new ErroAtendimento('Escolha quem vai atender.')
    if (c.responsavel_id !== valor) await transferirConversa(id, valor, null, u)
    return
  }
  if (acao === 'resolver') { if (c.status === 'finalizado') return
    await finalizarConversa(id, u)
    if (c.adiada_em) falhou(await supabaseAdmin.from('atendimento_conversas').update({ adiada_em: null, adiada_ate: null, adiada_por: null }).eq('empresa_id', u.empresa_id).eq('id', id))
    return
  }
  throw new ErroAtendimento('Ação inválida.')
}

/** Para na primeira falha e conta o que já foi feito, para ninguém achar que tudo saiu. */
export async function executarMacro(id: string, macroId: unknown, u: UsuarioTenant, fuso: number) {
  if (!ehUuid(macroId)) throw new ErroAtendimento('Macro inválida.')
  const m = falhou(await supabaseAdmin.from('atendimento_macros').select('id,nome,visibilidade,acoes,criado_por_id').eq('empresa_id', u.empresa_id).eq('id', macroId).maybeSingle()).data
  if (!m || m.visibilidade !== 'todos' && m.criado_por_id !== u.id) throw new ErroAtendimento('Macro não encontrada.', 404)
  const c = await conversaParaAgir(id, u), acoes = m.acoes as AcaoMacro[]; let feitas = 0
  await registrarEvento({ empresaId: u.empresa_id, conversaId: id, tipo: 'macro_executada', usuarioId: u.id, usuarioNome: u.nome, dados: { macro: m.nome } })
  for (const a of acoes) {
    try {
      const texto = preencher(a.valor, { contato: nomeConversa(c as any), atendente: u.nome })
      if (a.tipo === 'mensagem') await enviarTextoWhatsApp(id, texto, u, null)
      else if (a.tipo === 'nota') await criarNota(await conversaParaAgir(id, u), u, texto, [])
      else await aplicar(id, u, a.tipo, a.tipo === 'adiar' ? quandoVolta(a.valor as Adiar, new Date(), fuso)?.toISOString() ?? null : a.valor)
      feitas++
    } catch (e) { return { feitas, total: acoes.length, erro: e instanceof Error ? e.message : 'Falha na macro.' } }
  }
  return { feitas, total: acoes.length }
}

/** Rotina de minuto: a conversa adiada volta e quem adiou é avisado. */
export async function acordarAdiadas(agora = new Date()) {
  const r = falhou(await supabaseAdmin.from('atendimento_conversas').select('id,empresa_id,telefone,contato_nome,grupo_nome,whatsapp_chat_tipo,status,adiada_em,adiada_ate,adiada_por,ultima_entrada_em').lte('adiada_ate', agora.toISOString()).limit(200))
  let n = 0
  for (const c of r.data || []) {
    const m = falhou(await supabaseAdmin.from('atendimento_conversas').update({ adiada_em: null, adiada_ate: null, adiada_por: null }).eq('id', c.id).eq('adiada_ate', c.adiada_ate!).select('id'))
    // Se o cliente já escreveu ou a conversa foi resolvida, ela voltou antes: não avisa de novo.
    if (!m.data?.length || !c.adiada_por || c.status === 'finalizado' || Date.parse(c.ultima_entrada_em || '') > Date.parse(c.adiada_em || '')) continue
    falhou(await supabaseAdmin.from('notificacoes').insert({ empresa_id: c.empresa_id, usuario_id: c.adiada_por, categoria: 'chat', tipo: 'atendimento_adiada', titulo: 'Conversa adiada voltou', mensagem: `${nomeConversa(c as any)} está de volta no atendimento.`, href: `/atendimento?conversaId=${c.id}`, origem_tipo: 'atendimento_adiada', origem_id: `${c.id}:${c.adiada_ate}`, push_status: 'pendente' }))
    n++
  }
  return n
}
