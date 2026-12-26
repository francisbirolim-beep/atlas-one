// Dia do mês em que a empresa paga a comissão do mês anterior. Sem escolha do Master, não há sugestão.
export const chaveDiaComissao = (empresaId: string) => `comissao_dia_pagamento:${empresaId}`
export const diaValido = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 28
export function lerDiaComissao(valor: unknown): number | null { const n = Number(valor); return valor != null && valor !== '' && diaValido(n) ? n : null }
export const mesValido = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)
export function somarMes(mes: string, n: number) { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7) }
/** Venda de dezembro, dia 13 → 13 de janeiro. Se a data já passou, sugere hoje. */
export function vencimentoSugerido(competencia: string, dia: number | null, hoje: string) {
  if (!dia || !mesValido(competencia)) return ''
  const data = `${somarMes(competencia, 1)}-${String(dia).padStart(2, '0')}`
  return data < hoje ? hoje : data
}
