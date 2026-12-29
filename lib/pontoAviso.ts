// Antes de bater: diz se está fora do horário e qual batida é esperada. Só contas; funciona também sem internet.
import { horariosEsperados } from './pontoLembretes'
import type { DiaJornada } from './rhJornada'
import { horaMin, SAIDA_MEIO } from './rhPonto'

export const JUSTIFICATIVAS = ['Esqueci de bater', SAIDA_MEIO, 'Cheguei atrasado', 'Precisei sair antes', 'Hora extra', 'Trabalho em outro local']
/** null = dentro do horário, ou não dá para saber. Nunca impede a batida. */
export function foraDoHorario(d: DiaJornada | null | undefined, parado: boolean, batidas: number[], agora: number, tolerancia: number): string | null {
  if (parado) return 'Hoje é um dia parado para você.'
  if (!d) return null
  if (!d.trabalha) return 'Hoje não é seu dia de trabalho.'
  if (!d.entrada || !d.saida || d.saida < d.entrada) return null // Turno que vira o dia ainda não é calculado.
  const p = horariosEsperados(d, batidas)[batidas.length]
  if (!p) return 'Você já bateu todos os horários de hoje.'
  if (p.hora === null || Math.abs(agora - p.hora) <= tolerancia) return null
  return `${p.tipo} ${agora > p.hora ? 'era' : 'é'} às ${horaMin(p.hora)}.`
}
export const juntarJustificativa = (motivo: string, detalhe: string) => [motivo, detalhe.trim()].filter(Boolean).join(': ').slice(0, 300)
