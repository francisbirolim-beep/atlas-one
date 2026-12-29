// Horário de trabalho do colaborador: contas e conferências, sem banco e sem tela.
export type DiaJornada = { trabalha: boolean; entrada: string; saida: string; intervalo_min: number; intervalo_inicio: string }
export type Jornada = { id: string; rh_pessoa_id: string; vigente_desde: string; turno_id: string | null; turno_nome: string | null; dias: DiaJornada[]; tolerancia_min: number; motivo: string | null; criado_por_nome?: string | null; created_at?: string }
export type Turno = { id: string; nome: string; dias: DiaJornada[]; tolerancia_min: number; ativo: boolean }

// Posição 0 = domingo, igual ao getDay().
export const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
export const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0]
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/
const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
const FOLGA: DiaJornada = { trabalha: false, entrada: '', saida: '', intervalo_min: 0, intervalo_inicio: '' }

export function semanaPadrao(entrada = '', saida = '', intervalo = 60): DiaJornada[] {
  return DIAS_SEMANA.map((_, i) => i >= 1 && i <= 5 ? { trabalha: true, entrada, saida, intervalo_min: intervalo, intervalo_inicio: '' } : { ...FOLGA })
}

// Horário igual em todos os dias de trabalho: a tela pede uma vez só.
export function diasIguais(dias: DiaJornada[]) {
  const t = dias.filter(d => d.trabalha)
  return t.every(d => d.entrada === t[0].entrada && d.saida === t[0].saida && d.intervalo_min === t[0].intervalo_min && d.intervalo_inicio === t[0].intervalo_inicio)
}
export const mudarTodos = (dias: DiaJornada[], m: Partial<DiaJornada>) => dias.map(d => d.trabalha ? { ...d, ...m } : d)
export const diaIncompleto = (d: DiaJornada) => d.trabalha && (!HORA.test(d.entrada) || !HORA.test(d.saida))
export function voltaAlmoco(d: DiaJornada) {
  if (!HORA.test(d.intervalo_inicio) || !Number.isInteger(d.intervalo_min) || d.intervalo_min < 0) return ''
  const m = (minutos(d.intervalo_inicio) + d.intervalo_min) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
export function minutosAteVolta(inicio: string, volta: string): number | null {
  return HORA.test(inicio) && HORA.test(volta) ? (minutos(volta) - minutos(inicio) + 1440) % 1440 : null
}
export function nomeSugerido(dias: DiaJornada[]) {
  const d = dias.find(x => x.trabalha)
  return d && !diaIncompleto(d) && diasIguais(dias) ? `${d.entrada} às ${d.saida}` : ''
}

// Saída menor que a entrada significa que o turno termina no dia seguinte.
function permanencia(d: DiaJornada) {
  if (!HORA.test(d.entrada) || !HORA.test(d.saida)) return 0
  const m = minutos(d.saida) - minutos(d.entrada)
  return m > 0 ? m : m + 1440
}
export const minutosDia = (d: DiaJornada) => d.trabalha ? Math.max(0, permanencia(d) - d.intervalo_min) : 0
export const minutosSemana = (dias: DiaJornada[]) => dias.reduce((t, d) => t + minutosDia(d), 0)
export function formatarMinutos(m: number) {
  const h = Math.floor(m / 60), r = m % 60
  return h && r ? `${h}h${String(r).padStart(2, '0')}` : h ? `${h}h` : `${r}min`
}
export function resumoJornada(dias: DiaJornada[]) {
  const t = dias.filter(d => d.trabalha)
  if (!t.length) return 'Sem dia de trabalho'
  const iguais = t.every(d => d.entrada === t[0].entrada && d.saida === t[0].saida && d.intervalo_min === t[0].intervalo_min)
  return `${iguais ? `${t[0].entrada} às ${t[0].saida}, intervalo de ${formatarMinutos(t[0].intervalo_min)}` : 'Horário varia por dia'} · ${formatarMinutos(minutosSemana(dias))} por semana`
}

// Nome do turno e horário, sem repetir quando o nome já é o próprio horário.
export function rotuloHorario(j: { turno_nome: string | null; dias: DiaJornada[] }) {
  const r = resumoJornada(j.dias)
  return j.turno_nome && !r.startsWith(j.turno_nome) ? `${j.turno_nome} · ${r}` : r
}

export function lerDias(v: unknown): { dias?: DiaJornada[]; erro?: string } {
  if (!Array.isArray(v) || v.length !== 7) return { erro: 'Informe os sete dias da semana.' }
  const dias: DiaJornada[] = []
  for (let i = 0; i < 7; i++) {
    const d = v[i] || {}, nome = DIAS_SEMANA[i]
    if (d.trabalha !== true) { dias.push({ ...FOLGA }); continue }
    const dia: DiaJornada = { trabalha: true, entrada: String(d.entrada ?? ''), saida: String(d.saida ?? ''), intervalo_min: Number(d.intervalo_min ?? 0), intervalo_inicio: String(d.intervalo_inicio ?? '') }
    if (!HORA.test(dia.entrada) || !HORA.test(dia.saida)) return { erro: `${nome}: informe a entrada e a saída.` }
    if (dia.entrada === dia.saida) return { erro: `${nome}: a entrada e a saída estão iguais.` }
    if (!Number.isInteger(dia.intervalo_min) || dia.intervalo_min < 0 || dia.intervalo_min >= permanencia(dia)) return { erro: `${nome}: intervalo inválido.` }
    if (dia.intervalo_inicio) {
      if (!HORA.test(dia.intervalo_inicio)) return { erro: `${nome}: início do intervalo inválido.` }
      const inicio = (minutos(dia.intervalo_inicio) - minutos(dia.entrada) + 1440) % 1440
      if (inicio + dia.intervalo_min > permanencia(dia)) return { erro: `${nome}: o intervalo fica fora do horário de trabalho.` }
    }
    dias.push(dia)
  }
  if (!dias.some(d => d.trabalha)) return { erro: 'Marque pelo menos um dia de trabalho.' }
  return { dias }
}

export function lerTolerancia(v: unknown): number | null {
  const n = Number(v ?? 5)
  return v !== '' && Number.isInteger(n) && n >= 0 && n <= 15 ? n : null
}
export function dataValida(v: string) {
  const d = new Date(v + 'T12:00:00Z')
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}
export const hojeBrasil = (agora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora)

// Limites conforme a base do Vigia de leis (lib/vigia/base.ts, itens 6x1 e 40h).
export function limiteSemanalHoras(data: string) { return data >= '2027-12-16' ? 40 : data >= '2026-12-16' ? 42 : 44 }

// Avisos para conferir com o contador ou advogado. Não impedem salvar: acordo ou convenção pode mudar a regra.
export function avisosJornada(dias: DiaJornada[], tolerancia: number, desde: string): string[] {
  const avisos: string[] = [], limite = limiteSemanalHoras(desde), semana = minutosSemana(dias)
  if (semana > limite * 60) avisos.push(`A semana soma ${formatarMinutos(semana)} e o limite em ${desde.split('-').reverse().join('/')} é de ${limite} horas.`)
  if (desde >= '2026-12-16' && dias.filter(d => d.trabalha).length > 5) avisos.push('São mais de cinco dias de trabalho. A regra atual pede duas folgas por semana.')
  const nomes = (f: (d: DiaJornada) => boolean) => dias.map((d, i) => d.trabalha && f(d) ? DIAS_SEMANA[i] : '').filter(Boolean).join(', ')
  const curto = nomes(d => minutosDia(d) > 360 && d.intervalo_min < 60), quinze = nomes(d => minutosDia(d) > 240 && minutosDia(d) <= 360 && d.intervalo_min < 15), longo = nomes(d => d.intervalo_min > 120), extenso = nomes(d => minutosDia(d) > 600)
  if (curto) avisos.push(`Intervalo menor que 1 hora em jornada acima de 6 horas: ${curto}.`)
  if (quinze) avisos.push(`Intervalo menor que 15 minutos em jornada acima de 4 horas: ${quinze}.`)
  if (longo) avisos.push(`Intervalo maior que 2 horas precisa de acordo por escrito: ${longo}.`)
  if (extenso) avisos.push(`Mais de 10 horas no dia: ${extenso}.`)
  if (tolerancia > 5) avisos.push('A CLT desconsidera até 5 minutos por batida, com máximo de 10 por dia. Tolerância maior depende de convenção ou acordo coletivo.')
  return avisos
}

// Horário que vale na data: o de início mais recente que já começou.
export function jornadaNaData<T extends { vigente_desde: string }>(lista: T[], data: string): T | null {
  return lista.filter(j => j.vigente_desde <= data).sort((a, b) => b.vigente_desde.localeCompare(a.vigente_desde))[0] || null
}
