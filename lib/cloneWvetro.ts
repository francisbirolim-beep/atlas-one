// Clone W.Vetro: aprende regras (fórmulas de corte, medidas de vidro e quantidades de acessórios)
// a partir dos orçamentos W.Vetro já importados, calcula um item pelo clone e compara com o W.Vetro.
// Funções puras, sem banco: o servidor busca as amostras e grava o resultado como rascunho.

export type Categoria = 'perfil' | 'vidro' | 'acessorio'

export type LinhaWvetro = Record<string, unknown>
export type ComposicaoWvetro = { perfis?: LinhaWvetro[]; vidros?: LinhaWvetro[]; acessorios?: LinhaWvetro[] }

export type Amostra = {
  itemId: string
  orcamentoId?: string | null
  largura: number
  altura: number
  quantidade: number
  composicao: ComposicaoWvetro
}

export type Base = 'L' | 'H'
export type RegraMedida = { base: Base; fator: number; desvio: number }
export type RegraQuantidade =
  | { tipo: 'fixo'; valor: number }
  | { tipo: 'linear'; base: 'L' | 'H' | 'P' | 'S'; a: number; b: number; arredondar?: 'cima' | 'proximo' }
  | { tipo: 'linear2'; a: number; b: number; c: number; arredondar?: 'cima' | 'proximo' }
  | { tipo: 'media'; valor: number }

export type Regra = {
  // Peça que só aparece em parte dos orçamentos: depende de uma opção (contramarco, arremate...).
  // A opção é identificada pela peça principal do grupo que sempre aparece junto.
  opcao?: string
  opcaoNome?: string
  medida?: RegraMedida
  largura?: RegraMedida
  altura?: RegraMedida
  quantidade: RegraQuantidade
}

export type ComponenteAprendido = {
  categoria: Categoria
  chave: string
  codigo: string
  nome: string
  posicao: string
  corte: string
  regra: Regra
  presenca: number
  amostras: number
  acertos: number
  precoSugerido: number | null
  precoUnidade: string
  ordem: number
}

export type ResultadoAprendizado = {
  amostras: number
  componentes: ComponenteAprendido[]
  acerto: Record<Categoria, number | null>
}

export type LinhaCalculada = {
  categoria: Categoria
  chave: string
  codigo: string
  nome: string
  posicao: string
  corte: string
  quantidade: number
  medida?: number
  largura?: number
  altura?: number
}

export type SituacaoComparacao = 'igual' | 'diferente' | 'so_wvetro' | 'so_atlas'
export type LinhaComparacao = {
  categoria: Categoria
  chave: string
  codigo: string
  nome: string
  posicao: string
  corte: string
  atlas: LinhaCalculada | null
  wvetro: LinhaCalculada | null
  situacao: SituacaoComparacao
  diferencas: string[]
}

const TOL_MM = 1
const FATORES = [1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6]

export function num(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN
  if (typeof v !== 'string') return NaN
  const t = v.trim()
  if (!t) return NaN
  const n = Number(t.includes(',') && !t.includes('.') ? t.replace(',', '.') : t)
  return Number.isFinite(n) ? n : NaN
}
const txt = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
const arred = (n: number, casas = 4) => Math.round(n * 10 ** casas) / 10 ** casas
const quaseIgual = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol + 1e-9

