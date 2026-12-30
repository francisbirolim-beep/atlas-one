import { supabase } from './supabase'
import { usuarioAtual } from './auth'
import {
  carregarPacoteCompleto,
  gerarPacoteTecnico,
  recalcularAproveitamentoPacote,
  type MaterialPacote,
  type PacoteTecnico,
} from './materialPlanejamento'
import { registrarOverrideOrcamento } from './historicoTipologias'
import { ajustesValendo, aplicarAjustes, chaveDoAjuste, padroesDosItens, type Ajuste, type DadosAjuste, type PadraoTipologia, type TipoAjuste } from './orcamentoAjustes'
import { materiaisDesatualizados } from './orcamentoPacoteAtual'
import { calcularDesconto, motivoDaTrava, orcamentoTravado } from './orcamentoProposta'
import { custoDaSobra, destinoDaBarra, montarRegras, type RegrasSobra } from './orcamentoSobra'
import { lerRegraSobraOrcamento } from './configGeral'
import { listarCores, salvarAdicionalDaCor } from './cores'
import { adicionalDaCor, chaveCor, corDoPerfil, quiloAjustado, quiloDaCor, type PrecosKg } from './orcamentoCor'
import { rotuloVidro, valorM2Vidro } from './orcamentoVidro'
export { valorM2Vidro }
import { chaveDaLinha, chaveVidro, ehProvisorio, linhasDesatualizadas, mantemPrecoDigitado, nomeDoVidro, precoDaTabela, situacaoPreco, type ProdutoComPreco, type VidroNaTabela } from './orcamentoPrecoAcessorio'

export type CategoriaPrecificacao = 'perfil' | 'acessorio' | 'vidro' | 'mao_obra' | 'instalacao' | 'deslocamento' | 'frete' | 'pintura' | 'terceiro' | 'consumivel' | 'outro'

