// Hora extra e banco de horas: soma dos meses e dos lançamentos. Só contas, sem banco e sem tela.
// O que passa do horário entra como hora extra. Dali é pago no holerite ou passa para o banco, e pode voltar.
import type { DiaPonto } from './rhPonto'

export type LancamentoBanco = { id: string; tipo: 'pagamento' | 'folga' | 'para_banco' | 'para_extra' | 'estorno'; extra_min: number; banco_min: number; extra_antes?: number; banco_antes?: number; competencia: string; data_folga: string | null; observacao: string | null; estorno_de: string | null; criado_por_nome: string; created_at: string; tem_recibo?: boolean }
export type MesBanco = { mes: string; fechada: boolean; confirmado: number; a_validar: number; dias_a_validar: number; dias_a_resolver: number }
export type SaldoBanco = { confirmado: number; a_validar: number; dias_a_validar: number; dias_a_resolver: number; pago: number; folga: number; extra: number; banco: number }
export type BancoDoMes = { ate_o_mes: number; pago: number; folga: number; extra: number; banco: number; a_validar: number; lancamentos: LancamentoBanco[] }

export const TEXTO_LANCAMENTO: Record<LancamentoBanco['tipo'], string> = { pagamento: 'Horas pagas no holerite', folga: 'Folga do banco de horas', para_banco: 'Passou de hora extra para o banco', para_extra: 'Passou do banco para hora extra', estorno: 'Estorno' }
/** Confirmado é dia fechado, sem nada esperando o RH. Dia com batida ou pedido pendente fica a validar, pelo que as batidas somam hoje. */
export function somarDias(dias: DiaPonto[]) {
  const r = { confirmado: 0, a_validar: 0, dias_a_validar: 0, dias_a_resolver: 0 }
  for (const d of dias) {
    if (d.situacao === 'pendente' || d.a_validar) { r.a_validar += d.saldo ?? (d.situacao === 'pendente' ? d.trabalhado - d.previsto : 0); r.dias_a_validar++ }
    else if (d.situacao === 'ok' || d.situacao === 'falta') r.confirmado += d.saldo || 0
    else if (['incompleto', 'sem_marcacao', 'sem_horario', 'nao_calculado'].includes(d.situacao)) r.dias_a_resolver++
  }
  return r
}
export function saldoBanco(meses: MesBanco[], lancamentos: LancamentoBanco[]): SaldoBanco {
  const t = (k: 'confirmado' | 'a_validar' | 'dias_a_validar' | 'dias_a_resolver') => meses.reduce((s, m) => s + m[k], 0), e = lancamentos.reduce((s, l) => s + l.extra_min, 0), b = lancamentos.reduce((s, l) => s + l.banco_min, 0), transf = lancamentos.filter(l => l.extra_min * l.banco_min < 0)
  // Transferência tira de um lado e põe no outro. O resto que saiu é pagamento (hora extra) ou folga (banco).
  const pago = transf.reduce((s, l) => s + l.extra_min, 0) - e || 0, folga = transf.reduce((s, l) => s + l.banco_min, 0) - b || 0
  return { confirmado: t('confirmado'), a_validar: t('a_validar'), dias_a_validar: t('dias_a_validar'), dias_a_resolver: t('dias_a_resolver'), pago, folga, extra: t('confirmado') + e, banco: b }
}
/** Posição da folha de um mês: tudo que somou até ele, com os lançamentos até aquela competência. */
export function bancoDoMes(meses: MesBanco[], lancamentos: LancamentoBanco[], mes: string): BancoDoMes {
  const s = saldoBanco(meses.filter(m => m.mes <= mes), lancamentos.filter(l => l.competencia <= mes))
  return { ate_o_mes: s.confirmado, pago: s.pago, folga: s.folga, extra: s.extra, banco: s.banco, a_validar: s.a_validar, lancamentos: lancamentos.filter(l => l.competencia === mes) }
}
export const mesesEntre = (de: string, ate: string) => { const l: string[] = []; for (let [a, m] = de.split('-').map(Number); ; m === 12 ? (a++, m = 1) : m++) { const x = `${a}-${String(m).padStart(2, '0')}`; if (x > ate) return l; l.push(x) } }
export const foiEstornado = (l: LancamentoBanco, todos: LancamentoBanco[]) => todos.some(x => x.estorno_de === l.id)

export type LinhaRelatorio = { rh_pessoa_id: string; nome: string; previsto: number; trabalhado: number; a_mais: number; a_menos: number; saldo: number; faltas: number; dias_a_resolver: number; pago: number; folga: number; extra: number; banco: number }
/** Horas do período, dia a dia. "A mais" e "a menos" ficam separados para a contabilidade ver as duas pontas. */
export function resumoPeriodo(dias: DiaPonto[], inicio: string, fim: string) {
  const l = dias.filter(d => d.data >= inicio && d.data <= fim), ok = l.filter(d => (d.situacao === 'ok' || d.situacao === 'falta') && !d.a_validar), s = somarDias(l)
  const soma = (f: (d: DiaPonto) => number) => ok.reduce((t, d) => t + f(d), 0)
  return { previsto: soma(d => d.previsto), trabalhado: soma(d => d.trabalhado), a_mais: soma(d => Math.max(0, d.saldo || 0)), a_menos: soma(d => Math.max(0, -(d.saldo || 0))), saldo: s.confirmado, faltas: ok.filter(d => d.situacao === 'falta').length, dias_a_resolver: s.dias_a_validar + s.dias_a_resolver }
}
export const minutosDo = (l: LancamentoBanco) => Math.max(Math.abs(l.extra_min), Math.abs(l.banco_min))
/** Texto do recibo que a pessoa assina. Estorno não gera recibo. */
export function textoRecibo(l: LancamentoBanco, horas: string, mes: string, dia: string): string {
  if (l.tipo === 'pagamento') return `Declaro que recebi o pagamento de ${horas} de hora extra no holerite de ${mes}.`
  if (l.tipo === 'folga') return `Declaro que tirei folga em ${dia}, usando ${horas} do meu banco de horas.`
  return l.tipo === 'para_banco' ? `Estou ciente de que ${horas} de hora extra passaram para o meu banco de horas, para compensar com folga.` : `Estou ciente de que ${horas} do meu banco de horas passaram para hora extra, para pagamento no holerite.`
}
