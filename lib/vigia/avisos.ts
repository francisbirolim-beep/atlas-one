// Quando e como avisar as mudanças de lei no WhatsApp. Sem banco: serve para o servidor e os testes.
import type { Area, Regime } from './fontes'
import { saudacao } from '../voz/roteiros'
import { NOME_REGIME, analisar, type Analise, type Perfil } from './perfil'
export type ConfigAvisos = { ativo: boolean; usuarioId: string | null; desde: string | null; hora: number; dia: number }
export type AlertaAviso = { id: string; titulo: string; url: string; fonte: string; nivel: 'info' | 'atencao' | 'urgente'; areas: Area[]; regimes?: Regime[] | null; resumo?: string | null; publicado_em?: string | null; created_at: string }
/** O alerta já com o efeito na empresa e os pontos da publicação. */
export type AvisoPronto = AlertaAviso & { analise: Analise; topicos: string[]; base?: string[] }
export const AVISOS_PADRAO: ConfigAvisos = { ativo: false, usuarioId: null, desde: null, hora: 18, dia: 5 }
export const chaveAvisos = (empresa: string) => `vigia_avisos:${empresa}`
export function lerConfigAvisos(valor: unknown): ConfigAvisos {
  let v: any = null; try { v = typeof valor === 'string' ? JSON.parse(valor) : valor } catch { /* configuração ilegível vale como desligada */ }
  const hora = Number(v?.hora), dia = Number(v?.dia ?? 5)
  return { ativo: v?.ativo === true && typeof v?.usuarioId === 'string' && !Number.isNaN(Date.parse(v?.desde || '')), usuarioId: typeof v?.usuarioId === 'string' ? v.usuarioId : null, desde: typeof v?.desde === 'string' ? v.desde : null, hora: Number.isInteger(hora) && hora >= 7 && hora <= 20 ? hora : 18, dia: Number.isInteger(dia) && dia >= 0 && dia <= 6 ? dia : 5 }
}
const horaLocal = (d: Date, tz = 'America/Sao_Paulo') => Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(d))
/** Urgente sai na hora. Importante espera o resumo do dia. O que não afeta a empresa vai junto uma vez por dia, só para ficar por dentro, num recado separado e curto. */
export function escolherAvisos(c: ConfigAvisos, alertas: AlertaAviso[], perfil: Perfil, agora = new Date(), jaFoiHoje = false) {
  if (!c.ativo || !c.desde) return { urgentes: [], resumo: [], noticias: [] }
  // Só o que apareceu depois de ligar: ligar não despeja o que já estava na tela.
  const novos = alertas.filter(a => Date.parse(a.created_at) >= Date.parse(c.desde!))
  const pega = novos.filter(a => a.nivel !== 'info' && analisar(a, perfil).efeito !== 'nao_afeta'), hora = !jaFoiHoje && horaLocal(agora) >= c.hora
  // Notícia para ficar por dentro: só a dos últimos dois dias, para não chegar coisa velha.
  return { urgentes: pega.filter(a => a.nivel === 'urgente'), resumo: hora ? pega.filter(a => a.nivel === 'atencao') : [], noticias: hora ? novos.filter(a => !pega.includes(a) && agora.getTime() - Date.parse(a.created_at) <= 2 * 86400000) : [] }
}
/** O que já saiu hoje: o resumo e as notícias vão uma vez por dia, na primeira rotina depois da hora escolhida. À tarde vai um lembrete, só se de manhã saiu alguma coisa. */
export type DiaAvisos = { dia: string; em: string; quantas: number; lembrou: boolean }
export const chaveDia = (empresa: string) => `vigia_dia:${empresa}`
export function lerDia(valor: unknown, agora = new Date()): DiaAvisos | null {
  let v: any = null; try { v = typeof valor === 'string' ? JSON.parse(valor) : valor } catch { /* ilegível vale como nada enviado */ }
  return v?.dia === diaLocal(agora) && !Number.isNaN(Date.parse(v?.em)) ? { dia: v.dia, em: v.em, quantas: Number(v.quantas) || 0, lembrou: v.lembrou === true } : null
}
export const novoDia = (quantas: number, agora = new Date()): DiaAvisos => ({ dia: diaLocal(agora), em: agora.toISOString(), quantas, lembrou: false })
export const horaDoLembrete = (d: DiaAvisos | null, agora = new Date()) => !!d && d.quantas > 0 && !d.lembrou && horaLocal(agora) >= 16 && agora.getTime() - Date.parse(d.em) >= 2.5 * 3600000
const diaLocal = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)
const menosDias = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10)
/** Data do resumo da semana que já pode sair. Se a rotina falhou no dia, ainda vale nos dois dias seguintes. */
export function semanaDoResumo(c: ConfigAvisos, agora = new Date()): string | null {
  if (!c.ativo || !c.desde) return null
  const hoje = diaLocal(agora)
  for (let n = 0; n <= 2; n++) {
    const d = menosDias(hoje, n)
    if (new Date(d + 'T12:00:00Z').getUTCDay() === c.dia) return (n > 0 || horaLocal(agora) >= c.hora) && d >= diaLocal(new Date(c.desde)) ? d : null
  }
  return null
}

