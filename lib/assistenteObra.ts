// Assistente do Cliente 360 — parte sem IA (custo zero).
// Entende perguntas comuns por palavras-chave e monta respostas só com dados que já estão no Atlas
// (orçamento importado do W.Vetro, financeiro do cliente, CMV da venda). Nada aqui chama modelo de IA.
import type { ResultadoRelatorio, LinhaRelatorio } from './relatoriosFinanceiro'
import { planoDeCorte } from './cloneWvetroPlano'

export type IntencaoAssistente =
  | 'saudacao' | 'ajuda' | 'recibo' | 'ultimo_pagamento' | 'pagamentos' | 'em_aberto'
  | 'cmv' | 'sobras' | 'plano_corte' | 'lista_corte' | 'kg_perfil' | 'lista_compra'
  | 'acessorios' | 'perfis' | 'primeiro_orcamento' | 'orcamentos'
  | 'etapa_obra' | 'prazo_entrega' | 'vidros' | 'tipologias'

export const SUGESTOES_ASSISTENTE: { rotulo: string; pergunta: string }[] = [
  { rotulo: 'Quanto está em aberto?', pergunta: 'Quanto está em aberto desse cliente?' },
  { rotulo: 'Último pagamento', pergunta: 'Qual foi o último pagamento?' },
  { rotulo: 'Datas de pagamento', pergunta: 'Quais foram as datas de pagamento?' },
  { rotulo: 'Recibo de pagamento', pergunta: 'Gerar recibo de um pagamento anterior' },
  { rotulo: 'Quilos de perfil', pergunta: 'Quantos quilos de perfil deu essa obra?' },
  { rotulo: 'Lista de compra de perfis', pergunta: 'Lista de perfil que vai comprar' },
  { rotulo: 'Acessórios', pergunta: 'Quais acessórios tem essa obra, com código?' },
  { rotulo: 'Lista de corte (PDF)', pergunta: 'Gerar lista de corte do orçamento' },
  { rotulo: 'Plano de corte (PDF)', pergunta: 'Gerar plano de corte do orçamento' },
  { rotulo: 'Sobras', pergunta: 'Quantas sobras deu essa obra?' },
  { rotulo: 'CMV da obra', pergunta: 'Qual vai ser o CMV dessa obra?' },
  { rotulo: 'Primeiro orçamento', pergunta: 'Qual orçamento eu fiz primeiro?' },
  { rotulo: 'Etapa da obra', pergunta: 'Em que etapa está a obra?' },
  { rotulo: 'Prazo de entrega', pergunta: 'Qual o prazo de entrega da obra?' },
  { rotulo: 'Vidros pedidos?', pergunta: 'Os vidros já foram pedidos?' },
  { rotulo: 'Tipologias da obra', pergunta: 'Quais tipologias tem essa obra?' },
]

export function normalizarTexto(t: string) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

