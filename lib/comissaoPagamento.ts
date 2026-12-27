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

// Parceiro (RT): dia da semana do pagamento, 1 = segunda ... 5 = sexta. A empresa escolhe.
export const DIAS_SEMANA = ['', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira']
export const chaveDiaRT = (empresaId: string) => `rt_dia_semana:${empresaId}`
export const diaSemanaValido = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5
export function lerDiaRT(valor: unknown): number | null { const n = Number(valor); return valor != null && valor !== '' && diaSemanaValido(n) ? n : null }
/** Próximo dia da semana escolhido DEPOIS do recebimento: recebeu na própria sexta, paga na outra. */
export function proximoDiaSemana(data: string, dia: number) {
  const d = new Date(data + 'T12:00:00Z'), falta = (dia - d.getUTCDay() + 7) % 7 || 7
  return new Date(d.getTime() + falta * 86400000).toISOString().slice(0, 10)
}
/** Parte da venda que é das linhas do prêmio, já com o desconto ou acréscimo da venda repartido entre os itens. */
export function valorDasLinhas(itens: unknown, valorVenda: number, linhas: Set<string>) {
  let total = 0, das = 0
  for (const i of Array.isArray(itens) ? itens : []) { const v = Math.max(0, Number(i?.preco_total) || 0); total += v; if (linhas.has(String(i?.linha_id))) das += v }
  return total > 0 ? Math.round(das / total * valorVenda * 100) : 0
}
export const valorPremio = (base: number, meta: number, premio: number, repete: boolean) => base < meta ? 0 : repete ? Math.floor(base / meta) * premio : premio
