import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import type { ConfigMeta, DadosMetasEmpresa, MembroMetas, Periodo, RepositorioMetas, VinculoVendedorMetas } from '@/lib/metasComerciais'

// vendedorId = id do usuário (usuarios.id). Dados reais; falha de consulta nunca vira zero.
const centavos = (v: unknown) => { const n = Math.round(Number(v) * 100); if (!Number.isFinite(n) || n < 0) throw Error('Valor inválido'); return n }
const diaSP = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10)

export const repositorioMetasSupabase: RepositorioMetas = {
  async listarMembros(empresaId): Promise<MembroMetas[]> {
    const r = await db.from('usuarios').select('id').eq('empresa_id', empresaId)
    if (r.error) throw Error('Equipe indisponível')
    return (r.data || []).map(u => ({ empresaId, vendedorId: u.id as string, ativo: true }))
  },
  async listarConfigs(empresaId, vendedorId): Promise<ConfigMeta[]> {
    let q = db.from('metas_comerciais_config').select('*').eq('empresa_id', empresaId)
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
  const r = await db.from('usuarios').select('id').eq('empresa_id', empresaId).eq('id', usuarioId)
  if (r.error) throw Error('Vínculo indisponível')
  return (r.data || []).map(u => ({ empresaId, usuarioId, vendedorId: u.id as string, ativo: true }))
}

export async function consultarDadosMetas(empresaId: string, vendedorId: string | undefined, periodo: Periodo): Promise<DadosMetasEmpresa> {
  // Vendas podem ser posteriores ao período (coorte): buscamos até hoje a partir do início.
  const de = periodo.inicio + 'T00:00:00-03:00', ate = periodo.fim + 'T23:59:59.999-03:00'
  const [p, o, v] = await Promise.all([
    db.from('prospeccoes').select('id,responsavel_id,created_at,latitude,endereco').eq('empresa_id', empresaId).gte('created_at', de).lte('created_at', ate).limit(5001),
    db.from('orcamentos').select('id,obra_id,created_at,valor_estimado,status').eq('empresa_id', empresaId).in('status', ['enviado', 'vendido']).or('eh_assistencia.is.null,eh_assistencia.eq.false').or('modo_entrada.is.null,modo_entrada.not.in.(assistencia,balcao)').gte('created_at', de).lte('created_at', ate).limit(5001),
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
  const faltam = [...new Set(vendas.map(x => x.orcamento_id as string).filter(id => !obraDoOrc.has(id)))]
  for (let i = 0; i < faltam.length; i += 100) {
    const r = await db.from('orcamentos').select('id,obra_id').eq('empresa_id', empresaId).in('id', faltam.slice(i, i + 100))
    if (r.error) throw Error('Orçamentos indisponíveis')
    for (const x of r.data || []) obraDoOrc.set(x.id as string, (x.obra_id as string | null) ?? null)
  }
  const obraIds = [...new Set([...obraDoOrc.values()].filter((x): x is string => !!x))]
  const resp = new Map<string, string | null>()
  for (let i = 0; i < obraIds.length; i += 100) {
    const r = await db.from('obra_responsavel_comercial').select('obra_id,vendedor_id').eq('empresa_id', empresaId).in('obra_id', obraIds.slice(i, i + 100))
    if (r.error) throw Error('Vínculos indisponíveis')
    for (const x of r.data || []) resp.set(x.obra_id as string, x.vendedor_id as string | null)
  }
  const vendedorDoOrc = (id: string) => { const o = obraDoOrc.get(id); return o ? resp.get(o) ?? null : null }
  const so = (x: { vendedorId: string | null }) => vendedorId === undefined || x.vendedorId === vendedorId
  return {
    visitas: prosp.map(x => ({ empresaId, id: x.id as string, vendedorId: x.responsavel_id as string, data: diaSP(x.created_at as string), salva: true, foto: fotos.has(x.id as string), gps: x.latitude !== null, endereco: (x.endereco as string) || '' })).filter(so),
    orcamentos: orc.map(x => ({ empresaId, id: x.id as string, vendedorId: vendedorDoOrc(x.id as string), data: diaSP(x.created_at as string), centavos: Number(x.valor_estimado) > 0 ? centavos(x.valor_estimado) : 0, valido: Number(x.valor_estimado) > 0 })).filter(so),
    vendas: vendas.map(x => ({ empresaId, id: x.id as string, orcamentoId: x.orcamento_id as string, vendedorId: vendedorDoOrc(x.orcamento_id as string), data: x.data_comercial as string, centavos: centavos(x.valor_venda), confirmada: true })).filter(so),
  }
}