function moda(valores: number[], passo = 0.5): number {
  const cont = new Map<number, number>()
  let melhor = NaN, max = -1
  for (const v of valores) {
    const k = Math.round(v / passo) * passo
    const c = (cont.get(k) || 0) + 1
    cont.set(k, c)
    if (c > max || (c === max && Math.abs(k) < Math.abs(melhor))) { max = c; melhor = k }
  }
  return melhor
}
const mediana = (v: number[]) => {
  const s = v.filter(Number.isFinite).sort((a, b) => a - b)
  if (!s.length) return NaN
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

// ---------- leitura da composição W.Vetro de um item ----------

type Ocorrencia = { chave: string; categoria: Categoria; codigo: string; nome: string; posicao: string; corte: string; qtd: number; medida?: number; largura?: number; altura?: number; custo: number; m2?: number }

// Lê a composição em valores por esquadria (divide pela quantidade do item).
export function ocorrenciasDoItem(comp: ComposicaoWvetro, quantidadeItem: number): Ocorrencia[] {
  const q = quantidadeItem > 0 ? quantidadeItem : 1
  const out: Ocorrencia[] = []
  const contador = new Map<string, number>()
  const chaveUnica = (base: string) => {
    const n = (contador.get(base) || 0) + 1
    contador.set(base, n)
    return n === 1 ? base : `${base}#${n}`
  }
  const perfis = [...(Array.isArray(comp?.perfis) ? comp.perfis : [])]
    .sort((a, b) => num(a.Medida) - num(b.Medida))
  for (const p of perfis) {
    const codigo = txt(p.Codigo), nome = txt(p.Nome), posicao = txt(p.Posicao), corte = txt(p.Corte)
    const medidaM = num(p.Medida)
    if (!codigo && !nome) continue
    out.push({
      chave: chaveUnica(['perfil', codigo, nome, posicao, corte].join('|')), categoria: 'perfil', codigo, nome, posicao, corte,
      qtd: num(p.Qtde) / q, medida: Number.isFinite(medidaM) ? Math.round(medidaM * 1000) : undefined, custo: num(p.CustoVlr) / q,
    })
  }
  const vidros = [...(Array.isArray(comp?.vidros) ? comp.vidros : [])]
  for (const v of vidros) {
    const codigo = txt(v.Codigo) || 'VIDRO', nome = txt(v.Especificacao) || txt(v.Nome) || 'Vidro', posicao = txt(v.Posicao)
    out.push({
      chave: chaveUnica(['vidro', posicao, codigo].join('|')), categoria: 'vidro', codigo, nome, posicao, corte: txt(v.TipoFixacao),
      qtd: num(v.Qtde) / q, largura: num(v.Largura), altura: num(v.Altura), custo: num(v.CustoVlr) / q, m2: num(v.M2) / q,
    })
  }
  const acess = [...(Array.isArray(comp?.acessorios) ? comp.acessorios : [])]
  for (const a of acess) {
    const codigo = txt(a.Codigo), nome = txt(a.Nome)
    if (!codigo && !nome) continue
    out.push({ chave: chaveUnica(['acessorio', codigo].join('|')), categoria: 'acessorio', codigo, nome, posicao: '', corte: '', qtd: num(a.Qtde) / q, custo: num(a.CustoVlr) / q })
  }
  return out
}

// ---------- aprendizado ----------

type Ponto = { L: number; H: number; o: Ocorrencia; item?: string }

function aprenderMedida(pontos: { L: number; H: number; v: number }[], basePreferida?: Base): { regra: RegraMedida; ok: number } | null {
  const validos = pontos.filter(p => Number.isFinite(p.v))
  if (!validos.length) return null
  let melhor: { regra: RegraMedida; ok: number } | null = null
  const bases: Base[] = basePreferida === 'H' ? ['H', 'L'] : ['L', 'H']
  for (const base of bases) {
    for (const fator of FATORES) {
      const desvio = moda(validos.map(p => p.v - fator * (base === 'L' ? p.L : p.H)))
      const ok = validos.filter(p => quaseIgual(p.v, fator * (base === 'L' ? p.L : p.H) + desvio, TOL_MM)).length
      if (!melhor || ok > melhor.ok) melhor = { regra: { base, fator: arred(fator, 6), desvio }, ok }
    }
  }
  return melhor
}

function valorBase(base: 'L' | 'H' | 'P' | 'S', L: number, H: number) {
  const l = L / 1000, h = H / 1000
  return base === 'L' ? l : base === 'H' ? h : base === 'P' ? 2 * (l + h) : l + h
}

function aplicarArredondamento(v: number, a?: 'cima' | 'proximo') {
  if (a === 'cima') return Math.ceil(v - 1e-6)
  if (a === 'proximo') return Math.round(v)
  return v
}

export function calcularQuantidade(r: RegraQuantidade, L: number, H: number): number {
  if (r.tipo === 'fixo' || r.tipo === 'media') return r.valor
  if (r.tipo === 'linear') return aplicarArredondamento(r.a * valorBase(r.base, L, H) + r.b, r.arredondar)
  return aplicarArredondamento(r.a * (L / 1000) + r.b * (H / 1000) + r.c, r.arredondar)
}

const tolQtd = (q: number) => Math.max(0.01 * Math.abs(q), 0.006)

function regressao(x: number[], y: number[]) {
  const n = x.length
  if (n < 2) return null
  const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n
  let sxx = 0, sxy = 0
  for (let i = 0; i < n; i++) { sxx += (x[i] - mx) ** 2; sxy += (x[i] - mx) * (y[i] - my) }
  if (sxx < 1e-12) return null
  const a = sxy / sxx
  return { a, b: my - a * mx }
}
function regressao2(l: number[], h: number[], y: number[]) {
  const n = y.length
  if (n < 3) return null
  const ml = l.reduce((a, b) => a + b, 0) / n, mh = h.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n
  let sll = 0, shh = 0, slh = 0, sly = 0, shy = 0
  for (let i = 0; i < n; i++) {
    const dl = l[i] - ml, dh = h[i] - mh, dy = y[i] - my
    sll += dl * dl; shh += dh * dh; slh += dl * dh; sly += dl * dy; shy += dh * dy
  }
  const det = sll * shh - slh * slh
  if (Math.abs(det) < 1e-12) return null
  const a = (sly * shh - shy * slh) / det, b = (shy * sll - sly * slh) / det
  return { a, b, c: my - a * ml - b * mh }
}

// Prefere coeficientes com menos casas decimais quando acertam o mesmo número de casos.
function simplicidade(r: RegraQuantidade) {
  const casas = (n: number) => { const t = String(Math.abs(n)); const i = t.indexOf('.'); return i < 0 ? 0 : t.length - i - 1 }
  if (r.tipo === 'linear') return -casas(r.a)
  if (r.tipo === 'linear2') return -(casas(r.a) + casas(r.b))
  return 0
}

export function aprenderQuantidade(pontos: { L: number; H: number; q: number }[]): { regra: RegraQuantidade; ok: number } {
  const v = pontos.filter(p => Number.isFinite(p.q))
  if (!v.length) return { regra: { tipo: 'media', valor: 0 }, ok: 0 }
  const conta = (r: RegraQuantidade) => v.filter(p => quaseIgual(p.q, calcularQuantidade(r, p.L, p.H), tolQtd(p.q))).length
  const fixo: RegraQuantidade = { tipo: 'fixo', valor: arred(moda(v.map(p => p.q), 0.0001)) }
  let melhor: { regra: RegraQuantidade; ok: number } = { regra: fixo, ok: conta(fixo) }
  if (melhor.ok === v.length) return melhor
  const inteiros = v.every(p => Math.abs(p.q - Math.round(p.q)) < 1e-6)
  const arredondamentos: (undefined | 'cima' | 'proximo')[] = inteiros ? ['proximo', 'cima', undefined] : [undefined]
  const candidatos: RegraQuantidade[] = []
  for (const base of ['L', 'H', 'P', 'S'] as const) {
    const r = regressao(v.map(p => valorBase(base, p.L, p.H)), v.map(p => p.q))
    if (r) for (const ar of arredondamentos) candidatos.push({ tipo: 'linear', base, a: arred(r.a), b: arred(r.b), arredondar: ar })
  }
  const r2 = regressao2(v.map(p => p.L / 1000), v.map(p => p.H / 1000), v.map(p => p.q))
  if (r2) for (const ar of arredondamentos) candidatos.push({ tipo: 'linear2', a: arred(r2.a), b: arred(r2.b), c: arred(r2.c), arredondar: ar })
  // Versões com coeficiente redondo (ex.: 4 × largura − 0,054): o desvio vem da moda dos resíduos.
  for (const c of [...candidatos]) {
    if (c.tipo === 'linear') {
      for (const passo of [1, 0.5, 0.25, 0.1]) {
        const a = Math.round(c.a / passo) * passo
        if (!a) continue
        const b = arred(moda(v.map(p => p.q - a * valorBase(c.base, p.L, p.H)), 0.0005))
        candidatos.push({ ...c, a: arred(a), b })
      }
    } else if (c.tipo === 'linear2') {
      for (const passo of [1, 0.5, 0.25]) {
        const a = Math.round(c.a / passo) * passo, b = Math.round(c.b / passo) * passo
        if (!a && !b) continue
        const cc = arred(moda(v.map(p => p.q - a * p.L / 1000 - b * p.H / 1000), 0.0005))
        candidatos.push({ ...c, a: arred(a), b: arred(b), c: cc })
      }
    }
  }
  for (const c of candidatos) {
    const ok = conta(c)
    // regra mais simples vence no empate (fixo > linear > linear2)
    const exigencia = c.tipo === 'linear2' ? Math.max(1, v.length * 0.02) : 0
    if (ok > melhor.ok + exigencia || (ok === melhor.ok && melhor.regra.tipo === c.tipo && simplicidade(c) > simplicidade(melhor.regra))) melhor = { regra: c, ok }
  }
  if (melhor.ok < v.length * 0.5) {
    const media: RegraQuantidade = { tipo: 'media', valor: arred(mediana(v.map(p => p.q))) }
    return { regra: media, ok: conta(media) }
  }
  return melhor
}

function precoUnitario(o: Ocorrencia): { valor: number; unidade: string } {
  if (!Number.isFinite(o.custo) || o.custo <= 0) return { valor: NaN, unidade: '' }
  if (o.categoria === 'perfil') {
    const metros = (o.medida || 0) / 1000 * (o.qtd || 0)
    return metros > 0 ? { valor: o.custo / metros, unidade: 'm' } : { valor: NaN, unidade: 'm' }
  }
  if (o.categoria === 'vidro') {
    const m2 = Number.isFinite(o.m2) && (o.m2 as number) > 0 ? (o.m2 as number) : ((o.largura || 0) * (o.altura || 0) / 1e6) * (o.qtd || 0)
    return m2 > 0 ? { valor: o.custo / m2, unidade: 'm2' } : { valor: NaN, unidade: 'm2' }
  }
  return o.qtd > 0 ? { valor: o.custo / o.qtd, unidade: 'un' } : { valor: NaN, unidade: 'un' }
}

export function aprender(amostras: Amostra[]): ResultadoAprendizado {
  const validas = amostras.filter(a => a.largura > 0 && a.altura > 0 && a.composicao)
  const porChave = new Map<string, Ponto[]>()
  const ordemChave: string[] = []
  for (const a of validas) {
    for (const o of ocorrenciasDoItem(a.composicao, a.quantidade)) {
      if (!porChave.has(o.chave)) { porChave.set(o.chave, []); ordemChave.push(o.chave) }
      porChave.get(o.chave)!.push({ L: a.largura, H: a.altura, o, item: a.itemId } as Ponto)
    }
  }
  const componentes: ComponenteAprendido[] = []
  const totais: Record<Categoria, { ok: number; n: number }> = { perfil: { ok: 0, n: 0 }, vidro: { ok: 0, n: 0 }, acessorio: { ok: 0, n: 0 } }
  const ordemCat: Record<Categoria, number> = { perfil: 0, vidro: 1000, acessorio: 2000 }
  ordemChave.forEach((chave, idx) => {
    const pts = porChave.get(chave)!
    const o0 = pts[0].o
    const presenca = validas.length ? (100 * pts.length) / validas.length : 0
    const quant = aprenderQuantidade(pts.map(p => ({ L: p.L, H: p.H, q: p.o.qtd })))
    const regra: Regra = { quantidade: quant.regra }
    let acertos = 0
    if (o0.categoria === 'perfil') {
      const preferida: Base | undefined = o0.posicao === 'H' ? 'H' : o0.posicao === 'L' ? 'L' : undefined
      const med = aprenderMedida(pts.map(p => ({ L: p.L, H: p.H, v: p.o.medida ?? NaN })), preferida)
      if (med) regra.medida = med.regra
      acertos = pts.filter(p => med && Number.isFinite(p.o.medida) && quaseIgual(p.o.medida as number, aplicarMedida(med.regra, p.L, p.H), TOL_MM)
        && quaseIgual(p.o.qtd, calcularQuantidade(quant.regra, p.L, p.H), tolQtd(p.o.qtd))).length
    } else if (o0.categoria === 'vidro') {
      const lg = aprenderMedida(pts.map(p => ({ L: p.L, H: p.H, v: p.o.largura ?? NaN })), 'L')
      const al = aprenderMedida(pts.map(p => ({ L: p.L, H: p.H, v: p.o.altura ?? NaN })), 'H')
      if (lg) regra.largura = lg.regra
      if (al) regra.altura = al.regra
      acertos = pts.filter(p => lg && al && quaseIgual(p.o.largura as number, aplicarMedida(lg.regra, p.L, p.H), TOL_MM)
        && quaseIgual(p.o.altura as number, aplicarMedida(al.regra, p.L, p.H), TOL_MM)
        && quaseIgual(p.o.qtd, calcularQuantidade(quant.regra, p.L, p.H), tolQtd(p.o.qtd))).length
    } else {
      acertos = quant.ok
    }
    totais[o0.categoria].ok += acertos
    totais[o0.categoria].n += pts.length
    const precos = pts.map(p => precoUnitario(p.o))
    const preco = mediana(precos.map(p => p.valor))
    componentes.push({
      categoria: o0.categoria, chave, codigo: o0.codigo, nome: o0.nome, posicao: o0.posicao, corte: o0.corte, regra,
      presenca: arred(presenca, 1), amostras: pts.length, acertos,
      precoSugerido: Number.isFinite(preco) ? arred(preco, 4) : null, precoUnidade: precos.find(p => p.unidade)?.unidade || '',
      ordem: ordemCat[o0.categoria] + idx,
    })
  })
  marcarOpcoes(componentes, porChave, validas.length)
  const pct = (c: Categoria) => (totais[c].n ? arred((100 * totais[c].ok) / totais[c].n, 1) : null)
  return { amostras: validas.length, componentes, acerto: { perfil: pct('perfil'), vidro: pct('vidro'), acessorio: pct('acessorio') } }
}

// Agrupa peças condicionais que aparecem sempre juntas (ex.: contramarco + conexões + chumbadores).
// O nome do grupo é o da peça principal (perfil mais frequente do grupo).
const PRESENCA_SEMPRE = 95
function marcarOpcoes(componentes: ComponenteAprendido[], porChave: Map<string, Ponto[]>, total: number) {
  if (!total) return
  const itensDe = (chave: string) => new Set((porChave.get(chave) || []).map(p => p.item || ''))
  const condicionais = componentes.filter(c => c.presenca < PRESENCA_SEMPRE)
    .sort((a, b) => (a.categoria === 'perfil' ? 0 : 1) - (b.categoria === 'perfil' ? 0 : 1) || b.presenca - a.presenca)
  const grupos: { lider: ComponenteAprendido; itens: Set<string> }[] = []
  for (const c of condicionais) {
    const meus = itensDe(c.chave)
    const grupo = grupos.find(g => {
      let inter = 0
      for (const i of meus) if (g.itens.has(i)) inter++
      const uniao = meus.size + g.itens.size - inter
      return uniao > 0 && inter / uniao >= 0.85
    })
    if (grupo) { c.regra.opcao = grupo.lider.chave; c.regra.opcaoNome = grupo.lider.nome || grupo.lider.codigo }
    else { grupos.push({ lider: c, itens: meus }); c.regra.opcao = c.chave; c.regra.opcaoNome = c.nome || c.codigo }
  }
}

// Opções presentes num item W.Vetro: o grupo está ligado quando a peça principal aparece.
export function opcoesDoItem(componentes: ComponenteRegra[], comp: ComposicaoWvetro, quantidadeItem: number): Set<string> {
  const chaves = new Set(ocorrenciasDoItem(comp, quantidadeItem).map(o => o.chave))
  const out = new Set<string>()
  for (const c of componentes) if (c.regra.opcao && c.regra.opcao === c.chave && chaves.has(c.chave)) out.add(c.chave)
  return out
}

// ---------- cálculo pelo clone ----------

export function aplicarMedida(r: RegraMedida, L: number, H: number) {
  return Math.round((r.fator * (r.base === 'L' ? L : H) + r.desvio) * 10) / 10
}

// Peças com opção só entram quando a opção está ligada. Sem informar opções, vale a maioria:
// entra quando a peça principal aparece em pelo menos metade dos orçamentos.
export const PRESENCA_MINIMA = 50

export type ComponenteRegra = Pick<ComponenteAprendido, 'categoria' | 'chave' | 'codigo' | 'nome' | 'posicao' | 'corte' | 'regra' | 'presenca'>

export function calcularItem(componentes: ComponenteRegra[], L: number, H: number, opcoes?: Set<string>): LinhaCalculada[] {
  const out: LinhaCalculada[] = []
  const lider = new Map(componentes.map(c => [c.chave, c]))
  for (const c of componentes) {
    if (c.regra.opcao) {
      if (opcoes) { if (!opcoes.has(c.regra.opcao)) continue }
      else if ((lider.get(c.regra.opcao)?.presenca ?? c.presenca) < PRESENCA_MINIMA) continue
    }
    const quantidade = arred(calcularQuantidade(c.regra.quantidade, L, H), 4)
    if (!(quantidade > 0)) continue
    const linha: LinhaCalculada = { categoria: c.categoria, chave: c.chave, codigo: c.codigo, nome: c.nome, posicao: c.posicao, corte: c.corte, quantidade }
    if (c.categoria === 'perfil' && c.regra.medida) linha.medida = aplicarMedida(c.regra.medida, L, H)
    if (c.categoria === 'vidro') {
      if (c.regra.largura) linha.largura = aplicarMedida(c.regra.largura, L, H)
      if (c.regra.altura) linha.altura = aplicarMedida(c.regra.altura, L, H)
    }
    out.push(linha)
  }
  return out
}

export function linhasWvetro(comp: ComposicaoWvetro, quantidadeItem: number): LinhaCalculada[] {
  return ocorrenciasDoItem(comp, quantidadeItem).map(o => ({
    categoria: o.categoria, chave: o.chave, codigo: o.codigo, nome: o.nome, posicao: o.posicao, corte: o.corte,
    quantidade: arred(o.qtd, 4), medida: o.medida, largura: o.largura, altura: o.altura,
  }))
}

export function comparar(atlas: LinhaCalculada[], wvetro: LinhaCalculada[]): LinhaComparacao[] {
  const mapaA = new Map(atlas.map(l => [l.chave, l]))
  const mapaW = new Map(wvetro.map(l => [l.chave, l]))
  const chaves = [...new Set([...wvetro.map(l => l.chave), ...atlas.map(l => l.chave)])]
  const ordem: Record<Categoria, number> = { perfil: 0, vidro: 1, acessorio: 2 }
  return chaves.map(chave => {
    const a = mapaA.get(chave) || null, w = mapaW.get(chave) || null
    const ref = (w || a)!
    const diferencas: string[] = []
    let situacao: SituacaoComparacao = 'igual'
    if (!a) situacao = 'so_wvetro'
    else if (!w) situacao = 'so_atlas'
    else {
      if (!quaseIgual(a.quantidade, w.quantidade, tolQtd(w.quantidade))) diferencas.push('quantidade')
      if (ref.categoria === 'perfil' && !quaseIgual(a.medida ?? NaN, w.medida ?? NaN, TOL_MM)) diferencas.push('medida')
      if (ref.categoria === 'vidro') {
        if (!quaseIgual(a.largura ?? NaN, w.largura ?? NaN, TOL_MM)) diferencas.push('largura')
        if (!quaseIgual(a.altura ?? NaN, w.altura ?? NaN, TOL_MM)) diferencas.push('altura')
      }
      if (diferencas.length) situacao = 'diferente'
    }
    return { categoria: ref.categoria, chave, codigo: ref.codigo, nome: ref.nome, posicao: ref.posicao, corte: ref.corte, atlas: a, wvetro: w, situacao, diferencas }
  }).sort((x, y) => ordem[x.categoria] - ordem[y.categoria])
}

// Texto curto da regra, para a tela ("L - 30", "L/2 - 70", "2 un", "1,2 × perímetro").
export function descreverMedida(r?: RegraMedida): string {
  if (!r) return '—'
  const fr = r.fator === 1 ? r.base : `${r.base}/${Math.round(1 / r.fator)}`
  if (!r.desvio) return fr
  return `${fr} ${r.desvio > 0 ? '+' : '−'} ${String(Math.abs(r.desvio)).replace('.', ',')}`
}
const fmt = (n: number) => String(arred(n, 4)).replace('.', ',')
export function descreverQuantidade(r: RegraQuantidade): string {
  const ar = (x?: string) => (x === 'cima' ? ' (arredonda para cima)' : x === 'proximo' ? ' (arredonda)' : '')
  if (r.tipo === 'fixo') return `${fmt(r.valor)} fixo`
  if (r.tipo === 'media') return `≈ ${fmt(r.valor)} (sem regra ainda)`
  if (r.tipo === 'linear') {
    const nome = { L: 'largura (m)', H: 'altura (m)', P: 'perímetro (m)', S: '(largura + altura) (m)' }[r.base]
    return `${fmt(r.a)} × ${nome}${r.b ? ` ${r.b > 0 ? '+' : '−'} ${fmt(Math.abs(r.b))}` : ''}${ar(r.arredondar)}`
  }
  return `${fmt(r.a)} × L + ${fmt(r.b)} × H${r.c ? ` ${r.c > 0 ? '+' : '−'} ${fmt(Math.abs(r.c))}` : ''} (m)${ar(r.arredondar)}`
}
