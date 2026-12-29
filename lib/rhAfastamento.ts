// Dias em que o funcionário não trabalha: férias, folga, feriado, atestado e falta. Sempre dias inteiros, com início e fim incluídos.
import { dataValida } from './rhJornada'

export type TipoAfastamento = 'ferias' | 'folga' | 'feriado' | 'atestado' | 'justificada' | 'falta'
export type Afastamento = { id: string; rh_pessoa_id: string; tipo: TipoAfastamento; inicio: string; fim: string; observacao?: string | null; lote_id?: string; criado_por_nome?: string | null }
export const TIPOS_AFASTAMENTO: Record<TipoAfastamento, string> = { ferias: 'Férias', folga: 'Folga', feriado: 'Feriado', atestado: 'Atestado', justificada: 'Falta justificada', falta: 'Falta' }
export const ehTipoAfastamento = (v: unknown): v is TipoAfastamento => typeof v === 'string' && Object.prototype.hasOwnProperty.call(TIPOS_AFASTAMENTO, v)

const DIA = 86400000, ms = (d: string) => Date.parse(d + 'T12:00:00Z')
export const somarDias = (d: string, n: number) => new Date(ms(d) + n * DIA).toISOString().slice(0, 10)
export const contarDias = (inicio: string, fim: string) => dataValida(inicio) && dataValida(fim) && fim >= inicio ? Math.round((ms(fim) - ms(inicio)) / DIA) + 1 : 0
export const textoDias = (n: number) => n === 1 ? '1 dia' : `${n} dias`
const br = (d: string) => d.split('-').reverse().join('/')
export const textoPeriodo = (a: Pick<Afastamento, 'inicio' | 'fim'>) => a.inicio === a.fim ? br(a.inicio) : `${br(a.inicio)} a ${br(a.fim)}`

export function erroPeriodo(inicio: string, fim: string): string {
  if (!dataValida(inicio) || !dataValida(fim)) return 'Informe o primeiro e o último dia.'
  if (fim < inicio) return 'O último dia não pode ser antes do primeiro.'
  return contarDias(inicio, fim) > 366 ? 'O período passa de um ano. Confira as datas.' : ''
}
export const cruza = (a: { inicio: string; fim: string }, b: { inicio: string; fim: string }) => a.inicio <= b.fim && b.inicio <= a.fim
export const afastamentoNaData = <T extends { inicio: string; fim: string }>(lista: T[], data: string): T | null => lista.find(a => a.inicio <= data && data <= a.fim) || null
/** O que vale hoje ou, se não houver, o próximo a começar. */
export const atualOuProximo = <T extends { inicio: string; fim: string }>(lista: T[], hoje: string): T | null => lista.filter(a => a.fim >= hoje).sort((a, b) => a.inicio.localeCompare(b.inicio))[0] || null

// Lembretes da CLT para conferir com o contador. Não impedem salvar.
export function avisosFerias(tipo: TipoAfastamento, inicio: string, fim: string): string[] {
  const n = contarDias(inicio, fim); if (tipo !== 'ferias' || !n) return []
  const avisos: string[] = [], semana = new Date(ms(inicio)).getUTCDay()
  if (n < 5) avisos.push('Cada parte das férias precisa ter pelo menos 5 dias, e uma delas pelo menos 14 (CLT, art. 134).')
  if (n > 30) avisos.push('As férias passam de 30 dias.')
  if (semana === 5 || semana === 6) avisos.push('As férias não podem começar nos dois dias antes do descanso semanal ou de feriado (CLT, art. 134).')
  return avisos
}