// Os textos são de recado comum, para ler e encaminhar. Não levam assinatura e não dizem ser de ninguém.
const primeiro = (n: string) => { const p = (n || '').trim().split(/\s+/)[0] || ''; return p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : '' }
const limpo = (t: string) => t.replace(/^\d{2}\/\d{2}\/\d{4}\s+/, '').replace(/\*/g, '').trim()
const br = (d?: string | null) => d ? d.slice(0, 10).split('-').reverse().join('/') : ''
const oi = (nome: string, agora: Date) => `${primeiro(nome) ? `Ô ${primeiro(nome)}` : 'Oi'}, ${saudacao(agora)}! Tudo certo aí?`
const assunto = (l: AlertaAviso[]) => { const r = l.some(a => a.areas.includes('rh')), t = l.some(a => a.areas.includes('tributario')); return r && t ? 'impostos e funcionários' : r ? 'funcionários' : 'impostos' }
/** O assunto no alto de cada mensagem, para achar pela busca do WhatsApp. Cada mensagem leva um assunto só. */
export const topico = (a: Pick<AlertaAviso, 'areas'>) => a.areas.includes('rh') ? (a.areas.includes('tributario') ? 'TRIBUTÁRIO E RH' : 'RH') : 'TRIBUTÁRIO'
export function porTopico<T extends Pick<AlertaAviso, 'areas'>>(l: T[]): [string, T[]][] {
  const m = new Map<string, T[]>(); for (const a of l) m.set(topico(a), [...(m.get(topico(a)) || []), a])
  return [...m]
}
const efeito = (a: AvisoPronto) => `${a.analise.efeito === 'afeta' ? 'Pode afetar vocês' : 'Vale conferir'}: ${a.analise.porque}`
const MAX = 6
const comDe = (b: string) => /^(art|Ato|Decreto)/.test(b) ? `no ${b}` : `na ${b}`
export const ondeEsta = (base?: string[]) => base?.length ? `Isso está ${base.map(comDe).join(' e ')}.` : ''
const pontos = (a: AvisoPronto) => (a.topicos.length ? a.topicos : a.resumo ? [a.resumo] : []).map(t => `• ${t}`).join('\n')
const FECHO = 'Antes de mexer em qualquer coisa, dá um toque no contador ou no advogado, beleza?'
/** Uma mudança só vira um recado completo, bom de encaminhar. Várias viram uma lista, e o detalhe vai em seguida. */
export function textoAviso(nome: string, l: AvisoPronto[], urgente: boolean, agora = new Date()): string {
  const topo = `*${topico(l[0])}*${urgente ? ' · com prazo' : ''}`, a = l[0]
  if (l.length === 1) return [topo, oi(nome, agora),
    `${a.fonte === 'Portal do Simples Nacional' || a.fonte === 'eSocial' ? `Saiu no ${a.fonte}` : 'Saiu uma mudança'} e achei melhor já te avisar, porque ${a.analise.efeito === 'afeta' ? 'pode pegar vocês' : 'vale uma conferida'}${urgente ? ' e tem prazo ou já começa a valer' : ''}.`,
    `*${limpo(a.titulo)}*\n${a.analise.porque[0].toUpperCase() + a.analise.porque.slice(1)}`, pontos(a) && `O que mudou:\n${pontos(a)}`, ondeEsta(a.base), `${FECHO}\n\n${a.fonte}${a.publicado_em ? `, ${br(a.publicado_em)}` : ''}\n${a.url}`].filter(Boolean).join('\n\n').slice(0, 3800)
  const itens = l.slice(0, MAX).map((x, i) => `*${i + 1}. ${limpo(x.titulo)}*\n${efeito(x)}\n${x.url}`)
  if (l.length > MAX) itens.push(`Tem mais ${l.length - MAX} no PDF.`)
  return [topo, `${oi(nome, agora)} Saíram ${l.length} mudanças de ${assunto(l)} e achei melhor já te avisar, porque podem pegar vocês${urgente ? ' e têm prazo ou já começam a valer' : ''}.`, ...itens, `Já te mando o que mudou em cada uma. ${FECHO}`].join('\n\n').slice(0, 3800)
}
export function textoOQueMudou(l: AvisoPronto[]): string {
  return [`*${topico(l[0])}* · o que mudou`, ...l.slice(0, MAX).map((a, i) => [`*${i + 1}. ${limpo(a.titulo)}*`, pontos(a), ondeEsta(a.base), `Fonte: ${a.fonte}${a.publicado_em ? `, ${br(a.publicado_em)}` : ''}`].filter(Boolean).join('\n'))].join('\n\n').slice(0, 3800)
}
/** O que não afeta a empresa, ou é só para saber: curto, sem pressa e sem PDF. */
export function textoNoticias(nome: string, l: AvisoPronto[], agora = new Date()): string {
  return [`*${topico(l[0])}* · notícias`, `${oi(nome, agora)} Só para você ficar por dentro do que saiu de ${assunto(l)}. Pode ler com calma, não tem nada urgente.`, ...l.slice(0, MAX).map(a => `• ${limpo(a.titulo)}\n  ${a.analise.efeito === 'nao_afeta' ? `Não afeta vocês: ${a.analise.porque}` : a.analise.porque[0].toUpperCase() + a.analise.porque.slice(1)}\n  ${a.fonte}: ${a.url}`), ...(l.length > MAX ? [`E mais ${l.length - MAX}, que entram no resumo da semana.`] : [])].join('\n\n').slice(0, 3800)
}
export const textoLembrete = (nome: string, quantas: number, agora = new Date()) => `*NOTÍCIAS* · lembrete\n\n${primeiro(nome) ? `Ô ${primeiro(nome)}` : 'Oi'}, ${saudacao(agora)}! Já deu uma olhada ${quantas === 1 ? 'na novidade que te mandei hoje? É rapidinho.' : `nas ${quantas} novidades que te mandei hoje? É rapidinho.`}`
/** Escrito em primeira pessoa porque é o dono quem encaminha ao escritório. */
export function textoEscritorio(l: AvisoPronto[], perfil: Perfil): string {
  const um = l.length === 1
  return `Oi, tudo bem? Vi que ${um ? 'mudou uma coisa' : 'mudaram umas coisas'} na lei e queria que você desse uma olhada para mim. A empresa está no ${NOME_REGIME[perfil.regime]}.\n\n${l.slice(0, MAX).map(a => `${limpo(a.titulo)}\n${a.url}`).join('\n\n')}\n\nIsso afeta a gente? Tem alguma coisa para fazer, e até quando?`
}
export function textoSemana(nome: string, l: AvisoPronto[], perfil: Perfil, falhas: string[] = [], agora = new Date()): string {
  const regime = NOME_REGIME[perfil.regime]
  const de = (e: Analise['efeito']) => l.filter(a => a.analise.efeito === e), sim = de('afeta'), ver = de('conferir'), nao = de('nao_afeta')
  const bloco = (t: string, x: AvisoPronto[], link: boolean) => x.length ? [`*${t}*\n${x.slice(0, MAX).map(a => `• *${topico(a)}*: ${limpo(a.titulo)}\n  ${a.analise.porque[0].toUpperCase() + a.analise.porque.slice(1)}${link ? `\n  ${a.url}` : ''}`).join('\n')}${x.length > MAX ? `\nE mais ${x.length - MAX}.` : ''}`] : []
  const abre = !l.length ? `${oi(nome, agora)} Esta semana não saiu novidade de impostos nem de funcionários nas fontes que a gente acompanha.`
    : `${oi(nome, agora)} Segue o resumo da semana. ${l.length === 1 ? 'Saiu uma novidade' : `Saíram ${l.length} novidades`} de ${assunto(l)}. ${sim.length ? `Para quem está no ${regime}, ${sim.length === 1 ? 'tem uma que pode afetar' : `tem ${sim.length} que podem afetar`} vocês.` : ver.length ? `Nenhuma é direto do ${regime}, mas ${ver.length === 1 ? 'tem uma que vale' : `tem ${ver.length} que vale`} conferir.` : `Para o ${regime}, não apareceu nada para correr atrás.`}`
  return ['*RESUMO DA SEMANA*', abre, ...bloco('Pode afetar vocês', sim, true), ...bloco('Vale conferir com o contador', ver, true), ...bloco('Não é para vocês', nao, false), ...(falhas.length ? [`Não deu para abrir ${falhas.join(', ')} nos últimos dias, então pode ter saído algo lá.`] : [])].join('\n\n').slice(0, 3800)
}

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