export function detectarIntencao(pergunta: string): IntencaoAssistente | null {
  const t = normalizarTexto(pergunta)
  if (!t) return null
  if (/^(bom dia|boa tarde|boa noite|oi|ola|opa|e ai)\b[!?.,\s]*$/.test(t)) return 'saudacao'
  if (/\b(ajuda|o que (voce|vc) (faz|sabe)|como funciona)\b/.test(t)) return 'ajuda'
  if (/\brecibo/.test(t)) return 'recibo'
  if (/\bvidros?\b/.test(t)) return 'vidros'
  if (/\bprazo\b|previs.{0,12}entrega|data (de|da) entrega|quando.{0,25}(entrega|fica pront|vai ficar pront|instala)/.test(t)) return 'prazo_entrega'
  if (/\betapa\b|\bfase\b|andamento|em que pe |como (esta|anda|ta) a obra|(status|situacao) da obra|onde (esta|ta) a obra/.test(t)) return 'etapa_obra'
  if (/(ultim[oa]).{0,25}(pagamento|pagou|recebimento|parcela paga)|quando.{0,15}pag(ou|aram)|que dia.{0,20}pag/.test(t)) return 'ultimo_pagamento'
  if (/(datas?|historico|quais|lista).{0,25}(pagamento|recebimento)|\bpagamentos\b|\brecebimentos\b|quanto.{0,15}(ja )?(pagou|recebe)/.test(t)) return 'pagamentos'
  if (/em aberto|\babert[oa]\b|devendo|\bdeve\b|saldo|falta (pagar|receber)|a receber|pendente|vencid/.test(t)) return 'em_aberto'
  if (/\bcmv\b|custo (da obra|real|previsto|da venda)|custo de mercadoria/.test(t)) return 'cmv'
  if (/\bsobra/.test(t)) return 'sobras'
  if (/plano de corte|otimiza|aproveitamento|plano de barras/.test(t)) return 'plano_corte'
  if (/lista de corte|lista dos cortes|medidas? de corte|\bcortes\b/.test(t)) return 'lista_corte'
  if (/\bquilos?\b|\bkg\b|\bkilos?\b|\bpeso\b/.test(t)) return 'kg_perfil'
  if (/(lista|o que).{0,30}compr|\bcomprar\b|\bbarras\b|lista de (perfis|perfil|material|materiais)/.test(t)) return 'lista_compra'
  if (/acessorio/.test(t)) return 'acessorios'
  if (/tipologia/.test(t) && !/\bperfi[sl]\b/.test(t)) return 'tipologias'
  if (/\bperfis\b|\bperfil\b/.test(t)) return 'perfis'
  if (/primeir.{0,30}orcamento|orcamento.{0,30}(primeiro|mais antigo)/.test(t)) return 'primeiro_orcamento'
  if (/orcamento/.test(t)) return 'orcamentos'
  return null
}

