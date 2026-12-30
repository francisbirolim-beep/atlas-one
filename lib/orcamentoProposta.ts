// Regras da proposta: condições, prazo pela cor, desconto e o texto de cada item. Só funções puras.
import { chaveCor, corComum, corDoPerfil, nomeDaCor } from './orcamentoCor'

export type Desconto = { tipo: 'pct' | 'valor'; valor: number }
export type ServicoNaProposta = 'preco' | 'quantidade' | 'ocultar'
export type Proposta = {
  emitida_em?: string; validade_dias?: number; forma_pagamento?: string; prazo?: string; observacoes?: string
  mostrar_valores?: boolean; mostrar_3d?: boolean; desconto?: Desconto | null; descontos_itens?: Record<string, Desconto>; desconto_aplicado?: number
  liberacao?: { pct: number; por_nome?: string | null; em?: string } | null; servicos?: Record<string, ServicoNaProposta>
  /** PDF gerado ou venda em andamento: a partir daqui, mudança só em nova versão. */
  travada_em?: string | null; venda_parcial?: { versao_id: string; itens: { ref: string; quantidade: number }[]; em: string } | null
}
export type PadraoProposta = { validade_dias: number; forma_pagamento: string; prazo_normal: string; prazo_especial: string; observacoes: string; limite_desconto_pct: number }
export const PADRAO_PROPOSTA: PadraoProposta = {
  validade_dias: 7, forma_pagamento: '70% na assinatura e 30% na instalação', prazo_normal: '25 dias úteis após a medição final',
  prazo_especial: '60 dias úteis após a medição final', observacoes: '', limite_desconto_pct: 5,
}

const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0 }
const centavos = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100
const t = (v: unknown) => v === null || v === undefined ? '' : String(v).trim()
const frase = (v: string) => { const s = v.replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase(); return s ? s[0].toUpperCase() + s.slice(1) : '' }
export const refDoItem = (item: any, i: number) => String(item?.id || `item-${i + 1}`)

export function lerPadrao(valor: unknown): PadraoProposta {
  let x: any = valor
  if (typeof valor === 'string') { try { x = JSON.parse(valor) } catch { x = null } }
  return { ...PADRAO_PROPOSTA, ...(x && typeof x === 'object' ? x : {}) }
}

export const corDoItem = (item: any, orcamento: any) => t(corDoPerfil(item) || orcamento?.acabamento_outro_texto || (orcamento?.acabamento === 'outro' ? '' : orcamento?.acabamento))
/** Branco e preto saem no prazo normal. Uma peça de outra cor, ou sem cor, leva o orçamento inteiro para o prazo maior. */
export function prazoPelaCor(orcamento: any, padrao: PadraoProposta) {
  const itens: any[] = Array.isArray(orcamento?.itens) ? orcamento.itens : []
  const normal = itens.length > 0 && itens.every(i => corComum(corDoItem(i, orcamento)))
  return normal ? padrao.prazo_normal : padrao.prazo_especial
}

export type Condicoes = { emitidaEm: string; validadeDias: number; validaAte: string; formaPagamento: string; prazo: string; observacoes: string }
const dia = (v: unknown) => { const s = t(v); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; const d = new Date(s); return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d) }
export function condicoesDaProposta(orcamento: any, padrao: PadraoProposta, hoje: Date = new Date()): Condicoes {
  const p: Proposta = orcamento?.proposta || {}, emitidaEm = dia(p.emitida_em) || (orcamento?.status === 'rascunho' ? dia(hoje.toISOString()) : '') || dia(orcamento?.revisao_criada_em) || dia(orcamento?.created_at)
  const validadeDias = Math.max(0, Math.round(n(p.validade_dias ?? padrao.validade_dias)))
  const ate = emitidaEm ? new Date(`${emitidaEm}T12:00:00Z`) : null; ate?.setUTCDate(ate.getUTCDate() + validadeDias)
  return {
    emitidaEm, validadeDias, validaAte: ate ? ate.toISOString().slice(0, 10) : '',
    formaPagamento: p.forma_pagamento ?? (t(orcamento?.forma_pagamento) || padrao.forma_pagamento), prazo: p.prazo ?? prazoPelaCor(orcamento, padrao),
    observacoes: p.observacoes ?? (t(orcamento?.observacoes) || padrao.observacoes),
  }
}

export const valorDoDesconto = (d: Desconto | null | undefined, base: number) => !d || !(n(d.valor) > 0) || base <= 0 ? 0 : centavos(Math.min(base, d.tipo === 'pct' ? base * Math.min(100, n(d.valor)) / 100 : n(d.valor)))
/** O desconto da tipologia sai primeiro; o geral vale sobre o que sobrou. O preço de cada item não muda. */
export function calcularDesconto(p: Proposta | null | undefined, bruto: number, vendaPorItem: Map<string, number>) {
  let nosItens = 0
  for (const [ref, d] of Object.entries(p?.descontos_itens || {})) nosItens += valorDoDesconto(d, vendaPorItem.get(ref) || 0)
  nosItens = centavos(Math.min(nosItens, bruto))
  const geral = valorDoDesconto(p?.desconto, bruto - nosItens), total = centavos(nosItens + geral)
  return { nosItens, geral, total, liquido: centavos(bruto - total), pct: bruto > 0 ? total / bruto * 100 : 0 }
}
export const descontoPrecisaLiberar = (pct: number, p: Proposta | null | undefined, padrao: PadraoProposta) => pct > padrao.limite_desconto_pct + 0.005 && pct > n(p?.liberacao?.pct) + 0.005

