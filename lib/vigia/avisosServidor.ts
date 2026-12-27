import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { enfileirarEnvio } from '@/lib/whatsappAvisos'
import { destinoVoz, pedirAudio } from '@/lib/voz/relatorios'
import { roteiroLeis } from '@/lib/voz/roteiros'
import { gerarPdfAvisos, type AlertaPdf } from './pdf'
import { chaveAvisos, escolherAvisos, lerConfigAvisos, textoResumo, textoUrgente, type AlertaAviso, type ConfigAvisos } from './avisos'

export async function configAvisos(empresa: string): Promise<ConfigAvisos> {
  const { data, error } = await db.from('configuracoes_gerais').select('valor').eq('empresa_id', empresa).eq('chave', chaveAvisos(empresa)).maybeSingle()
  if (error) throw error
  return lerConfigAvisos(data?.valor)
}
export async function salvarAvisos(empresa: string, c: ConfigAvisos) {
  const { error } = await db.from('configuracoes_gerais').upsert({ chave: chaveAvisos(empresa), empresa_id: empresa, valor: JSON.stringify(c), updated_at: new Date().toISOString() }, { onConflict: 'chave' })
  if (error) throw error
}
/** Sai pelo número da empresa para o particular que a própria pessoa confirmou. É notícia pública, sem dado da empresa. */
export async function destinoAvisos(empresa: string, usuarioId: string | null) {
  if (!usuarioId) return null
  const [u, p, c] = await Promise.all([
    db.from('usuarios').select('id,role').eq('empresa_id', empresa).eq('id', usuarioId).maybeSingle(),
    db.from('whatsapp_pessoas').select('telefone').eq('empresa_id', empresa).eq('usuario_id', usuarioId).maybeSingle(),
    db.from('atendimento_whatsapp_canais').select('id').eq('empresa_id', empresa).eq('principal', true).eq('ativo', true).maybeSingle(),
  ])
  for (const r of [u, p, c]) if (r.error) throw r.error
  return u.data?.role === 'master' && p.data?.telefone && c.data ? { canal: c.data.id as string, telefone: p.data.telefone as string } : null
}
async function pdfEAudio(empresa: string, alertas: AlertaAviso[], urgente: boolean, agora: Date) {
  const d = await destinoVoz(empresa, 'leis'); if (!d) return
  const bytes = new Uint8Array(await (await gerarPdfAvisos(alertas as (AlertaAviso & AlertaPdf)[])).arrayBuffer())
  const caminho = `${empresa}/saida/${agora.toISOString().slice(0, 7)}/leis/${crypto.randomUUID()}.pdf`
  const up = await db.storage.from('whatsapp-midia').upload(caminho, bytes, { contentType: 'application/pdf', upsert: false }); if (up.error) throw up.error
  await enfileirarEnvio(empresa, d.canal, { telefone: d.telefone, usuarioId: d.usuarioId, texto: 'Mudanças de lei', arquivo: { caminho, nome: 'Mudancas de lei.pdf' } })
  await pedirAudio(empresa, d, roteiroLeis(d.nome, alertas, urgente))
}
export async function enviarAvisos(empresa: string, agora = new Date()) {
  const c = await configAvisos(empresa); if (!c.ativo) return 0
  const d = await destinoAvisos(empresa, c.usuarioId); if (!d) return 0
  const { data, error } = await db.from('vigia_alertas').select('id,titulo,url,fonte,nivel,areas,publicado_em,created_at,resumo').eq('empresa_id', empresa).is('whatsapp_em', null).in('nivel', ['urgente', 'atencao']).in('situacao', ['novo', 'levado']).gte('created_at', c.desde!).order('created_at').limit(100)
  if (error) throw error
  const { urgentes, resumo } = escolherAvisos(c, (data || []) as AlertaAviso[], agora); let n = 0
  for (const [lista, texto] of [[urgentes, textoUrgente], [resumo, textoResumo]] as const) {
    if (!lista.length) continue
    // Marca antes de mandar: duas rotinas ao mesmo tempo não repetem o aviso.
    const m = await db.from('vigia_alertas').update({ whatsapp_em: agora.toISOString() }).eq('empresa_id', empresa).in('id', lista.map(a => a.id)).is('whatsapp_em', null).select('id')
    if (m.error) throw m.error
    const meus = lista.filter(a => m.data!.some(x => x.id === a.id)); if (!meus.length) continue
    const e = await db.from('whatsapp_envios').insert({ empresa_id: empresa, canal_principal_id: d.canal, origem: 'aviso', usuario_id: c.usuarioId, telefone: d.telefone, texto: texto(meus) })
    if (e.error) { await db.from('vigia_alertas').update({ whatsapp_em: null }).eq('empresa_id', empresa).in('id', meus.map(a => a.id)); throw e.error }
    n++
    // PDF e áudio são complemento, para quem ligou. O aviso escrito já está na fila e não depende deles.
    await pdfEAudio(empresa, meus, lista === urgentes, agora).catch(x => console.error('vigia: PDF e áudio não enviados', x))
  }
  return n
}
