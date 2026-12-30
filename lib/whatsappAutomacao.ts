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

// Fechada só pelo intervalo do dia (almoço): já abriu hoje e ainda abre de novo hoje.
export function noIntervalo(horario: HorarioSemanal | null | undefined, data: Date, timeZone?: string) {
  if (!horario || dentroDoHorario(horario, data, timeZone)) return false
  const { dia, minuto } = relogioLocal(data, timeZone), faixas = intervalosDoDia(horario, dia)
  return faixas.some(i => i.fim <= minuto) && faixas.some(i => i.ini > minuto)
}

// Quanto tempo o cliente está esperando. Aberta, a espera conta do começo do expediente; no intervalo, da mensagem.
export function minutosEsperando(entrada: number, agora: number, minutosAberto: number | null) {
  return Math.max(0, Math.min((agora - entrada) / 60000, minutosAberto ?? Infinity))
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

// Recesso: período fechado com mensagem própria. As datas valem o dia inteiro, no fuso da empresa.
export type Recesso = { inicio: string; fim: string; mensagem: string }
export const MENSAGEM_RECESSO_PADRAO = 'Olá, tudo bem?\n\nEstamos em recesso e retornaremos {{retorno}}.\n\nRecebemos a sua mensagem e vamos responder assim que possível.'
const diaLocal = (data: Date, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(data)
const maisDias = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10)
export const recessoAtivo = (r: Recesso | null, data: Date, timeZone = 'America/Sao_Paulo') => !!r && diaLocal(data, timeZone) >= r.inicio && diaLocal(data, timeZone) <= r.fim
// Desde quando olhar as conversas: durante o recesso e nos três dias seguintes, desde o começo dele, para nada ficar esquecido.
export function inicioRecesso(r: Recesso | null, data: Date, timeZone = 'America/Sao_Paulo') {
  const hoje = diaLocal(data, timeZone)
  if (!r || hoje < r.inicio || hoje > maisDias(r.fim, 3)) return null
  // Meia-noite local: procura a hora UTC em que o dia começa no fuso.
  const base = Date.parse(r.inicio + 'T00:00:00Z')
  for (let h = -14; h <= 14; h++) if (diaLocal(new Date(base + h * 3600000), timeZone) === r.inicio) return base + h * 3600000
  return base
}
/** Entre o recesso e os outros dias sem atendimento, o que vale agora; sem nenhum, o que terminou há pouco. */
export function recessoDoMomento(lista: (Recesso | null | undefined)[], data: Date, timeZone = 'America/Sao_Paulo'): Recesso | null {
  const l = lista.filter((r): r is Recesso => !!r).sort((a, b) => a.fim < b.fim ? 1 : -1)
  return l.find(r => recessoAtivo(r, data, timeZone)) || l.find(r => inicioRecesso(r, data, timeZone) !== null) || l[0] || null
}
export function textoRetorno(r: Recesso, horario: HorarioSemanal | null | undefined) {
  for (let i = 1; i <= 8; i++) {
    const d = maisDias(r.fim, i), dia = new Date(d + 'T12:00:00Z').getUTCDay(), abre = horario ? intervalosDoDia(horario, dia)[0] : null
    if (horario && !abre) continue
    const quando = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(d + 'T12:00:00Z'))
    return `${dia === 0 || dia === 6 ? 'no' : 'na'} ${NOMES_DIA[dia]}, ${quando}${abre ? `, às ${String(Math.floor(abre.ini / 60)).padStart(2, '0')}:${String(abre.ini % 60).padStart(2, '0')}` : ''}`
  }
  return 'em breve'
}
export const montarMensagemRecesso = (r: Recesso, horario: HorarioSemanal | null | undefined) => r.mensagem.replace(/\{\{\s*retorno\s*\}\}/g, textoRetorno(r, horario)).trim()
export function validarRecesso(b: any, hoje: string): { recesso?: Recesso; erro?: string } {
  const data = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && maisDias(v, 0) === v ? v : ''
  const inicio = data(b?.inicio), fim = data(b?.fim), mensagem = String(b?.mensagem ?? '').trim()
  if (!inicio || !fim) return { erro: 'Informe o primeiro e o último dia do recesso.' }
  if (fim < inicio) return { erro: 'O último dia não pode ser antes do primeiro.' }
  if (fim < hoje) return { erro: 'Esse recesso já terminou.' }
  if (fim > maisDias(inicio, 90)) return { erro: 'O recesso passa de 90 dias. Confira as datas.' }
  if (mensagem.length < 10 || mensagem.length > 1000) return { erro: 'Escreva a mensagem, com até 1.000 letras.' }
  return { recesso: { inicio, fim, mensagem } }
}

