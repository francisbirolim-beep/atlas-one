// Quando e como avisar as mudanças de lei no WhatsApp. Sem banco: serve para o servidor e os testes.
import type { Area } from './fontes'
export type ConfigAvisos = { ativo: boolean; usuarioId: string | null; desde: string | null; hora: number }
export type AlertaAviso = { id: string; titulo: string; url: string; fonte: string; nivel: 'info' | 'atencao' | 'urgente'; areas: Area[]; publicado_em?: string | null; created_at: string }
export const AVISOS_PADRAO: ConfigAvisos = { ativo: false, usuarioId: null, desde: null, hora: 18 }
export const chaveAvisos = (empresa: string) => `vigia_avisos:${empresa}`
export function lerConfigAvisos(valor: unknown): ConfigAvisos {
  let v: any = null; try { v = typeof valor === 'string' ? JSON.parse(valor) : valor } catch { /* configuração ilegível vale como desligada */ }
  const hora = Number(v?.hora)
  return { ativo: v?.ativo === true && typeof v?.usuarioId === 'string' && !Number.isNaN(Date.parse(v?.desde || '')), usuarioId: typeof v?.usuarioId === 'string' ? v.usuarioId : null, desde: typeof v?.desde === 'string' ? v.desde : null, hora: Number.isInteger(hora) && hora >= 7 && hora <= 20 ? hora : 18 }
}
const horaLocal = (d: Date, tz = 'America/Sao_Paulo') => Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(d))
/** Urgente sai na hora. Importante espera o resumo do dia. Simples nunca sai: fica só na tela. */
export function escolherAvisos(c: ConfigAvisos, alertas: AlertaAviso[], agora = new Date()) {
  if (!c.ativo || !c.desde) return { urgentes: [], resumo: [] }
  // Só o que apareceu depois de ligar: ligar não despeja o que já estava na tela.
  const novos = alertas.filter(a => Date.parse(a.created_at) >= Date.parse(c.desde!))
  return { urgentes: novos.filter(a => a.nivel === 'urgente'), resumo: horaLocal(agora) >= c.hora ? novos.filter(a => a.nivel === 'atencao') : [] }
}
const MAX = 8
const linhas = (l: AlertaAviso[]) => [...l.slice(0, MAX).map(a => `• ${a.titulo}\n${a.areas.map(x => x === 'rh' ? 'RH' : 'Impostos').join(' e ')} · ${a.fonte}\n${a.url}`), ...(l.length > MAX ? [`E mais ${l.length - MAX} no Atlas.`] : [])].join('\n\n')
const RODAPE = 'Veja em Jurídico e Fiscal, no Atlas. Confirme com o contador ou o advogado antes de mudar alguma coisa.'
export const textoUrgente = (l: AlertaAviso[]) => `🔴 *Atlas · Mudança urgente*\nTem prazo ou começa a valer.\n\n${linhas(l)}\n\n${RODAPE}`
export const textoResumo = (l: AlertaAviso[]) => `*Atlas · Resumo do dia, leis e impostos*\n\n${linhas(l)}\n\n${RODAPE}`

/** "O que mudou este mês?": responde pelo que o vigia já guardou, sem IA e sem custo. */
export function periodoPergunta(pergunta: string, agora = new Date()): { nome: string; desde: string; area: Area | null } | null {
  const t = pergunta.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (!/\b(mudou|mudaram|mudancas?|novidades?|saiu|sairam|novo|novos|novas)\b/.test(t)) return null
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora), menos = (n: number) => new Date(Date.parse(hoje + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10)
  const area: Area | null = /\b(rh|trabalhist\w*|funcionari\w*|colaborador\w*)\b/.test(t) ? 'rh' : /\b(imposto\w*|tribut\w*|fisca\w*|simples)\b/.test(t) ? 'tributario' : null
  if (/\bhoje\b/.test(t)) return { nome: 'hoje', desde: hoje, area }
  if (/\bsemana\b/.test(t)) return { nome: 'nos últimos 7 dias', desde: menos(7), area }
  if (/\bmes\b/.test(t)) return { nome: 'neste mês', desde: hoje.slice(0, 8) + '01', area }
  return null
}
