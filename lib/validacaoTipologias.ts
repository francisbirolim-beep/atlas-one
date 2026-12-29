// Fila "Validar tipologias" da Engenharia: calcula a receita com as escolhas da tela e compara com um orçamento real do W.Vetro.
import { calcularFormulaCorteIsolada, calcularFormulasCorte, resolverFormulaCondicional, type PecaFormula, type VariavelTipologia } from '@/lib/formulasCorteEngine'
import { calcularAcessoriosTecnicos } from '@/lib/formulasAcessoriosEngine'
import type { AcessorioFormulaCorte, VidroFormulaCorte } from '@/lib/engenhariaFormulasCorte'

export type ReceitaFila = { variaveis: VariavelTipologia[]; pecas: PecaFormula[]; acessorios: AcessorioFormulaCorte[]; vidro: VidroFormulaCorte; folgas?: { largura_mm: number; altura_mm: number } }
/** Orçamento do W.Vetro guardado como referência: perfis = [código, L ou H, medida em mm, quantidade]. */
export type AmostraWvetro = { orcamento: number | string; data: string; codigo: string; nome: string; largura: number; altura: number; opcoes: Record<string, string>; perfis: [string, string, number, number][]; acessorios: Record<string, number>; vidros: [number, number, number][] }
export type SituacaoFila = 'a_validar' | 'ajustar' | 'falta_dado' | 'liberada'
export type RegistroFila = { por: string; em: string; opcoes?: Record<string, string>; texto?: string; largura?: number; altura?: number }
export type MetaFila = { linha: string; grupo: string; folhas: number; situacao: SituacaoFila; iguais: number; comparados: number; pendencias: string[]; referencias: AmostraWvetro[]; validacoes?: RegistroFila[]; apontamentos?: RegistroFila[] }
export type LinhaCalculo = { codigo: string; descricao: string; eixo: string; medida: number | null; quantidade: number }
export type LinhaComparada = { grupo: 'Perfis' | 'Vidros' | 'Acessórios'; codigo: string; descricao: string; medida: string; atlas: number | null; wvetro: number | null; igual: boolean }

const codigoLimpo = (c: string) => c.replace(/^LG-/, 'LG')
const mm = (v: number, sobra: number) => Math.floor(v + sobra)

export function calcularReceita(receita: ReceitaFila, largura: number, altura: number, opcoes: Record<string, string>, folhas: number) {
  const folgas = receita.folgas || { largura_mm: 4, altura_mm: 4 }
  const pecas = calcularFormulasCorte({ tipologia_id: 'fila', variaveis: receita.variaveis, pecas: receita.pecas, folgas }, largura, altura, opcoes)
  const resultados = calcularAcessoriosTecnicos(receita.acessorios, largura, altura, folhas, pecas, opcoes, folgas)
  const v = receita.vidro, medida = (f?: string, c?: VidroFormulaCorte['condicoes_largura']) => calcularFormulaCorteIsolada(resolverFormulaCondicional(f || '0', c, opcoes), largura, altura, undefined, folgas)
  const perfis: LinhaCalculo[] = pecas.map(p => ({ codigo: p.codigo, descricao: p.descricao || '', eixo: p.eixo || '', medida: p.tamanho, quantidade: p.quantidade ?? 1 }))
  const acessorios: LinhaCalculo[] = receita.acessorios.flatMap((a, i) => resultados[i].ativo === false ? [] : [{ codigo: a.codigo, descricao: a.descricao || '', eixo: '', medida: null, quantidade: resultados[i].valor ?? NaN }])
  return { perfis, acessorios, vidro: { largura: medida(v.formula_largura, v.condicoes_largura), altura: medida(v.formula_altura, v.condicoes_altura), quantidade: v.quantidade || folhas } }
}