// Mensagem automática de fechado: uma resposta para o que o cliente mandou com a empresa fechada.
// Se ele não escreveu de novo, não repete; se escreveu, só depois de 12 h da última automática.
export function deveMandarForaHorario(c: { entrada: number; chegouFechada: boolean; automaticas: number[]; agora: number }) {
  if (!c.chegouFechada) return false
  return !c.automaticas.some(t => t >= c.entrada || c.agora - t <= 12 * 3600000)
}

const CORTESIA = new Set('obrigado obrigada obg brigado brigada muito por nada de imagina ok okay okey blz beleza certo ta tá bom bem tudo joia jóia perfeito otimo ótimo combinado fechado valeu vlw tmj tchau ate até mais logo amanha amanhã boa noite bom fim semana final descanso abraço abraco abraços abracos bjs beijos sim isso disponha disposição estamos a as e o pra para voce você vc vcs vocês tambem também igualmente amém amem gratidao gratidão eu que agradeço agradeco nos nós um uma ótima otima excelente feliz natal ano novo'.split(' '))
// Só agradecimento ou despedida ("por nada", "obrigada", 👍): a conversa terminou, não é pedido novo.
export function soCortesia(textos: (string | null | undefined)[]) {
  return textos.length > 0 && textos.every(t => {
    const bruto = String(t || '').trim()
    if (!bruto || bruto.length > 80 || /[?\d]/.test(bruto) || ['📷', '🎤', '🎥', '📄', '📎'].some(x => bruto.startsWith(x))) return false
    const palavras = bruto.toLowerCase().replace(new RegExp('[^\\p{L}\\s]', 'gu'), ' ').split(/\s+/).filter(Boolean)
    const longas = palavras.filter(w => w.length > 2) // "aa", "rs", "kk" soltos não mudam o sentido
    return longas.every(w => CORTESIA.has(w) || /^(k{2,}|(rs)+|(ha)+h?)$/.test(w))
  })
}

// Mensagem escrita por sistema: cobrança, propaganda, menu, assistente virtual, código. Responder a ela só põe dois robôs conversando.
const ROBO = [
  /mensagem (e )?automatica|resposta automatica|atendimento automatico|(assistente|atendente) virtual|autoatendimento|chatbot/,
  /nao (precisa|e necessario|e preciso|ha necessidade de) responder|nao respond(a|er) (a )?est(a|e)|(por favor|,)? ?desconsidere (esta|essa|a) mensagem|favor desconsiderar/,
  /\bdigite\b.{0,40}(\d|opcao|numero|menu|cpf|cnpj)|escolha uma (das )?opc|selecione uma (das )?opc|responda com o numero/,
  /codigo (de )?(verificacao|seguranca|acesso|confirmacao)|token de acesso/,
  /(agradece(mos)?|obrigad[oa]) (o |pelo |por )?(seu )?contato.{0,200}(horario de atendimento|em breve|logo um|como podemos|para agilizar|informe)/,
  /\bagradece o? ?seu contato|seu contato foi recebido|bem[- ]vind[oa](\(a\))? (a|ao|aos) .{0,60}(atendimento|departamento|central|canal)|bem[- ]vind[oa]\(a\)/,
  /para agilizar (o|seu|o seu) atendimento|nosso horario de atendimento|atendimento (encerrado|concluido|finalizado)|protocolo( de atendimento)?:? ?\d{5}/,
  /pesquisa de satisfacao|avalie (o|nosso) atendimento|(sua|a sua) linha \+?\d{10,}|seu numero \+?\d{10,}|identificamos (que|uma)/,
]
export function mensagemDeRobo(texto: string | null | undefined) {
  const bruto = String(texto || '').trim(); if (!bruto) return false
  // Assinatura de sistema de atendimento: "*fulano.setor:*". Nome comum de atendente ("*Ana Souza:*") é gente.
  if (/^\*[\w-]+\.[\w.-]+:\*/.test(bruto)) return true
  // Menu com duas ou mais opções numeradas em emoji.
  if (bruto.split('\n').filter(l => /^\s*\*?\d\uFE0F?\u20E3/.test(l)).length >= 2) return true
  const t = bruto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[*_~]/g, '').replace(/\s+/g, ' ')
  return ROBO.some(r => r.test(t))
}
/** Só vale se tudo o que chegou for de sistema. Uma mensagem de gente, foto ou áudio no meio já conta como cliente. */
export const soRobo = (textos: (string | null | undefined)[]) => textos.length > 0 && textos.every(mensagemDeRobo)
