import { otimizarPerfis, agruparCompraDeBarras, type CortePerfil } from './aproveitamentoPerfis'

// Plano de corte da simulação: aproveitamento das barras com o otimizador do Atlas (best-fit decrescente).
// Barra pelo cadastro do produto; sem cadastro usa 6.000 mm e marca como pendente para conferir.
export const BARRA_PADRAO_MM = 6000
export function planoDeCorte(
  linhas: { categoria: string; codigo: string; nome: string; quantidade: number; medida?: number; chave: string }[],
  produtos: Record<string, { id: string; tamanho_barra_mm: number | null }>,
  esquadrias: number, perdaCorteMm: number, sobraMinimaMm: number,
) {
  const pendentes = new Set<string>()
  const cortes: CortePerfil[] = []
  for (const l of linhas) {
    if (l.categoria !== 'perfil' || !(Number(l.medida) > 0)) continue
    const qtd = Math.round(l.quantidade * esquadrias)
    if (qtd <= 0) continue
    const barra = produtos[l.codigo]?.tamanho_barra_mm || null
    if (!barra) pendentes.add(l.codigo)
    cortes.push({ id: l.chave, produto_id: produtos[l.codigo]?.id || 'codigo:' + l.codigo, codigo: l.codigo, comprimento_mm: Number(l.medida), quantidade: qtd, comprimento_barra_mm: barra || BARRA_PADRAO_MM })
  }
  const r = otimizarPerfis(cortes, [], { perdaCorteMm, minimoSobraReaproveitavelMm: sobraMinimaMm })
  const usado = r.barras.reduce((a, b) => a + b.comprimento_usado_mm, 0)
  const total = r.barras.reduce((a, b) => a + b.comprimento_inicial_mm, 0)
  return {
    barras: r.barras.map(b => ({ codigo: b.codigo, comprimento_mm: b.comprimento_inicial_mm, usado_mm: b.comprimento_usado_mm, sobra_mm: b.sobra_final_mm, reaproveitavel: b.reaproveitavel, cortes: b.cortes.map(c => c.comprimento_mm) })),
    compra: agruparCompraDeBarras(r),
    barrasNovas: r.barras_novas,
    aproveitamento: total ? Math.round((1000 * usado) / total) / 10 : null,
    sobraTotalMm: r.sobra_total_mm,
    barraPendente: [...pendentes],
    pendencias: r.pendencias,
  }
}
