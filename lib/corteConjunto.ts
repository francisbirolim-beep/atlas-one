// Corte juntando obras: os mesmos cortes, reaproveitando a barra de uma obra na outra. Só simula, não mexe em compra nem estoque.
import { otimizarPerfis, type CortePerfil } from './aproveitamentoPerfis'
import { chaveCor } from './orcamentoCor'
import { minimoDoPerfil, perdaDaBarra, type RegrasSobra } from './orcamentoSobra'

export type CorteDaObra = { obra: string; produto_id: string; cor_ref: string | null; comprimento_mm: number; barra_mm: number }
export function juntarObras(cortes: CorteDaObra[], regras: RegrasSobra) {
  const op = { perdaCorteMm: regras.disco, perdaBarraMm: (c?: string | null) => perdaDaBarra(regras, c), minimoDoPerfilMm: (id: string) => minimoDoPerfil(regras, id) }
  // Barras do mesmo perfil e cor podem ter vindo com nomes de cor escritos diferente ou tamanhos diferentes: usa o maior tamanho do perfil.
  const barra = new Map<string, number>(); for (const c of cortes) barra.set(c.produto_id, Math.max(barra.get(c.produto_id) || 0, c.barra_mm))
  const lista = (cs: CorteDaObra[]): CortePerfil[] => cs.map((c, i) => ({ id: `${c.obra}:${i}`, item_ref: c.obra, produto_id: c.produto_id, codigo: c.produto_id, cor_ref: chaveCor(c.cor_ref), comprimento_mm: c.comprimento_mm, quantidade: 1, comprimento_barra_mm: barra.get(c.produto_id) || c.barra_mm }))
  const obras = [...new Set(cortes.map(c => c.obra))], conta = (r: ReturnType<typeof otimizarPerfis>, id: string, cor: string) => r.barras.filter(b => b.produto_id === id && (b.cor_ref || '') === cor).length
  const separado = obras.map(o => otimizarPerfis(lista(cortes.filter(c => c.obra === o)), [], op)), junto = otimizarPerfis(lista(cortes), [], op)
  const barras = junto.barras.map((b, i) => ({ ...b, id: String(i) })), pedacos = barras.flatMap(b => b.cortes.map(c => ({ ...c, barra_id: b.id })))
  const porPerfil = [...new Set(junto.barras.map(b => `${b.produto_id}|${b.cor_ref || ''}`))].map(k => { const [id, cor] = k.split('|'); return { chave: k, produtoId: id, cor, separado: separado.reduce((s, r) => s + conta(r, id, cor), 0), junto: conta(junto, id, cor) } })
  return { barras, cortes: pedacos, porPerfil, separado: separado.reduce((s, r) => s + r.barras.length, 0), junto: junto.barras.length, pendencias: junto.pendencias }
}
