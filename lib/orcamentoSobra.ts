// Perda, sobra e sucata das barras no orçamento. Só funções puras.
import { chaveCor } from './orcamentoCor'

/** perda: o que se perde por barra nas pontas. disco: espessura do corte. minimo: menor pedaço que ainda se aproveita. sucata: valor do quilo da sucata. */
export type RegrasSobra = { perda_normal: number; perda_especial: number; disco: number; minimo: number; sucata_kg: number; minimos: Record<string, number> }
export const REGRAS_SOBRA_PADRAO: RegrasSobra = { perda_normal: 40, perda_especial: 80, disco: 0, minimo: 500, sucata_kg: 13, minimos: {} }
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? x : null }

export function montarRegras(...fontes: unknown[]): RegrasSobra {
  const r: RegrasSobra = { ...REGRAS_SOBRA_PADRAO, minimos: {} }
  for (let f of fontes) {
    if (typeof f === 'string') { try { f = JSON.parse(f) } catch { f = null } }
    if (!f || typeof f !== 'object') continue
    const o = f as Record<string, unknown>
    for (const k of ['perda_normal', 'perda_especial', 'disco', 'minimo', 'sucata_kg'] as const) if (o[k] !== null && o[k] !== undefined && o[k] !== '') r[k] = n(o[k]) ?? r[k]
    for (const [id, v] of Object.entries((o.minimos as object) || {})) { const x = n(v); if (x !== null) r.minimos[id] = x }
  }
  return r
}
/** Branco e preto voltam para o estoque com facilidade; as outras cores, quase nunca. */
export const corComum = (cor: unknown) => /^(branco|preto)\b/.test(chaveCor(cor))
export const perdaDaBarra = (r: RegrasSobra, cor: unknown) => corComum(cor) ? r.perda_normal : r.perda_especial
export const minimoDoPerfil = (r: RegrasSobra, produtoId: unknown) => r.minimos[String(produtoId)] ?? r.minimo

export type BarraCalculada = { produto_id?: string | null; cor_ref?: string | null; comprimento_inicial_mm: unknown; sobra_final_mm: unknown; reaproveitavel?: boolean | null }
export function destinoDaBarra(b: BarraCalculada, cortesMm: number) {
  const inicial = Number(b.comprimento_inicial_mm) || 0, sobra = Number(b.sobra_final_mm) || 0, perda = Math.max(0, inicial - cortesMm - sobra), guarda = !!b.reaproveitavel && sobra > 0
  // A perda é sempre cobrada. O pedaço que volta ao estoque só é cobrado nas cores especiais.
  return { sobra, perda, guarda, cobrarMm: perda + (guarda && corComum(b.cor_ref) ? 0 : sobra) }
}
/** O que se cobra é a diferença entre o quilo comprado e o que a sucata devolve. */
export const custoDaSobra = (mm: number, pesoM: number, quilo: number, sucataKg: number) => mm / 1000 * pesoM * Math.max(0, quilo - sucataKg)

export type GrupoBarras = { chave: string; produtoId: string; cor: string; barraMm: number; barras: number; estoque: number; sobraMm: number; sucataMm: number; perdaMm: number; planos: { vezes: number; cortes: { mm: number; ref: string | null }[]; perda: number; sobra: number; guarda: boolean; daSobra: boolean }[] }
/** Junta por perfil e cor o que comprar, e as barras com os mesmos cortes viram um desenho só. */
export function agruparBarras(barras: any[], cortes: any[]): GrupoBarras[] {
  const porBarra = new Map<string, any[]>(); for (const c of cortes) porBarra.set(String(c.barra_id), [...(porBarra.get(String(c.barra_id)) || []), c])
  const grupos = new Map<string, GrupoBarras>()
  for (const b of barras) {
    const nova = b.fonte_tipo === 'barra_nova', chave = `${b.produto_id}|${chaveCor(b.cor_ref)}`, lista = (porBarra.get(String(b.id)) || []).map(c => ({ mm: Number(c.comprimento_mm) || 0, ref: c.item_ref || null })).sort((x, y) => y.mm - x.mm)
    const d = destinoDaBarra(b, lista.reduce((s, c) => s + c.mm, 0))
    const g = grupos.get(chave) || { chave, produtoId: String(b.produto_id), cor: String(b.cor_ref || ''), barraMm: 0, barras: 0, estoque: 0, sobraMm: 0, sucataMm: 0, perdaMm: 0, planos: [] }
    if (nova) { g.barras += 1; g.barraMm = Math.max(g.barraMm, Number(b.comprimento_inicial_mm) || 0) } else g.estoque += 1
    g.perdaMm += d.perda; if (d.guarda) g.sobraMm += d.sobra; else g.sucataMm += d.sobra
    const igual = g.planos.find(p => p.daSobra === !nova && Math.abs(p.sobra - d.sobra) < 0.5 && p.cortes.length === lista.length && p.cortes.every((c, i) => Math.abs(c.mm - lista[i].mm) < 0.5))
    if (igual) igual.vezes += 1; else g.planos.push({ vezes: 1, cortes: lista, perda: d.perda, sobra: d.sobra, guarda: d.guarda, daSobra: !nova })
    grupos.set(chave, g)
  }
  return [...grupos.values()]
}
