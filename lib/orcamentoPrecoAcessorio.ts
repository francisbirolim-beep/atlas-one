// Situação do preço de cada acessório e vidro no orçamento (testado em scripts/test-orcamento-precos.cjs).
export type SituacaoPreco = 'sem_preco' | 'a_validar' | 'provisorio' | 'validado'
/** Preço vigente na tabela da empresa, com a sugestão que veio do W.Vetro. */
export type PrecoTabela = { custo: number; validadoEm: string | null; atualizadoEm: string | null; por: string | null; sugerido: number; sugeridoEm: string | null; ultimaCompra: number; ultimaCompraEm: string | null }
export type ProdutoComPreco = {
  id: string; custo?: number | null; custo_wvetro_ultimo?: number | null; custo_wvetro_atualizado_em?: string | null
  custo_atualizado_em?: string | null; custo_atualizado_por_nome?: string | null; custo_validado_em?: string | null
  ultima_compra_custo?: number | null; ultima_compra_em?: string | null
}
export type VidroNaTabela = { chave: string; custo_unitario: number; updated_at?: string | null; atualizado_por_nome?: string | null }
export type LinhaComPreco = {
  id: string; categoria: string; item_ref?: string | null; produto_id?: string | null; codigo?: string | null; descricao: string
  quantidade: number; custo_unitario: number; custo_pendente: boolean; incluido_manual?: boolean; origem_custo: string; origem_custo_oficial?: string | null
  referencia_custo_valor?: number | null; referencia_custo_dados?: Record<string, unknown> | null
}
export const DIAS_ALERTA_PADRAO = 90

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
const tempo = (v: unknown) => { const t = v ? new Date(String(v)).getTime() : NaN; return Number.isFinite(t) ? t : 0 }
export const chaveVidro = (nome: unknown) => String(nome ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
export const nomeDoVidro = (l: Pick<LinhaComPreco, 'referencia_custo_dados'>) => String(l.referencia_custo_dados?.vidro || '').trim()
export const ehProvisorio = (l: Pick<LinhaComPreco, 'referencia_custo_dados'>) => l.referencia_custo_dados?.preco_provisorio === true
/** Orçamento importado do W.Vetro guarda o custo da época e não passa por esta conferência. */
const importado = (l: LinhaComPreco) => l.referencia_custo_dados?.fonte === 'orcamento_wvetro'
const conferePreco = (l: LinhaComPreco) => (l.categoria === 'acessorio' || l.categoria === 'vidro') && !importado(l) && !l.incluido_manual

export function precoDaTabela(l: LinhaComPreco, produto?: ProdutoComPreco | null, vidros: VidroNaTabela[] = []): PrecoTabela {
  if (l.categoria === 'vidro') {
    const chave = chaveVidro(nomeDoVidro(l)), v = chave ? vidros.find(x => chaveVidro(x.chave) === chave) : null
    const em = v?.updated_at || null, d = l.referencia_custo_dados || {}
    return { custo: num(v?.custo_unitario), validadoEm: num(v?.custo_unitario) > 0 ? em : null, atualizadoEm: em, por: v?.atualizado_por_nome || null, sugerido: num(d.custo_referencia_m2), sugeridoEm: d.ultimo_custo_em ? String(d.ultimo_custo_em) : null, ultimaCompra: 0, ultimaCompraEm: null }
  }
  const sugerido = num(produto?.custo_wvetro_ultimo) || num(l.referencia_custo_valor), sugeridoEm = produto?.custo_wvetro_atualizado_em || null
  // O custo que veio do W.Vetro sem mudança usa a data de lá.
  const atualizadoEm = produto?.custo_atualizado_em || (sugerido > 0 && (num(produto?.custo) <= 0 || num(produto?.custo) === sugerido) ? sugeridoEm : null)
  return { custo: num(produto?.custo), validadoEm: produto?.custo_validado_em || null, atualizadoEm, por: produto?.custo_atualizado_por_nome || null, sugerido, sugeridoEm, ultimaCompra: num(produto?.ultima_compra_custo), ultimaCompraEm: produto?.ultima_compra_em || null }
}

export function situacaoPreco(l: LinhaComPreco, tabela: PrecoTabela): SituacaoPreco {
  if (num(l.custo_unitario) <= 0 || l.custo_pendente) return 'sem_preco'
  if (ehProvisorio(l)) return 'provisorio'
  if (!conferePreco(l) || l.origem_custo === 'manual' || l.origem_custo === 'catalogo') return 'validado'
  return tabela.validadoEm ? 'validado' : 'a_validar'
}

export function idadeEmDias(data: string | null, hoje = new Date()): number | null {
  const t = tempo(data)
  return t ? Math.max(0, Math.floor((hoje.getTime() - t) / 86400000)) : null
}

/** O vidro entra na chave: trocar o vidro não leva junto o preço digitado para o anterior. */
export const chaveDaLinha = (l: Pick<LinhaComPreco, 'item_ref' | 'categoria' | 'produto_id' | 'codigo' | 'descricao' | 'referencia_custo_dados'>) =>
  [l.item_ref || '', l.categoria, l.categoria === 'vidro' ? chaveVidro(nomeDoVidro(l)) || l.descricao : l.produto_id || l.codigo || l.descricao].join('|')

/** O preço digitado continua valendo quando a composição é recalculada. O provisório sai assim que a tabela tiver preço validado depois dele. */
export function mantemPrecoDigitado(l: LinhaComPreco, tabela: PrecoTabela): boolean {
  if (l.incluido_manual || l.origem_custo !== 'manual' || num(l.custo_unitario) <= 0) return false
  if (!ehProvisorio(l)) return true
  return !(tabela.validadoEm && tabela.custo > 0 && tempo(tabela.validadoEm) >= tempo(l.referencia_custo_dados?.preco_provisorio_em))
}

/** Linhas do orçamento que precisam receber o preço novo da tabela. */
export function linhasDesatualizadas<T extends LinhaComPreco>(linhas: T[], tabelaDe: (l: T) => PrecoTabela): Array<{ linha: T; custo: number }> {
  return linhas.flatMap(linha => {
    const t = tabelaDe(linha)
    if (!conferePreco(linha) || t.custo <= 0) return []
    if (ehProvisorio(linha)) return mantemPrecoDigitado(linha, t) ? [] : [{ linha, custo: t.custo }]
    if (linha.custo_pendente || linha.origem_custo === 'manual') return []
    // Vidro calculado pela sugestão passa para a tabela assim que ela tiver preço.
    if (linha.categoria === 'acessorio' && linha.origem_custo !== 'produto') return []
    return Math.abs(t.custo - num(linha.custo_unitario)) > 0.0001 || (linha.categoria === 'vidro' && linha.origem_custo !== 'catalogo') ? [{ linha, custo: t.custo }] : []
  })
}