export type ComponentePrecificacao = {
  id: string
  orcamento_id: string
  pacote_id?: string | null
  material_id?: string | null
  item_ref?: string | null
  categoria: CategoriaPrecificacao
  produto_id?: string | null
  catalogo_custo_id?: string | null
  codigo?: string | null
  descricao: string
  unidade: string
  quantidade: number
  custo_unitario: number
  custo_total: number
  margem_pct: number
  preco_venda: number
  origem_custo: 'produto' | 'catalogo' | 'calculado' | 'manual' | 'pendente'
  origem_custo_oficial?: 'atlas' | 'manual' | 'pendente' | null
  referencia_custo_origem?: string | null
  referencia_custo_valor?: number | null
  referencia_custo_dados?: Record<string, unknown> | null
  custo_pendente: boolean
  incluido_manual: boolean
  excluido: boolean
  observacoes?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export type PoliticaItem = {
  id?: string
  orcamento_id: string
  item_ref: string
  margem_herda_geral: boolean
  margem_pct?: number | null
  sobra_herda_geral: boolean
  cobrar_sobra?: boolean | null
  custo_produtivo: number
  custo_sobra: number
  custo_extras: number
  custo_total: number
  preco_venda: number
  observacoes?: string | null
}

export type ProdutoPrecificacao = {
  id: string
  codigo?: string | null
  nome: string
  categoria: string
  unidade?: string | null
  unidade_origem?: string | null
  custo?: number | null
  peso_kg_m?: number | null
  tamanho_barra_mm?: number | null
  tamanho_barra_mm_origem?: number | null
  foto_url?: string | null
  peso_cadastro_kg_m?: number | null
  sobra_minima_mm?: number | null
  sobra_minima_validada_em?: string | null
} & Omit<ProdutoComPreco, 'id'>

export type PrecificacaoOrcamento = {
  orcamento: any
  pacote: PacoteTecnico | null
  materiais: MaterialPacote[]
  barras: any[]
  cortes: any[]
  componentes: ComponentePrecificacao[]
  politicas: PoliticaItem[]
  formulas: Record<string, { id: string; tipologia_id: string; configuracao_label: string; versao: number }>
  produtos: ProdutoPrecificacao[]
  vidros: VidroNaTabela[]
  pendencias: string[]
}

function num(v: any, fallback = 0) {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}
function itemRef(item: any, index: number) { return String(item?.id || `item-${index + 1}`) }
function categoriaMaterial(categoria: string): CategoriaPrecificacao {
  if (categoria === 'contramarco') return 'perfil'
  if (categoria === 'perfil' || categoria === 'acessorio' || categoria === 'vidro' || categoria === 'outro') return categoria
  return 'outro'
}
function margemVenda(custo: number, margem: number) {
  const m = Math.max(0, num(margem))
  return custo <= 0 ? 0 : custo * (1 + m / 100)
}
function codigoKey(v?: string | null) { return (v || '').trim().toUpperCase() }
function unidadeKey(v?: string | null) {
  const u = (v || '').trim().toUpperCase()
  if (!u) return ''
  if (['M', 'METRO', 'METROS'].includes(u)) return 'MT'
  if (['UNIDADE', 'UNIDADES', 'UND'].includes(u)) return 'UN'
  if (['TUBO', 'TUBOS'].includes(u)) return 'TB'
  return u
}
function unidadeCompativel(material?: string | null, custo?: string | null) {
  const m = unidadeKey(material)
  const c = unidadeKey(custo)
  return !m || !c || m === c
}
function tamanhoBarra(p: any) {
  return num(p?.tamanho_barra_mm) || num(p?.tamanho_barra_mm_origem) || num(p?.dados_origem?.tamanho_raw) || 0
}

/** Peso corrigido só neste orçamento entra no lugar do peso do cadastro. */
export function comPesos<T extends { id: string; peso_kg_m?: number | null }>(produtos: T[], aproveitamento: any): T[] {
  const pesos = aproveitamento?.pesos && typeof aproveitamento.pesos === 'object' ? aproveitamento.pesos : null
  return pesos ? produtos.map(p => Number(pesos[p.id]) > 0 ? { ...p, peso_cadastro_kg_m: p.peso_kg_m ?? null, peso_kg_m: Number(pesos[p.id]) } : p) : produtos
}
async function carregarProdutosAtivosPaginados() {
  const produtos: any[] = []
  const tamanhoPagina = 1000
  for (let inicio = 0; ; inicio += tamanhoPagina) {
    const { data, error } = await supabase
      .from('produtos')
      .select('id,codigo,nome,categoria,unidade,unidade_origem,custo,custo_wvetro_ultimo,custo_wvetro_atualizado_em,custo_atualizado_em,custo_atualizado_por_nome,custo_validado_em,ultima_compra_custo,ultima_compra_em,preco,peso_kg_m,tamanho_barra_mm,tamanho_barra_mm_origem,dados_origem,foto_url,sobra_minima_mm,sobra_minima_validada_em')
      .eq('ativo', true)
      .order('id')
      .range(inicio, inicio + tamanhoPagina - 1)
    if (error) break
    const pagina = (data || []) as any[]
    produtos.push(...pagina)
    if (pagina.length < tamanhoPagina) break
  }
  return produtos
}

type ReferenciaWvetroPrecificacao = {
  referenciaId?: string
  componentes?: Array<{
    tipo?: string
    produtoId?: string | null
    codigo?: string | null
    codigoWvetro?: string | null
    nome?: string | null
    unidadeOrigem?: string | null
    unidadeAtlas?: string | null
    custoAtlas?: number | null
    pesoKgM?: number | null
    tamanhoBarraMm?: number | null
    custoUltimo?: number | null
    custoMin?: number | null
    custoMax?: number | null
    vendaUltimo?: number | null
    medidaMin?: number | null
    medidaMax?: number | null
    quantidadeMin?: number | null
    quantidadeMax?: number | null
    quantidadeMedia?: number | null
    cortes?: unknown[]
    posicoes?: unknown[]
    ultimoCustoEm?: string | null
  }>
}

async function carregarReferenciasWvetroPrecificacao(): Promise<Record<string, ReferenciaWvetroPrecificacao>> {
  if (typeof window === 'undefined') return {}
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) return {}
  try {
    const resposta = await fetch('/api/orcamento/wvetro-referencias', {
      method: 'GET',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
    if (!resposta.ok) return {}
    const json = await resposta.json().catch(() => ({}))
    return (json?.referencias || {}) as Record<string, ReferenciaWvetroPrecificacao>
  } catch {
    return {}
  }
}

function referenciaComponenteWvetro(
  referencias: Record<string, ReferenciaWvetroPrecificacao>,
  tipologiaId: string | null | undefined,
  categoria: string,
  codigo?: string | null,
  nome?: string | null,
) {
  if (!tipologiaId || categoria === 'vidro') return null
  const lista = referencias[String(tipologiaId)]?.componentes || []
  const codigoBuscado = codigoKey(codigo)
  return lista.find(c => {
    const tipo = String(c.tipo || '')
    const categoriaCompativel =
      categoria === 'contramarco' ? tipo === 'perfil' :
      categoria === 'perfil' ? tipo === 'perfil' :
      categoria === 'acessorio' ? tipo === 'acessorio' : false
    if (!categoriaCompativel) return false
    // Sem código, só vale o mesmo nome (antes pegava o primeiro item sem código da lista).
    if (!codigoBuscado) return !!nomeKey(nome) && nomeKey(c.nome) === nomeKey(nome)
    return codigoKey(c.codigo) === codigoBuscado || codigoKey(c.codigoWvetro) === codigoBuscado
  }) || null
}

function nomeKey(v?: string | null) {
  return (v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()
}

/** Preço do vidro escolhido (pelo nome), nunca de outro vidro da mesma tipologia. */
function custoM2VidroWvetro(
  referencias: Record<string, ReferenciaWvetroPrecificacao>,
  tipologiaId: string | null | undefined,
  vidro?: string | null,
) {
  const nome = nomeKey(vidro)
  if (!nome) return null
  const achar = (r?: ReferenciaWvetroPrecificacao) => (r?.componentes || [])
    .filter(c => c.tipo === 'vidro' && nomeKey(c.nome) === nome)
    .map(c => ({ c, ...valorM2Vidro(c) }))
    .filter(x => x.valor > 0)
  const daTipologia = achar(tipologiaId ? referencias[String(tipologiaId)] : undefined)
  // Sem referência nesta tipologia, usa o mesmo vidro de outra: a mais recente.
  const lista = daTipologia.length ? daTipologia : Object.values(referencias).flatMap(achar)
  lista.sort((a, b) => String(b.c.ultimoCustoEm || '').localeCompare(String(a.c.ultimoCustoEm || '')))
  return lista[0] ? { ...lista[0], outraTipologia: !daTipologia.length } : null
}

async function carregarConfigs() {
  const { data } = await supabase.from('configuracoes_precificacao').select('chave,valor').in('chave', ['preco_kg_aluminio','custo_pintura_kg','margem_padrao_orcamento'])
  const map = new Map<string, number>((data || []).map((x: any) => [String(x.chave), num(x.valor)]))
  return {
    precoKg: map.get('preco_kg_aluminio') || 0,
    pinturaKg: map.get('custo_pintura_kg') || 0,
    margemPadrao: map.get('margem_padrao_orcamento') || 40,
  }
}

/** Primeiro o padrão que a empresa deixou para a tipologia, depois o que foi mudado neste orçamento. */
async function aplicarOverridesAoPacote(orcamentoId: string, pacoteId: string) {
  const [ov, mt, pd, orc, produtos] = await Promise.all([
    supabase.from('orcamento_item_componentes_overrides').select('*').eq('orcamento_id', orcamentoId).order('created_at'),
    supabase.from('pacote_tecnico_materiais').select('*').eq('pacote_id', pacoteId).order('ordem'),
    supabase.from('orcamento_componentes_padrao').select('*').eq('ativo', true).order('created_at'),
    supabase.from('orcamentos').select('itens,wvetro_fluxo').eq('id', orcamentoId).maybeSingle(),
    carregarProdutosAtivosPaginados(),
  ])
  if (ov.error || mt.error || pd.error || orc.error) throw new Error('Não foi possível ler os ajustes de material deste orçamento. Tente de novo.')
  const porId = new Map<string, any>(), porCodigo = new Map<string, any>()
  for (const p of produtos as any[]) { porId.set(String(p.id), p); if (p.codigo) porCodigo.set(codigoKey(p.codigo), p) }
  // Orçamento que veio do W.Vetro já traz a composição de lá: o padrão da empresa não entra por cima.
  const itens: any[] = orc.data?.wvetro_fluxo?.origem === 'wvetro_api' ? [] : Array.isArray(orc.data?.itens) ? orc.data!.itens : []
  const ajustes = [...padroesDosItens(itens, (pd.data || []) as PadraoTipologia[], itemRef), ...ajustesValendo((ov.data || []) as Ajuste[])]
  if (ajustes.length) {
    const r = aplicarAjustes((mt.data || []) as any[], ajustes, (id, codigo) => (id && porId.get(String(id))) || porCodigo.get(codigoKey(codigo)), tamanhoBarra)
    for (const a of r.alterar) { const { error } = await supabase.from('pacote_tecnico_materiais').update(a.patch).eq('id', a.id); if (error) throw new Error('Não foi possível aplicar um ajuste de material.') }
    if (r.incluir.length) {
      const { error } = await supabase.from('pacote_tecnico_materiais').insert(r.incluir.map((m, n) => ({ ...m, pacote_id: pacoteId, quantidade_tecnica: 0, origem_calculo: 'manual', incluido_manual: true, ordem: 20000 + n })))
      if (error) throw new Error('Não foi possível incluir um material.')
    }
  }
  await recalcularAproveitamentoPacote(pacoteId, [])
}

async function custoMaterial(material: MaterialPacote, produto: any, catalogo: any, cfg: { precoKg: number; pinturaKg: number; naturalKg?: number }, adicionalCor: number | null = null) {
  if ((material.categoria === 'perfil' || material.categoria === 'contramarco') && num(material.comprimento_corte_mm) > 0) {
    const pesoM = num(produto?.peso_kg_m)
    if (pesoM > 0 && pesoM < 50 && cfg.precoKg > 0) {
      const kg = pesoM * (num(material.comprimento_corte_mm) / 1000)
      // Contramarco é sempre alumínio natural, em qualquer cor de esquadria (confere com os custos do W.Vetro).
      const adicional = adicionalCor === null ? cfg.pinturaKg : material.categoria === 'contramarco' ? (cfg.naturalKg ?? cfg.precoKg) - cfg.precoKg : adicionalCor
      return { custo: kg * (cfg.precoKg + adicional), origem: 'calculado' as const, pendente: false, motivo: null }
    }
  }

  if (num(produto?.custo) > 0) {
    const unidadeCusto = produto?.unidade_origem || produto?.unidade
    if (!unidadeCompativel(material.unidade, unidadeCusto)) {
      return {
        custo: 0,
        origem: 'pendente' as const,
        pendente: true,
        motivo: `Unidade técnica ${unidadeKey(material.unidade) || 'não informada'} incompatível com a unidade do custo do produto ${unidadeKey(unidadeCusto) || 'não informada'}.`,
      }
    }
    return { custo: num(produto.custo), origem: 'produto' as const, pendente: false, motivo: null }
  }

  if (num(catalogo?.custo_unitario) > 0) {
    if (!unidadeCompativel(material.unidade, catalogo?.unidade)) {
      return {
        custo: 0,
        origem: 'pendente' as const,
        pendente: true,
        motivo: `Unidade técnica ${unidadeKey(material.unidade) || 'não informada'} incompatível com a unidade do catálogo de custo ${unidadeKey(catalogo?.unidade) || 'não informada'}.`,
      }
    }
    return { custo: num(catalogo.custo_unitario), origem: 'catalogo' as const, pendente: false, motivo: null }
  }

  return { custo: 0, origem: 'pendente' as const, pendente: true, motivo: 'Custo oficial ainda não cadastrado.' }
}

function custosDiretosWvetro(itens: any[]) {
  const mapa = new Map<string, Array<{ custoUnitario: number; custoTotal: number; dados: Record<string, unknown> }>>()
  const adicionar = (ref: string, categoria: 'perfil' | 'acessorio' | 'vidro', raw: any) => {
    const codigo = codigoKey(raw?.Codigo || raw?.SeuCodigo || (categoria === 'vidro' ? 'VIDRO' : ''))
    if (!codigo) return
    const qtd = categoria === 'vidro'
      ? Math.max(0, num(raw?.M2 ?? raw?.M2Arred ?? raw?.Qtde))
      : Math.max(0, num(raw?.Qtde ?? raw?.Quantidade))
    const custoRaw = Math.max(0, num(raw?.CustoVlr))
    if (custoRaw <= 0) return
    const custoTotal = categoria === 'acessorio' ? custoRaw * qtd : custoRaw
    const custoUnitario = qtd > 0 ? custoTotal / qtd : custoRaw
    const chave = `${ref}|${categoria}|${codigo}`
    const lista = mapa.get(chave) || []
    lista.push({
      custoUnitario,
      custoTotal,
      dados: {
        fonte: 'orcamento_wvetro',
        categoria,
        codigo,
        quantidade_wvetro: qtd,
        custo_vlr_wvetro: custoRaw,
        custo_total_wvetro: custoTotal,
      },
    })
    mapa.set(chave, lista)
  }

  itens.forEach((item: any, idx: number) => {
    const ref = itemRef(item, idx)
    const comp = item?.wvetro_composicao || {}
    for (const raw of Array.isArray(comp.perfis) ? comp.perfis : []) adicionar(ref, 'perfil', raw)
    for (const raw of Array.isArray(comp.acessorios) ? comp.acessorios : []) adicionar(ref, 'acessorio', raw)
    for (const raw of Array.isArray(comp.vidros) ? comp.vidros : []) adicionar(ref, 'vidro', raw)
  })
  return mapa
}

function retirarCustoDiretoWvetro(
  mapa: ReturnType<typeof custosDiretosWvetro>,
  itemRefValue: string | null | undefined,
  categoria: string,
  codigo: string | null | undefined,
) {
  if (!itemRefValue) return null
  const cat = categoriaMaterial(categoria)
  if (!['perfil', 'acessorio', 'vidro'].includes(cat)) return null
  const chave = `${String(itemRefValue)}|${cat}|${codigoKey(codigo || (cat === 'vidro' ? 'VIDRO' : ''))}`
  const lista = mapa.get(chave)
  if (!lista?.length) return null
  return lista.shift() || null
}

async function gerarComponentesDoPacote(orcamentoId: string, pacoteId: string, referenciasWvetro: Record<string, ReferenciaWvetroPrecificacao> = {}) {
  const [{ data: materiais }, produtos, { data: catalogo }, { data: orc }, cores] = await Promise.all([
    supabase.from('pacote_tecnico_materiais').select('*').eq('pacote_id', pacoteId).order('ordem'),
    carregarProdutosAtivosPaginados(),
    supabase.from('catalogo_custos_tecnicos').select('*').eq('ativo', true),
    supabase.from('orcamentos').select('margem_padrao_pct,itens,precos_kg,aproveitamento').eq('id', orcamentoId).single(),
    listarCores(),
  ])
  const cfg = await carregarConfigs()
  const pMap = new Map<string, any>(comPesos((produtos || []) as any[], orc?.aproveitamento).map((p: any) => [String(p.id), p]))
  const cProduto = new Map<string, any>(((catalogo || []) as any[]).filter((c: any) => c.produto_id).map((c: any) => [String(c.produto_id), c]))
  const cCodigo = new Map<string, any>(((catalogo || []) as any[]).filter((c: any) => c.codigo).map((c: any) => [codigoKey(c.codigo), c]))
  const margem = num(orc?.margem_padrao_pct, cfg.margemPadrao)
  const vidrosTabela = ((catalogo || []) as any[]).filter(c => c.categoria === 'vidro' && c.chave) as VidroNaTabela[]

  // O preço digitado neste orçamento não se perde ao recalcular.
  const { data: anteriores } = await supabase.from('orcamento_precificacao_componentes').select('*').eq('orcamento_id', orcamentoId).eq('incluido_manual', false).eq('excluido', false).eq('origem_custo', 'manual')
  const digitados = new Map<string, any>(((anteriores || []) as any[]).filter(a => mantemPrecoDigitado(a, precoDaTabela(a, a.produto_id ? pMap.get(String(a.produto_id)) : null, vidrosTabela))).map(a => [chaveDaLinha(a), a]))

  await supabase.from('orcamento_precificacao_componentes').delete().eq('orcamento_id', orcamentoId).eq('incluido_manual', false)
  const linhas: any[] = []
  const precosKg = (orc?.precos_kg || null) as PrecosKg | null
  const itensOrcamento: any[] = Array.isArray(orc?.itens) ? orc.itens : []
  const tipologiaPorItemRef = new Map<string, string>()
  const adicionalPorItemRef = new Map<string, number | null>()
  const custosWvetro = custosDiretosWvetro(itensOrcamento)
  itensOrcamento.forEach((item: any, idx: number) => {
    const tipologiaId = String(item?.tipologia_id || '')
    if (tipologiaId) tipologiaPorItemRef.set(itemRef(item, idx), tipologiaId)
    const ajuste = quiloAjustado(precosKg, corDoPerfil(item))
    adicionalPorItemRef.set(itemRef(item, idx), ajuste === null ? adicionalDaCor(cores, item) : ajuste - cfg.precoKg)
  })

  for (const m of (materiais || []) as MaterialPacote[]) {
    // Item tirado gasta a vez do custo dele no W.Vetro, para o próximo de mesmo código não herdar. Incluído ou vidro trocado não usa custo antigo.
    const extra = (m as any).wvetro_dados, custoDiretoWvetro = extra?.ajuste ? null : retirarCustoDiretoWvetro(custosWvetro, m.item_ref, m.categoria, m.codigo)
    if ((m as any).excluido) continue
    const custoDaEpoca = extra?.vidro_trocado ? null : custoDiretoWvetro
    const produto = m.produto_id ? pMap.get(m.produto_id) : null
    const vidroTabela = m.categoria === 'vidro' ? ((catalogo || []) as any[]).find(c => c.categoria === 'vidro' && c.chave && chaveVidro(c.chave) === chaveVidro(m.cor_ref || m.descricao)) : null
    const cat = m.categoria === 'vidro' ? vidroTabela : m.produto_id ? cProduto.get(m.produto_id) : cCodigo.get(codigoKey(m.codigo))
    let custo: {
      custo: number
      origem: 'produto' | 'catalogo' | 'calculado' | 'pendente'
      pendente: boolean
      motivo: string | null
    } = await custoMaterial(m, produto, cat, cfg, m.item_ref ? adicionalPorItemRef.get(String(m.item_ref)) ?? null : null)
    const tipologiaId = m.item_ref ? tipologiaPorItemRef.get(String(m.item_ref)) : null
    const referencia = referenciaComponenteWvetro(referenciasWvetro, tipologiaId, m.categoria, m.codigo, m.descricao)
    let referenciaCustoUnitario: number | null = null
    let referenciaDados: Record<string, unknown> = {}

    // Orçamento importado do W.Vetro preserva o custo daquele orçamento como snapshot comercial.
    // Ele serve para reproduzir custo/margem do orçamento original, sem virar custo oficial de produção.
    if (custoDaEpoca) {
      referenciaCustoUnitario = custoDaEpoca.custoUnitario
      referenciaDados = custoDaEpoca.dados
      custo = {
        custo: custoDaEpoca.custoUnitario,
        origem: 'calculado' as const,
        pendente: false,
        motivo: 'Custo preservado do orçamento W.Vetro. Referência comercial; não substitui custo oficial Atlas para compra/produção.',
      }
    }

    // No orçamento comercial o vidro pode usar a referência histórica W.Vetro
    // em R$/m². Isso NÃO transforma o valor em custo oficial de compra/produção.
    if (!custoDaEpoca && m.categoria === 'vidro' && unidadeKey(m.unidade) === 'M2') {
      // Receita guarda o vidro em cor_ref; composição copiada do W.Vetro guarda na descrição.
      const vidro = custoM2VidroWvetro(referenciasWvetro, tipologiaId, m.cor_ref) || custoM2VidroWvetro(referenciasWvetro, tipologiaId, m.descricao)
      // Preço da tabela da empresa vale primeiro; o do W.Vetro fica como sugestão.
      const semTabela = custo.pendente
      if (vidro && semTabela) referenciaCustoUnitario = vidro.valor
      if (vidro) {
        if (semTabela) custo = {
          custo: vidro.valor,
          origem: 'calculado' as const,
          pendente: false,
          motivo: `Custo comercial provisório do vidro ${vidro.c.nome} pela referência W.Vetro em R$/m²${vidro.outraTipologia ? ' (de outra tipologia)' : ''}. Não libera compra/corte para produção.`,
        }
        referenciaDados = {
          vidro: vidro.c.nome,
          custo_historico_total: vidro.custo,
          medida_historica_m2: vidro.m2,
          custo_referencia_m2: vidro.valor,
          quantidade_min: vidro.c.quantidadeMin ?? null,
          quantidade_max: vidro.c.quantidadeMax ?? null,
          ultimo_custo_em: vidro.c.ultimoCustoEm ?? null,
        }
      } else if (semTabela) {
        custo.motivo = m.cor_ref ? `Vidro ${m.cor_ref} ainda sem preço por m².` : 'Escolha o vidro para calcular o preço por m².'
      }
    }

    if (m.categoria === 'vidro' && m.cor_ref) referenciaDados = { ...referenciaDados, vidro: m.cor_ref }

    // Acessório sem custo no Atlas: entra o último custo unitário do W.Vetro como sugestão,
    // marcado "Ref. W.Vetro" até alguém validar ou corrigir.
    if (!custoDaEpoca && m.categoria === 'acessorio' && custo.pendente && num(produto?.custo) <= 0) {
      const sugerido = num(produto?.custo_wvetro_ultimo) || num(referencia?.custoUltimo)
      const unidadeSugestao = produto?.unidade_origem || referencia?.unidadeOrigem || produto?.unidade
      if (sugerido > 0 && unidadeCompativel(m.unidade, unidadeSugestao)) {
        referenciaCustoUnitario = sugerido
        custo = {
          custo: sugerido,
          origem: 'calculado' as const,
          pendente: false,
          motivo: 'Valor sugerido pelo último custo do W.Vetro. Validar ou corrigir.',
        }
        referenciaDados = {
          custo_unitario_wvetro: sugerido,
          ultimo_custo_em: produto?.custo_wvetro_atualizado_em || referencia?.ultimoCustoEm || null,
        }
      }
    }

    // O perfil é cobrado por quilo: peso e corte bastam. Falta de tamanho de barra
    // continua pendente no pacote técnico (compra e sobra), mas não zera o custo.
    const soFaltaBarra = m.status_calculo === 'pendente_formula' && !!m.produto_id && num(m.comprimento_corte_mm) > 0 &&
      ['perfil', 'contramarco'].includes(m.categoria) && !num(m.comprimento_barra_mm) && custo.origem === 'calculado' && custo.custo > 0
    const formulaPendente = m.status_calculo === 'pendente_formula' && !soFaltaBarra

    const quantidade = Math.max(0, num(m.quantidade_ajustada))
    const custoTotal = custo.custo * quantidade
    linhas.push({
      orcamento_id: orcamentoId,
      pacote_id: pacoteId,
      material_id: m.id,
      item_ref: m.item_ref || null,
      categoria: categoriaMaterial(m.categoria),
      produto_id: m.produto_id || null,
      catalogo_custo_id: cat?.id || null,
      codigo: m.codigo || null,
      descricao: m.descricao,
      unidade: m.unidade || 'UN',
      quantidade,
      custo_unitario: custo.custo,
      custo_total: custoTotal,
      margem_pct: margem,
      preco_venda: margemVenda(custoTotal, margem),
      origem_custo: formulaPendente ? 'pendente' : custo.origem,
      origem_custo_oficial: referenciaCustoUnitario != null ? 'pendente' : (formulaPendente || custo.pendente ? 'pendente' : 'atlas'),
      referencia_custo_origem: referenciaCustoUnitario != null ? 'wvetro' : null,
      referencia_custo_valor: referenciaCustoUnitario,
      referencia_custo_dados: referenciaDados,
      custo_pendente: formulaPendente || custo.pendente,
      incluido_manual: false,
      excluido: false,
      observacoes: [m.justificativa_ajuste, custo.motivo].filter(Boolean).join(' ') || null,
    })
  }
  for (const l of linhas) {
    const d = digitados.get(chaveDaLinha(l))
    if (!d) continue
    const total = num(d.custo_unitario) * num(l.quantidade)
    Object.assign(l, { custo_unitario: num(d.custo_unitario), custo_total: total, preco_venda: margemVenda(total, margem), origem_custo: 'manual', origem_custo_oficial: d.origem_custo_oficial, custo_pendente: false, referencia_custo_dados: d.referencia_custo_dados || {} })
  }
  if (linhas.length) {
    const { error } = await supabase.from('orcamento_precificacao_componentes').insert(linhas)
    if (error) throw new Error(`Falha ao gravar custos da composição: ${error.message}`)
  }
}

function normalizarCorSobra(valor: unknown) {
  return String(valor || '').trim().toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function corItemOrcamento(item: any, orcamento: any) {
  const raw = item?.wvetro_item || {}
  return item?.cor || item?.acabamento || item?.cor_nome || raw?.Cor || raw?.Acabamento || corDoPerfil(item) || orcamento?.acabamento || ''
}

async function garantirPoliticas(orcamento: any) {
  const itens: any[] = Array.isArray(orcamento.itens) ? orcamento.itens : []
  const { data: existentes } = await supabase.from('orcamento_item_precificacao').select('*').eq('orcamento_id', orcamento.id)
  const existentesLista = ((existentes || []) as any[])
  const refs = new Set<string>(existentesLista.map((x: any) => String(x.item_ref)))
  const regra = await lerRegraSobraOrcamento()
  const semCobranca = new Set(regra.coresSemCobranca.map(normalizarCorSobra))
  const novos = itens
    .map((item: any, idx: number) => ({ item, ref: itemRef(item, idx) }))
    .filter(({ ref }) => !refs.has(ref))
    .map(({ item, ref }) => {
      const cor = normalizarCorSobra(corItemOrcamento(item, orcamento))
      // Com a regra nova, branco e preto só cobram a sucata; por isso a cobrança já nasce ligada.
      const cobrar = !importadoWvetro(orcamento) ? true : cor ? (!semCobranca.has(cor) && regra.cobrarDemaisCores) : Boolean(orcamento.cobrar_sobra_padrao)
      return {
        orcamento_id: orcamento.id,
        item_ref: ref,
        margem_herda_geral: true,
        margem_pct: null,
        sobra_herda_geral: false,
        cobrar_sobra: cobrar,
      }
    })
  if (novos.length) await supabase.from('orcamento_item_precificacao').insert(novos)

  // Políticas antigas ainda neutras recebem a regra automática por cor uma única vez.
  for (const p of existentesLista) {
    if (p.sobra_herda_geral !== true || p.cobrar_sobra != null) continue
    const idx = itens.findIndex((item: any, index: number) => itemRef(item, index) === String(p.item_ref))
    if (idx < 0) continue
    const cor = normalizarCorSobra(corItemOrcamento(itens[idx], orcamento))
    if (!cor) continue
    const cobrar = !semCobranca.has(cor) && regra.cobrarDemaisCores
    await supabase.from('orcamento_item_precificacao').update({
      sobra_herda_geral: false,
      cobrar_sobra: cobrar,
    }).eq('id', p.id)
  }
}

const CHAVE_REGRAS_SOBRA = 'regras_sobra_barras'
const importadoWvetro = (o: any) => o?.wvetro_fluxo?.origem === 'wvetro_api'
/** Regra da empresa, depois a de cada perfil, depois o que foi mudado neste orçamento. O que veio do W.Vetro segue a conta de lá. */
export async function regrasDoOrcamento(orcamento: any): Promise<RegrasSobra | null> {
  if (importadoWvetro(orcamento)) return null
  const [cfg, perfis] = await Promise.all([
    supabase.from('configuracoes_gerais').select('valor').eq('chave', CHAVE_REGRAS_SOBRA).maybeSingle(),
    supabase.from('produtos').select('id,sobra_minima_mm').not('sobra_minima_mm', 'is', null).limit(1000),
  ])
  return montarRegras(cfg.data?.valor, { minimos: Object.fromEntries((perfis.data || []).map((p: any) => [String(p.id), p.sobra_minima_mm])) }, orcamento?.aproveitamento)
}
export async function salvarRegrasSobra(orcamentoId: string, patch: Partial<RegrasSobra>, comoPadrao: boolean) {
  const { data: o } = await supabase.from('orcamentos').select('aproveitamento,status,proposta').eq('id', orcamentoId).maybeSingle()
  if (!o || orcamentoTravado(o)) return { ok: false as const, error: motivoDaTrava(o) }
  if (comoPadrao) {
    const { data } = await supabase.from('configuracoes_gerais').select('valor').eq('chave', CHAVE_REGRAS_SOBRA).maybeSingle(), { minimos: _m, ...regra } = montarRegras(data?.valor, patch)
    const { error } = await supabase.from('configuracoes_gerais').upsert({ chave: CHAVE_REGRAS_SOBRA, valor: JSON.stringify(regra), updated_at: new Date().toISOString() })
    if (error) return { ok: false as const, error: 'Só o master muda o padrão da empresa. Dá para mudar só neste orçamento.' }
  }
  const atual = (o.aproveitamento || {}) as Partial<RegrasSobra>
  const { error } = await supabase.from('orcamentos').update({ aproveitamento: { ...atual, ...patch, minimos: { ...(atual.minimos || {}), ...(patch.minimos || {}) } } }).eq('id', orcamentoId)
  return error ? { ok: false as const, error: 'Não foi possível salvar.' } : gerarBasePrecificacao(orcamentoId)
}
/** Peso do perfil em kg por metro. Geral muda o cadastro; senão vale só neste orçamento. Nulo volta ao cadastro. */
export async function ajustarPesoDoPerfil(orcamentoId: string, produtoId: string, pesoKgM: number | null, geral: boolean) {
  if (pesoKgM !== null && !(pesoKgM >= 0.01 && pesoKgM < 50)) return { ok: false as const, error: 'Confira o peso, em gramas por metro.' }
  const { data: o } = await supabase.from('orcamentos').select('aproveitamento,status,proposta').eq('id', orcamentoId).maybeSingle()
  if (!o || orcamentoTravado(o)) return { ok: false as const, error: motivoDaTrava(o) }
  if (!await podeValidarPreco()) return { ok: false as const, error: 'Só quem valida os preços pode mudar o peso do perfil.' }
  const pesos = { ...(((o.aproveitamento as any) || {}).pesos || {}) }; delete pesos[produtoId]
  if (pesoKgM !== null && geral) {
    const { data, error } = await supabase.from('produtos').update({ peso_kg_m: pesoKgM }).eq('id', produtoId).select('id')
    if (error || !data?.length) return { ok: false as const, error: 'Não foi possível mudar o cadastro do perfil.' }
  } else if (pesoKgM !== null) pesos[produtoId] = pesoKgM
  const { error } = await supabase.from('orcamentos').update({ aproveitamento: { ...((o.aproveitamento as any) || {}), pesos } }).eq('id', orcamentoId)
  return error ? { ok: false as const, error: 'Não foi possível salvar.' } : gerarBasePrecificacao(orcamentoId)
}
export async function validarSobraDoPerfil(orcamentoId: string, produtoId: string, minimo: number) {
  const { data, error } = await supabase.rpc('salvar_sobra_minima_perfil_v1', { p_produto_id: produtoId, p_minimo_mm: minimo })
  if (error || !data) return { ok: false as const, error: 'Só quem valida os preços pode validar o menor pedaço.' }
  return salvarRegrasSobra(orcamentoId, { minimos: { [produtoId]: minimo } }, false)
}

export async function gerarBasePrecificacao(orcamentoId: string, opcoes: { perdaCorteMm?: number; minimoSobraReaproveitavelMm?: number } = {}) {
  const usuario = await usuarioAtual()
  const { data: orcamento } = await supabase.from('orcamentos').select('*').eq('id', orcamentoId).maybeSingle()
  if (!orcamento) return { ok: false as const, error: 'Orçamento não encontrado.' }
  const referenciasWvetro = await carregarReferenciasWvetroPrecificacao()
  const gerado = await gerarPacoteTecnico(orcamentoId, 'orcamento_simulacao', usuario, { ...opcoes, referenciasWvetro, regrasSobra: await regrasDoOrcamento(orcamento) })
  if (!gerado.ok) return gerado
  await supabase.from('pacotes_tecnicos').update({ status: 'substituido' }).eq('orcamento_id', orcamentoId).eq('origem', 'orcamento_simulacao').neq('id', gerado.pacote.id)
  await garantirPoliticas(orcamento)
  // Versão fechada guarda os preços da proposta: o cálculo novo só mostra as barras.
  if (orcamentoTravado(orcamento)) {
    const { count } = await supabase.from('orcamento_precificacao_componentes').select('id', { count: 'exact', head: true }).eq('orcamento_id', orcamentoId).eq('excluido', false)
    if (count) return { ok: true as const, pacoteId: gerado.pacote.id }
  }
  try {
    await aplicarOverridesAoPacote(orcamentoId, gerado.pacote.id)
    await gerarComponentesDoPacote(orcamentoId, gerado.pacote.id, referenciasWvetro)
    await recalcularResumoPrecificacao(orcamentoId, gerado.pacote.id)
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : 'Falha ao gerar composição de custos.' }
  }
  return { ok: true as const, pacoteId: gerado.pacote.id }
}

export async function carregarPrecificacaoOrcamento(orcamentoId: string): Promise<PrecificacaoOrcamento | null> {
  const { data: orcamento } = await supabase.from('orcamentos').select('*,clientes(id,nome),obras(id,nome)').eq('id', orcamentoId).maybeSingle()
  if (!orcamento) return null
  await garantirPoliticas(orcamento)
  const { data: pacote } = await supabase.from('pacotes_tecnicos').select('*').eq('orcamento_id', orcamentoId).eq('origem', 'orcamento_simulacao').neq('status', 'substituido').order('versao', { ascending: false }).limit(1).maybeSingle()
  const completo = pacote ? await carregarPacoteCompleto(pacote.id) : { materiais: [], barras: [], cortes: [] }
  const [{ data: componentes }, { data: politicas }, produtos, { data: vidrosDb }] = await Promise.all([
    supabase.from('orcamento_precificacao_componentes').select('*').eq('orcamento_id', orcamentoId).eq('excluido', false).order('categoria').order('descricao'),
    supabase.from('orcamento_item_precificacao').select('*').eq('orcamento_id', orcamentoId).order('created_at'),
    carregarProdutosAtivosPaginados(),
    supabase.from('catalogo_custos_tecnicos').select('chave,custo_unitario,updated_at,atualizado_por_nome').eq('categoria', 'vidro').eq('ativo', true).not('chave', 'is', null),
  ])
  const itens: any[] = Array.isArray(orcamento.itens) ? orcamento.itens : []
  const tipologiaIds = Array.from(new Set<string>(itens.map((i: any) => String(i?.tipologia_id || '')).filter((id: string) => Boolean(id))))
  const { data: fs } = tipologiaIds.length
    ? await supabase
        .from('engenharia_tipologia_formulas_corte')
        .select('id,tipologia_id,configuracao_label,versao,status,ativo')
        .in('tipologia_id', tipologiaIds)
        .order('versao', { ascending: false })
    : { data: [] as any[] }
  const formulas: Record<string, any> = {}
  for (const f of (fs || []) as any[]) {
    if (f.status !== 'validada') continue
    const atual = formulas[f.tipologia_id]
    if (!atual || (f.ativo && !atual.ativo) || (Boolean(f.ativo) === Boolean(atual.ativo) && Number(f.versao || 0) > Number(atual.versao || 0))) {
      formulas[f.tipologia_id] = f
    }
  }
  const vidros = (vidrosDb || []) as VidroNaTabela[]
  const produtoPorId = new Map<string, any>(((produtos || []) as any[]).map((p: any) => [String(p.id), p]))
  const pendencias = ((componentes || []) as any[])
    // Preço que ninguém validou só segura orçamento em montagem; o que já foi enviado ou vendido não trava.
    .map((c: any) => ({ c, situacao: situacaoPreco(c, precoDaTabela(c, c.produto_id ? produtoPorId.get(String(c.produto_id)) : null, vidros)) }))
    .filter(({ situacao }) => situacao === 'sem_preco' || (situacao === 'a_validar' && orcamento.status === 'rascunho'))
    .map(({ c, situacao }) => `${c.categoria === 'vidro' && nomeDoVidro(c) ? `${rotuloVidro(nomeDoVidro(c))} · ` : c.codigo && !String(c.descricao).startsWith(c.codigo) ? `${c.codigo} · ` : ''}${c.descricao}: ${situacao === 'a_validar' ? 'preço ainda não validado.' : 'custo ou regra técnica pendente.'}`)
  return {
    orcamento,
    pacote: (pacote || null) as PacoteTecnico | null,
    materiais: (completo.materiais || []) as MaterialPacote[],
    barras: completo.barras || [],
    cortes: completo.cortes || [],
    componentes: (componentes || []) as ComponentePrecificacao[],
    politicas: (politicas || []) as PoliticaItem[],
    formulas,
    produtos: comPesos((produtos || []) as any[], orcamento.aproveitamento) as ProdutoPrecificacao[],
    vidros,
    pendencias,
  }
}

export async function salvarPoliticaGeral(orcamentoId: string, margem: number, cobrarSobra: boolean, soSobra = false) {
  const trava = await erroSeTravado(orcamentoId); if (trava) return { ok: false as const, error: trava }
  const { error } = await supabase.from('orcamentos').update({
    ...(soSobra ? {} : { margem_padrao_pct: Math.max(0, num(margem)), margem_padrao_origem: 'manual', margem_regra_cidade_id: null }),
    cobrar_sobra_padrao: cobrarSobra,
  }).eq('id', orcamentoId)
  if (error) return { ok: false as const, error: error.message }
  const { data: pacote } = await supabase.from('pacotes_tecnicos').select('id').eq('orcamento_id', orcamentoId).eq('origem', 'orcamento_simulacao').neq('status','substituido').order('versao',{ascending:false}).limit(1).maybeSingle()
  if (pacote) await recalcularResumoPrecificacao(orcamentoId, pacote.id)
  return { ok: true as const }
}

export async function salvarPoliticaItem(orcamentoId: string, itemRefValue: string, patch: Partial<Pick<PoliticaItem,'margem_herda_geral'|'margem_pct'|'sobra_herda_geral'|'cobrar_sobra'>>) {
  const trava = await erroSeTravado(orcamentoId); if (trava) return { ok: false as const, error: trava }
  const { error } = await supabase.from('orcamento_item_precificacao').update(patch).eq('orcamento_id', orcamentoId).eq('item_ref', itemRefValue)
  if (error) return { ok: false as const, error: error.message }
  const { data: pacote } = await supabase.from('pacotes_tecnicos').select('id').eq('orcamento_id', orcamentoId).eq('origem','orcamento_simulacao').neq('status','substituido').order('versao',{ascending:false}).limit(1).maybeSingle()
  if (pacote) await recalcularResumoPrecificacao(orcamentoId, pacote.id)
  return { ok: true as const }
}

export async function salvarCustoComponente(componente: ComponentePrecificacao, custoUnitario: number, salvarCatalogo: boolean, motivo = '') {
  const trava = await erroSeTravado(componente.orcamento_id); if (trava) return { ok: false as const, error: trava }
  const custo = Math.max(0, num(custoUnitario))
  if (custo <= 0) return { ok: false as const, error: 'Informe um custo maior que R$ 0,00. Custo zero continua pendente até existir uma exceção controlada com justificativa.' }
  const total = custo * num(componente.quantidade)
  const { error } = await supabase.from('orcamento_precificacao_componentes').update({
    custo_unitario: custo,
    custo_total: total,
    origem_custo: 'manual',
    origem_custo_oficial: 'manual',
    custo_pendente: false,
    ...(motivo.trim() ? { referencia_custo_dados: { ...(((componente as any).referencia_custo_dados) || {}), motivo_manual: motivo.trim(), valor_sistema: componente.origem_custo === 'manual' ? ((componente as any).referencia_custo_dados?.valor_sistema ?? null) : componente.custo_unitario, motivo_em: new Date().toISOString() } } : {}),
  }).eq('id', componente.id)
  if (error) return { ok: false as const, error: error.message }

  if (salvarCatalogo) {
    const usuario = await usuarioAtual()
    let q = supabase.from('catalogo_custos_tecnicos').select('id').eq('ativo', true).limit(1)
    if (componente.produto_id) q = q.eq('produto_id', componente.produto_id)
    else if (componente.codigo) q = q.eq('categoria', componente.categoria).eq('codigo', componente.codigo)
    else q = q.eq('categoria', componente.categoria).eq('chave', componente.descricao.toLowerCase())
    const { data: existente } = await q.maybeSingle()
    const payload = {
      categoria: componente.categoria,
      produto_id: componente.produto_id || null,
      chave: componente.produto_id ? null : componente.descricao.toLowerCase(),
      codigo: componente.codigo || null,
      descricao: componente.descricao,
      unidade: componente.unidade,
      custo_unitario: custo,
      ativo: true,
      atualizado_por_id: usuario?.id || null,
      atualizado_por_nome: usuario?.nome || null,
    }
    if (existente) await supabase.from('catalogo_custos_tecnicos').update(payload).eq('id', existente.id)
    else await supabase.from('catalogo_custos_tecnicos').insert(payload)
  }
  const { data: pacote } = await supabase.from('pacotes_tecnicos').select('id').eq('orcamento_id', componente.orcamento_id).eq('origem','orcamento_simulacao').neq('status','substituido').order('versao',{ascending:false}).limit(1).maybeSingle()
  if (pacote) await recalcularResumoPrecificacao(componente.orcamento_id, pacote.id)
  return { ok: true as const }
}

export async function recalcularDoOrcamento(orcamentoId: string) {
  const { data: pacote } = await supabase.from('pacotes_tecnicos').select('id').eq('orcamento_id', orcamentoId).eq('origem','orcamento_simulacao').neq('status','substituido').order('versao',{ascending:false}).limit(1).maybeSingle()
  if (pacote) await recalcularResumoPrecificacao(orcamentoId, pacote.id)
}

export async function podeValidarPreco(): Promise<boolean> {
  const { data, error } = await supabase.rpc('pode_validar_preco_v1')
  return !error && data === true
}

type PrecoDigitado = { componente: ComponentePrecificacao; custo: number }
const precoInvalido = (precos: PrecoDigitado[]) => !precos.length || precos.some(p => !(num(p.custo) > 0))

/** Provisório: vale só neste orçamento, deixa seguir e fica marcado para validar depois. */
export async function salvarPrecosProvisorios(orcamentoId: string, precos: PrecoDigitado[]) {
  const trava = await erroSeTravado(orcamentoId); if (trava) return { ok: false as const, error: trava }
  if (precoInvalido(precos)) return { ok: false as const, error: 'Informe um valor maior que zero.' }
  const usuario = await usuarioAtual(), em = new Date().toISOString()
  for (const { componente: c, custo } of precos) {
    const { error } = await supabase.from('orcamento_precificacao_componentes').update({
      custo_unitario: custo, custo_total: custo * num(c.quantidade), origem_custo: 'manual', origem_custo_oficial: 'pendente', custo_pendente: false,
      referencia_custo_dados: { ...(c.referencia_custo_dados || {}), preco_provisorio: true, preco_provisorio_em: em, preco_provisorio_por: usuario?.nome || null },
    }).eq('id', c.id)
    if (error) return { ok: false as const, error: error.message }
  }
  await recalcularDoOrcamento(orcamentoId)
  return { ok: true as const }
}

/** Definitivo: grava na tabela de preço (o banco confere a autorização) e puxa o valor para este orçamento. */
export async function validarPrecos(orcamentoId: string, precos: PrecoDigitado[]) {
  if (precoInvalido(precos)) return { ok: false as const, error: 'Informe um valor maior que zero.' }
  const itens = precos.map(({ componente: c, custo }) => c.categoria === 'vidro'
    ? { vidro_chave: chaveVidro(nomeDoVidro(c)), vidro_nome: nomeDoVidro(c), custo: num(custo) }
    : { produto_id: c.produto_id, custo: num(custo) })
  if (itens.some(i => !('produto_id' in i ? i.produto_id : i.vidro_chave))) return { ok: false as const, error: 'Este item não está no cadastro. Cadastre para ter preço definitivo ou use o provisório.' }
  const { error } = await supabase.rpc('validar_precos_v1', { p_itens: itens })
  if (error) return { ok: false as const, error: error.message }
  // O mesmo acessório ou vidro em outra esquadria deste orçamento recebe o mesmo preço.
  const igual = (a: ComponentePrecificacao, b: ComponentePrecificacao) => a.categoria === b.categoria &&
    (a.categoria === 'vidro' ? chaveVidro(nomeDoVidro(a)) === chaveVidro(nomeDoVidro(b)) : !!a.produto_id && a.produto_id === b.produto_id)
  const { data } = await supabase.from('orcamento_precificacao_componentes').select('*').eq('orcamento_id', orcamentoId).eq('excluido', false).in('categoria', ['acessorio', 'vidro'])
  await aplicarPrecoDaTabela(((data || []) as ComponentePrecificacao[]).flatMap(linha => {
    const p = precos.find(x => igual(x.componente, linha))
    return p ? [{ linha, custo: num(p.custo) }] : []
  }))
  await recalcularDoOrcamento(orcamentoId)
  return { ok: true as const }
}

async function aplicarPrecoDaTabela(itens: Array<{ linha: ComponentePrecificacao; custo: number }>) {
  for (const { linha, custo } of itens) {
    const dados: Record<string, unknown> = { ...(linha.referencia_custo_dados || {}) }
    for (const k of ['preco_provisorio', 'preco_provisorio_em', 'preco_provisorio_por']) delete dados[k]
    await supabase.from('orcamento_precificacao_componentes').update({
      custo_unitario: custo, custo_total: custo * num(linha.quantidade), origem_custo: linha.categoria === 'vidro' ? 'catalogo' : 'produto', origem_custo_oficial: 'atlas', custo_pendente: false,
      referencia_custo_origem: null, referencia_custo_valor: null, referencia_custo_dados: dados,
    }).eq('id', linha.id)
  }
}

/** Orçamento em montagem recebe sozinho o preço novo da tabela. Nos outros, só informa quantos mudaram. */
export async function sincronizarPrecosDaTabela(dados: PrecificacaoOrcamento): Promise<{ atualizados: number; diferentes: number }> {
  const produtos = new Map(dados.produtos.map(p => [String(p.id), p]))
  const mudaram = linhasDesatualizadas(dados.componentes, l => precoDaTabela(l, l.produto_id ? produtos.get(String(l.produto_id)) : null, dados.vidros))
  const vendido = orcamentoTravado(dados.orcamento)
  // Provisório já validado sai da pendência mesmo com o orçamento enviado, para a venda poder ser confirmada.
  const aplicar = vendido ? [] : dados.orcamento?.status === 'rascunho' ? mudaram : mudaram.filter(m => ehProvisorio(m.linha))
  if (aplicar.length) { await aplicarPrecoDaTabela(aplicar); await recalcularDoOrcamento(dados.orcamento.id) }
  return { atualizados: aplicar.length, diferentes: vendido ? 0 : mudaram.length - aplicar.length }
}

/** Por que o preço na tela pode estar velho. Lista vazia: está tudo calculado. */
export async function motivosParaRecalcular(dados: PrecificacaoOrcamento): Promise<string[]> {
  const o = dados.orcamento, pacote = dados.pacote as any
  if (!pacote || orcamentoTravado(o) || importadoWvetro(o)) return []
  const out: string[] = [], [cfg, cores, regras] = await Promise.all([carregarConfigs(), listarCores(), regrasDoOrcamento(o)]), itens: any[] = Array.isArray(o.itens) ? o.itens : []
  if (materiaisDesatualizados(itens, pacote.snapshot_itens)) out.push('Medida, cor, tipologia ou quantidade de um item')
  if (!pacote.regras_sobra) out.push('Regra nova de perda, sobra e sucata')
  else if (regras) { const usados = new Set(dados.barras.map((b: any) => String(b.produto_id))), a = montarRegras(pacote.regras_sobra), igual = (['perda_normal', 'perda_especial', 'disco', 'minimo', 'sucata_kg'] as const).every(k => a[k] === regras[k]) && [...usados].every(id => (a.minimos[id] ?? a.minimo) === (regras.minimos[id] ?? regras.minimo)); if (!igual) out.push('Regra de perda, sobra ou sucata') }
  const produtos = new Map(dados.produtos.map(p => [String(p.id), p])), mats = new Map(dados.materiais.map(m => [String(m.id), m as any]))
  const trocados = linhasDesatualizadas(dados.componentes, l => precoDaTabela(l, l.produto_id ? produtos.get(String(l.produto_id)) : null, dados.vidros)).length
  if (trocados) out.push(`Preço de ${trocados} ${trocados === 1 ? 'material' : 'materiais'} na tabela`)
  // O quilo ou o peso mudou: refaz a conta de cada perfil da cor e compara com o que está gravado.
  const quilo = dados.componentes.some((c: any) => {
    const m = mats.get(String(c.material_id)), item = itens.find((x, i) => itemRef(x, i) === String(c.item_ref)), peso = num(produtos.get(String(c.produto_id))?.peso_kg_m)
    if (c.categoria !== 'perfil' || c.origem_custo !== 'calculado' || !m || m.categoria === 'contramarco' || !item || !(peso > 0 && peso < 50)) return false
    const kg = quiloAjustado(o.precos_kg, corDoPerfil(item)) ?? (adicionalDaCor(cores, item) === null ? null : cfg.precoKg + adicionalDaCor(cores, item)!)
    return kg !== null && num(m.comprimento_corte_mm) > 0 && Math.abs(peso * num(m.comprimento_corte_mm) / 1000 * kg - num(c.custo_unitario)) > 0.02
  })
  if (quilo) out.push('Preço do quilo ou peso de um perfil')
  return out
}

export async function adicionarCustoExtra(dados: { orcamentoId: string; itemRef?: string | null; categoria: CategoriaPrecificacao; descricao: string; unidade?: string; quantidade: number; custoUnitario: number }) {
  const trava = await erroSeTravado(dados.orcamentoId); if (trava) return { ok: false as const, error: trava }
  const { data: orc } = await supabase.from('orcamentos').select('margem_padrao_pct').eq('id', dados.orcamentoId).single()
  const margem = num(orc?.margem_padrao_pct, 40)
  const qtd = Math.max(0, num(dados.quantidade, 1))
  const custo = Math.max(0, num(dados.custoUnitario))
  const total = qtd * custo
  const { data, error } = await supabase.from('orcamento_precificacao_componentes').insert({
    orcamento_id: dados.orcamentoId,
    item_ref: dados.itemRef || null,
    categoria: dados.categoria,
    descricao: dados.descricao.trim(),
    unidade: dados.unidade || 'UN',
    quantidade: qtd,
    custo_unitario: custo,
    custo_total: total,
    margem_pct: margem,
    preco_venda: margemVenda(total, margem),
    origem_custo: 'manual',
    origem_custo_oficial: 'manual',
    custo_pendente: false,
    incluido_manual: true,
    excluido: false,
  }).select().single()
  if (error) return { ok: false as const, error: error.message }
  const { data: pacote } = await supabase.from('pacotes_tecnicos').select('id').eq('orcamento_id', dados.orcamentoId).eq('origem','orcamento_simulacao').neq('status','substituido').order('versao',{ascending:false}).limit(1).maybeSingle()
  if (pacote) await recalcularResumoPrecificacao(dados.orcamentoId, pacote.id)
  return { ok: true as const, componente: data as ComponentePrecificacao }
}

/** Serviços e despesas que a empresa já usou, com o último valor. */
export async function listarExtrasUsados() {
  const { data } = await supabase.from('orcamento_precificacao_componentes').select('categoria,descricao,custo_unitario,created_at').eq('incluido_manual', true)
    .in('categoria', ['mao_obra', 'instalacao', 'deslocamento', 'frete', 'pintura', 'terceiro', 'consumivel', 'outro']).order('created_at', { ascending: false }).limit(300)
  const vistos = new Map<string, { categoria: string; descricao: string; custo: number }>()
  for (const x of (data || []) as any[]) { const k = `${x.categoria}|${chaveCor(x.descricao)}`; if (!vistos.has(k)) vistos.set(k, { categoria: x.categoria, descricao: x.descricao, custo: num(x.custo_unitario) }) }
  return [...vistos.values()]
}

export async function excluirComponentePrecificacao(id: string, orcamentoId: string) {
  const trava = await erroSeTravado(orcamentoId); if (trava) return { ok: false as const, error: trava }
  const { error } = await supabase.from('orcamento_precificacao_componentes').update({ excluido: true }).eq('id', id)
  if (error) return { ok: false as const, error: error.message }
  const { data: pacote } = await supabase.from('pacotes_tecnicos').select('id').eq('orcamento_id', orcamentoId).eq('origem','orcamento_simulacao').neq('status','substituido').order('versao',{ascending:false}).limit(1).maybeSingle()
  if (pacote) await recalcularResumoPrecificacao(orcamentoId, pacote.id)
  return { ok: true as const }
}

export type EscopoAjuste = 'esquadrias' | 'padrao'
/** Um ajuste em uma ou mais esquadrias deste orçamento, ou o padrão da tipologia para este e os próximos. A receita técnica não muda. */
export async function ajustarMaterial(d: {
  orcamentoId: string; escopo: EscopoAjuste; itens: { ref: string; tipologiaId?: string | null; formulaId?: string | null; alvo?: string | null }[]
  tipo: TipoAjuste; acao: Ajuste['acao']; codigoOrigem?: string | null; alvoDescricao?: string | null; destino?: ProdutoPrecificacao | null; quantidade?: number | null; comprimentoMm?: number | null; dados?: DadosAjuste; motivo: string
}) {
  const usuario = await usuarioAtual(), motivo = d.motivo.trim().length >= 3 ? d.motivo.trim() : 'Ajuste no orçamento'
  if (!d.itens.length) return { ok: false as const, error: 'Escolha a esquadria.' }
  const { data: orc } = await supabase.from('orcamentos').select('status,proposta').eq('id', d.orcamentoId).maybeSingle()
  if (!orc || orcamentoTravado(orc)) return { ok: false as const, error: motivoDaTrava(orc) }
  if (d.escopo === 'padrao') {
    const tipologias = [...new Set(d.itens.map(i => i.tipologiaId).filter(Boolean))] as string[]
    if (d.tipo !== 'perfil' && d.tipo !== 'acessorio' || !tipologias.length) return { ok: false as const, error: 'Este item não pode virar padrão por aqui.' }
    const { error } = await supabase.from('orcamento_componentes_padrao').insert(tipologias.map(tipologia_id => ({ tipologia_id, componente_tipo: d.tipo, acao: d.acao, codigo_origem: d.acao === 'adicionar' ? null : d.codigoOrigem || null, codigo_destino: d.destino?.codigo || null, produto_destino_id: d.destino?.id || null, descricao_destino: d.destino?.nome || null, quantidade_override: d.quantidade ?? null, comprimento_override_mm: d.comprimentoMm ?? null, justificativa: motivo, criado_por_id: usuario?.id || null, criado_por_nome: usuario?.nome || null })))
    if (error) return { ok: false as const, error: error.code === '42501' ? 'Você pode mudar neste orçamento. Para virar padrão, peça a quem valida os preços.' : 'Não foi possível salvar o padrão.' }
  } else for (const [n, i] of d.itens.entries()) {
    const r = await registrarOverrideOrcamento({
      orcamentoId: d.orcamentoId, itemRef: i.ref, tipologiaId: i.tipologiaId || null, formulaId: i.formulaId || null, componenteTipo: d.tipo, acao: d.acao, codigoOrigem: d.codigoOrigem || null,
      codigoDestino: d.destino?.codigo || null, produtoDestinoId: d.destino?.id || null, descricaoDestino: d.destino?.nome || null, quantidadeOverride: d.quantidade ?? null, comprimentoOverrideMm: d.comprimentoMm ?? null, justificativa: motivo, criadoPorId: usuario?.id || null, criadoPorNome: usuario?.nome || null,
      dados: { ...(d.dados || {}), ...(i.alvo ? { alvo: i.alvo } : {}), ...(d.alvoDescricao && !i.alvo ? { alvo_descricao: d.alvoDescricao } : {}), chave: crypto.randomUUID(), seq: Date.now() + n },
    })
    if (!r.ok) return r
  }
  return gerarBasePrecificacao(d.orcamentoId)
}
/** O vidro da receita é o que está escolhido na esquadria: trocar aqui muda lá também, e a proposta sai certa. */
export async function trocarVidroDasEsquadrias(orcamentoId: string, refs: string[], vidro: string) {
  const { data: o, error } = await supabase.from('orcamentos').select('itens,updated_at,status,proposta').eq('id', orcamentoId).maybeSingle()
  if (error || !o) return { ok: false as const, error: 'Orçamento não encontrado.' }
  if (orcamentoTravado(o)) return { ok: false as const, error: motivoDaTrava(o) }
  const itens = (Array.isArray(o.itens) ? o.itens : []).map((i: any, n: number) => refs.includes(itemRef(i, n)) ? { ...i, variaveis: { ...(i?.variaveis || {}), vidro } } : i)
  let g = supabase.from('orcamentos').update({ itens }).eq('id', orcamentoId)
  g = o.updated_at ? g.eq('updated_at', o.updated_at) : g.is('updated_at', null)
  const r = await g.select('id').maybeSingle()
  if (r.error || !r.data) return { ok: false as const, error: 'O orçamento mudou em outra tela. Tente de novo.' }
  return gerarBasePrecificacao(orcamentoId)
}
/** Quilo de uma cor. Vale neste orçamento; com sempre, vira o valor da empresa para a cor. Valor nulo volta ao da tabela. */
export async function ajustarQuiloDaCor(orcamentoId: string, cor: { nome: string; id: string | null }, valor: number | null, sempre: boolean) {
  if (valor !== null && !(valor > 0 && valor <= 5000)) return { ok: false as const, error: 'Informe o valor do quilo.' }
  const usuario = await usuarioAtual(), { data: o } = await supabase.from('orcamentos').select('precos_kg,status,proposta').eq('id', orcamentoId).maybeSingle()
  if (!o || orcamentoTravado(o)) return { ok: false as const, error: motivoDaTrava(o) }
  const precos: PrecosKg = { ...((o.precos_kg as PrecosKg) || {}) }
  delete precos[chaveCor(cor.nome)]
  if (valor !== null && sempre) {
    const { precoKg } = await carregarConfigs()
    if (!cor.id || precoKg <= 0) return { ok: false as const, error: 'Cadastre antes o preço do quilo do alumínio natural.' }
    const { error } = await salvarAdicionalDaCor(cor.id, valor - precoKg, usuario?.nome)
    if (error) return { ok: false as const, error: 'Você pode ajustar neste orçamento. Para os próximos, peça a quem valida os preços.' }
  } else if (valor !== null) precos[chaveCor(cor.nome)] = { valor, por: usuario?.nome || null }
  const { data, error } = await supabase.from('orcamentos').update({ precos_kg: precos }).eq('id', orcamentoId).select('id')
  if (error || !data?.length) return { ok: false as const, error: 'Não foi possível salvar o valor do quilo.' }
  return gerarBasePrecificacao(orcamentoId)
}
export type MudancasMaterial = { ajustes: (Ajuste & { criado_por_nome?: string | null })[]; padroes: (PadraoTipologia & { criado_por_nome?: string | null })[] }
export async function listarMudancasMaterial(orcamentoId: string, tipologias: string[]): Promise<MudancasMaterial> {
  const [a, p] = await Promise.all([
    supabase.from('orcamento_item_componentes_overrides').select('*').eq('orcamento_id', orcamentoId).order('created_at'),
    tipologias.length ? supabase.from('orcamento_componentes_padrao').select('*').eq('ativo', true).in('tipologia_id', tipologias).order('created_at') : Promise.resolve({ data: [], error: null }),
  ])
  return { ajustes: ajustesValendo((a.data || []) as Ajuste[]), padroes: (p.data || []) as PadraoTipologia[] }
}
export async function desfazerAjuste(orcamentoId: string, a: Ajuste) {
  const trava = await erroSeTravado(orcamentoId); if (trava) return { ok: false as const, error: trava }
  const usuario = await usuarioAtual()
  const r = await registrarOverrideOrcamento({ orcamentoId, itemRef: a.item_ref, componenteTipo: a.componente_tipo, acao: 'remover', justificativa: 'Desfez um ajuste', criadoPorId: usuario?.id || null, criadoPorNome: usuario?.nome || null, dados: { anula: chaveDoAjuste(a), chave: crypto.randomUUID(), seq: Date.now() } })
  return r.ok ? gerarBasePrecificacao(orcamentoId) : r
}
export async function desligarPadrao(orcamentoId: string, id: string) {
  const { data, error } = await supabase.from('orcamento_componentes_padrao').update({ ativo: false, updated_at: new Date().toISOString() }).eq('id', id).select('id')
  if (error || !data?.length) return { ok: false as const, error: 'Só quem valida os preços pode tirar um padrão.' }
  return gerarBasePrecificacao(orcamentoId)
}

export async function recalcularResumoPrecificacao(orcamentoId: string, pacoteId: string) {
  const [{ data: orc }, { data: politicas }, { data: comps }, { data: barras }, { data: cortes }, produtos, { data: pacote }] = await Promise.all([
    supabase.from('orcamentos').select('id,itens,valor_estimado,margem_padrao_pct,cobrar_sobra_padrao,modo_entrada,origem,wvetro_fluxo,proposta,status,aproveitamento').eq('id', orcamentoId).single(),
    supabase.from('orcamento_item_precificacao').select('*').eq('orcamento_id', orcamentoId),
    supabase.from('orcamento_precificacao_componentes').select('*').eq('orcamento_id', orcamentoId).eq('excluido', false),
    supabase.from('pacote_tecnico_barras').select('*').eq('pacote_id', pacoteId),
    supabase.from('pacote_tecnico_cortes').select('*,pacote_tecnico_barras!inner(pacote_id)').eq('pacote_tecnico_barras.pacote_id', pacoteId),
    carregarProdutosAtivosPaginados(),
    supabase.from('pacotes_tecnicos').select('regras_sobra').eq('id', pacoteId).maybeSingle(),
  ])
  const regras = pacote?.regras_sobra ? montarRegras(pacote.regras_sobra) : null
  if (!orc) return { ok: false as const, error: 'Orçamento não encontrado.' }
  if (orcamentoTravado(orc) && num(orc.valor_estimado) > 0) return { ok: true as const, valorTotal: num(orc.valor_estimado), custoOtimizado: 0, sobraCobrada: 0 }

  const cfg = await carregarConfigs()
  const margemGeral = num(orc.margem_padrao_pct, cfg.margemPadrao)
  const sobraGeral = Boolean(orc.cobrar_sobra_padrao)
  const itens: any[] = Array.isArray(orc.itens) ? orc.itens : []
  const pMap = new Map<string, any>(((politicas || []) as any[]).map((p: any) => [String(p.item_ref), p]))
  const pesoMap = new Map<string, number>(comPesos((produtos || []) as any[], orc.aproveitamento).map((p: any) => [String(p.id), num(p.peso_kg_m)]))
  const refs: string[] = itens.map((item: any, idx: number): string => itemRef(item, idx))
  const custos = new Map<string, { produtivo: number; extras: number; sobra: number }>()
  refs.forEach((ref: string) => custos.set(ref, { produtivo: 0, extras: 0, sobra: 0 }))
  let custoGlobal = 0
  let vendaGlobal = 0
  const catsExtras = new Set<string>(['mao_obra','instalacao','deslocamento','frete','pintura','terceiro','consumivel'])

  for (const c of (comps || []) as any[]) {
    const custo = num(c.custo_total)
    if (!c.item_ref || !custos.has(String(c.item_ref))) {
      custoGlobal += custo
      vendaGlobal += margemVenda(custo, margemGeral)
      continue
    }
    const item = custos.get(String(c.item_ref))!
    if (catsExtras.has(String(c.categoria))) item.extras += custo
    else item.produtivo += custo
  }

  const cortesPorBarra = new Map<string, any[]>()
  for (const c of (cortes || []) as any[]) {
    const chave = String(c.barra_id)
    const arr = cortesPorBarra.get(chave) || []
    arr.push(c)
    cortesPorBarra.set(chave, arr)
  }

  // A sobra custa o mesmo quilo do perfil cortado: cor, ajuste do orçamento e contramarco natural. Importado do W.Vetro segue no natural.
  const quiloDoMaterial = new Map<string, number>()
  for (const c of (comps || []) as any[]) if (c.material_id && c.categoria === 'perfil' && c.origem_custo === 'calculado' && c.referencia_custo_dados?.fonte !== 'orcamento_wvetro') quiloDoMaterial.set(String(c.material_id), num(c.custo_unitario))
  let sobraTotalCusto = 0
  let sobraCobrada = 0
  for (const b of (barras || []) as any[]) {
    if (b.fonte_tipo !== 'barra_nova' || (!regras && num(b.sobra_final_mm) <= 0)) continue
    const pesoM = pesoMap.get(String(b.produto_id)) || 0
    if (pesoM <= 0 || pesoM >= 50 || cfg.precoKg <= 0) continue
    const barraCortes = cortesPorBarra.get(String(b.id)) || []
    const quilos = barraCortes.map((c: any) => { const u = quiloDoMaterial.get(String(c.material_id)) || 0, kg = pesoM * num(c.comprimento_mm) / 1000; return u > 0 && kg > 0 ? u / kg : 0 }).filter(v => v > 0)
    const quilo = quilos.length ? quilos.reduce((s, v) => s + v, 0) / quilos.length : cfg.precoKg + cfg.pinturaKg
    const custoSobra = regras ? custoDaSobra(destinoDaBarra(b, barraCortes.reduce((s, c) => s + num(c.comprimento_mm), 0)).cobrarMm, pesoM, quilo, regras.sucata_kg) : (num(b.sobra_final_mm) / 1000) * pesoM * quilo
    sobraTotalCusto += custoSobra
    // A sobra existe economicamente mesmo quando a empresa decide não repassá-la ao cliente.
    // Ela é sempre rateada e exibida; o flag decide apenas se entra no preço de venda.
    const elegiveis = barraCortes.filter((c: any) => {
      const ref = String(c.item_ref || '')
      return Boolean(ref) && custos.has(ref)
    })
    const totalCompr = elegiveis.reduce((s: number, c: any) => s + num(c.comprimento_mm), 0)
    if (totalCompr <= 0) continue
    for (const c of elegiveis) {
      const ref = String(c.item_ref)
      const parte = custoSobra * (num(c.comprimento_mm) / totalCompr)
      custos.get(ref)!.sobra += parte
      const pol = pMap.get(ref)
      const cobrar = pol ? (pol.sobra_herda_geral ? sobraGeral : Boolean(pol.cobrar_sobra)) : sobraGeral
      if (cobrar) sobraCobrada += parte
    }
  }

  let valorTotal = vendaGlobal
  const vendaPorItem = new Map<string, number>()
  let custoProdutivoTotal = custoGlobal
  for (const ref of refs) {
    const pol: any = pMap.get(ref) || {}
    const margem = pol.margem_herda_geral === false ? num(pol.margem_pct, margemGeral) : margemGeral
    const c = custos.get(ref) || { produtivo: 0, extras: 0, sobra: 0 }
    const base = c.produtivo + c.extras
    const cobrarSobra = pol ? (pol.sobra_herda_geral ? sobraGeral : Boolean(pol.cobrar_sobra)) : sobraGeral
    const vendaBase = margemVenda(base, margem)
    const venda = vendaBase + (cobrarSobra ? c.sobra : 0)
    valorTotal += venda
    vendaPorItem.set(ref, venda)
    custoProdutivoTotal += base
    await supabase.from('orcamento_item_precificacao').update({
      custo_produtivo: c.produtivo,
      custo_extras: c.extras,
      custo_sobra: c.sobra,
      custo_total: base + c.sobra,
      preco_venda: venda,
    }).eq('orcamento_id', orcamentoId).eq('item_ref', ref)
    await supabase.from('orcamento_precificacao_componentes').update({ margem_pct: margem }).eq('orcamento_id', orcamentoId).eq('item_ref', ref)
  }

  for (const c of (comps || []) as any[]) {
    const pol: any = c.item_ref ? pMap.get(String(c.item_ref)) : null
    const margem = pol && pol.margem_herda_geral === false ? num(pol.margem_pct, margemGeral) : margemGeral
    await supabase.from('orcamento_precificacao_componentes').update({ preco_venda: margemVenda(num(c.custo_total), margem), margem_pct: margem }).eq('id', c.id)
  }

  // O valor do orçamento é o que o cliente paga: já com o desconto da proposta.
  const desconto = calcularDesconto(orc.proposta, valorTotal, vendaPorItem), temDesconto = desconto.total > 0 || num(orc.proposta?.desconto_aplicado) > 0
  if (desconto.total > 0) valorTotal = desconto.liquido
  const otimizado = custoProdutivoTotal + sobraTotalCusto
  await supabase.from('orcamentos').update({
    ...(temDesconto ? { proposta: { ...(orc.proposta || {}), desconto_aplicado: desconto.total } } : {}),
    valor_estimado: valorTotal,
    custo_estimado: otimizado,
    custo_otimizado: otimizado,
    custo_sobra_cobrada: sobraCobrada,
    otimizacao_orcamento: {
      pacote_id: pacoteId,
      barras_novas: ((barras || []) as any[]).filter((b: any) => b.fonte_tipo === 'barra_nova').length,
      sobras_reaproveitadas: ((barras || []) as any[]).filter((b: any) => b.fonte_tipo === 'sobra_estoque').length,
      sobra_total_mm: ((barras || []) as any[]).reduce((s: number, b: any) => s + num(b.sobra_final_mm), 0),
      custo_sobra_total: sobraTotalCusto,
      custo_sobra_cobrada: sobraCobrada,
      margem_geral_pct: margemGeral,
      markup_versao: 1,
      atualizado_em: new Date().toISOString(),
    },
  }).eq('id', orcamentoId)

  return { ok: true as const, valorTotal, custoOtimizado: otimizado, sobraCobrada }
}

/** Muda a lista de itens sem atropelar outra tela e recalcula tudo. */
async function mudarItens(orcamentoId: string, f: (itens: any[]) => any[], depois?: () => Promise<void>) {
  const { data: o } = await supabase.from('orcamentos').select('status,itens,updated_at,proposta').eq('id', orcamentoId).maybeSingle()
  if (!o || orcamentoTravado(o)) return { ok: false as const, error: motivoDaTrava(o) }
  const { data, error } = await supabase.from('orcamentos').update({ itens: f(Array.isArray(o.itens) ? o.itens : []) }).eq('id', orcamentoId).eq('updated_at', o.updated_at).select('id').maybeSingle()
  if (error || !data) return { ok: false as const, error: 'O orçamento mudou em outra tela. Recarregue a página.' }
  if (depois) await depois()
  return gerarBasePrecificacao(orcamentoId)
}
export async function duplicarItemOrcamento(orcamentoId: string, ref: string) {
  const novo = crypto.randomUUID()
  return mudarItens(orcamentoId, itens => itens.flatMap((i, x) => itemRef(i, x) === ref ? [i, { ...i, id: novo }] : [i]), async () => {
    // A cópia leva as trocas de material e a margem da original.
    const [{ data: aj }, { data: pol }] = await Promise.all([
      supabase.from('orcamento_item_componentes_overrides').select('*').eq('orcamento_id', orcamentoId).eq('item_ref', ref),
      supabase.from('orcamento_item_precificacao').select('margem_herda_geral,margem_pct,sobra_herda_geral,cobrar_sobra').eq('orcamento_id', orcamentoId).eq('item_ref', ref).maybeSingle(),
    ])
    if (aj?.length) await supabase.from('orcamento_item_componentes_overrides').insert(aj.map(({ id: _i, created_at: _c, updated_at: _u, ...r }: any) => ({ ...r, item_ref: novo })))
    if (pol) await supabase.from('orcamento_item_precificacao').upsert({ orcamento_id: orcamentoId, item_ref: novo, ...pol }, { onConflict: 'orcamento_id,item_ref' })
  })
}
export async function excluirItemOrcamento(orcamentoId: string, ref: string) {
  return mudarItens(orcamentoId, itens => itens.filter((i, x) => itemRef(i, x) !== ref))
}

async function erroSeTravado(orcamentoId: string) {
  const { data } = await supabase.from('orcamentos').select('status,proposta').eq('id', orcamentoId).maybeSingle()
  return !data ? 'Orçamento não encontrado.' : orcamentoTravado(data) ? motivoDaTrava(data) : ''
}