export function telefoneBR(v: unknown) {
  let d = t(v).replace(/\D/g, ''); if (d.length > 11 && d.startsWith('55')) d = d.slice(2)
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : ''
}

const sim = (v: unknown) => !!t(v) && !['nao', 'não', 'sem', 'false', '0'].includes(t(v).toLowerCase())
/** Só o que diferencia a peça: linha, cor, vidro, medida e contramarco já têm lugar próprio. */
export function descricaoAutomatica(item: any) {
  const v = item?.variaveis && typeof item.variaveis === 'object' ? item.variaveis : {}, out: string[] = []
  if (/sequencial/.test(t(item?.tipo_esquadria))) out.push('folhas sequenciais')
  if (sim(v.reforco_aba) || /reforco_aba/.test(t(v.montante_lateral_movel))) out.push('reforço de aba')
  const mao = `${t(v.montante_mao_amigo)} ${t(v.reforco_mao_amigo)}`
  if (/externo/.test(mao)) out.push('reforço externo na mão de amigo'); else if (/interno/.test(mao)) out.push('reforço interno na mão de amigo')
  if (sim(v.usa_travessa)) out.push('com travessa'); if (sim(v.usa_bandeira)) out.push('com bandeira'); if (sim(v.puxador)) out.push('com puxador')
  const s = out.length > 1 ? `${out.slice(0, -1).join(', ')} e ${out[out.length - 1]}` : out[0] || ''
  return s ? `${s[0].toUpperCase()}${s.slice(1)}.` : ''
}
export const nomeDoItem = (item: any, i: number) => frase(t(item?.tipo_outro_texto || item?.configuracao_nome || item?.tipo_esquadria || item?.produto_nome) || `Item ${i + 1}`).replace(/\s*\(l\. [^)]*\)$/i, '').replace(/\b0(\d) folhas/, '$1 folhas')
export function vidroDoItem(item: any) {
  const v = t(item?.variaveis?.vidro || item?.vidro)
  return frase(v.replace(/_/g, ' ').replace(/\b0?(\d+)\s*mm\b/i, '$1 mm').replace(/\s+-\s+/g, ' '))
}
export function dadosDoItem(item: any, i: number, orcamento: any) {
  const l = n(item?.largura_mm), a = n(item?.altura_mm), mm = (x: number) => Math.round(x).toLocaleString('pt-BR'), cm = t(item?.contramarco || item?.variaveis?.contramarco)
  const campos: [string, string][] = [['Linha', frase(t(item?.linha_nome || item?.linhaNome))], ['Ambiente', frase(t(item?.ambiente))], ['Medida', l > 0 && a > 0 ? `${mm(l)} x ${mm(a)} mm` : ''], ['Cor', frase(nomeDaCor(corDoItem(item, orcamento)))], ['Contramarco', cm ? (sim(cm) ? 'Sim' : 'Não') : ''], ['Vidro', vidroDoItem(item)]]
  const nome = nomeDoItem(item, i), pedido = t(item?.descricao)
  return {
    ref: refDoItem(item, i), nome, quantidade: Math.max(1, n(item?.quantidade) || 1),
    descricao: item?.descricao_proposta ?? descricaoAutomatica(item), observacao: t(item?.observacao_cliente) || (chaveCor(pedido) === chaveCor(nome) || chaveCor(pedido) === chaveCor(item?.tipo_outro_texto) ? '' : pedido), campos: campos.filter(c => c[1]),
  }
}

export const CATEGORIAS_SERVICO = new Set(['mao_obra', 'instalacao', 'deslocamento', 'frete', 'pintura', 'terceiro', 'consumivel', 'outro'])
export const chaveServico = (c: any) => `${c.categoria}|${chaveCor(c.descricao)}|${c.item_ref || ''}`
/** O que está dentro de uma tipologia já está no preço dela: aparece no máximo a quantidade, nunca o valor de novo. */
export function servicosDaProposta(componentes: any[], p: Proposta | null | undefined) {
  return componentes.filter(c => CATEGORIAS_SERVICO.has(c.categoria)).map(c => {
    const chave = chaveServico(c), dentro = !!c.item_ref, pedido = p?.servicos?.[chave] || (dentro ? 'ocultar' : 'preco')
    return { chave, dentro, descricao: t(c.descricao), quantidade: n(c.quantidade), valor: n(c.preco_venda), modo: (dentro && pedido === 'preco' ? 'quantidade' : pedido) as ServicoNaProposta }
  })
}

