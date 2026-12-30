// Quando o Atlas pode calcular os materiais sozinho e quando a lista ficou velha. Sem banco (testado em scripts/test-orcamento-pacote-atual.cjs).
const lista = (v: unknown): any[] => Array.isArray(v) ? v : []
const sobMedida = (i: any) => !i?.item_tipo || i.item_tipo === 'sob_medida'
/** Orçamento em montagem com tipologia escolhida em tudo. O enviado e o vendido ninguém recalcula sem pedir. */
export const podeCalcularSozinho = (orc: any) => orc?.status === 'rascunho' && lista(orc?.itens).some(sobMedida) && lista(orc?.itens).filter(sobMedida).every(i => !!i?.tipologia_id)
const ordenado = (o: any) => JSON.stringify(Object.entries(o || {}).filter(([, v]) => v !== null && v !== '').sort(([a], [b]) => a < b ? -1 : 1))
const marca = (i: any) => [i?.id, i?.tipologia_id || '', Number(i?.largura_mm) || 0, Number(i?.altura_mm) || 0, Number(i?.quantidade) || 1, String(i?.folhas || ''), i?.contramarco || '', ordenado(i?.variaveis)].join('|')
/** Medida, tipologia, quantidade ou variável mudou depois do cálculo. */
export function materiaisDesatualizados(itens: unknown, calculados: unknown): boolean {
  const a = lista(itens).filter(sobMedida), b = lista(calculados).filter(sobMedida)
  if (!b.length) return false
  return a.length !== b.length || a.some(i => !b.some(x => marca(x) === marca(i)))
}
