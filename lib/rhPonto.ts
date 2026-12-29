// Atlas Ponto (modo de teste): apuração do dia e do mês, sem banco e sem tela.
// A marcação original nunca muda. Aqui só se calcula o que cada batida vale na folha.
import { afastamentoNaData, TIPOS_AFASTAMENTO, type Afastamento, type TipoAfastamento } from './rhAfastamento'
import { minutosJustificados } from './rhJustificativa'
import { jornadaNaData, minutosDia, type DiaJornada, type Jornada } from './rhJornada'

export type SituacaoLocal = 'na_empresa' | 'externo' | 'fora' | 'impreciso' | 'sem_gps' | 'sem_regra'
export type Marcacao = { id: string; nsr: number; rh_pessoa_id: string; marcado_em: string; data_local: string; local_situacao: SituacaoLocal; local_nome: string | null; distancia_m: number | null; tem_foto: boolean; endereco?: string | null; justificativa?: string | null; origem?: 'online' | 'offline' | 'ajuste'; ajuste?: { motivo: string; por: string | null; em: string | null }; recebido_em?: string | null; relogio_dif_seg?: number | null }
export type Decisao = { id: number; marcacao_id: string; decisao: 'aprovada' | 'recusada'; motivo: string | null; considerado_min: number | null; decidido_por_nome: string; created_at: string }
export type StatusItem = 'normal' | 'pendente' | 'aprovada' | 'recusada' | 'registrada'
export type ItemPonto = { id: string; nsr: number; tipo: string; real: number; previsto: number | null; considerado: number | null; status: StatusItem; alertas: string[]; local: string; tem_foto: boolean; motivo: string | null; decidido_por: string | null; decidido_em: string | null; justificativa?: string | null; endereco?: string | null; enviada_em?: string | null; incluida?: boolean }
export type SituacaoDia = 'ok' | 'pendente' | 'incompleto' | 'andamento' | 'sem_marcacao' | 'folga' | 'sem_horario' | 'nao_calculado' | 'afastado' | 'falta'
export type DiaPonto = { data: string; situacao: SituacaoDia; previsto: number; trabalhado: number; saldo: number | null; esperadas: string[]; itens: ItemPonto[]; afastamento?: TipoAfastamento; abonado?: number; a_validar?: boolean }

export const TEXTO_SITUACAO: Record<SituacaoDia, string> = { ok: 'Fechado', pendente: 'Aguardando aprovação', incompleto: 'Faltam batidas', andamento: 'Em andamento', sem_marcacao: 'Sem batida', folga: 'Folga', sem_horario: 'Sem horário cadastrado', nao_calculado: 'Turno que vira o dia: ainda não calculado', afastado: 'Dia parado', falta: 'Falta' }
// Em férias, folga, feriado ou atestado a folha escreve o motivo no lugar da situação.
export const textoSituacao = (d: Pick<DiaPonto, 'situacao' | 'afastamento'>) => d.situacao === 'afastado' && d.afastamento ? TIPOS_AFASTAMENTO[d.afastamento] : TEXTO_SITUACAO[d.situacao]
export const LIMITE_DIARIO_TOLERANCIA = 10 // CLT, art. 58, § 1º

const LOCAL: Record<SituacaoLocal, string> = { na_empresa: 'Na empresa', externo: 'Fora da empresa, permitido', fora: 'Fora do local', impreciso: 'GPS impreciso', sem_gps: 'Sem localização', sem_regra: 'Local do colaborador não cadastrado' }
export function textoLocal(m: Pick<Marcacao, 'local_situacao' | 'local_nome' | 'distancia_m'>) {
  const base = m.local_situacao === 'na_empresa' && m.local_nome ? m.local_nome : LOCAL[m.local_situacao]
  return m.local_situacao === 'fora' && m.distancia_m !== null ? `${base}, a ${m.distancia_m < 1000 ? m.distancia_m + ' m' : (m.distancia_m / 1000).toFixed(1).replace('.', ',') + ' km'} de ${m.local_nome}` : base
}
// Nada aqui impede a batida. São motivos para uma pessoa olhar antes de fechar a folha.
export const alertasMarcacao = (m: Marcacao) => m.origem === 'ajuste' ? [] : [...(['na_empresa', 'externo'].includes(m.local_situacao) ? [] : [textoLocal(m)]), ...(m.tem_foto ? [] : ['Sem foto']), ...(m.origem === 'offline' ? ['Batida sem internet'] : []), ...(Math.abs(m.relogio_dif_seg || 0) > 120 ? ['Relógio do celular estava diferente'] : [])]

