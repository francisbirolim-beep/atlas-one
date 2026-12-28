// Vidros do orçamento: só os liberados para a linha e com preço conhecido (testado em scripts/test-orcamento-variaveis-padrao.cjs).
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
export type VidroLiberado = { linha_id: string; tipologia_id: string | null; nome: string; padrao: boolean }
export type VidrosOrcamento = { liberados: VidroLiberado[]; comPreco: string[] }
type Opcao = { chave: string; label: string }

/** R$/m² de um vidro da referência W.Vetro. custoUltimo é o total da última peça, de medida
 *  desconhecida: só dá para dividir quando ele é o da maior ou o da menor peça. Fora disso,
 *  vale maior custo ÷ maior medida. Peça abaixo de 1 m² tem cobrança mínima e não serve de base. */
export function valorM2Vidro(c: { custoUltimo?: number | null; custoMin?: number | null; custoMax?: number | null; medidaMin?: number | null; medidaMax?: number | null }) {
  const ultimo = num(c.custoUltimo), menor = num(c.custoMin), maior = num(c.custoMax) || ultimo
  const m2Menor = num(c.medidaMin), m2Maior = num(c.medidaMax) || m2Menor
  const usarMenor = ultimo > 0 && ultimo === menor && menor < maior && m2Menor >= 1
  const custo = usarMenor ? menor : maior
  const m2 = usarMenor ? m2Menor : m2Maior
  return { custo, m2, valor: custo > 0 && m2 > 0 ? custo / m2 : 0 }
}

/** "INCOLOR 06MM - TEMPERADO" vira "Incolor 6 mm temperado". */
export function rotuloVidro(nome: string) {
  const t = nome.toLowerCase().replace(/0?(\d+)\s*mm\b/g, '$1 mm').replace(/\s+-\s+/g, ' ').trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** Lista própria da tipologia, se existir; senão a da linha; sem nenhuma das duas, todos. Sempre só com preço. */
function vidrosDaEsquadria({ liberados, comPreco }: VidrosOrcamento, linhaId?: string | null, tipologiaId?: string | null) {
  const daLinha = liberados.filter(v => v.linha_id === linhaId)
  const proprios = daLinha.filter(v => v.tipologia_id && v.tipologia_id === tipologiaId)
  const lista = proprios.length ? proprios : daLinha.filter(v => !v.tipologia_id)
  return lista.length ? lista.filter(v => comPreco.includes(v.nome)) : comPreco.map(nome => ({ nome, padrao: false }))
}

export function opcoesDeVidro(vidros: VidrosOrcamento | null, linhaId: string | null | undefined, tipologiaId: string | null | undefined, atual = '', antigas: Opcao[] = []): Opcao[] {
  const lista = vidros ? vidrosDaEsquadria(vidros, linhaId, tipologiaId).map(v => ({ chave: v.nome, label: rotuloVidro(v.nome) })) : []
  if (!lista.length) return antigas
  if (!atual || lista.some(o => o.chave === atual)) return lista
  return [...lista, { chave: atual, label: `${antigas.find(o => o.chave === atual)?.label || rotuloVidro(atual)} (escolha um da lista)` }]
}

export const vidroPadrao = (vidros: VidrosOrcamento | null, linhaId?: string | null, tipologiaId?: string | null) =>
  vidros ? vidrosDaEsquadria(vidros, linhaId, tipologiaId).find(v => v.padrao)?.nome || null : null
