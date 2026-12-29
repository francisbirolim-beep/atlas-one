// Fechamento do mês: o que falta resolver e a marca do conteúdo fechado. Só contas, sem banco.
import { createHash } from 'node:crypto'
import type { FolhaMes } from './rhPonto'

const dias = (l: { data: string }[]) => l.map(d => d.data.slice(8) + '/' + d.data.slice(5, 7)).join(', ')
export const mesAnterior = (hoje: string) => { const [a, m] = hoje.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}` }
export function faltaParaFechar(f: FolhaMes): string[] {
  const s = (x: string) => f.dias.filter(d => d.situacao === x), r: string[] = []
  const validar = f.dias.filter(d => d.a_validar), conferir = f.dias.filter(d => d.itens.some(i => i.status === 'pendente'))
  if (validar.length) r.push(`Pedido ou justificativa a validar: ${dias(validar)}`)
  if (conferir.length) r.push(`Batida a conferir: ${dias(conferir)}`)
  if (s('incompleto').length) r.push(`Faltam batidas: ${dias(s('incompleto'))}`)
  const sem = s('sem_marcacao').filter(d => !d.a_validar); if (sem.length) r.push(`Dia sem batida: ${dias(sem)}`)
  if (s('sem_horario').length) r.push(`Sem horário cadastrado: ${dias(s('sem_horario'))}`)
  if (s('nao_calculado').length) r.push(`Turno que vira o dia, ainda não calculado: ${dias(s('nao_calculado'))}`)
  return r
}
/** Mesmo resultado, mesmo código. Serve para avisar que algo mudou depois do fechamento. */
export const codigoDaFolha = (f: FolhaMes) => createHash('sha256').update(JSON.stringify(f.dias.map(d => [d.data, d.situacao, d.afastamento || '', d.previsto, d.trabalhado, d.saldo, d.itens.map(i => [i.real, i.considerado, i.status])]))).digest('hex').slice(0, 16)