const paraMin = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
const relogio = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const minutoLocal = (iso: string) => paraMin(relogio.format(new Date(iso)))
export const horaMin = (m: number | null) => m === null ? '—' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

// Saiu no meio do dia e voltou: sobram batidas além das previstas. O almoço é o intervalo que mais se parece com o cadastrado,
// e os outros viram saída e volta. Com número ímpar de batidas não dá para saber quem é quem: vale a ordem.
export function tiposDasBatidas(reais: number[], dia: DiaJornada, esperadas: string[]): (string | undefined)[] {
  const n = reais.length
  if (n <= esperadas.length || n % 2) return reais.map((_, i) => esperadas[i])
  // Entrada e saída são as mais próximas do horário cadastrado. O que vem antes ou depois delas é batida a mais.
  const perto = (inicio: number, alvo: number) => { let i = inicio; for (let k = inicio; k < n; k += 2) if (Math.abs(reais[k] - alvo) < Math.abs(reais[i] - alvo)) i = k; return i }
  const entrada = perto(0, paraMin(dia.entrada)), saida = perto(entrada + esperadas.length - 1, paraMin(dia.saida))
  if (entrada + esperadas.length > n) return reais.map((_, i) => esperadas[i])
  let almoco = -1, melhor = Infinity
  if (esperadas.length === 4) for (let i = entrada + 1; i + 1 < saida; i += 2) {
    const nota = Math.abs(reais[i + 1] - reais[i] - dia.intervalo_min) + (dia.intervalo_inicio ? Math.abs(reais[i] - paraMin(dia.intervalo_inicio)) : 0)
    if (nota < melhor) { melhor = nota; almoco = i }
  }
  return reais.map((_, i) => i < entrada || i > saida ? undefined : i === entrada ? 'Entrada' : i === saida ? 'Saída' : i === almoco ? 'Saída para o almoço' : i === almoco + 1 && almoco >= 0 ? 'Volta do almoço' : i % 2 ? SAIDA_MEIO : VOLTA_MEIO)
}
export const SAIDA_MEIO = 'Saída no meio do dia', VOLTA_MEIO = 'Volta ao trabalho'

