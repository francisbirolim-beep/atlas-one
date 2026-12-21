// IA do setor ensinando o processo: responde "como faço…", "passo a passo…" com as trilhas do Atlas Academy.
// Não chama modelo de IA (custo zero). Publicado vale para todos; rascunho só aparece para Master/gerente.
import { supabaseAdmin } from '../supabaseAdmin'
import type { AIModulo } from './types'
import { especialistaDoModulo } from './specialists'

export type PassoAcademy = { titulo: string; descricao?: string; responsavel?: string; decisao?: string; sim?: string; nao?: string }
export type ProcessoAcademy = { id: string; titulo: string; resumo: string; setor: string; rascunho: boolean; passos: PassoAcademy[]; video_url?: string | null }

const normalizar = (t: string) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const IGNORAR = new Set(['como', 'faco', 'fazer', 'faz', 'passo', 'processo', 'ensina', 'ensinar', 'me', 'um', 'uma', 'o', 'a', 'de', 'do', 'da', 'no', 'na', 'para', 'pra', 'eu', 'que', 'qual', 'e', 'atlas', 'sistema', 'funciona', 'procedimento', 'explica', 'explique', 'mostra', 'mostre', 'tutorial', 'trilha'])

export function ehPerguntaProcesso(pergunta: string) {
  const t = normalizar(pergunta)
  return /\b(como (eu )?(faco|fazer|faz|lanco|lancar|cadastro|cadastrar|registro|registrar|abro|abrir|crio|criar|dou|dar)|passo a passo|qual (e )?o processo|me ensina|ensina(r)? (a|o|como)|procedimento|tutorial|trilha)\b/.test(t)
}

function passosDe(v: unknown): PassoAcademy[] {
  return (Array.isArray(v) ? v : []).map((p: any) => ({
    titulo: String(p?.titulo || '').trim(), descricao: String(p?.descricao || '').trim() || undefined,
    responsavel: String(p?.responsavel || '').trim() || undefined, decisao: String(p?.decisao || '').trim() || undefined,
    sim: String(p?.sim || '').trim() || undefined, nao: String(p?.nao || '').trim() || undefined,
  })).filter(p => p.titulo)
}

export function textoDoProcesso(p: ProcessoAcademy) {
  const linhas = [`Passo a passo: ${p.titulo}${p.rascunho ? ' (rascunho, ainda não revisado no Atlas Academy)' : ''}`]
  if (p.resumo) linhas.push(p.resumo)
  p.passos.forEach((s, i) => {
    linhas.push(`${i + 1}. ${s.titulo}${s.responsavel ? ` — ${s.responsavel}` : ''}`)
    if (s.descricao) linhas.push(`   ${s.descricao}`)
    if (s.decisao) linhas.push(`   Decisão: ${s.decisao}${s.sim ? ` · Se sim: ${s.sim}` : ''}${s.nao ? ` · Se não: ${s.nao}` : ''}`)
  })
  if (p.video_url) linhas.push(`Vídeo: ${p.video_url}`)
  return linhas.join('\n')
}

/** Procura no Academy o processo que responde a pergunta, priorizando o setor do especialista. */
export async function responderProcessoAcademy(p: { empresaId: string; role: string; modulo: AIModulo; pergunta: string }): Promise<{ texto: string; processo: ProcessoAcademy | null } | null> {
  if (!ehPerguntaProcesso(p.pergunta)) return null
  const gestor = p.role === 'master' || p.role === 'acesso_total'
  const [{ data: setores }, { data: processos }] = await Promise.all([
    supabaseAdmin.from('academy_setores').select('id,nome,setores_atlas').eq('empresa_id', p.empresaId).eq('ativo', true),
    supabaseAdmin.from('academy_processos').select('id,setor_id,titulo,resumo,passos,video_url,restrito,status').eq('empresa_id', p.empresaId).limit(1000),
  ])
  // Rascunho também entra na busca: para quem não é gestor, a resposta só avisa que o passo a passo está em revisão.
  const visiveis = (processos || []).filter((x: any) => !x.restrito || p.role === 'master')
  if (!visiveis.length) return null
  const esp = especialistaDoModulo(p.modulo)
  const nomeSetor = new Map((setores || []).map((s: any) => [s.id, String(s.nome || '')]))
  const doSetor = new Set((setores || []).filter((s: any) => (Array.isArray(s.setores_atlas) ? s.setores_atlas : []).some((id: string) => esp?.setorIds.includes(id)) || normalizar(s.nome).includes(normalizar(esp?.nome.replace(/^Atlas\s+/, '') || '#'))).map((s: any) => s.id))
  const palavras = normalizar(p.pergunta).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(w => w.length >= 3 && !IGNORAR.has(w))
  const pontuar = (x: any) => {
    const alvo = normalizar(`${x.titulo} ${x.resumo || ''}`)
    const base = palavras.filter(w => alvo.includes(w) || alvo.includes(w.replace(/s$/, ''))).length
    return base * 10 + (doSetor.has(x.setor_id) ? 3 : 0) + (passosDe(x.passos).length ? 1 : 0)
  }
  const ordenados = visiveis.map((x: any) => ({ x, pts: pontuar(x) })).sort((a, b) => b.pts - a.pts)
  const melhor = ordenados[0]
  if (!melhor || melhor.pts < 10) {
    const doModulo = visiveis.filter((x: any) => doSetor.has(x.setor_id) && (gestor || x.status === 'publicado')).slice(0, 12)
    if (!doModulo.length) return null
    return { texto: `Não achei um processo no Atlas Academy com esse assunto. Os processos deste setor são:\n${doModulo.map((x: any) => '• ' + x.titulo).join('\n')}\n\nPergunte "como faço" + o nome de um deles.`, processo: null }
  }
  if (melhor.x.status !== 'publicado' && !gestor) return { texto: `O passo a passo "${melhor.x.titulo}" está no Atlas Academy, mas ainda está em revisão pelo gestor. Assim que for publicado, eu explico aqui.`, processo: null }
  const proc: ProcessoAcademy = { id: melhor.x.id, titulo: melhor.x.titulo, resumo: String(melhor.x.resumo || ''), setor: nomeSetor.get(melhor.x.setor_id) || '', rascunho: melhor.x.status !== 'publicado', passos: passosDe(melhor.x.passos), video_url: melhor.x.video_url }
  if (!proc.passos.length) return { texto: `O processo "${proc.titulo}" existe no Atlas Academy (${proc.setor}), mas os passos ainda não foram escritos.${gestor ? ' Dá para preencher em Academy.' : ' Peça ao gestor para preencher no Academy.'}`, processo: null }
  return { texto: textoDoProcesso(proc), processo: proc }
}
