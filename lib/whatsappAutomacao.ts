// Regras automáticas do número principal — lógica pura (sem banco), testável.
// Nada aqui tem nome de pessoa ou empresa: tudo vem da configuração de cada empresa.

export type Intervalo = { inicio: string; fim: string }
export type HorarioSemanal = Partial<Record<'dom' | 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab', Intervalo[]>>

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'] as const
const NOMES_DIA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']

const minutos = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim())
  if (!m) return null
  const v = Number(m[1]) * 60 + Number(m[2])
  return v >= 0 && v <= 24 * 60 ? v : null
}

// Dia da semana (0 = domingo) e minuto do dia no fuso da empresa.
export function relogioLocal(data: Date, timeZone = 'America/Sao_Paulo') {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(data)
  const p = (t: string) => partes.find(x => x.type === t)?.value || ''
  const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p('weekday'))
  return { dia, minuto: Number(p('hour')) * 60 + Number(p('minute')) }
}

function intervalosDoDia(horario: HorarioSemanal, dia: number) {
  return (horario[DIAS[dia]] || [])
    .map(i => ({ ini: minutos(i.inicio), fim: minutos(i.fim) }))
    .filter((i): i is { ini: number; fim: number } => i.ini !== null && i.fim !== null && i.fim > i.ini)
    .sort((a, b) => a.ini - b.ini)
}

export function dentroDoHorario(horario: HorarioSemanal | null | undefined, data: Date, timeZone?: string) {
  if (!horario) return true
  const { dia, minuto } = relogioLocal(data, timeZone)
  return intervalosDoDia(horario, dia).some(i => minuto >= i.ini && minuto < i.fim)
}

// Minutos desde que o expediente atual abriu (null se fechado agora).
export function minutosDesdeAbertura(horario: HorarioSemanal | null | undefined, data: Date, timeZone?: string) {
  if (!horario) return Infinity
  const { dia, minuto } = relogioLocal(data, timeZone)
  const atual = intervalosDoDia(horario, dia).find(i => minuto >= i.ini && minuto < i.fim)
  return atual ? minuto - atual.ini : null
}

// Texto do próximo atendimento, para a mensagem automática ("segunda-feira às 08:00").
export function proximaAbertura(horario: HorarioSemanal | null | undefined, data: Date, timeZone?: string) {
  if (!horario) return ''
  const { dia, minuto } = relogioLocal(data, timeZone)
  for (let d = 0; d <= 7; d++) {
    const diaSemana = (dia + d) % 7
    const prox = intervalosDoDia(horario, diaSemana).find(i => d > 0 || i.ini > minuto)
    if (prox) {
      const hora = `${String(Math.floor(prox.ini / 60)).padStart(2, '0')}:${String(prox.ini % 60).padStart(2, '0')}`
      return d === 0 ? `hoje às ${hora}` : d === 1 ? `amanhã (${NOMES_DIA[diaSemana]}) às ${hora}` : `${NOMES_DIA[diaSemana]} às ${hora}`
    }
  }
  return ''
}

export function montarMensagemForaHorario(modelo: string, horario: HorarioSemanal | null | undefined, data: Date, timeZone?: string) {
  const prox = proximaAbertura(horario, data, timeZone)
  return String(modelo || '').replace(/\{\{\s*proximo_atendimento\s*\}\}/g, prox || 'no próximo dia útil').trim()
}

export type ConfigAutomacao = {
  aberto: boolean
  minutosAberto: number | null // minutos desde a abertura do expediente atual
  principalId: string | null
  reservaId: string | null
  prazoMinutos: number
  repasseAutomatico: boolean
  foraHorarioAtivo: boolean
  foraHorarioId: string | null
}

export type ConversaAutomacao = {
  responsavel_id: string | null
  ultima_entrada_em: string | null
  respondida: boolean // alguém da empresa respondeu depois da última mensagem do cliente
  respondidaRecente: boolean // já havia conversa com a empresa nas 12 h anteriores
  movidaForaHorario: boolean // a última ação automática foi mandar para o responsável de fora de hora
}

export type Decisao =
  | { acao: 'nada' }
  | { acao: 'fora_horario'; para: string }
  | { acao: 'devolver_principal'; para: string }
  | { acao: 'repasse'; para: string }

// Uma decisão por conversa; o executor grava só se a conversa não mudou desde a leitura.
export function decidir(c: ConversaAutomacao, cfg: ConfigAutomacao, agora: number): Decisao {
  if (c.respondida || !c.ultima_entrada_em) return { acao: 'nada' }
  if (!cfg.aberto) {
    if (cfg.foraHorarioAtivo && cfg.foraHorarioId && c.responsavel_id !== cfg.foraHorarioId) return { acao: 'fora_horario', para: cfg.foraHorarioId }
    return { acao: 'nada' }
  }
  // Abriu o expediente: o que ficou com o responsável de fora de hora volta para o principal.
  if (c.movidaForaHorario && cfg.principalId && c.responsavel_id === cfg.foraHorarioId && cfg.foraHorarioId !== cfg.principalId)
    return { acao: 'devolver_principal', para: cfg.principalId }
  if (!cfg.repasseAutomatico || !cfg.principalId || !cfg.reservaId || c.responsavel_id !== cfg.principalId || c.respondidaRecente) return { acao: 'nada' }
  // O prazo só conta dentro do expediente: mensagem da madrugada começa a contar na abertura.
  const desdeMensagem = (agora - Date.parse(c.ultima_entrada_em)) / 60000
  const esperando = cfg.minutosAberto === null ? 0 : Math.min(desdeMensagem, cfg.minutosAberto)
  return esperando >= cfg.prazoMinutos ? { acao: 'repasse', para: cfg.reservaId } : { acao: 'nada' }
}

// Valida o horário vindo da tela: só os 7 dias, até 3 faixas por dia, HH:MM com fim depois do início.
export function normalizarHorario(entrada: unknown): HorarioSemanal | null {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return null
  const saida: HorarioSemanal = {}
  for (const dia of DIAS) {
    const faixas = (entrada as Record<string, unknown>)[dia] ?? []
    if (!Array.isArray(faixas) || faixas.length > 3) return null
    const lista: Intervalo[] = []
    for (const f of faixas) {
      const ini = minutos((f as any)?.inicio), fim = minutos((f as any)?.fim)
      if (ini === null || fim === null || fim <= ini) return null
      lista.push({ inicio: String((f as any).inicio).padStart(5, '0'), fim: String((f as any).fim).padStart(5, '0') })
    }
    saida[dia] = lista
  }
  return saida
}