/** Margem sobre o custo que chega no preço digitado. A sobra cobrada entra a preço de custo. */
export function margemParaVenda(venda: number, base: number, sobraCobrada = 0) {
  return base > 0 && venda >= base + sobraCobrada - 0.005 ? Math.max(0, Math.round(((venda - sobraCobrada) / base - 1) * 1e6) / 1e4) : null
}

export const vendidoOuConvertido = (o: any) => ['vendido', 'convertido'].includes(String(o?.status))
export const orcamentoTravado = (o: any) => vendidoOuConvertido(o) || !!o?.proposta?.travada_em
export const motivoDaTrava = (o: any) => vendidoOuConvertido(o) ? 'Este orçamento já foi vendido.' : 'A proposta desta versão já foi gerada. Para mudar, crie a próxima versão.'
export const numeroDaVersao = (o: any) => `${o?.numero || '—'}${Number(o?.revisao_versao || 1) > 1 ? `/${Number(o.revisao_versao) - 1}` : ''}`

/** O que mudou entre duas versões, em frases curtas. */
export function diferencas(antes: { orcamento: any; componentes: any[] }, agora: { orcamento: any; componentes: any[] }, comCusto: boolean): string[] {
  const out: string[] = [], a: any[] = antes.orcamento?.itens || [], b: any[] = agora.orcamento?.itens || [], real = (v: unknown) => n(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const ma = new Map(a.map((x, i) => [refDoItem(x, i), dadosDoItem(x, i, antes.orcamento)])), mb = new Map(b.map((x, i) => [refDoItem(x, i), dadosDoItem(x, i, agora.orcamento)]))
  for (const [r, x] of ma) if (!mb.has(r)) out.push(`Saiu: ${x.nome}`)
  for (const [r, y] of mb) {
    const x = ma.get(r); if (!x) { out.push(`Entrou: ${y.nome}`); continue }
    if (x.nome !== y.nome) out.push(`${x.nome} virou ${y.nome}. Confira a descrição.`)
    if (x.quantidade !== y.quantidade) out.push(`${y.nome}: quantidade ${x.quantidade} para ${y.quantidade}`)
    const cx = new Map(x.campos); for (const [k, v] of y.campos) if (cx.get(k) !== v) out.push(`${y.nome}: ${k.toLowerCase()} ${cx.get(k) || 'vazio'} para ${v}`)
    if (x.descricao !== y.descricao && x.nome === y.nome) out.push(`${y.nome}: descrição mudou`)
    if (x.observacao !== y.observacao) out.push(`${y.nome}: observação mudou`)
  }
  const chave = (c: any) => `${c.categoria}|${c.codigo || chaveCor(c.descricao)}|${c.categoria === 'vidro' ? chaveCor(c.referencia_custo_dados?.vidro) : ''}`
  if (comCusto) { const pa = new Map(antes.componentes.filter(c => c.categoria !== 'perfil').map(c => [chave(c), c])), vistos = new Set<string>(); for (const c of agora.componentes) { const k = chave(c), x = pa.get(k); if (x && !vistos.has(k) && Math.abs(n(x.custo_unitario) - n(c.custo_unitario)) >= 0.01) { vistos.add(k); out.push(`Preço de ${c.codigo || c.descricao}: ${real(x.custo_unitario)} para ${real(c.custo_unitario)}`) } } }
  if (n(antes.orcamento?.margem_padrao_pct) !== n(agora.orcamento?.margem_padrao_pct)) out.push(`Margem geral: ${n(antes.orcamento?.margem_padrao_pct)}% para ${n(agora.orcamento?.margem_padrao_pct)}%`)
  if (n(antes.orcamento?.proposta?.desconto_aplicado) !== n(agora.orcamento?.proposta?.desconto_aplicado)) out.push(`Desconto: ${real(antes.orcamento?.proposta?.desconto_aplicado)} para ${real(agora.orcamento?.proposta?.desconto_aplicado)}`)
  if (Math.abs(n(antes.orcamento?.valor_estimado) - n(agora.orcamento?.valor_estimado)) >= 0.01) out.push(`Total: ${real(antes.orcamento?.valor_estimado)} para ${real(agora.orcamento?.valor_estimado)}`)
  return out
}

export function itensNaoVendidos(orcamento: any, vendidos: { ref: string; quantidade: number }[]): string[] {
  const q = new Map(vendidos.map(v => [v.ref, v.quantidade]))
  return (Array.isArray(orcamento?.itens) ? orcamento.itens : []).flatMap((x: any, i: number) => { const d = dadosDoItem(x, i, orcamento), falta = d.quantidade - (q.get(d.ref) || 0), amb = d.campos.find(c => c[0] === 'Ambiente')?.[1]; return falta > 0 ? [`${falta} ${d.nome}${amb ? ` (${amb})` : ''}`] : [] })
}
