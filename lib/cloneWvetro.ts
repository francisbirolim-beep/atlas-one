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
// multiplo: medida padrão de fábrica, arredondada para cima até o próximo múltiplo (ex.: box de 50 em 50 mm).
// porModulo: a base é dividida pelo nº de módulos do item; desvios guarda o desvio de cada nº de módulos.
// informada: soma (1) ou desconta (−1) a medida informada no orçamento (ex.: fixo = H − altura da folha − 83).
// divisao: módulos separados por montante (ou travessa): peça = (base − perda − (n − 1) × entre) ÷ n; desvios já traz o resultado de 1 a 12 módulos.
export type RegraMedida = { base: Base; fator: number; desvio: number; porModulo?: boolean; desvios?: Record<string, number>; divisao?: { perda: number; entre: number }; multiplo?: number; informada?: number }
// porModulo: a regra vale para 1 módulo (eixo dividido pelo nº de módulos) e o resultado é multiplicado por ele.
export type RegraQuantidade = { porModulo?: Base } & (
  | { tipo: 'fixo'; valor: number }
  | { tipo: 'linear'; base: 'L' | 'H' | 'P' | 'S'; a: number; b: number; arredondar?: 'cima' | 'proximo' }
  | { tipo: 'linear2'; a: number; b: number; c: number; arredondar?: 'cima' | 'proximo' }
  // Pontos de fixação: pecas × nº de passos (arredondado para cima, descontada a folga da ponta) + fixo.
  // pecasH (só base S): peças por passo da altura, quando difere da largura (ex.: 1 na travessa de cima e 2 nas
  // laterais = passos da largura + 2 × passos da altura).
  | { tipo: 'degraus'; base: 'L' | 'H' | 'S'; pecas: number; pecasH?: number; passo: number; folga: number; fixo: number }
  // Fileiras × pontos por fileira (ex.: ripado): pecas × (passos da largura + fixoL) × (passos da altura + fixoH).
  | { tipo: 'grade'; pecas: number; passoL: number; fixoL: number; passoH: number; fixoH: number }
  // Consumo pelos metros de outras peças do próprio item (ex.: silicone = metros de cantoneira ÷ 12).
  | { tipo: 'metros'; codigos: string[]; fator: number }
  | { tipo: 'media'; valor: number }
)

// Quando vale outra fórmula: com ou sem uma condição. A condição (opcao) pode ser uma peça principal de
// grupo, uma faixa de medida do vão ("ate:H:1900") ou uma medida escolhida ("medida:100|<chave da peça>").
export type Variante = { opcao: string; presente: boolean; nome?: string; medida?: RegraMedida; largura?: RegraMedida; altura?: RegraMedida; quantidade: RegraQuantidade }

// Peça que revela em quantos módulos o item foi dividido (módulos = quantidade ÷ divisor).
export type RegraModulos = { eixo: Base; divisor: number; padrao: number; vistos: number[] }

