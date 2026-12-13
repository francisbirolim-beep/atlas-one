import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { visitasDuplicadas } from '@/lib/metasVisitas'
import { consolidarMetas, periodoMeta, type AlvosMeta, type FrequenciaMeta, type IndicadorMeta } from '@/lib/metasComerciais'
import type { ConfigMeta, DadosMetasEmpresa, MembroMetas, Periodo, RepositorioMetas, VinculoVendedorMetas } from '@/lib/metasComerciais'

// vendedorId = id do usuário (usuarios.id). Dados reais; falha de consulta nunca vira zero.
const centavos = (v: unknown) => { const n = Math.round(Number(v) * 100); if (!Number.isFinite(n) || n < 0) throw Error('Valor inválido'); return n }
const diaSP = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10)

// Meta geral da empresa: mesma tabela, vendedor_id nulo (uuid zero), independente da soma das individuais.
export const GERAL_ID = '00000000-0000-0000-0000-000000000000'
const CHAVES: IndicadorMeta[] = ['visitas', 'orcamentos', 'vendas', 'valorOrcado', 'valorVendido']
export async function lerMetaGeral(empresaId: string, frequencia: FrequenciaMeta, referencia: string) {
  const inicio = periodoMeta(referencia, frequencia).inicio
  const r = await db.from('metas_comerciais_config').select('alvos,revisao').eq('empresa_id', empresaId).eq('vendedor_id', GERAL_ID).eq('frequencia', frequencia).eq('inicio', inicio).maybeSingle()
  if (r.error) throw Error('Meta geral indisponível')
  return { inicio, alvos: (r.data?.alvos ?? {}) as AlvosMeta, revisao: (r.data?.revisao ?? 0) as number }
}
export async function salvarMetaGeral(empresaId: string, usuarioId: string, e: { frequencia: FrequenciaMeta; inicio: string; alvos: Record<string, unknown>; revisaoEsperada: number }) {
  if (!['semanal', 'mensal'].includes(e.frequencia) || periodoMeta(e.inicio, e.frequencia).inicio !== e.inicio) throw Error('Entrada inválida')
  const alvos: AlvosMeta = {}
  for (const [k, v] of Object.entries(e.alvos)) { if (!CHAVES.includes(k as IndicadorMeta) || !Number.isSafeInteger(v) || (v as number) < 0) throw Error('Entrada inválida'); alvos[k as IndicadorMeta] = v as number }
  if (!Object.keys(alvos).length) throw Error('Informe ao menos uma meta')
  const atual = await lerMetaGeral(empresaId, e.frequencia, e.inicio)
  if (atual.revisao !== e.revisaoEsperada) throw Error('Conflito de revisão')
  const r = await db.rpc('metas_comerciais_gravar', { p_empresa: empresaId, p_vendedor: GERAL_ID, p_frequencia: e.frequencia, p_inicio: e.inicio, p_alvos: alvos, p_revisao: atual.revisao + 1, p_revisao_esperada: e.revisaoEsperada, p_usuario: usuarioId })
  if (r.error) throw Error('Gravação indisponível')
  if (r.data !== true) throw Error('Conflito de revisão')
}

export const repositorioMetasSupabase: RepositorioMetas = {
  async listarMembros(empresaId): Promise<MembroMetas[]> {
    const r = await db.from('metas_comerciais_vendedores').select('usuario_id').eq('empresa_id', empresaId).eq('ativo', true)
    if (r.error) throw Error('Equipe indisponível')
    return (r.data || []).map(u => ({ empresaId, vendedorId: u.usuario_id as string, ativo: true }))
  },
  async listarConfigs(empresaId, vendedorId): Promise<ConfigMeta[]> {
    let q = db.from('metas_comerciais_config').select('*').eq('empresa_id', empresaId).neq('vendedor_id', GERAL_ID)
    if (vendedorId) q = q.eq('vendedor_id', vendedorId)
    const r = await q
    if (r.error) throw Error('Metas indisponíveis')
    return (r.data || []).map(c => ({ empresaId, vendedorId: c.vendedor_id, frequencia: c.frequencia, inicio: c.inicio, alvos: c.alvos, revisao: c.revisao, alteradoPor: c.alterado_por }))
  },
  async gravarSeRevisao(c, revisaoEsperada) {
    const r = await db.rpc('metas_comerciais_gravar', { p_empresa: c.empresaId, p_vendedor: c.vendedorId, p_frequencia: c.frequencia, p_inicio: c.inicio, p_alvos: c.alvos, p_revisao: c.revisao, p_revisao_esperada: revisaoEsperada, p_usuario: c.alteradoPor })
    if (r.error) throw Error('Gravação indisponível')
    return r.data === true
  },
}