/** Alguns orçamentos com contramarco foram lançados já com a medida do contramarco. O Atlas parte sempre do vão (24 mm e 12 mm maior). */
export function medidaDoVao(a: Pick<AmostraWvetro, 'perfis' | 'largura' | 'altura'>) {
  const cm = a.perfis.find(p => /^CM/.test(p[0]) && p[1] === 'L')
  return cm && Math.abs(cm[2] - (a.largura - 24)) < 1 ? { largura: a.largura + 24, altura: a.altura + 12 } : { largura: a.largura, altura: a.altura }
}

export function compararComWvetro(receita: ReceitaFila, amostra: AmostraWvetro, folhas: number, opcoes = amostra.opcoes): LinhaComparada[] {
  const { largura, altura } = medidaDoVao(amostra), r = calcularReceita(receita, largura, altura, opcoes, folhas), saida: LinhaComparada[] = []
  type Soma = Map<string, { codigo: string; descricao: string; medida: string; q: number }>
  const somar = (m: Soma, k: string, codigo: string, descricao: string, medida: string, q: number) => { const x = m.get(k); if (x) x.q += q; else m.set(k, { codigo, descricao, medida, q }) }
  const juntar = (grupo: LinhaComparada['grupo'], atlas: Soma, wvetro: Soma, tolerancia: (q: number) => number) => {
    Array.from(new Set([...Array.from(atlas.keys()), ...Array.from(wvetro.keys())])).forEach(k => {
      const a = atlas.get(k), w = wvetro.get(k), qa = a?.q ?? null, qw = w?.q ?? null
      saida.push({ grupo, codigo: (a || w)!.codigo, descricao: a?.descricao || '', medida: (a || w)!.medida, atlas: qa, wvetro: qw, igual: qa !== null && qw !== null && Math.abs(qa - qw) <= tolerancia(qw) })
    })
  }
  // O W.Vetro guarda décimos de milímetro; na serra vale o milímetro de baixo.
  const pa: Soma = new Map(), pw: Soma = new Map(), eixo = (e: string) => e === 'L' ? 'largura' : 'altura'
  for (const p of r.perfis) { const t = mm(p.medida || 0, 1e-6); somar(pa, `${codigoLimpo(p.codigo)} ${p.eixo} ${t}`, codigoLimpo(p.codigo), p.descricao, `${t} (${eixo(p.eixo)})`, p.quantidade) }
  for (const [c, e, t, q] of amostra.perfis) { const v = mm(t, 0.011); somar(pw, `${codigoLimpo(c)} ${e} ${v}`, codigoLimpo(c), '', `${v} (${eixo(e)})`, q) }
  juntar('Perfis', pa, pw, () => 0.001)
  if (amostra.vidros.length) {
    const va: Soma = new Map(), vw: Soma = new Map()
    somar(va, `${r.vidro.largura} x ${r.vidro.altura}`, 'Vidro', '', `${r.vidro.largura} x ${r.vidro.altura}`, r.vidro.quantidade)
    for (const [l, a, q] of amostra.vidros) somar(vw, `${l} x ${a}`, 'Vidro', '', `${l} x ${a}`, q)
    juntar('Vidros', va, vw, () => 0.001)
  }
  const aa: Soma = new Map(), aw: Soma = new Map()
  for (const a of r.acessorios) somar(aa, a.codigo, a.codigo, a.descricao, '', a.quantidade)
  // Vidro de 6 mm usa a cunha GUA256 no lugar da GUA259, com o mesmo comprimento.
  const trocaCunha = amostra.acessorios.GUA256 !== undefined && amostra.acessorios.GUA259 === undefined
  for (const [c, q] of Object.entries(amostra.acessorios)) { const k = c === 'GUA256' && trocaCunha ? 'GUA259' : c; somar(aw, k, k, '', '', q) }
  juntar('Acessórios', aa, aw, q => Math.max(0.012, q * 0.001))
  return saida.sort((a, b) => Number(a.igual) - Number(b.igual))
}
