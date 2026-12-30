export type LinhaResultado = { id: string; numero: string; data: string; cliente: string; cidade: string; situacao: string; vendedor: string; venda: number; custo: number; desconto: number }
/** Orçamento sem custo calculado conta na venda, mas fica fora da margem: senão ela pareceria maior do que é. */
export function resumoOrcamentos(ls: Pick<LinhaResultado, 'venda' | 'custo' | 'desconto'>[]) {
  const com = ls.filter(l => l.custo > 0 && l.venda > 0), venda = ls.reduce((s, l) => s + l.venda, 0), vc = com.reduce((s, l) => s + l.venda, 0), custo = com.reduce((s, l) => s + l.custo, 0)
  return { venda, custo, desconto: ls.reduce((s, l) => s + l.desconto, 0), lucro: vc - custo, sobreCusto: custo > 0 ? (vc / custo - 1) * 100 : null, daVenda: vc > 0 ? (1 - custo / vc) * 100 : null, semCusto: ls.filter(l => !(l.custo > 0)).length }
}