export type Regra = {
  // Peça que só aparece em parte dos orçamentos: depende de uma opção (contramarco, arremate...).
  // A opção é identificada pela peça principal do grupo que sempre aparece junto.
  opcao?: string
  opcaoNome?: string
  // Peça quase sempre presente que sai quando outra opção entra no lugar (ex.: marco comum trocado pelo marco da grade).
  saiCom?: string
  saiComNome?: string
  medida?: RegraMedida
  largura?: RegraMedida
  altura?: RegraMedida
  quantidade: RegraQuantidade
  modulos?: RegraModulos
  // Peça cuja medida não depende do vão e é escolhida no orçamento (ex.: altura da ventilação 10, 100 ou 500 mm).
  escolhas?: { padrao: number; vistos: number[] }
  // Peça cuja medida é informada no orçamento (ex.: altura da folha do maxim-ar com peitoril fixo) e define
  // a medida de outras peças. Sem informar, vale a fórmula aprendida dela.
  informada?: boolean
  // A primeira variante que vale substitui a fórmula principal.
  variantes?: Variante[]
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
// Até 8 folhas (porta de correr de 8 folhas: (L − 432) ÷ 8).
const FATORES = [1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6, 1 / 7, 1 / 8]
const FATOR_DOBRO = 2
const MIN_DOBRO = 3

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
// Desvio que acerta mais pontos dentro da tolerância. A moda exata falha quando o W.Vetro arredonda
// em 0,5 ou 1 mm (ex.: -65,5, -66, -66,5, -67 caem todos em "-66 ± 1", mas nenhum valor se repete).
// Só troca a moda quando acerta mais; no empate fica a moda, para não mexer no que já funciona.
function desvioDenso(residuos: number[], tol: number): number {
  const base = moda(residuos)
  const contar = (k: number) => residuos.filter(r => quaseIgual(r, k, tol)).length
  let melhor = base, max = contar(base)
  for (const r of residuos) for (const k of [r - tol, r - tol / 2, r, r + tol / 2, r + tol]) {
    const kk = Math.round(k * 2) / 2
    const c = contar(kk)
    if (c > max || (c === max && c > contar(base) && Math.abs(kk - base) < Math.abs(melhor - base))) { max = c; melhor = kk }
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
  // Peças repetidas (#2, #3...) seguem a ordem do W.Vetro, que é a do cadastro da tipologia. Numerar pela
  // medida trocava a peça da largura com a da altura conforme o item era mais largo ou mais alto.
  const perfis = Array.isArray(comp?.perfis) ? comp.perfis : []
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

type Ponto = { L: number; H: number; o: Ocorrencia; item?: string; orc?: string; n: number; metros?: Map<string, number> }

function metrosPorCodigo(linhas: { categoria: Categoria; codigo: string; qtd: number; medida?: number }[]) {
  const m = new Map<string, number>()
  for (const l of linhas) if (l.categoria === 'perfil' && l.medida && l.qtd > 0) m.set(l.codigo, (m.get(l.codigo) || 0) + (l.qtd * l.medida) / 1000)
  return m
}

// Desvio de cada nº de módulos. Cada grupo a mais custa 1 acerto, para não premiar grupo com um item só.
function medidaPorModulo(validos: { L: number; H: number; v: number; n: number }[], base: Base, fator: number) {
  const grupos = new Map<number, number[]>()
  for (const p of validos) {
    const d = p.v - (fator * (base === 'L' ? p.L : p.H)) / p.n
    if (!grupos.has(p.n)) grupos.set(p.n, [])
    grupos.get(p.n)!.push(d)
  }
  const desvios: Record<string, number> = {}
  let ok = 0, maior = 0, desvio = 0
  for (const [n, ds] of grupos) {
    desvios[String(n)] = desvioDenso(ds, TOL_MM)
    ok += ds.filter(d => quaseIgual(d, desvios[String(n)], TOL_MM)).length
    if (ds.length > maior) { maior = ds.length; desvio = desvios[String(n)] }
  }
  const porGrupo = { regra: { base, fator: arred(fator, 6), desvio, porModulo: true, desvios } as RegraMedida, ok, pontos: ok - (grupos.size - 1) }
  const div = grupos.size >= 2 ? divisaoEntreModulos(validos, base, fator) : null
  // A divisão vale para qualquer nº de módulos (inclusive os ainda não orçados) com só dois números,
  // então ganha do desvio por grupo quando acerta pelo menos o mesmo.
  if (!div || div.ok < ok) return porGrupo
  const modal = [...grupos.entries()].sort((a, b) => b[1].length - a[1].length)[0][0]
  const todos: Record<string, number> = {}
  for (let n = 1; n <= MAX_MODULOS; n++) todos[String(n)] = desvioDivisao(div.perda, div.entre, n)
  return { regra: { base, fator: arred(fator, 6), desvio: todos[String(modal)], porModulo: true, desvios: todos, divisao: { perda: div.perda, entre: div.entre } } as RegraMedida, ok: div.ok, pontos: div.ok - 1 }
}

// Divisão entre módulos: a peça de cada módulo é (base − perda − (n − 1) × entre) ÷ n, em que "perda" é o que o
// marco come no total e "entre" é a largura de cada montante (ou travessa) entre dois módulos. Ex.: fixo de 2 e
// 4 vidros com montante de 30 mm: (1900 − 46 − 30) ÷ 2 = 912 e (3800 − 46 − 3 × 30) ÷ 4 = 916.
const MAX_MODULOS = 12
const desvioDivisao = (perda: number, entre: number, n: number) => arred((-perda - (n - 1) * entre) / n, 2)
function divisaoEntreModulos(validos: { L: number; H: number; v: number; n: number }[], base: Base, fator: number): { perda: number; entre: number; ok: number } | null {
  const y = validos.map(p => ({ n: p.n, y: p.n * p.v - fator * (base === 'L' ? p.L : p.H) }))
  const contar = (perda: number, entre: number) => validos.filter(p => quaseIgual(p.v, (fator * (base === 'L' ? p.L : p.H)) / p.n + desvioDivisao(perda, entre, p.n), TOL_MM)).length
  let melhor: { perda: number; entre: number; ok: number } | null = null
  for (let i = 0; i < y.length; i++) for (let j = i + 1; j < y.length; j++) {
    if (y[i].n === y[j].n) continue
    const entre = Math.round((-(y[i].y - y[j].y) / (y[i].n - y[j].n)) * 2) / 2
    const perda = Math.round((-y[i].y - (y[i].n - 1) * entre) * 2) / 2
    if (entre < 0 || perda < 0) continue
    const ok = contar(perda, entre)
    if (!melhor || ok > melhor.ok) melhor = { perda, entre, ok }
  }
  return melhor
}

// Medida padrão de fábrica: todas as peças saem em múltiplos de 50 mm, arredondadas para cima.
const MULTIPLO_MM = 50
const MIN_MULTIPLO = 8
function medidaPadrao(validos: { L: number; H: number; v: number }[], bases: Base[], atual: number): { regra: RegraMedida; ok: number } | null {
  if (validos.length < MIN_MULTIPLO || new Set(validos.map(p => p.v)).size < 4 || !validos.every(p => p.v % MULTIPLO_MM === 0)) return null
  let melhor: { regra: RegraMedida; ok: number } | null = null
  for (const base of bases) for (const fator of FATORES) for (let d = 0; d <= 100; d += 5) for (const desvio of d ? [-d, d] : [0]) {
    const regra: RegraMedida = { base, fator: arred(fator, 6), desvio, multiplo: MULTIPLO_MM }
    const ok = validos.filter(p => quaseIgual(p.v, aplicarMedida(regra, p.L, p.H), TOL_MM)).length
    if (ok > (melhor?.ok ?? atual + validos.length * 0.2)) melhor = { regra, ok }
  }
  return melhor && melhor.ok >= validos.length * 0.75 ? melhor : null
}

function aprenderMedida(pontos: { L: number; H: number; v: number; n?: number }[], basePreferida?: Base, eixo?: Base): { regra: RegraMedida; ok: number } | null {
  const validos = pontos.filter(p => Number.isFinite(p.v)).map(p => ({ ...p, n: p.n || 1 }))
  if (!validos.length) return null
  let melhor: { regra: RegraMedida; ok: number } | null = null
  const bases: Base[] = basePreferida === 'H' ? ['H', 'L'] : ['L', 'H']
  for (const base of bases) {
    for (const fator of FATORES) {
      const desvio = desvioDenso(validos.map(p => p.v - fator * (base === 'L' ? p.L : p.H)), TOL_MM)
      const ok = validos.filter(p => quaseIgual(p.v, fator * (base === 'L' ? p.L : p.H) + desvio, TOL_MM)).length
      if (!melhor || ok > melhor.ok) melhor = { regra: { base, fator: arred(fator, 6), desvio }, ok }
    }
  }
  // Peça de medida constante (conexão, cunha): não depende da largura nem da altura.
  const fixa = desvioDenso(validos.map(p => p.v), TOL_MM)
  const okFixa = validos.filter(p => quaseIgual(p.v, fixa, TOL_MM)).length
  if (melhor && okFixa > melhor.ok) melhor = { regra: { base: bases[0], fator: 0, desvio: fixa }, ok: okFixa }
  melhor = medidaPadrao(validos, bases, melhor?.ok ?? 0) || melhor
  // Dobro da medida: porta de correr que some atrás da parede (trilho e tubo superior = 2 × L + desvio).
  // Só entra com folga clara sobre as outras fórmulas, para não pegar coincidência em tipologia com poucos itens.
  for (const base of bases) {
    const desvio = desvioDenso(validos.map(p => p.v - FATOR_DOBRO * (base === 'L' ? p.L : p.H)), TOL_MM)
    const ok = validos.filter(p => quaseIgual(p.v, FATOR_DOBRO * (base === 'L' ? p.L : p.H) + desvio, TOL_MM)).length
    if (ok >= MIN_DOBRO && ok >= (melhor?.ok ?? 0) + 2) melhor = { regra: { base, fator: FATOR_DOBRO, desvio }, ok }
  }
  if (eixo && melhor && melhor.ok < validos.length && validos.some(p => p.n !== validos[0].n)) {
    let pontosMelhor = melhor.ok
    for (const fator of FATORES) {
      const m = medidaPorModulo(validos, eixo, fator)
      if (m.pontos > pontosMelhor) { pontosMelhor = m.pontos; melhor = { regra: m.regra, ok: m.ok } }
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

const passos = (mm: number, passo: number, folga: number) => Math.max(0, Math.ceil((mm - folga) / passo - 1e-6))

// metros: metros de cada código de perfil no item (só usado pela regra 'metros').
export function calcularQuantidade(r: RegraQuantidade, L: number, H: number, modulos = 1, metros?: Map<string, number>): number {
  if (r.tipo === 'metros') return r.fator * r.codigos.reduce((t, c) => t + (metros?.get(c) || 0), 0)
  if (r.porModulo) {
    const n = modulos > 0 ? modulos : 1
    return n * calcularQuantidade({ ...r, porModulo: undefined }, r.porModulo === 'L' ? L / n : L, r.porModulo === 'H' ? H / n : H)
  }
  if (r.tipo === 'fixo' || r.tipo === 'media') return r.valor
  if (r.tipo === 'linear') return aplicarArredondamento(r.a * valorBase(r.base, L, H) + r.b, r.arredondar)
  if (r.tipo === 'degraus') return r.pecas * (r.base !== 'H' ? passos(L, r.passo, r.folga) : 0) + (r.pecasH ?? r.pecas) * (r.base !== 'L' ? passos(H, r.passo, r.folga) : 0) + r.fixo
  if (r.tipo === 'grade') return r.pecas * (passos(L, r.passoL, 0) + r.fixoL) * (passos(H, r.passoH, 0) + r.fixoH)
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

// Pontos de fixação (parafuso, bucha, chumbador, botão): sobem em degraus a cada X mm de largura e/ou altura.
const PASSOS_MM = [200, 250, 300, 350, 400, 450, 500, 550, 600, 700, 800, 900, 1000]
const FOLGAS_MM = [0, 50, 100, 150, 200, 250, 300]
const MIN_DEGRAUS = 6
function candidatosDegraus(v: { L: number; H: number; q: number }[]): RegraQuantidade[] {
  if (v.length < MIN_DEGRAUS) return []
  const inteiros = v.map(p => Math.round(p.q))
  const menor = Math.min(...inteiros)
  const out: { r: RegraQuantidade; ok: number }[] = []
  for (const base of ['S', 'L', 'H'] as const) for (const passo of PASSOS_MM) for (const folga of FOLGAS_MM) {
    if (folga >= passo) continue
    const dl = v.map(p => (base !== 'H' ? passos(p.L, passo, folga) : 0)), dh = v.map(p => (base !== 'L' ? passos(p.H, passo, folga) : 0))
    if (dl.every((d, i) => d + dh[i] === dl[0] + dh[0])) continue
    // Na base S, a altura pode ter outro nº de peças por passo (laterais com 2 pontos e travessa com 1).
    for (const pecas of [1, 2, 3, 4]) for (const pecasH of base === 'S' ? [1, 2, 3, 4] : [pecas]) {
      const degraus = dl.map((d, i) => pecas * d + pecasH * dh[i])
      const fixo = moda(degraus.map((d, i) => inteiros[i] - d), 1)
      if (fixo < 0 && Math.min(pecas, pecasH) + fixo < 0 && menor > 0) continue
      const ok = degraus.filter((d, i) => d + fixo === inteiros[i]).length
      const r: RegraQuantidade = pecasH === pecas ? { tipo: 'degraus', base, pecas, passo, folga, fixo } : { tipo: 'degraus', base, pecas, pecasH, passo, folga, fixo }
      // Peso diferente na altura só vale quando acerta mais que o peso igual (ganho exigido na escolha final).
      out.push({ r, ok: pecasH === pecas ? ok : ok - 0.5 })
    }
  }
  // No empate, fica a regra com menos ajustes livres: sem fixo, sem folga, um eixo só e sem fixo negativo
  // (2 a cada 400 mm da altura, em vez de 2 a cada 450 mm da largura e da altura com folga de 200 − 2).
  const ajustes = (r: RegraQuantidade) => r.tipo === 'degraus' ? (r.fixo ? 1 : 0) + (r.folga ? 1 : 0) + (r.base === 'S' ? 1 : 0) + (r.fixo < 0 ? 1 : 0) : 0
  out.sort((a, b) => b.ok - a.ok || ajustes(a.r) - ajustes(b.r))
  return out.slice(0, 3).map(x => x.r)
}

// Pontos de fixação vendidos em metro ou fração (ex.: fita de ligação da persiana = 0,2 m por fita, uma
// fita a cada 600 mm de largura): a quantidade é sempre múltiplo de uma unidade < 1. Conta em unidades,
// procura os degraus como nos inteiros e volta para a unidade original.
const UNIDADES_FRACAO = [0.5, 0.25, 0.2, 0.1]
function candidatosDegrausFracionados(v: { L: number; H: number; q: number }[]): RegraQuantidade[] {
  if (v.length < MIN_DEGRAUS) return []
  const u = UNIDADES_FRACAO.find(un => v.every(p => p.q > 0 && Math.abs(p.q / un - Math.round(p.q / un)) < 1e-6 && Math.round(p.q / un) <= 60))
  if (!u) return []
  return candidatosDegraus(v.map(p => ({ ...p, q: Math.round(p.q / u) }))).map(r => r.tipo !== 'degraus' ? r : {
    ...r, pecas: arred(r.pecas * u), ...(r.pecasH !== undefined ? { pecasH: arred(r.pecasH * u) } : {}), fixo: arred(r.fixo * u),
  })
}

// Réguas empilhadas (veneziana passo 60, lambril passo 100): 1 a cada passo da altura, descontada a parte fixa
// do quadro (marco, travessa, vidro de cima). Entre as folgas que empatam, fica a do meio do intervalo.
const PASSOS_REGUA_MM = [60, 100]
function candidatosReguas(v: { L: number; H: number; q: number }[]): RegraQuantidade[] {
  if (v.length < MIN_DEGRAUS) return []
  const out: RegraQuantidade[] = []
  for (const passo of PASSOS_REGUA_MM) for (const pecas of [1, 2, 3]) {
    let max = 0, empates: number[] = []
    for (let folga = 0; folga <= 1500; folga += 10) {
      const ok = v.filter(p => pecas * passos(p.H, passo, folga) === Math.round(p.q)).length
      if (ok > max) { max = ok; empates = [folga] } else if (ok === max && ok) empates.push(folga)
    }
    if (max) out.push({ tipo: 'degraus', base: 'H', pecas, passo, folga: empates[Math.floor((empates.length - 1) / 2)], fixo: 0 })
  }
  return out
}

// Fileiras × pontos por fileira: travessas a cada X mm da altura, cada uma com pontos a cada Y mm da largura.
const PASSOS_GRADE_MM = [100, 120, 150, ...PASSOS_MM]
const FIXOS_GRADE = [0, 1]
function candidatosGrade(v: { L: number; H: number; q: number }[]): RegraQuantidade[] {
  if (v.length < MIN_DEGRAUS) return []
  const eixo = (k: 'L' | 'H') => PASSOS_GRADE_MM.flatMap(passo => FIXOS_GRADE.map(fixo => ({ passo, fixo, n: v.map(p => passos(p[k], passo, 0) + fixo) })))
  const ls = eixo('L'), hs = eixo('H')
  let melhor: { r: RegraQuantidade; ok: number } | null = null
  for (const l of ls) for (const h of hs) for (const pecas of [1, 2]) {
    let ok = 0
    for (let i = 0; i < v.length; i++) if (pecas * l.n[i] * h.n[i] === Math.round(v[i].q)) ok++
    if (!melhor || ok > melhor.ok) melhor = { r: { tipo: 'grade', pecas, passoL: l.passo, fixoL: l.fixo, passoH: h.passo, fixoH: h.fixo }, ok }
  }
  return melhor ? [melhor.r] : []
}

// Coeficientes redondos (guarnições e fitas: 2 × L + 4 × H...). Ao contrário da regressão, não se perde
// quando parte dos itens segue outra configuração.
const COEFS = [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12]
// Consumo em décimos por metro (silicone: 0,2 × L + 0,3 × H). Só é tentado quando nenhuma outra regra serve.
const COEFS_FINOS = [0, 0.1, 0.2, 0.3, 0.4, 0.5]
function candidatosRedondos(v: { L: number; H: number; q: number }[], coefs = COEFS): RegraQuantidade[] {
  if (v.length < 4) return []
  const out: RegraQuantidade[] = []
  for (const a of coefs) for (const b of coefs) {
    if (!a && !b) continue
    const c = arred(moda(v.map(p => p.q - a * p.L / 1000 - b * p.H / 1000), 0.001))
    if (a === b) out.push({ tipo: 'linear', base: 'S', a, b: c })
    else if (!b) out.push({ tipo: 'linear', base: 'L', a, b: c })
    else if (!a) out.push({ tipo: 'linear', base: 'H', a: b, b: c })
    else out.push({ tipo: 'linear2', a, b, c })
  }
  return out
}

// Com módulos (eixo), testa também a regra "de um módulo": L ÷ módulos e quantidade ÷ módulos.
export function aprenderQuantidade(pontos: { L: number; H: number; q: number; n?: number }[], eixo?: Base): { regra: RegraQuantidade; ok: number } {
  const geral = aprenderQuantidadeSimples(pontos)
  if (!eixo || geral.ok === pontos.length || !pontos.some(p => (p.n || 1) !== (pontos[0].n || 1))) return geral
  const modulo = aprenderQuantidadeSimples(pontos.map(p => {
    const n = p.n || 1
    return { L: eixo === 'L' ? p.L / n : p.L, H: eixo === 'H' ? p.H / n : p.H, q: p.q / n }
  }))
  return modulo.ok > geral.ok ? { regra: { ...modulo.regra, porModulo: eixo }, ok: modulo.ok } : geral
}

function aprenderQuantidadeSimples(pontos: { L: number; H: number; q: number }[]): { regra: RegraQuantidade; ok: number } {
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
  if (!inteiros) candidatos.push(...candidatosRedondos(v), ...candidatosDegrausFracionados(v))
  else candidatos.push(...candidatosDegraus(v), ...candidatosReguas(v))
  for (const c of candidatos) {
    const ok = conta(c)
    // regra mais simples vence no empate (fixo > linear > linear2 e degraus)
    const exigencia = c.tipo === 'linear2' || c.tipo === 'degraus' ? Math.max(1, v.length * 0.02) : 0
    // Degraus que fecham em todos os itens vencem mesmo com ganho de 1 só: a reta arredondada que erra um
    // item (ex.: chumbador 5,04 × H + 1,16) é ajuste de curva; os degraus são a regra de fábrica (2 a cada 500 mm).
    const completo = c.tipo === 'degraus' && ok === v.length && v.length >= MIN_DEGRAUS
    if (ok > melhor.ok + exigencia || (completo && ok > melhor.ok) || (ok === melhor.ok && melhor.regra.tipo === c.tipo && simplicidade(c) > simplicidade(melhor.regra))) melhor = { regra: c, ok }
  }
  // Grade tem mais ajustes livres: só entra quando as regras simples falham bastante e o ganho é grande.
  if (inteiros && melhor.ok < v.length * 0.75) {
    for (const c of candidatosGrade(v)) {
      const ok = conta(c)
      if (ok >= Math.max(MIN_DEGRAUS, v.length * 0.5, melhor.ok + v.length * 0.2)) melhor = { regra: c, ok }
    }
  }
  if (!inteiros && v.length >= 8 && melhor.ok < v.length * 0.5) {
    for (const c of candidatosRedondos(v, COEFS_FINOS)) {
      const ok = conta(c)
      if (ok >= v.length * 0.75 && ok > melhor.ok) melhor = { regra: c, ok }
    }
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

const mdc = (a: number, b: number): number => (b ? mdc(b, a % b) : a)

// Nº de módulos: mesma tipologia orçada com 1, 2, 3... módulos. Procura a peça sempre presente cuja
// quantidade muda e cuja medida só fecha dividindo a largura (ou altura) pelo nº de módulos.
const MIN_MODULOS = 6
const MIN_DIVISAO = 5
function descobrirModulos(porChave: Map<string, Ponto[]>, total: number): { chave: string; regra: RegraModulos; porItem: Map<string, number> } | null {
  let melhor: { chave: string; regra: RegraModulos; porItem: Map<string, number>; pontos: number } | null = null
  for (const [chave, pts] of porChave) {
    if (pts[0].o.categoria !== 'perfil' || pts.length < MIN_DIVISAO || (100 * pts.length) / total < PRESENCA_SEMPRE) continue
    const q = pts.map(p => p.o.qtd)
    if (!q.every(x => x > 0 && Math.abs(x - Math.round(x)) < 1e-6)) continue
    const divisor = q.map(Math.round).reduce(mdc)
    const ns = q.map(x => Math.round(x) / divisor)
    const vistos = [...new Set(ns)].sort((a, b) => a - b)
    if (vistos.length < 2 || vistos[vistos.length - 1] > 12) continue
    const validos = pts.map((p, i) => ({ L: p.L, H: p.H, v: p.o.medida ?? NaN, n: ns[i] })).filter(p => Number.isFinite(p.v))
    const sem = aprenderMedida(validos)?.ok ?? 0
    for (const eixo of ['L', 'H'] as const) {
      const m = medidaPorModulo(validos, eixo, 1)
      // Divisão que fecha em todos os itens com só dois números também vale, mesmo com poucos itens.
      const divisaoCompleta = !!m.regra.divisao && m.ok === validos.length && m.ok >= sem + 2
      if (!divisaoCompleta && (pts.length < MIN_MODULOS || m.pontos < validos.length * 0.75 || m.pontos < sem + Math.max(2, validos.length * 0.05))) continue
      if (melhor && m.pontos <= melhor.pontos) continue
      melhor = { chave, regra: { eixo, divisor, padrao: moda(ns, 1), vistos }, porItem: new Map(pts.map((p, i) => [p.item || '', ns[i]])), pontos: m.pontos }
    }
  }
  return melhor
}

type Formulas = Pick<Regra, 'medida' | 'largura' | 'altura' | 'quantidade'>

// Fórmulas de uma peça (medidas e quantidade) e em quais itens elas batem.
function aprenderFormulas(pts: Ponto[], eixo?: Base, medidaLivre = false): { formulas: Formulas; certos: Ponto[] } {
  const o0 = pts[0].o
  const medir = (campo: 'medida' | 'largura' | 'altura', preferida?: Base) =>
    aprenderMedida(pts.map(p => ({ L: p.L, H: p.H, v: p.o[campo] ?? NaN, n: p.n })), preferida, eixo)?.regra
  const formulas: Formulas = { quantidade: aprenderQuantidade(pts.map(p => ({ L: p.L, H: p.H, q: p.o.qtd, n: p.n })), eixo).regra }
  if (o0.categoria === 'acessorio' && formulas.quantidade.tipo === 'media') formulas.quantidade = aprenderMetros(pts) || formulas.quantidade
  if (o0.categoria === 'perfil') {
    const m = medir('medida', o0.posicao === 'H' ? 'H' : o0.posicao === 'L' ? 'L' : undefined)
    if (m) formulas.medida = m
  } else if (o0.categoria === 'vidro') {
    const l = medir('largura', 'L'), h = medir('altura', 'H')
    if (l) formulas.largura = l
    if (h) formulas.altura = h
  }
  const bate = (p: Ponto, r: RegraMedida | undefined, v: number | undefined) => !!r && quaseIgual(v ?? NaN, aplicarMedida(r, p.L, p.H, p.n), TOL_MM)
  const certos = pts.filter(p => quaseIgual(p.o.qtd, calcularQuantidade(formulas.quantidade, p.L, p.H, p.n, p.metros), tolQtd(p.o.qtd))
    && (o0.categoria !== 'perfil' || medidaLivre || bate(p, formulas.medida, p.o.medida))
    && (o0.categoria !== 'vidro' || (bate(p, formulas.largura, p.o.largura) && bate(p, formulas.altura, p.o.altura))))
  return { formulas, certos }
}

// Acessório sem regra pela medida do item: tenta os metros de um ou dois perfis do próprio item.
function aprenderMetros(pts: Ponto[]): RegraQuantidade | null {
  if (pts.length < MIN_DEGRAUS) return null
  const codigos = [...new Set(pts.flatMap(p => [...(p.metros?.keys() || [])]))]
  let melhor: { r: RegraQuantidade; ok: number } | null = null
  const testar = (cs: string[]) => {
    const razoes = pts.map(p => p.o.qtd / cs.reduce((t, c) => t + (p.metros?.get(c) || 0), 0)).filter(Number.isFinite)
    if (razoes.length < pts.length * 0.5) return
    const perto = moda(razoes, 0.001)
    const r: RegraQuantidade = { tipo: 'metros', codigos: cs, fator: arred(mediana(razoes.filter(x => Math.abs(x - perto) <= 0.001)), 6) }
    const ok = pts.filter(p => quaseIgual(p.o.qtd, calcularQuantidade(r, p.L, p.H, p.n, p.metros), tolQtd(p.o.qtd))).length
    if (!melhor || ok > melhor.ok) melhor = { r, ok }
  }
  codigos.forEach((a, i) => { testar([a]); for (const b of codigos.slice(i + 1)) testar([a, b]) })
  const m = melhor as { r: RegraQuantidade; ok: number } | null
  return m && m.ok >= Math.max(MIN_DEGRAUS, pts.length * 0.5) ? m.r : null
}

// Peça cuja fórmula muda conforme uma opção (ex.: sem travessa inferior o baguete fica mais comprido).
// Só aceita quando os dois lados têm casos suficientes e o ganho é claro, para não decorar exceção.
const MIN_LADO = 3
const MAX_VARIANTES = 2
// Faixa de medida tem muitos cortes possíveis: exige orçamentos diferentes dos dois lados e ganho maior.
const MIN_ORCAMENTOS_FAIXA = 4
const GANHO_FAIXA = 0.1
const PREFIXO_ATE = 'ate:'
const PREFIXO_MEDIDA = 'medida:'
export const opcaoMedida = (chave: string, medida: number) => `${PREFIXO_MEDIDA}${medida}|${chave}`
// Fórmula aprendida só numa faixa precisa de mais medidas diferentes do que coeficientes livres e não pode diminuir com o vão.
function confiavel(r: RegraQuantidade, certos: Ponto[]) {
  const casos = new Set(certos.map(p => `${p.L}x${p.H}`)).size
  if (r.tipo === 'linear') return r.a > 0 && casos >= 5
  if (r.tipo === 'linear2') return r.a >= 0 && r.b >= 0 && casos >= 8
  return r.tipo === 'fixo' || casos >= MIN_DEGRAUS
}
const orcamentos = (pts: Ponto[]) => new Set(pts.map(p => p.orc || p.item)).size
type Condicao = { opcao: string; nome: string; chave?: string; vale: (p: Ponto) => boolean; faixa?: boolean; escolha?: boolean }
function faixas(pts: Ponto[]): Condicao[] {
  const out: Condicao[] = []
  for (const base of ['L', 'H'] as const) {
    const valores = [...new Set(pts.map(p => p[base]))].sort((a, b) => a - b)
    for (const limite of valores.slice(0, -1)) {
      const ate = pts.filter(p => p[base] <= limite)
      if (orcamentos(ate) < MIN_ORCAMENTOS_FAIXA || orcamentos(pts.filter(p => p[base] > limite)) < MIN_ORCAMENTOS_FAIXA) continue
      out.push({ opcao: `${PREFIXO_ATE}${base}:${limite}`, nome: `${base === 'L' ? 'largura' : 'altura'} até ${limite} mm`, vale: p => p[base] <= limite, faixa: true })
    }
  }
  return out
}
// Medida que não segue o vão e só assume poucos valores, cada um em mais de um orçamento ou em vários itens.
function marcarEscolhas(componentes: ComponenteAprendido[], porChave: Map<string, Ponto[]>): Condicao[] {
  const out: Condicao[] = []
  for (const c of componentes) {
    const pts = porChave.get(c.chave)!
    if (c.categoria !== 'perfil' || c.regra.medida?.fator !== 0 || c.acertos === pts.length) continue
    const vistos = [...new Set(pts.map(p => p.o.medida ?? NaN))].sort((a, b) => a - b)
    if (vistos.length < 2 || vistos.length > 4 || vistos.some(v => !Number.isFinite(v) || pts.filter(p => p.o.medida === v).length < MIN_LADO)) continue
    c.regra.escolhas = { padrao: moda(pts.map(p => p.o.medida!), 1), vistos }
    for (const v of vistos) {
      const itens = new Set(pts.filter(p => p.o.medida === v).map(p => p.item))
      out.push({ opcao: opcaoMedida(c.chave, v), nome: `${c.nome || c.codigo} ${v} mm`, vale: p => itens.has(p.item), escolha: true })
    }
  }
  return out
}
function aprenderVariantes(componentes: ComponenteAprendido[], porChave: Map<string, Ponto[]>, eixo?: Base) {
  const condicoes: Condicao[] = componentes.filter(c => c.regra.opcao === c.chave).map(c => {
    const itens = new Set((porChave.get(c.chave) || []).map(p => p.item))
    return { opcao: c.chave, chave: c.chave, nome: c.nome || c.codigo, vale: (p: Ponto) => itens.has(p.item) }
  })
  condicoes.push(...marcarEscolhas(componentes, porChave))
  for (const c of componentes) {
    let pts = porChave.get(c.chave)!
    const livre = !!c.regra.escolhas
    let atual = aprenderFormulas(pts, eixo, livre)
    const variantes: Variante[] = []
    let acertos = 0
    while (variantes.length < MAX_VARIANTES && atual.certos.length < pts.length) {
      let melhor: { v: Variante; lado: ReturnType<typeof aprenderFormulas>; resto: ReturnType<typeof aprenderFormulas>; pts: Ponto[]; ganho: number } | null = null
      const minFaixa = Math.max(MIN_ORCAMENTOS_FAIXA, pts.length * GANHO_FAIXA)
      // Sem erros suficientes para o ganho mínimo, nem tenta as faixas (são as contas mais demoradas).
      for (const l of [...condicoes, ...(pts.length - atual.certos.length >= minFaixa ? faixas(pts) : [])]) {
        if (l.chave === c.chave) continue
        const com = pts.filter(l.vale), sem = pts.filter(p => !l.vale(p))
        if (com.length < MIN_LADO || sem.length < MIN_LADO) continue
        const presente = !!l.escolha || com.length <= sem.length
        const lado = aprenderFormulas(presente ? com : sem, eixo, livre), resto = aprenderFormulas(presente ? sem : com, eixo, livre)
        if (lado.certos.length < MIN_LADO) continue
        if (l.faixa && ![lado, resto].every(x => confiavel(x.formulas.quantidade, x.certos))) continue
        const ganho = lado.certos.length + resto.certos.length - atual.certos.length
        if (ganho < (l.faixa ? minFaixa : Math.max(MIN_LADO, pts.length * 0.05)) || (melhor && ganho <= melhor.ganho)) continue
        melhor = { v: { opcao: l.opcao, presente, nome: l.nome, ...lado.formulas }, lado, resto, pts: presente ? sem : com, ganho }
      }
      if (!melhor) break
      variantes.push(melhor.v)
      acertos += melhor.lado.certos.length
      atual = melhor.resto
      pts = melhor.pts
    }
    if (!variantes.length) { if (livre) c.acertos = atual.certos.length; continue }
    c.regra = { ...c.regra, ...atual.formulas, variantes }
    c.acertos = acertos + atual.certos.length
  }
}

// Aprende em duas passadas: se algum item foi orçado com a medida do vão (folga descontada pelo W.Vetro),
// reaprende com a medida que o W.Vetro usou nesse item, para ele não puxar as fórmulas dos outros.
export function aprender(amostras: Amostra[]): ResultadoAprendizado {
  const validas = amostras.filter(a => a.largura > 0 && a.altura > 0 && a.composicao)
  const primeira = aprenderBase(validas)
  let achou = false
  const ajustadas = validas.map(a => {
    const f = descobrirFolga(primeira.componentes, a.composicao, a.quantidade, a.largura, a.altura)
    if (!f) return a
    achou = true
    return { ...a, largura: a.largura - f.dL, altura: a.altura - f.dH }
  })
  return achou ? aprenderBase(ajustadas) : primeira
}

function aprenderBase(validas: Amostra[]): ResultadoAprendizado {
  const porChave = new Map<string, Ponto[]>()
  const ordemChave: string[] = []
  for (const a of validas) {
    const ocorrencias = ocorrenciasDoItem(a.composicao, a.quantidade)
    const metros = metrosPorCodigo(ocorrencias)
    for (const o of ocorrencias) {
      if (!porChave.has(o.chave)) { porChave.set(o.chave, []); ordemChave.push(o.chave) }
      porChave.get(o.chave)!.push({ L: a.largura, H: a.altura, o, item: a.itemId, orc: a.orcamentoId || a.itemId, n: 1, metros })
    }
  }
  // Item só de vidro (sem nenhum perfil, ex.: troca de vidro) não conta para a peça que revela os módulos.
  const comPerfil = validas.filter(a => Array.isArray(a.composicao?.perfis) && a.composicao.perfis.length > 0).length
  const modulos = descobrirModulos(porChave, comPerfil || validas.length)
  const eixo = modulos?.regra.eixo
  if (modulos) for (const pts of porChave.values()) for (const p of pts) p.n = modulos.porItem.get(p.item || '') ?? modulos.regra.padrao
  const componentes: ComponenteAprendido[] = []
  const totais: Record<Categoria, { ok: number; n: number }> = { perfil: { ok: 0, n: 0 }, vidro: { ok: 0, n: 0 }, acessorio: { ok: 0, n: 0 } }
  const ordemCat: Record<Categoria, number> = { perfil: 0, vidro: 1000, acessorio: 2000 }
  ordemChave.forEach((chave, idx) => {
    const pts = porChave.get(chave)!
    const o0 = pts[0].o
    const presenca = validas.length ? (100 * pts.length) / validas.length : 0
    const { formulas, certos } = aprenderFormulas(pts, eixo)
    const regra: Regra = { ...formulas }
    if (modulos?.chave === chave) regra.modulos = modulos.regra
    const acertos = certos.length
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
  marcarTrocas(componentes, porChave, validas.map(a => a.itemId))
  aprenderVariantes(componentes, porChave, eixo)
  marcarInformada(componentes, porChave, validas.length)
  for (const c of componentes) { totais[c.categoria].ok += c.acertos; totais[c.categoria].n += c.amostras }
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

// Troca de peça: a peça nunca aparece junto com uma opção (marco comum x marco com grade). Exige a opção em
// pelo menos MIN_LADO itens, todos sem a peça, e que ela explique a maior parte dos itens em que a peça falta.
function marcarTrocas(componentes: ComponenteAprendido[], porChave: Map<string, Ponto[]>, itens: string[]) {
  const itensDe = (chave: string) => new Set((porChave.get(chave) || []).map(p => p.item || ''))
  const lideres = componentes.filter(c => c.regra.opcao === c.chave).map(c => ({ c, itens: itensDe(c.chave) }))
  const lider = new Map(lideres.map(l => [l.c.chave, l]))
  for (const c of componentes) {
    // Peça que só acompanha o grupo de outra opção (ex.: borracha agrupada com o arremate) também é testada:
    // se a troca explica a presença dela com menos erros do que o grupo, ela sai do grupo.
    const grupo = c.regra.opcao && c.regra.opcao !== c.chave ? lider.get(c.regra.opcao) : undefined
    if (c.regra.opcao && !grupo) continue
    const tem = itensDe(c.chave)
    const sem = itens.filter(i => !tem.has(i))
    if (sem.length < MIN_LADO) continue
    let melhor: { c: ComponenteAprendido; n: number } | null = null
    for (const l of lideres) {
      if (l.c === c || l.c === grupo?.c || l.itens.size < MIN_LADO || l.itens.size < sem.length * 0.5 || [...l.itens].some(i => tem.has(i))) continue
      if (!melhor || l.itens.size > melhor.n) melhor = { c: l.c, n: l.itens.size }
    }
    if (!melhor) continue
    if (grupo) {
      const errosGrupo = itens.filter(i => tem.has(i) !== grupo.itens.has(i)).length
      const errosTroca = sem.filter(i => !lider.get(melhor!.c.chave)!.itens.has(i)).length
      if (errosGrupo - errosTroca < MIN_LADO) continue
      delete c.regra.opcao; delete c.regra.opcaoNome
    }
    c.regra.saiCom = melhor.c.chave; c.regra.saiComNome = melhor.c.nome || melhor.c.codigo
  }
}

// Medida informada no orçamento: uma peça sempre presente cuja medida não segue o vão (acerta menos de 70%)
// e com pelo menos 4 medidas diferentes passa a ser digitada no orçamento quando ela explica a medida de
// pelo menos duas outras peças e uma delas completa o vão (folha + fixo = H − 83). Cada peça só muda com ganho claro.
const MIN_INFORMADA = 4
function marcarInformada(componentes: ComponenteAprendido[], porChave: Map<string, Ponto[]>, total: number) {
  type Mudanca = { c: ComponenteAprendido; formulas: Partial<Record<'medida' | 'largura' | 'altura', RegraMedida>>; acertos: number }
  let melhor: { ref: ComponenteAprendido; mudancas: Mudanca[]; ganho: number } | null = null
  for (const ref of componentes) {
    const pts = porChave.get(ref.chave)!
    if (ref.categoria !== 'perfil' || ref.regra.opcao || ref.regra.variantes || ref.regra.escolhas || ref.regra.medida?.porModulo) continue
    if (pts.length < MIN_DEGRAUS || (100 * pts.length) / total < PRESENCA_SEMPRE || ref.acertos >= pts.length * 0.7) continue
    const x = new Map(pts.filter(p => Number.isFinite(p.o.medida)).map(p => [p.item, p.o.medida as number]))
    if (new Set(x.values()).size < MIN_INFORMADA) continue
    const mudancas: Mudanca[] = []
    for (const c of componentes) {
      if (c === ref || c.categoria === 'acessorio' || c.regra.variantes || c.regra.escolhas || c.acertos === c.amostras) continue
      const cpts = porChave.get(c.chave)!
      const campos = c.categoria === 'perfil' ? (['medida'] as const) : (['largura', 'altura'] as const)
      const formulas: Mudanca['formulas'] = {}
      const confere = (p: Ponto, campo: 'medida' | 'largura' | 'altura', r?: RegraMedida) =>
        !!r && (!r.informada || x.has(p.item)) && quaseIgual(p.o[campo] ?? NaN, aplicarMedida(r, p.L, p.H, p.n, x.get(p.item)), TOL_MM)
      for (const campo of campos) {
        const atual = c.regra[campo]
        if (!atual || atual.porModulo || atual.multiplo) continue
        let escolhida = atual, ok = cpts.filter(p => confere(p, campo, atual)).length
        const comX = cpts.filter(p => x.has(p.item) && Number.isFinite(p.o[campo]))
        for (const informada of [1, -1]) for (const [base, fator] of [['L', 0], ['L', 1], ['H', 1]] as const) {
          const desvio = desvioDenso(comX.map(p => (p.o[campo] as number) - informada * x.get(p.item)! - fator * (base === 'L' ? p.L : p.H)), TOL_MM)
          const r: RegraMedida = { base, fator, desvio, informada }
          const n = cpts.filter(p => confere(p, campo, r)).length
          if (n > ok) { ok = n; escolhida = r }
        }
        if (escolhida !== atual) formulas[campo] = escolhida
      }
      if (!Object.keys(formulas).length) continue
      const f = { ...c.regra, ...formulas }
      const acertos = cpts.filter(p => quaseIgual(p.o.qtd, calcularQuantidade(f.quantidade, p.L, p.H, p.n, p.metros), tolQtd(p.o.qtd))
        && campos.every(campo => confere(p, campo, f[campo]))).length
      if (acertos - c.acertos >= Math.max(MIN_LADO, c.amostras * 0.05)) mudancas.push({ c, formulas, acertos })
    }
    // Divisão do vão: pelo menos uma peça completa o vão (H − medida informada). Peças que só acompanham a
    // referência (+ medida informada) indicam fórmula ainda não descoberta, não uma escolha do orçamento.
    const complementa = mudancas.some(m => Object.values(m.formulas).some(r => r?.informada === -1 && r.fator === 1))
    if (mudancas.length < 2 || !complementa) continue
    const ganho = mudancas.reduce((t, m) => t + m.acertos - m.c.acertos, 0) + pts.length - ref.acertos
    if (!melhor || ganho > melhor.ganho) melhor = { ref, mudancas, ganho }
  }
  if (!melhor) return
  melhor.ref.regra.informada = true
  melhor.ref.acertos = melhor.ref.amostras
  for (const m of melhor.mudancas) { Object.assign(m.c.regra, m.formulas); m.c.acertos = m.acertos }
}

// Medida informada no orçamento, no formato "informada:1218|<chave da peça>".
const PREFIXO_INFORMADA = 'informada:'
export const opcaoInformada = (chave: string, medida: number) => `${PREFIXO_INFORMADA}${medida}|${chave}`
// Medida informada (ou, sem informar, a calculada pela fórmula da própria peça).
export function medidaInformada(componentes: ComponenteRegra[], L: number, H: number, opcoes?: Set<string>, modulos = 1): { chave: string; medida: number } | null {
  const ref = componentes.find(c => c.regra.informada)
  if (!ref) return null
  for (const o of opcoes || []) {
    if (!o.startsWith(PREFIXO_INFORMADA) || o.slice(o.indexOf('|') + 1) !== ref.chave) continue
    const v = Number(o.slice(PREFIXO_INFORMADA.length, o.indexOf('|')))
    if (Number.isFinite(v) && v > 0) return { chave: ref.chave, medida: v }
  }
  return ref.regra.medida ? { chave: ref.chave, medida: aplicarMedida(ref.regra.medida, L, H, modulos) } : null
}

// O nº de módulos viaja junto das opções, no formato "modulos:2".
const PREFIXO_MODULOS = 'modulos:'
export const opcaoModulos = (n: number) => PREFIXO_MODULOS + n
export function modulosDe(componentes: ComponenteRegra[], opcoes?: Set<string>): number {
  for (const o of opcoes || []) {
    const n = o.startsWith(PREFIXO_MODULOS) ? Number(o.slice(PREFIXO_MODULOS.length)) : NaN
    if (Number.isInteger(n) && n >= 1 && n <= 50) return n
  }
  return componentes.find(c => c.regra.modulos)?.regra.modulos?.padrao ?? 1
}

// Medida escolhida de uma peça com escolhas; sem informar, vale a mais usada.
export function medidaEscolhida(c?: ComponenteRegra, opcoes?: Set<string>): number | undefined {
  if (!c?.regra.escolhas) return undefined
  const { padrao, vistos } = c.regra.escolhas
  return vistos.find(v => opcoes?.has(opcaoMedida(c.chave, v))) ?? padrao
}

// Folga do vão: o orçamento foi digitado com a medida do vão e o W.Vetro descontou a folga, calculando a
// esquadria com (L − dL) × (H − dH). Janela desconta nos 4 lados (dH = dL); porta não tem folga embaixo
// (dH = dL ÷ 2). Viaja nas opções como "folga:25|12.5". Sem a opção, nada muda. Folga negativa é acréscimo:
// o W.Vetro cortou a esquadria maior que a medida digitada (ex.: "folga:-24|-24"); os dois eixos têm o mesmo sinal.
const PREFIXO_FOLGA = 'folga:'
export const opcaoFolga = (dL: number, dH: number) => `${PREFIXO_FOLGA}${dL}|${dH}`
export function folgaDe(opcoes?: Set<string>): { dL: number; dH: number } {
  for (const o of opcoes || []) {
    if (!o.startsWith(PREFIXO_FOLGA)) continue
    const [dL, dH] = o.slice(PREFIXO_FOLGA.length).split('|').map(Number)
    if (Number.isFinite(dL) && Number.isFinite(dH) && Math.abs(dL) <= 200 && Math.abs(dH) <= 200 && Math.sign(dL) * Math.sign(dH) >= 0) return { dL, dH }
  }
  return { dL: 0, dH: 0 }
}
// Folga por lado testada (mm). Só aceita quando a folga explica quase todas as peças erradas do item.
const FOLGAS_LADO = Array.from({ length: 51 }, (_, i) => 5 + i * 0.5)
const MIN_ERROS_FOLGA = 4
const SOBRA_FOLGA = 0.4
export function descobrirFolga(componentes: ComponenteRegra[], comp: ComposicaoWvetro, quantidadeItem: number, L: number, H: number, opcoes?: Set<string>): { dL: number; dH: number } | null {
  if (!componentes.length || !(L > 0) || !(H > 0)) return null
  const op = opcoes ?? opcoesDoItem(componentes, comp, quantidadeItem)
  const w = linhasWvetro(comp, quantidadeItem)
  const erros = (dL: number, dH: number) => comparar(calcularItem(componentes, L - dL, H - dH, op), w).filter(l => l.situacao !== 'igual').length
  const e0 = erros(0, 0)
  if (e0 < MIN_ERROS_FOLGA) return null
  // Janela (4 lados) e porta (3 lados). Várias folgas seguidas acertam por causa da tolerância de 1 mm:
  // fica a do meio da faixa.
  let melhor: { dL: number; dH: number; e: number } | null = null
  // Também testa o acréscimo (folga negativa): o W.Vetro cortou tudo maior que a medida digitada.
  // Cada sinal é uma busca separada, para a mediana não misturar desconto com acréscimo.
  for (const sinal of [1, -1]) for (const porta of [false, true]) {
    let e = Infinity, lados: number[] = []
    for (const lado of FOLGAS_LADO.map(x => sinal * x)) {
      const x = erros(2 * lado, porta ? lado : 2 * lado)
      if (x < e) { e = x; lados = [lado] } else if (x === e) lados.push(lado)
    }
    const lado = Math.round(mediana(lados) * 2) / 2
    if (!melhor || e < melhor.e) melhor = { dL: 2 * lado, dH: porta ? lado : 2 * lado, e }
  }
  if (!melhor || melhor.e > e0 * SOBRA_FOLGA || e0 - melhor.e < MIN_ERROS_FOLGA) return null
  if (erros(melhor.dL, melhor.dH) > melhor.e) return null
  return { dL: melhor.dL, dH: melhor.dH }
}

// Opções presentes num item W.Vetro: o grupo está ligado quando a peça principal aparece.
// Com a medida do item (L e H), também descobre se ele foi orçado com a folga do vão.
export function opcoesDoItem(componentes: ComponenteRegra[], comp: ComposicaoWvetro, quantidadeItem: number, L?: number, H?: number): Set<string> {
  const ocorrencias = ocorrenciasDoItem(comp, quantidadeItem)
  const chaves = new Set(ocorrencias.map(o => o.chave))
  const out = new Set<string>()
  for (const c of componentes) if (c.regra.opcao && c.regra.opcao === c.chave && chaves.has(c.chave)) out.add(c.chave)
  for (const c of componentes) {
    const medida = (c.regra.escolhas || c.regra.informada) && ocorrencias.find(o => o.chave === c.chave)?.medida
    if (medida) out.add(c.regra.informada ? opcaoInformada(c.chave, medida) : opcaoMedida(c.chave, medida))
  }
  const revela = componentes.find(c => c.regra.modulos)
  const peca = revela && ocorrencias.find(o => o.chave === revela.chave)
  if (peca) {
    const n = peca.qtd / revela!.regra.modulos!.divisor
    if (n >= 1 && Math.abs(n - Math.round(n)) < 1e-6) out.add(opcaoModulos(Math.round(n)))
  }
  if (L !== undefined && H !== undefined) {
    const f = descobrirFolga(componentes, comp, quantidadeItem, L, H, out)
    if (f) out.add(opcaoFolga(f.dL, f.dH))
  }
  return out
}

// ---------- cálculo pelo clone ----------

export function aplicarMedida(r: RegraMedida, L: number, H: number, modulos = 1, informada = 0) {
  const n = r.porModulo && modulos > 0 ? modulos : 1
  const desvio = r.porModulo ? r.desvios?.[String(n)] ?? r.desvio : r.desvio
  const v = Math.round(((r.fator * (r.base === 'L' ? L : H)) / n + desvio + (r.informada || 0) * informada) * 10) / 10
  return r.multiplo ? Math.ceil(v / r.multiplo - 1e-6) * r.multiplo : v
}

// Peças com opção só entram quando a opção está ligada. Sem informar opções, vale a maioria:
// entra quando a peça principal aparece em pelo menos metade dos orçamentos.
export const PRESENCA_MINIMA = 50

export type ComponenteRegra = Pick<ComponenteAprendido, 'categoria' | 'chave' | 'codigo' | 'nome' | 'posicao' | 'corte' | 'regra' | 'presenca'>

export function calcularItem(componentes: ComponenteRegra[], L: number, H: number, opcoes?: Set<string>): LinhaCalculada[] {
  const folga = folgaDe(opcoes)
  L -= folga.dL
  H -= folga.dH
  const out: LinhaCalculada[] = []
  const lider = new Map(componentes.map(c => [c.chave, c]))
  const modulos = modulosDe(componentes, opcoes)
  const ligada = (opcao: string, presenca = 0) => (opcoes ? opcoes.has(opcao) : (lider.get(opcao)?.presenca ?? presenca) >= PRESENCA_MINIMA)
  const vale = (opcao: string) => {
    if (opcao.startsWith(PREFIXO_ATE)) {
      const [, base, limite] = opcao.split(':')
      return (base === 'L' ? L : H) <= Number(limite)
    }
    if (opcao.startsWith(PREFIXO_MEDIDA)) {
      const chave = opcao.slice(opcao.indexOf('|') + 1)
      return medidaEscolhida(lider.get(chave), opcoes) === Number(opcao.slice(PREFIXO_MEDIDA.length, opcao.indexOf('|')))
    }
    return ligada(opcao)
  }
  const metros = new Map<string, number>()
  const informada = medidaInformada(componentes, L, H, opcoes, modulos)
  const x = informada?.medida ?? 0
  // Regras por metros de outras peças ficam por último: dependem dos perfis já calculados.
  const ativas = componentes.filter(c => (!c.regra.opcao || ligada(c.regra.opcao, c.presenca)) && !(c.regra.saiCom && ligada(c.regra.saiCom)))
    .map(c => ({ c, f: (c.regra.variantes?.find(v => vale(v.opcao) === v.presente) || c.regra) as Formulas }))
  const ordem = new Map(componentes.map((c, i) => [c.chave, i]))
  for (const { c, f } of [...ativas].sort((a, b) => Number(a.f.quantidade.tipo === 'metros') - Number(b.f.quantidade.tipo === 'metros'))) {
    const quantidade = arred(calcularQuantidade(f.quantidade, L, H, modulos, metros), 4)
    if (!(quantidade > 0)) continue
    const linha: LinhaCalculada = { categoria: c.categoria, chave: c.chave, codigo: c.codigo, nome: c.nome, posicao: c.posicao, corte: c.corte, quantidade }
    if (c.categoria === 'perfil' && f.medida) linha.medida = (informada?.chave === c.chave ? informada.medida : undefined) ?? medidaEscolhida(c, opcoes) ?? aplicarMedida(f.medida, L, H, modulos, x)
    if (c.categoria === 'vidro') {
      if (f.largura) linha.largura = aplicarMedida(f.largura, L, H, modulos, x)
      if (f.altura) linha.altura = aplicarMedida(f.altura, L, H, modulos, x)
    }
    if (linha.medida) metros.set(c.codigo, (metros.get(c.codigo) || 0) + (quantidade * linha.medida) / 1000)
    out.push(linha)
  }
  return out.sort((a, b) => ordem.get(a.chave)! - ordem.get(b.chave)!)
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
  if (r.informada) {
    const resto = r.fator ? descreverMedida({ ...r, informada: undefined, desvio: 0 }) + ' ' : ''
    const sinal = r.informada > 0 ? (resto ? '+ ' : '') : '− '
    return `${resto}${sinal}medida informada${r.desvio ? ` ${r.desvio > 0 ? '+' : '−'} ${String(Math.abs(r.desvio)).replace('.', ',')}` : ''}`
  }
  if (!r.fator) return `${String(r.desvio).replace('.', ',')} fixo`
  if (r.divisao && r.fator === 1) {
    const n = (v: number) => String(v).replace('.', ',')
    return `(${r.base} − ${n(r.divisao.perda)} − (módulos − 1) × ${n(r.divisao.entre)}) ÷ módulos`
  }
  const base = r.porModulo ? `${r.base}/módulos` : r.base
  const fr = r.fator === 1 ? base : r.fator > 1 ? `${String(r.fator).replace('.', ',')} × ${base}` : `${base}/${Math.round(1 / r.fator)}`
  const texto = r.desvio ? `${fr} ${r.desvio > 0 ? '+' : '−'} ${String(Math.abs(r.desvio)).replace('.', ',')}` : fr
  return r.multiplo ? `${texto} (sobe para múltiplo de ${r.multiplo})` : texto
}
const fmt = (n: number) => String(arred(n, 4)).replace('.', ',')
export function descreverQuantidade(r: RegraQuantidade): string {
  if (r.porModulo) return `por módulo: ${descreverQuantidade({ ...r, porModulo: undefined })}`
  if (r.tipo === 'degraus') {
    const eixo = { L: 'da largura', H: 'da altura', S: 'da largura e da altura' }[r.base]
    if (r.base === 'S' && r.pecasH !== undefined && r.pecasH !== r.pecas) return `${fmt(r.pecas)} un a cada ${r.passo} mm da largura + ${fmt(r.pecasH)} un a cada ${r.passo} mm da altura${r.folga ? ` (folga ${r.folga} mm)` : ''}${r.fixo ? ` ${r.fixo > 0 ? '+' : '−'} ${fmt(Math.abs(r.fixo))}` : ''}`
    return `${fmt(r.pecas)} un a cada ${r.passo} mm ${eixo}${r.folga ? ` (folga ${r.folga} mm)` : ''}${r.fixo ? ` ${r.fixo > 0 ? '+' : '−'} ${fmt(Math.abs(r.fixo))}` : ''}`
  }
  if (r.tipo === 'grade') {
    const eixo = (passo: number, fixo: number, nome: string) => `(1 a cada ${passo} mm ${nome}${fixo ? ` + ${fixo}` : ''})`
    return `${r.pecas > 1 ? `${r.pecas} × ` : ''}${eixo(r.passoL, r.fixoL, 'da largura')} × ${eixo(r.passoH, r.fixoH, 'da altura')}`
  }
  if (r.tipo === 'metros') return `${fmt(r.fator)} × metros de ${r.codigos.join(' + ')}`
  const ar = (x?: string) => (x === 'cima' ? ' (arredonda para cima)' : x === 'proximo' ? ' (arredonda)' : '')
  if (r.tipo === 'fixo') return `${fmt(r.valor)} fixo`
  if (r.tipo === 'media') return `≈ ${fmt(r.valor)} (sem regra ainda)`
  if (r.tipo === 'linear') {
    const nome = { L: 'largura (m)', H: 'altura (m)', P: 'perímetro (m)', S: '(largura + altura) (m)' }[r.base]
    return `${fmt(r.a)} × ${nome}${r.b ? ` ${r.b > 0 ? '+' : '−'} ${fmt(Math.abs(r.b))}` : ''}${ar(r.arredondar)}`
  }
  return `${fmt(r.a)} × L + ${fmt(r.b)} × H${r.c ? ` ${r.c > 0 ? '+' : '−'} ${fmt(Math.abs(r.c))}` : ''} (m)${ar(r.arredondar)}`
}
// Texto das variantes: "com TRAVESSA INFERIOR: H − 185 · 6 fixo".
export function descreverVariantes(r: Regra): string[] {
  return (r.variantes || []).map(v => {
    const medida = v.medida ? descreverMedida(v.medida) : v.largura || v.altura ? `${descreverMedida(v.largura)} × ${descreverMedida(v.altura)}` : ''
    const nome = v.nome || 'opção'
    const quando = !v.opcao.startsWith(PREFIXO_ATE) ? `${v.presente ? 'com' : 'sem'} ${nome}` : v.presente ? nome : nome.replace(' até ', ' acima de ')
    return `${quando}: ${[medida, descreverQuantidade(v.quantidade)].filter(Boolean).join(' · ')}`
  })
}