export function apurarDia(data: string, marcacoes: Marcacao[], decisoes: Decisao[], jornada: Pick<Jornada, 'dias' | 'tolerancia_min'> | null, hoje: string, parado: TipoAfastamento | null = null, abono = 0): DiaPonto {
  // Batida sem internet chega depois: a ordem é a da hora em que foi feita.
  const batidas = [...marcacoes].sort((a, b) => Date.parse(a.marcado_em) - Date.parse(b.marcado_em) || a.nsr - b.nsr)
  const dia: DiaJornada | null = jornada ? jornada.dias[new Date(data + 'T12:00:00Z').getUTCDay()] : null
  // Falta mantém o horário previsto e, sem batida, deixa as horas a menos. Se houve batida, vale a batida.
  const livre = parado !== null && parado !== 'falta'
  const trabalha = !livre && dia?.trabalha === true, previsto = dia && !livre ? minutosDia(dia) : 0
  const esperadas = !trabalha ? [] : dia!.intervalo_min > 0 ? ['Entrada', 'Saída para o almoço', 'Volta do almoço', 'Saída'] : ['Entrada', 'Saída']
  const base = { data, previsto, esperadas, ...(livre ? { afastamento: parado } : {}) }
  if (!batidas.length) {
    if (livre) return { ...base, situacao: 'afastado', trabalhado: 0, saldo: null, itens: [] }
    if (parado === 'falta' && trabalha) return { ...base, situacao: 'falta', trabalhado: 0, saldo: -previsto, itens: [] }
    const situacao: SituacaoDia = !dia ? 'sem_horario' : !trabalha ? 'folga' : data >= hoje ? 'andamento' : 'sem_marcacao'
    return { ...base, situacao, trabalhado: 0, saldo: null, itens: [] }
  }
  const cru = (b: Marcacao): ItemPonto => ({ id: b.id, nsr: b.nsr, tipo: 'Batida', real: minutoLocal(b.marcado_em), previsto: null, considerado: minutoLocal(b.marcado_em), status: 'registrada', alertas: alertasMarcacao(b), local: b.origem === 'ajuste' ? 'Incluída a pedido, sem batida original' : textoLocal(b), tem_foto: b.tem_foto, motivo: null, decidido_por: null, decidido_em: null, justificativa: b.justificativa || null, endereco: b.endereco || null, enviada_em: b.origem === 'offline' ? b.recebido_em || null : null, ...(b.origem === 'ajuste' ? { incluida: true } : {}) })
  const viraDia = trabalha && dia!.saida < dia!.entrada
  if ((!dia && !livre) || viraDia) return { ...base, situacao: viraDia ? 'nao_calculado' : 'sem_horario', trabalhado: 0, saldo: null, itens: batidas.map(cru) }

  const tipos = trabalha ? tiposDasBatidas(batidas.map(b => minutoLocal(b.marcado_em)), dia!, esperadas) : []
  const tolerancia = jornada?.tolerancia_min ?? 0
  const itens: ItemPonto[] = []
  batidas.forEach((b, i) => {
    const item = cru(b), tipo = tipos[i]
    item.tipo = tipo || (trabalha ? 'Batida a mais' : livre ? `Batida em dia de ${TIPOS_AFASTAMENTO[parado].toLowerCase()}` : 'Batida em dia de folga')
    // Almoço sem hora marcada: vale a saída real, e a volta é contada a partir dela.
    if (tipo === 'Entrada') item.previsto = paraMin(dia!.entrada)
    else if (tipo === 'Saída') item.previsto = paraMin(dia!.saida)
    else if (tipo === 'Saída para o almoço') item.previsto = dia!.intervalo_inicio ? paraMin(dia!.intervalo_inicio) : item.real
    else if (tipo === 'Volta do almoço') { const s = itens[i - 1], saida = s.considerado ?? s.real; item.previsto = Math.min(1439, saida + dia!.intervalo_min) }
    const d = decisoes.filter(x => x.marcacao_id === b.id).sort((x, y) => y.id - x.id)[0]
    if (b.ajuste) {
      // Batida esquecida, pedida e aceita pelo RH. Dentro da tolerância conta o previsto, como qualquer outra.
      item.status = 'aprovada'; item.motivo = b.ajuste.motivo; item.decidido_por = b.ajuste.por; item.decidido_em = b.ajuste.em
      item.considerado = item.previsto !== null && Math.abs(item.real - item.previsto) <= tolerancia ? item.previsto : item.real
    } else if (d) {
      item.status = d.decisao; item.motivo = d.motivo; item.decidido_por = d.decidido_por_nome; item.decidido_em = d.created_at
      // O valor foi calculado e guardado na decisão. Recusa usa o horário previsto; batida sem previsão deixa de contar.
      item.considerado = d.considerado_min
    } else if (item.previsto !== null && Math.abs(item.real - item.previsto) <= tolerancia) {
      item.status = 'normal'; item.considerado = item.previsto
    } else { item.status = 'pendente'; item.alertas.unshift(item.previsto === null ? tipo === SAIDA_MEIO || tipo === VOLTA_MEIO ? 'Conferir a saída no meio do dia' : 'Batida não prevista' : 'Fora do horário') }
    itens.push(item)
  })
  // Cada variação cabe na tolerância, mas a soma do dia passa de 10 minutos: precisa de decisão.
  const pequenas = itens.filter(i => i.status === 'normal' && i.real !== i.previsto)
  if (pequenas.reduce((t, i) => t + Math.abs(i.real - i.previsto!), 0) > LIMITE_DIARIO_TOLERANCIA) for (const i of pequenas) { i.status = 'pendente'; i.considerado = i.real; i.alertas.unshift('Variações do dia passam de 10 minutos') }
  for (const i of itens) if (i.status === 'normal' && i.alertas.length) i.status = 'pendente'

  const contam = itens.filter(i => i.considerado !== null).map(i => i.considerado!)
  let trabalhado = 0
  for (let i = 0; i + 1 < contam.length; i += 2) trabalhado += Math.max(0, contam[i + 1] - contam[i])
  const faltam = contam.length % 2 === 1 || itens.length < esperadas.length && !(abono > 0 && trabalha)
  const situacao: SituacaoDia = faltam ? (data >= hoje ? 'andamento' : 'incompleto') : itens.some(i => i.status === 'pendente') ? 'pendente' : 'ok'
  // Horas justificadas e aceitas cobrem o que faltou no dia, nunca viram hora a mais.
  const saldo = trabalhado - previsto, abonado = situacao === 'ok' && saldo < 0 ? Math.min(abono, -saldo) : 0
  return { ...base, situacao, trabalhado, saldo: situacao === 'ok' ? saldo + abonado : null, itens, ...(abonado ? { abonado } : {}) }
}