/** Número citado na pergunta ("orçamento 1234", "#1234", "nº 1234"). */
export function numeroCitado(pergunta: string): string | null {
  const t = normalizarTexto(pergunta)
  const m = t.match(/(?:orcamento|pedido|venda|n[ºo°.]?|numero|#)\s*(\d{1,12})\b/) || t.match(/\b(\d{3,12})\b/)
  return m ? m[1] : null
}

// ---------- Payload W.Vetro (orcamentos.wvetro_fluxo.payload_bruto) ----------
type Obj = Record<string, any>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : [])
const txt = (v: unknown) => String(v ?? '').trim()
export function num(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  let c = txt(v).replace(/[^0-9,.-]/g, '')
  if (!c) return 0
  if (c.includes(',') && c.includes('.')) c = c.lastIndexOf(',') > c.lastIndexOf('.') ? c.replace(/\./g, '').replace(',', '.') : c.replace(/,/g, '')
  else c = c.replace(',', '.')
  const n = Number(c)
  return Number.isFinite(n) ? n : 0
}
const r2 = (n: number) => Math.round(n * 100) / 100
const r3 = (n: number) => Math.round(n * 1000) / 1000

export type ItemObra = { id: string; nome: string; codigo: string; ambiente: string; quantidade: number; largura: number; altura: number; raw: Obj }

export function itensDoPayload(payload: unknown): ItemObra[] {
  return arr(obj(payload).Itens).map((i, idx) => {
    const o = obj(i)
    return { id: txt(o.Id) || String(idx + 1), nome: txt(o.Nome) || txt(o.Modelo) || 'Item ' + (idx + 1), codigo: txt(o.Codigo), ambiente: txt(o.Ambiente), quantidade: num(o.Qtde) || 1, largura: num(o.Largura), altura: num(o.Altura), raw: o }
  })
}

const PALAVRAS_IGNORADAS = new Set(['quantos', 'quantas', 'quanto', 'qual', 'quais', 'tem', 'dessa', 'desse', 'essa', 'esse', 'esta', 'este', 'obra', 'orcamento', 'tipologia', 'acessorio', 'acessorios', 'perfil', 'perfis', 'lista', 'corte', 'plano', 'gerar', 'gere', 'gera', 'codigo', 'codigos', 'para', 'pra', 'com', 'que', 'dos', 'das', 'uma', 'uns', 'umas', 'mim', 'favor', 'preciso', 'quero', 'queria', 'saber', 'me', 'de', 'da', 'do', 'tipo', 'usa', 'usou', 'vai', 'ser', 'deu', 'pdf', 'cliente', 'item', 'itens', 'todos', 'todas', 'sobre', 'isso', 'disso', 'daqui'])

/** Filtra os itens citados na pergunta ("da porta de giro", "tipologia JC2"). Sem citação, devolve todos. */
export function filtrarItensCitados(itens: ItemObra[], pergunta: string): { itens: ItemObra[]; filtrado: boolean } {
  const palavras = normalizarTexto(pergunta).replace(/[^a-z0-9 -]/g, ' ').split(' ').filter(p => p.length >= 3 && !PALAVRAS_IGNORADAS.has(p) && !/^\d+$/.test(p))
  if (!palavras.length) return { itens, filtrado: false }
  const pontos = itens.map(i => {
    const alvo = normalizarTexto([i.nome, i.codigo, i.ambiente, txt(i.raw.Modelo), txt(i.raw.Linha)].join(' '))
    return palavras.filter(p => alvo.includes(p)).length
  })
  const melhor = Math.max(0, ...pontos)
  if (melhor <= 0) return { itens, filtrado: false }
  return { itens: itens.filter((_, k) => pontos[k] === melhor), filtrado: true }
}

const chaveCodigo = (v: string) => normalizarTexto(v).replace(/[^a-z0-9]/g, '')

/**
 * Códigos de perfil/acessório citados na pergunta ("Sul 008", "SU-008", "25-548").
 * Compara com os códigos que existem na obra, juntando palavras vizinhas ("sul 008" = "SUL008").
 */
export function codigosCitados(pergunta: string, codigosDaObra: string[]): string[] {
  const tokens = normalizarTexto(pergunta).replace(/[^a-z0-9 -]/g, ' ').split(/[\s]+/).filter(Boolean)
  const candidatos = new Set<string>()
  for (let i = 0; i < tokens.length; i++) {
    const um = chaveCodigo(tokens[i])
    if (/\d/.test(um) && um.length >= 3) candidatos.add(um)
    if (i + 1 < tokens.length) { const dois = chaveCodigo(tokens[i] + tokens[i + 1]); if (/\d/.test(dois) && dois.length >= 3) candidatos.add(dois) }
    if (i + 2 < tokens.length) { const tres = chaveCodigo(tokens[i] + tokens[i + 1] + tokens[i + 2]); if (/\d/.test(tres) && tres.length >= 3) candidatos.add(tres) }
  }
  if (!candidatos.size) return []
  const achados = new Set<string>()
  for (const c of codigosDaObra) {
    const k = chaveCodigo(c)
    if (!k) continue
    // "25-548 (L-715)" também responde por "L715"
    const alternativos = [k, ...String(c).split(/[()\/]/).map(chaveCodigo).filter(x => x.length >= 3)]
    if (alternativos.some(a => candidatos.has(a))) achados.add(c)
  }
  return [...achados]
}

/** Tira da pergunta as palavras que formam os códigos citados (para não confundir o filtro de tipologia). */
export function perguntaSemCodigos(pergunta: string, codigos: string[]): string {
  if (!codigos.length) return pergunta
  const chaves = new Set(codigos.flatMap(c => [chaveCodigo(c), ...String(c).split(/[()\/]/).map(chaveCodigo)]).filter(Boolean))
  const tokens = normalizarTexto(pergunta).replace(/[^a-z0-9 -]/g, ' ').split(' ').filter(Boolean)
  const fora = new Set<number>()
  for (let i = 0; i < tokens.length; i++) for (let n = 1; n <= 3 && i + n <= tokens.length; n++) {
    if (chaves.has(chaveCodigo(tokens.slice(i, i + n).join('')))) for (let k = i; k < i + n; k++) fora.add(k)
  }
  return tokens.filter((_, k) => !fora.has(k)).join(' ')
}

export function mesmoCodigo(a: string, lista: string[]) {
  const k = chaveCodigo(a)
  return lista.some(c => chaveCodigo(c) === k)
}

const rotuloItem = (i: ItemObra) => [i.nome, i.largura && i.altura ? `${i.largura}x${i.altura}` : '', i.ambiente].filter(Boolean).join(' · ')

/** Barras comerciais (o que comprar) e peso, igual à lista de compra do W.Vetro. */
export function barrasDoPayload(payload: unknown) {
  return arr(obj(payload).Barras).map(b => {
    const o = obj(b)
    return { codigo: txt(o.PerfilCodigo || o.PerfilSeuCodigo), nome: txt(o.PerfilNome), cor: txt(o.PerfilCorNome), barras: num(o.OrcamentoBarraQtde), pesoKg: num(o.OrcamentoBarraPeso) }
  }).filter(b => b.codigo && b.barras > 0)
}

export function acessoriosDosItens(itens: ItemObra[]) {
  const mapa = new Map<string, { codigo: string; nome: string; cor: string; quantidade: number; tipologias: Set<string> }>()
  for (const i of itens) {
    const lista = arr(i.raw.Acessorios).length ? arr(i.raw.Acessorios) : arr(i.raw['Acessórios'])
    for (const a of lista) {
      const o = obj(a)
      const codigo = txt(o.Codigo || o.SeuCodigo)
      const nome = txt(o.Nome)
      if (!codigo && !nome) continue
      const cor = txt(o.Cor)
      const chave = [codigo, nome, cor].join('|').toUpperCase()
      const atual = mapa.get(chave) || { codigo, nome, cor, quantidade: 0, tipologias: new Set<string>() }
      atual.quantidade = r3(atual.quantidade + num(o.Qtde || o.Quantidade))
      atual.tipologias.add(i.nome)
      mapa.set(chave, atual)
    }
  }
  return [...mapa.values()].sort((a, b) => a.codigo.localeCompare(b.codigo))
}

export type CortePerfilObra = { item: string; codigo: string; nome: string; cor: string; medidaMm: number; quantidade: number; corte: string; posicao: string }

export function cortesDosItens(itens: ItemObra[]): CortePerfilObra[] {
  const linhas: CortePerfilObra[] = []
  for (const i of itens) {
    const lista = arr(i.raw.Perfil).length ? arr(i.raw.Perfil) : arr(i.raw.Perfis)
    for (const p of lista) {
      const o = obj(p)
      const codigo = txt(o.Codigo || o.SeuCodigo)
      const medidaM = num(o.Medida)
      const quantidade = num(o.Qtde)
      if (!codigo || quantidade <= 0) continue
      linhas.push({ item: rotuloItem(i), codigo, nome: txt(o.Nome), cor: txt(o.Cor), medidaMm: Math.round(medidaM * 1000), quantidade, corte: txt(o.Corte), posicao: txt(o.Posicao) })
    }
  }
  return linhas
}

export function perfisAgrupados(cortes: CortePerfilObra[]) {
  const mapa = new Map<string, { codigo: string; nome: string; cor: string; pecas: number; metros: number }>()
  for (const c of cortes) {
    const chave = (c.codigo + '|' + c.cor).toUpperCase()
    const a = mapa.get(chave) || { codigo: c.codigo, nome: c.nome, cor: c.cor, pecas: 0, metros: 0 }
    a.pecas += c.quantidade
    a.metros = r3(a.metros + (c.quantidade * c.medidaMm) / 1000)
    mapa.set(chave, a)
  }
  return [...mapa.values()].sort((a, b) => a.codigo.localeCompare(b.codigo))
}

/** Plano de corte com o otimizador do Atlas (barra pelo cadastro do produto; sem cadastro, 6.000 mm). */
export function planoCorteDosCortes(cortes: CortePerfilObra[], produtos: Record<string, { id: string; tamanho_barra_mm: number | null }>, perdaCorteMm = 0, sobraMinimaMm = 300) {
  const linhas = cortes.filter(c => c.medidaMm > 0).map((c, k) => ({ categoria: 'perfil', codigo: c.codigo, nome: c.nome, quantidade: c.quantidade, medida: c.medidaMm, chave: c.codigo + ':' + k }))
  return planoDeCorte(linhas, produtos, 1, perdaCorteMm, sobraMinimaMm)
}

// ---------- Relatórios (mesmo formato do Financeiro → PDF/Excel prontos) ----------
export function relatorioListaCorte(cortes: CortePerfilObra[], titulo: string, subtitulo: string): ResultadoRelatorio {
  const linhas: LinhaRelatorio[] = cortes.map(c => ({ item: c.item, codigo: c.codigo, nome: c.nome, cor: c.cor, medida: c.medidaMm, qtd: c.quantidade, corte: c.corte, posicao: c.posicao }))
  return {
    titulo, subtitulo,
    colunas: [
      { id: 'item', rotulo: 'Tipologia', tipo: 'texto', largura: 26 }, { id: 'codigo', rotulo: 'Código', tipo: 'texto', largura: 9 },
      { id: 'nome', rotulo: 'Perfil', tipo: 'texto', largura: 24 }, { id: 'cor', rotulo: 'Cor', tipo: 'texto', largura: 9 },
      { id: 'medida', rotulo: 'Medida (mm)', tipo: 'numero', largura: 9 }, { id: 'qtd', rotulo: 'Qtd', tipo: 'numero', largura: 6 },
      { id: 'corte', rotulo: 'Corte', tipo: 'texto', largura: 7 }, { id: 'posicao', rotulo: 'Posição', tipo: 'texto', largura: 6 },
    ],
    linhas, totais: { qtd: cortes.reduce((s, c) => s + c.quantidade, 0) },
    resumo: [{ rotulo: 'Peças de perfil', valor: cortes.reduce((s, c) => s + c.quantidade, 0), tipo: 'numero' }],
    avisos: [],
  }
}

export function relatorioPlanoCorte(plano: ReturnType<typeof planoDeCorte>, titulo: string, subtitulo: string): ResultadoRelatorio {
  const linhas: LinhaRelatorio[] = plano.barras.map((b, k) => ({ barra: k + 1, codigo: b.codigo, comprimento: b.comprimento_mm, cortes: b.cortes.join(' + '), usado: b.usado_mm, sobra: b.sobra_mm, aproveita: b.reaproveitavel ? 'Sim' : 'Não' }))
  const avisos = plano.barraPendente.length ? ['Sem tamanho de barra no cadastro (usado 6.000 mm): ' + plano.barraPendente.join(', ')] : []
  return {
    titulo, subtitulo,
    colunas: [
      { id: 'barra', rotulo: 'Barra', tipo: 'numero', largura: 5 }, { id: 'codigo', rotulo: 'Código', tipo: 'texto', largura: 9 },
      { id: 'comprimento', rotulo: 'Barra (mm)', tipo: 'numero', largura: 8 }, { id: 'cortes', rotulo: 'Cortes (mm)', tipo: 'texto', largura: 46 },
      { id: 'usado', rotulo: 'Usado (mm)', tipo: 'numero', largura: 8 }, { id: 'sobra', rotulo: 'Sobra (mm)', tipo: 'numero', largura: 8 },
      { id: 'aproveita', rotulo: 'Sobra aproveitável', tipo: 'texto', largura: 9 },
    ],
    linhas, totais: {},
    resumo: [
      { rotulo: 'Barras novas', valor: plano.barrasNovas, tipo: 'numero' },
      { rotulo: 'Aproveitamento %', valor: plano.aproveitamento ?? 0, tipo: 'numero' },
      { rotulo: 'Sobra total (mm)', valor: plano.sobraTotalMm, tipo: 'numero' },
    ],
    avisos,
  }
}

export function relatorioTabela(titulo: string, subtitulo: string, colunas: ResultadoRelatorio['colunas'], linhas: LinhaRelatorio[], resumo: ResultadoRelatorio['resumo'] = []): ResultadoRelatorio {
  return { titulo, subtitulo, colunas, linhas, totais: {}, resumo, avisos: [] }
}

export const moedaBR = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const numeroBR = (v: number, casas = 2) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: casas })
export const dataBR = (v: unknown) => { const s = txt(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('/') : s || '—' }
export { r2, r3 }