export async function listarVinculosMetas(empresaId: string, usuarioId: string): Promise<VinculoVendedorMetas[]> {
  const r = await db.from('metas_comerciais_vendedores').select('usuario_id').eq('empresa_id', empresaId).eq('usuario_id', usuarioId).eq('ativo', true)
  if (r.error) throw Error('Vínculo indisponível')
  return (r.data || []).map(u => ({ empresaId, usuarioId, vendedorId: u.usuario_id as string, ativo: true }))
}

export async function consultarDadosMetas(empresaId: string, vendedorId: string | undefined, periodo: Periodo): Promise<DadosMetasEmpresa> {
  // Vendas podem ser posteriores ao período (coorte): buscamos até hoje a partir do início.
  const de = periodo.inicio + 'T00:00:00-03:00', ate = periodo.fim + 'T23:59:59.999-03:00'
  const [p, o, v] = await Promise.all([
    db.from('prospeccoes').select('id,responsavel_id,created_at,latitude,longitude,endereco').eq('empresa_id', empresaId).gte('created_at', de).lte('created_at', ate).limit(5001),
    db.from('orcamentos').select('id,obra_id,created_at,valor_estimado,status,vendedor_id,criado_por_id').eq('empresa_id', empresaId).in('status', ['enviado', 'vendido']).or('eh_assistencia.is.null,eh_assistencia.eq.false').or('modo_entrada.is.null,modo_entrada.not.in.(assistencia,balcao)').gte('created_at', de).lte('created_at', ate).limit(5001),
    db.from('vendas_obras_data_comercial').select('id,orcamento_id,data_comercial,valor_venda').eq('empresa_id', empresaId).is('excluida_em', null).not('confirmado_em', 'is', null).eq('status', 'ativa').gte('data_comercial', periodo.inicio).limit(5001),
  ])
  if (p.error || o.error || v.error) throw Error('Consulta incompleta')
  if ([p, o, v].some(r => (r.data || []).length > 5000)) throw Error('Período grande demais')
  const prosp = p.data || [], orc = o.data || [], vendas = v.data || []
  const fotos = new Set<string>()
  const ids = prosp.map(x => x.id as string)
  for (let i = 0; i < ids.length; i += 100) {
    const f = await db.from('prospeccao_fotos').select('prospeccao_id').in('prospeccao_id', ids.slice(i, i + 100))
    if (f.error) throw Error('Fotos indisponíveis')
    for (const x of f.data || []) fotos.add(x.prospeccao_id as string)
  }
  // Orçamento de origem das vendas (pode ser de período anterior) para atribuir o vendedor.
  const obraDoOrc = new Map<string, string | null>(orc.map(x => [x.id as string, (x.obra_id as string | null) ?? null]))
  const explicito = new Map<string, { vendedor: string | null; criador: string | null }>(orc.map(x => [x.id as string, { vendedor: (x.vendedor_id as string | null) ?? null, criador: (x.criado_por_id as string | null) ?? null }]))
  const faltam = [...new Set(vendas.map(x => x.orcamento_id as string).filter(id => !obraDoOrc.has(id)))]
  for (let i = 0; i < faltam.length; i += 100) {
    const r = await db.from('orcamentos').select('id,obra_id,vendedor_id,criado_por_id').eq('empresa_id', empresaId).in('id', faltam.slice(i, i + 100))
    if (r.error) throw Error('Orçamentos indisponíveis')
    for (const x of r.data || []) { obraDoOrc.set(x.id as string, (x.obra_id as string | null) ?? null); explicito.set(x.id as string, { vendedor: (x.vendedor_id as string | null) ?? null, criador: (x.criado_por_id as string | null) ?? null }) }
  }
  const obraIds = [...new Set([...obraDoOrc.values()].filter((x): x is string => !!x))]
  const resp = new Map<string, string | null>()
  for (let i = 0; i < obraIds.length; i += 100) {
    const r = await db.from('obra_responsavel_comercial').select('obra_id,vendedor_id').eq('empresa_id', empresaId).in('obra_id', obraIds.slice(i, i + 100))
    if (r.error) throw Error('Vínculos indisponíveis')
    for (const x of r.data || []) resp.set(x.obra_id as string, x.vendedor_id as string | null)
  }
  // Visitas duplicadas ou rejeitadas pelo Master não contam na meta.
  const duplicadas = visitasDuplicadas(prosp.map(x => ({ id: x.id as string, vendedor: x.responsavel_id as string, dia: diaSP(x.created_at as string), criado: x.created_at as string, lat: x.latitude === null ? null : Number(x.latitude), lon: x.longitude === null ? null : Number(x.longitude), endereco: (x.endereco as string) || '' })))
  const rejeitadas = new Set<string>()
  for (let i = 0; i < ids.length; i += 100) {
    const rj = await db.from('metas_visitas_validacao').select('prospeccao_id').eq('empresa_id', empresaId).eq('status', 'rejeitada').in('prospeccao_id', ids.slice(i, i + 100))
    if (rj.error) throw Error('Validação de visitas indisponível')
    for (const x of rj.data || []) rejeitadas.add(x.prospeccao_id as string)
  }
  // Validação do Master (vendedor e valor final) prevalece sobre o vínculo da obra.
  const valid = new Map<string, { vendedorId: string; centavos: number }>()
  const vids = vendas.map(x => x.id as string)
  for (let i = 0; i < vids.length; i += 100) {
    const r = await db.from('metas_vendas_validacao').select('venda_id,vendedor_id,valor_centavos').eq('empresa_id', empresaId).in('venda_id', vids.slice(i, i + 100))
    if (r.error) throw Error('Validações indisponíveis')
    for (const x of r.data || []) valid.set(x.venda_id as string, { vendedorId: x.vendedor_id as string, centavos: Number(x.valor_centavos) })
  }
  // Vendedor do orçamento: escolhido pelo Master > vínculo da obra > quem abriu o orçamento (se for vendedor com meta).
  const ativos = await repositorioMetasSupabase.listarMembros(empresaId)
  const ehVendedor = new Set(ativos.map(m => m.vendedorId))
  const vendedorDoOrc = (id: string) => {
    const e = explicito.get(id)
    if (e?.vendedor) return e.vendedor
    const o = obraDoOrc.get(id)
    const daObra = o ? resp.get(o) ?? null : null
    if (daObra) return daObra
    return e?.criador && ehVendedor.has(e.criador) ? e.criador : null
  }
  const so = (x: { vendedorId: string | null }) => vendedorId === undefined || x.vendedorId === vendedorId
  return {
    visitas: prosp.map(x => ({ empresaId, id: x.id as string, vendedorId: x.responsavel_id as string, data: diaSP(x.created_at as string), salva: !duplicadas.has(x.id as string) && !rejeitadas.has(x.id as string), foto: fotos.has(x.id as string), gps: x.latitude !== null, endereco: (x.endereco as string) || '' })).filter(so),
    orcamentos: orc.map(x => ({ empresaId, id: x.id as string, vendedorId: vendedorDoOrc(x.id as string), data: diaSP(x.created_at as string), centavos: Number(x.valor_estimado) > 0 ? centavos(x.valor_estimado) : 0, valido: Number(x.valor_estimado) > 0 })).filter(so),
    vendas: vendas.map(x => { const va = valid.get(x.id as string); return { empresaId, id: x.id as string, orcamentoId: x.orcamento_id as string, vendedorId: va ? va.vendedorId : vendedorDoOrc(x.orcamento_id as string), data: x.data_comercial as string, centavos: va ? va.centavos : centavos(x.valor_venda), confirmada: true } }).filter(so),
  }
}

// Taxa de conversão financeira (valor das vendas confirmadas de orçamentos do período / valor orçado), com dados reais.
export async function conversaoEmpresa(empresaId: string, frequencia: FrequenciaMeta, referencia: string) {
  const p = periodoMeta(referencia, frequencia)
  const d = await consultarDadosMetas(empresaId, undefined, p)
  const c = consolidarMetas(p, d.visitas, d.orcamentos, d.vendas)
  return { percentual: c.conversaoFinanceira, valorOrcado: c.valorOrcado, quantidade: c.conversaoQuantidade }
}