export function mesValido(v: string) { return /^20\d{2}-(0[1-9]|1[0-2])$/.test(v) }
export function limitesMes(mes: string) {
  const [a, m] = mes.split('-').map(Number)
  return { inicio: `${mes}-01`, fim: new Date(Date.UTC(a, m, 0, 12)).toISOString().slice(0, 10) }
}

// Mostra só dias a partir da entrada no teste e até hoje.
export function apurarMes(mes: string, desde: string, ate: string | null, marcacoes: Marcacao[], decisoes: Decisao[], jornadas: Jornada[], hoje: string, afastamentos: Pick<Afastamento, 'tipo' | 'inicio' | 'fim'>[] = [], justificativas: { situacao: string; inicio: string; fim: string; hora_de: string | null; hora_ate: string | null }[] = []) {
  const { inicio, fim } = limitesMes(mes), dias: DiaPonto[] = []
  const limite = [fim, hoje, ate || fim].sort()[0]
  for (let d = inicio; d <= fim && d <= hoje; d = new Date(Date.parse(d + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10)) {
    const doDia = marcacoes.filter(m => m.data_local === d)
    if (!doDia.length && (d < desde || d > limite)) continue
    const js = justificativas.filter(j => j.inicio <= d && d <= j.fim), abono = js.filter(j => j.situacao === 'aceita').reduce((t, j) => t + minutosJustificados(j), 0)
    dias.push({ ...apurarDia(d, doDia, decisoes, jornadaNaData(jornadas, d), hoje, afastamentoNaData(afastamentos, d)?.tipo ?? null, abono), ...(js.some(j => j.situacao === 'pendente') ? { a_validar: true } : {}) })
  }
  const fechados = dias.filter(d => d.situacao === 'ok' || d.situacao === 'falta')
  return { dias, resumo: { faltas: dias.filter(d => d.situacao === 'falta').length, trabalhado: fechados.reduce((t, d) => t + d.trabalhado, 0), saldo: fechados.reduce((t, d) => t + (d.saldo || 0), 0), fechados: fechados.length, pendentes: dias.flatMap(d => d.itens).filter(i => i.status === 'pendente').length, conferir: dias.filter(d => ['incompleto', 'sem_marcacao', 'sem_horario', 'nao_calculado'].includes(d.situacao)).length } }
}
export type FolhaMes = ReturnType<typeof apurarMes>
