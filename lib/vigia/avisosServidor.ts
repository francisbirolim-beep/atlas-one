import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { canalDoAviso, enfileirarEnvio } from '@/lib/whatsappAvisos'
import { destinoVoz, pedirAudio } from '@/lib/voz/relatorios'
import { roteiroLeis, roteiroNoticias } from '@/lib/voz/roteiros'
import { gerarPdfAvisos } from './pdf'
import { extrairBaseLegal, extrairTopicos } from './fontes'
import { lerHtml } from './ler'
import { analisar, chavePerfil, lerPerfil, type Perfil } from './perfil'
import { chaveAvisos, chaveDia, escolherAvisos, horaDoLembrete, lerConfigAvisos, lerDia, novoDia, textoLembrete, porTopico, semanaDoResumo, textoAviso, textoEscritorio, textoNoticias, textoOQueMudou, textoSemana, topico, type AlertaAviso, type AvisoPronto, type ConfigAvisos } from './avisos'

export async function configAvisos(empresa: string): Promise<ConfigAvisos> {
  const { data, error } = await db.from('configuracoes_gerais').select('valor').eq('empresa_id', empresa).eq('chave', chaveAvisos(empresa)).maybeSingle()
  if (error) throw error
  return lerConfigAvisos(data?.valor)
}
export async function salvarAvisos(empresa: string, c: ConfigAvisos) {
  const { error } = await db.from('configuracoes_gerais').upsert({ chave: chaveAvisos(empresa), empresa_id: empresa, valor: JSON.stringify(c), updated_at: new Date().toISOString() }, { onConflict: 'chave' })
  if (error) throw error
}
/** O regime é o mesmo da tela Tributário; o resto é preenchido pelo Master em Jurídico e Fiscal. */
export async function perfilEmpresa(empresa: string): Promise<Perfil> {
  const [c, t] = await Promise.all([
    db.from('configuracoes_gerais').select('valor').eq('empresa_id', empresa).eq('chave', chavePerfil(empresa)).maybeSingle(),
    db.from('tributario_premissas').select('dados').eq('empresa_id', empresa).maybeSingle(),
  ])
  if (c.error || t.error) throw c.error || t.error
  return lerPerfil(c.data?.valor, (t.data?.dados as any)?.regimeAtual)
}
export async function salvarPerfil(empresa: string, usuarioId: string, p: Perfil) {
  const agora = new Date().toISOString(), { regime, ...resto } = p
  const t = await db.from('tributario_premissas').select('dados').eq('empresa_id', empresa).maybeSingle(); if (t.error) throw t.error
  const a = await db.from('tributario_premissas').upsert({ empresa_id: empresa, dados: { ...((t.data?.dados as object) || {}), regimeAtual: regime }, atualizado_em: agora, atualizado_por: usuarioId }); if (a.error) throw a.error
  const b = await db.from('configuracoes_gerais').upsert({ chave: chavePerfil(empresa), empresa_id: empresa, valor: JSON.stringify(resto), updated_at: agora }, { onConflict: 'chave' }); if (b.error) throw b.error
}
/** Vai para o particular que a própria pessoa confirmou, e só por um número de envio. Nunca pelo número da empresa. */
export async function destinoAvisos(empresa: string, usuarioId: string | null) {
  if (!usuarioId) return null
  const [u, p] = await Promise.all([
    db.from('usuarios').select('id,nome,role').eq('empresa_id', empresa).eq('id', usuarioId).maybeSingle(),
    db.from('whatsapp_pessoas').select('telefone').eq('empresa_id', empresa).eq('usuario_id', usuarioId).maybeSingle(),
  ])
  for (const r of [u, p]) if (r.error) throw r.error
  return u.data?.role === 'master' && p.data?.telefone ? { nome: String(u.data.nome || ''), telefone: p.data.telefone as string } : null
}
/** Sem número de envio escolhido, ou com ele desconectado, devolve null: nada sai e os avisos esperam a próxima rotina. */
export async function canalEnvio(empresa: string) {
  try { const c = await canalDoAviso(empresa, 'tributario'); return c.envio ? c : null } catch { return null }
}
async function preparar(l: AlertaAviso[], perfil: Perfil, abrir: boolean): Promise<AvisoPronto[]> {
  return Promise.all(l.map(async (a, i) => {
    const analise = analisar(a, perfil)
    // Os pontos vêm da própria publicação. Se a página não abrir, fica o resumo já guardado.
    const html = abrir && i < 8 ? await lerHtml(a.url).catch(() => '') : '', topicos = extrairTopicos(html)
    return { ...a, analise, base: extrairBaseLegal(html), topicos: topicos.length ? topicos : a.resumo ? [a.resumo] : [] }
  }))
}
async function pdfEAudio(empresa: string, avisos: AvisoPronto[], urgente: boolean, agora: Date) {
  if (!avisos.length) return
  const d = await destinoVoz(empresa, 'leis'); if (!d) return
  const bytes = new Uint8Array(await (await gerarPdfAvisos(avisos)).arrayBuffer())
  const caminho = `${empresa}/saida/${agora.toISOString().slice(0, 7)}/leis/${crypto.randomUUID()}.pdf`
  const up = await db.storage.from('whatsapp-midia').upload(caminho, bytes, { contentType: 'application/pdf', upsert: false }); if (up.error) throw up.error
  await enfileirarEnvio(empresa, d.canal, { telefone: d.telefone, usuarioId: d.usuarioId, texto: '', arquivo: { caminho, nome: `Mudancas na lei - ${topico(avisos[0]) === 'RH' ? 'RH' : topico(avisos[0]) === 'TRIBUTÁRIO' ? 'Tributario' : 'Tributario e RH'}.pdf` } })
  await pedirAudio(empresa, d, roteiroLeis(d.nome, avisos, urgente, agora), `*${topico(avisos[0])}* · áudio`)
}
/** O que vai por escrito vai também em áudio. É complemento: se a voz falhar, o recado escrito não se repete. */
async function audioNoticias(empresa: string, l: AvisoPronto[], semana: boolean, agora: Date) {
  if (!l.length) return
  try { const d = await destinoVoz(empresa, 'leis'); if (d) await pedirAudio(empresa, d, roteiroNoticias(d.nome, l, semana, agora), semana ? '*RESUMO DA SEMANA* · áudio' : '*NOTÍCIAS* · áudio') } catch (x) { console.error('vigia: áudio não pedido', x) }
}
const CAMPOS = 'id,titulo,url,fonte,nivel,areas,regimes,publicado_em,created_at,resumo'
type Destino = { nome: string; telefone: string }
export async function enviarAvisos(empresa: string, agora = new Date()) {
  const c = await configAvisos(empresa); if (!c.ativo) return 0
  const [d, canal] = await Promise.all([destinoAvisos(empresa, c.usuarioId), canalEnvio(empresa)]); if (!d || !canal) return 0
  const perfil = await perfilEmpresa(empresa)
  const { data, error } = await db.from('vigia_alertas').select(CAMPOS).eq('empresa_id', empresa).is('whatsapp_em', null).in('situacao', ['novo', 'levado']).gte('created_at', c.desde!).order('created_at', { ascending: false }).limit(100)
  if (error) throw error
  const guardado = await db.from('configuracoes_gerais').select('valor').eq('empresa_id', empresa).eq('chave', chaveDia(empresa)).maybeSingle(); if (guardado.error) throw guardado.error
  const hoje = lerDia(guardado.data?.valor, agora), daHora = !hoje && c.hora <= Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(agora))
  const { urgentes, resumo, noticias } = escolherAvisos(c, (data || []) as AlertaAviso[], perfil, agora, !!hoje); let n = 0, doDia = 0
  // Um assunto por mensagem: o que é de RH não vai junto com o que é de imposto.
  const envios = ([['urgente', urgentes], ['resumo', resumo], ['noticia', noticias]] as const).flatMap(([tipo, l]) => porTopico(l).map(([, lista]) => ({ tipo, lista })))
  const faladas: AvisoPronto[] = []
  for (const { tipo, lista } of envios) {
    // Marca antes de mandar: duas rotinas ao mesmo tempo não repetem o aviso.
    const m = await db.from('vigia_alertas').update({ whatsapp_em: agora.toISOString() }).eq('empresa_id', empresa).in('id', lista.map(a => a.id)).is('whatsapp_em', null).select('id')
    if (m.error) throw m.error
    const meus = lista.filter(a => m.data!.some(x => x.id === a.id)); if (!meus.length) continue
    const soNoticia = tipo === 'noticia', prontos = await preparar(meus, perfil, true), manda = (texto: string) => enfileirarEnvio(empresa, canal, { telefone: d.telefone, usuarioId: c.usuarioId, texto })
    try { await manda(soNoticia ? textoNoticias(d.nome, prontos, agora) : textoAviso(d.nome, prontos, tipo === 'urgente', agora)) }
    catch (e) { await db.from('vigia_alertas').update({ whatsapp_em: null }).eq('empresa_id', empresa).in('id', meus.map(a => a.id)); throw e }
    n++; if (tipo !== 'urgente') doDia += meus.length
    if (soNoticia) { faladas.push(...prontos); continue }
    // O recado já está na fila. O que vem depois é complemento: se falhar, o recado não se repete.
    try { if (prontos.length > 1) await manda(textoOQueMudou(prontos)); await manda(textoEscritorio(prontos, perfil)); await pdfEAudio(empresa, prontos, tipo === 'urgente', agora) } catch (x) { console.error('vigia: complemento não enviado', x) }
  }
  // Um áudio só com as notícias de todos os assuntos, para não encher o WhatsApp nem gastar à toa.
  await audioNoticias(empresa, faladas, false, agora)
  // Grava o dia mesmo sem notícia: o que aparecer depois fica para a manhã seguinte.
  if (daHora) {
    const valor = JSON.stringify(novoDia(doDia, agora)), g = guardado.data ? await db.from('configuracoes_gerais').update({ valor, updated_at: agora.toISOString() }).eq('empresa_id', empresa).eq('chave', chaveDia(empresa)).eq('valor', guardado.data.valor) : await db.from('configuracoes_gerais').insert({ chave: chaveDia(empresa), empresa_id: empresa, valor })
    if (g.error && g.error.code !== '23505') throw g.error
  }
  else if (hoje && horaDoLembrete(hoje, agora)) {
    // Só uma rotina manda o lembrete: quem não conseguir trocar o valor, não manda.
    const v = await db.from('configuracoes_gerais').update({ valor: JSON.stringify({ ...hoje, lembrou: true }), updated_at: agora.toISOString() }).eq('empresa_id', empresa).eq('chave', chaveDia(empresa)).eq('valor', guardado.data!.valor).select('chave')
    if (v.error) throw v.error
    if (v.data?.length) { await enfileirarEnvio(empresa, canal, { telefone: d.telefone, usuarioId: c.usuarioId, texto: textoLembrete(d.nome, hoje.quantas, agora) }); n++ }
  }
  return n + await enviarSemana(empresa, c, d, canal, perfil, agora)
}
async function enviarSemana(empresa: string, c: ConfigAvisos, d: Destino, canal: NonNullable<Awaited<ReturnType<typeof canalEnvio>>>, perfil: Perfil, agora: Date) {
  const semana = semanaDoResumo(c, agora); if (!semana) return 0
  const chave = `vigia_semana:${empresa}`, desde = new Date(Math.max(agora.getTime() - 7 * 86400000, Date.parse(c.desde!))).toISOString()
  const antes = await db.from('configuracoes_gerais').select('valor').eq('empresa_id', empresa).eq('chave', chave).maybeSingle(); if (antes.error) throw antes.error
  if (antes.data?.valor === semana) return 0
  const [a, r] = await Promise.all([
    db.from('vigia_alertas').select(CAMPOS).eq('empresa_id', empresa).neq('situacao', 'descartado').gte('created_at', desde).order('created_at', { ascending: false }).limit(60),
    db.from('vigia_rodadas').select('fontes').order('data', { ascending: false }).limit(1).maybeSingle(),
  ])
  if (a.error || r.error) throw a.error || r.error
  const falhas = ((r.data?.fontes || []) as { nome: string; ok: boolean }[]).filter(f => !f.ok).map(f => f.nome)
  // Só uma rotina fica com a semana: quem não conseguir trocar o valor, não manda.
  const vez = antes.data ? await db.from('configuracoes_gerais').update({ valor: semana, updated_at: agora.toISOString() }).eq('empresa_id', empresa).eq('chave', chave).eq('valor', antes.data.valor).select('chave') : await db.from('configuracoes_gerais').insert({ chave, empresa_id: empresa, valor: semana }).select('chave')
  if (vez.error?.code === '23505' || !vez.error && !vez.data?.length) return 0
  if (vez.error) throw vez.error
  const prontos = ((a.data || []) as AlertaAviso[]).map(x => ({ ...x, analise: analisar(x, perfil), topicos: x.resumo ? [x.resumo] : [] }))
  try { await enfileirarEnvio(empresa, canal, { telefone: d.telefone, usuarioId: c.usuarioId, texto: textoSemana(d.nome, prontos, perfil, falhas, agora) }) }
  catch (e) { await db.from('configuracoes_gerais').update({ valor: antes.data?.valor || '' }).eq('empresa_id', empresa).eq('chave', chave).eq('valor', semana); throw e }
  await audioNoticias(empresa, prontos, true, agora)
  return 1
}
