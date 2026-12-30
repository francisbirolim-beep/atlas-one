import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { enviarAvisos, perfilEmpresa } from './avisosServidor'
import { lerHtml } from './ler'
import { analisar } from './perfil'
import { FONTES_VIGIA, extrairFeed, extrairPublicacoes, extrairResumo, semRepetidas, type FonteVigia, type Publicacao } from './fontes'

export type SaudeFonte = { id: string; nome: string; url: string; ok: boolean; encontradas: number; erro?: string }
const hojeBR = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())

async function lerFonte(f: FonteVigia): Promise<{ saude: SaudeFonte; itens: Publicacao[] }> {
  try {
    const html = await lerHtml(f.url, f.rss), itens = f.rss ? extrairFeed(html, f) : extrairPublicacoes(html, f)
    // Página que abre mas não traz nenhum link de notícia mudou de formato: precisa aparecer como falha.
    const temLista = f.rss ? /<item\b/i.test(html) : [...html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].some(m => { try { return f.link.test(new URL(m[1], f.url).toString()) } catch { return false } })
    return { itens, saude: { id: f.id, nome: f.nome, url: f.url, ok: temLista, encontradas: itens.length, ...(temLista ? {} : { erro: 'A página abriu, mas a lista de notícias não foi reconhecida.' }) } }
  } catch (e) { return { itens: [], saude: { id: f.id, nome: f.nome, url: f.url, ok: false, encontradas: 0, erro: e instanceof Error ? e.message.slice(0, 150) : 'Falha' } } }
}

// Consulta as fontes uma vez e grava o que for novo para cada empresa que tem Master. Avisa no sino do Atlas.
export async function rodarVigia(somenteEmpresa?: string) {
  const leituras = await Promise.all(FONTES_VIGIA.map(lerFonte))
  const saude = leituras.map(l => l.saude), corte = new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10)
  const itens = semRepetidas(leituras.flatMap(l => l.itens).filter(i => !i.publicado_em || i.publicado_em >= corte))
  const rodada = await supabaseAdmin.from('vigia_rodadas').upsert({ data: hojeBR(), fontes: saude, updated_at: new Date().toISOString() }, { onConflict: 'data' })
  if (rodada.error) throw rodada.error
  let q = supabaseAdmin.from('usuarios').select('id,empresa_id').eq('role', 'master').not('empresa_id', 'is', null)
  if (somenteEmpresa) q = q.eq('empresa_id', somenteEmpresa)
  const { data: masters, error } = await q
  if (error) throw error
  const empresas = [...new Set((masters || []).map(m => m.empresa_id as string))], resumos = new Map<string, string | null>()
  let novosTotal = 0
  for (const empresa_id of empresas) {
    if (!itens.length) break
    const { data: ja, error: e1 } = await supabaseAdmin.from('vigia_alertas').select('chave').eq('empresa_id', empresa_id).in('chave', itens.map(i => i.chave))
    if (e1) throw e1
    const tem = new Set((ja || []).map(x => x.chave)), novos = itens.filter(i => !tem.has(i.chave))
    if (!novos.length) continue
    for (const n of novos.filter(x => x.nivel !== 'info').slice(0, 12)) if (!resumos.has(n.url)) resumos.set(n.url, await lerHtml(n.url).then(extrairResumo).catch(() => null))
    const { error: e2 } = await supabaseAdmin.from('vigia_alertas').upsert(novos.map(n => ({ ...n, empresa_id, resumo: resumos.get(n.url) ?? null })), { onConflict: 'empresa_id,chave', ignoreDuplicates: true })
    if (e2) throw e2
    novosTotal += novos.length
    // O sino só toca pelo que pode ter efeito nesta empresa. O restante fica na tela, com o motivo.
    const perfil = await perfilEmpresa(empresa_id)
    const importantes = novos.filter(n => n.nivel !== 'info' && analisar({ ...n, resumo: resumos.get(n.url) }, perfil).efeito !== 'nao_afeta')
    if (!importantes.length) continue
    const { error: e3 } = await supabaseAdmin.from('notificacoes').insert((masters || []).filter(m => m.empresa_id === empresa_id).map(m => ({
      empresa_id, usuario_id: m.id, categoria: 'operacao', tipo: 'vigia_leis', titulo: importantes.length === 1 ? 'Mudança de lei para ver com o contador' : `${importantes.length} mudanças de lei para ver com o contador`,
      mensagem: importantes.slice(0, 3).map(n => n.titulo).join(' | ').slice(0, 500), href: '/juridico', origem_tipo: 'vigia_alertas', origem_id: `${empresa_id}:${importantes[0].chave.slice(-80)}:${hojeBR()}`, push_status: 'pendente',
    })))
    if (e3) console.error('vigia: aviso não registrado', e3.message)
  }
  // Fora do laço: o resumo do dia sai mesmo quando a última consulta não achou nada novo.
  let avisos = 0
  for (const empresa_id of empresas) avisos += await enviarAvisos(empresa_id).catch(e => { console.error('vigia: aviso no WhatsApp', empresa_id, e); return 0 })
  return { fontes: saude, empresas: empresas.length, novos: novosTotal, avisos }
}
