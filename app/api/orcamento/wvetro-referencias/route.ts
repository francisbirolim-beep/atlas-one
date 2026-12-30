import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { valorM2Vidro } from '@/lib/orcamentoVidro'
import { chaveVidro } from '@/lib/orcamentoPrecoAcessorio'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function autenticar(req: NextRequest) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return null
  const { data, error } = await supabaseAdmin.auth.getUser(token)
  if (error || !data?.user) return null
  const { data: usuario } = await supabaseAdmin
    .from('usuarios')
    .select('id,nome,role,empresa_id')
    .eq('id', data.user.id)
    .maybeSingle()
  return usuario || null
}

type RefTipologia = {
  id: string
  tipologia_atlas_id: string | null
  linha_raw: string
  modelo_raw: string
  imagem_url: string | null
  ocorrencias: number | null
  status_mapeamento: string | null
}

type RefVariavel = {
  id: string
  referencia_tipologia_id: string
  tipologia_atlas_id: string | null
  variavel_atlas_id: string | null
  variavel_chave_raw: string
  variavel_label_raw: string | null
  valor_raw: string | null
  valor_normalizado: string | null
  origem_tipo: string
  confianca: number | null
  evidencia: string | null
  status_mapeamento: string | null
}

type RefComponente = {
  referencia_tipologia_id: string
  tipo: 'perfil' | 'acessorio' | 'vidro'
  produto_atlas_id: string | null
  codigo: string | null
  codigo_wvetro: string | null
  nome: string
  cor: string | null
  unidade_origem: string | null
  ncm: string | null
  imagem_url: string | null
  ocorrencias: number | null
  quantidade_min: number | null
  quantidade_max: number | null
  quantidade_soma: number | null
  medida_min: number | null
  medida_max: number | null
  custo_min: number | null
  custo_max: number | null
  custo_ultimo: number | null
  venda_min: number | null
  venda_max: number | null
  venda_ultimo: number | null
  ultimo_custo_em: string | null
  posicoes: unknown
  cortes: unknown
  status_mapeamento: string | null
}

const CAMPOS_COMPONENTE = 'referencia_tipologia_id,tipo,produto_atlas_id,codigo,codigo_wvetro,nome,cor,unidade_origem,ncm,imagem_url,ocorrencias,quantidade_min,quantidade_max,quantidade_soma,medida_min,medida_max,custo_min,custo_max,custo_ultimo,venda_min,venda_max,venda_ultimo,ultimo_custo_em,posicoes,cortes,status_mapeamento'

export async function GET(req: NextRequest) {
  const usuario = await autenticar(req)
  if (!usuario) return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401 })
  // Conferência de preços: só a sugestão por m² de cada vidro.
  if (req.nextUrl.searchParams.get('so') === 'vidros') {
    const [{ data, error }, { data: liberados }] = await Promise.all([
      supabaseAdmin.from('wvetro_tipologia_componentes').select('nome,custo_ultimo,custo_min,custo_max,medida_min,medida_max,ultimo_custo_em').eq('tipo', 'vidro').order('ultimo_custo_em', { ascending: false, nullsFirst: false }).limit(1000),
      supabaseAdmin.from('engenharia_vidros_permitidos').select('linha_id,tipologia_id,padrao,wvetro_referencias_vidros(especificacao)').eq('empresa_id', usuario.empresa_id).order('ordem').limit(1000),
    ])
    if (error) return NextResponse.json({ error: 'Não foi possível carregar os vidros.' }, { status: 500 })
    const lista = new Map<string, { nome: string; sugerido: number; em: string | null }>()
    for (const c of data || []) {
      const { valor } = valorM2Vidro({ custoUltimo: c.custo_ultimo, custoMin: c.custo_min, custoMax: c.custo_max, medidaMin: c.medida_min, medidaMax: c.medida_max })
      if (valor > 0 && !lista.has(c.nome)) lista.set(c.nome, { nome: c.nome, sugerido: valor, em: c.ultimo_custo_em })
    }
    for (const l of liberados || []) {
      const nome = (l.wvetro_referencias_vidros as unknown as { especificacao: string } | null)?.especificacao
      if (nome && nome !== 'SEM VIDRO' && !lista.has(nome)) lista.set(nome, { nome, sugerido: 0, em: null })
    }
    return NextResponse.json({ vidros: Array.from(lista.values()), liberados: (liberados || []).map(l => ({ linha_id: l.linha_id, tipologia_id: l.tipologia_id, padrao: !!l.padrao, nome: (l.wvetro_referencias_vidros as unknown as { especificacao: string } | null)?.especificacao || '' })).filter(l => l.nome) })
  }

  try {
    const [{ data: refs, error: erroRefs }, { data: vars, error: erroVars }, { data: outros, error: erroComps }, { data: regrasDb, error: erroRegras }, { data: compVidros, error: erroVidros }, { data: permitidos, error: erroPermitidos }, { data: vidrosTabela }] = await Promise.all([
      supabaseAdmin
        .from('wvetro_referencias_tipologias')
        .select('id,tipologia_atlas_id,linha_raw,modelo_raw,imagem_url,ocorrencias,status_mapeamento')
        .not('tipologia_atlas_id', 'is', null),
      supabaseAdmin
        .from('wvetro_referencias_variaveis')
        .select('id,referencia_tipologia_id,tipologia_atlas_id,variavel_atlas_id,variavel_chave_raw,variavel_label_raw,valor_raw,valor_normalizado,origem_tipo,confianca,evidencia,status_mapeamento')
        .neq('status_mapeamento', 'descartada'),
      supabaseAdmin
        .from('wvetro_tipologia_componentes')
        .select(CAMPOS_COMPONENTE).neq('tipo', 'vidro'),
      supabaseAdmin
        .from('engenharia_tipologia_regras')
        .select('tipologia_id,tipo,quando,variavel_chave,opcoes,valor_padrao,mensagem,ordem')
        .eq('ativo', true),
      // Consulta separada: a API devolve no máximo 1000 linhas por vez e os vidros ficavam de fora.
      supabaseAdmin.from('wvetro_tipologia_componentes').select(CAMPOS_COMPONENTE).eq('tipo', 'vidro').order('id').limit(1000),
      supabaseAdmin
        .from('engenharia_vidros_permitidos')
        .select('linha_id,tipologia_id,padrao,ordem,wvetro_referencias_vidros(especificacao)')
        .eq('empresa_id', usuario.empresa_id)
        .order('ordem')
        .limit(1000),
      supabaseAdmin.from('catalogo_custos_tecnicos').select('chave').eq('empresa_id', usuario.empresa_id).eq('categoria', 'vidro').eq('ativo', true).gt('custo_unitario', 0).not('chave', 'is', null).limit(1000),
    ])
    if (erroRefs) throw erroRefs
    if (erroVars) throw erroVars
    if (erroComps) throw erroComps
    if (erroVidros) throw erroVidros
    const comps = [...((outros || []) as unknown as RefComponente[]), ...((compVidros || []) as unknown as RefComponente[])]
    if (erroPermitidos) console.error('Vidros por linha no orçamento:', erroPermitidos)
    // Só aparece no orçamento o vidro que já tem preço por m².
    const naTabela = new Set((vidrosTabela || []).map(v => chaveVidro(v.chave)))
    const liberados = (permitidos || []).map(p => ({ linha_id: p.linha_id, tipologia_id: p.tipologia_id, padrao: !!p.padrao, nome: (p.wvetro_referencias_vidros as unknown as { especificacao: string } | null)?.especificacao || '' })).filter(p => p.nome)
    const sugeridos: Record<string, number> = {}
    for (const c of (compVidros || []) as unknown as RefComponente[]) {
      const { valor } = valorM2Vidro({ custoUltimo: c.custo_ultimo, custoMin: c.custo_min, custoMax: c.custo_max, medidaMin: c.medida_min, medidaMax: c.medida_max })
      if (valor > 0) sugeridos[c.nome] = valor
    }
    const comPreco = Array.from(new Set([...Object.keys(sugeridos), ...liberados.map(l => l.nome).filter(n => naTabela.has(chaveVidro(n)))])).sort()
    // Sem as regras o orçamento continua funcionando, só não ajusta as perguntas.
    if (erroRegras) console.error('Regras das tipologias no orçamento:', erroRegras)
    const regras: Record<string, unknown[]> = {}
    for (const { tipologia_id, ...regra } of regrasDb || []) (regras[tipologia_id] ||= []).push(regra)

    const produtoIds = Array.from(new Set(((comps || []) as RefComponente[]).map(c => c.produto_atlas_id).filter(Boolean))) as string[]
    const produtosPorId = new Map<string, any>()
    for (let i = 0; i < produtoIds.length; i += 200) {
      const { data: produtos, error: erroProdutos } = await supabaseAdmin
        .from('produtos')
        .select('id,unidade,unidade_origem,custo,peso_kg_m,tamanho_barra_mm')
        .in('id', produtoIds.slice(i, i + 200))
      if (erroProdutos) throw erroProdutos
      for (const produto of produtos || []) produtosPorId.set(String(produto.id), produto)
    }

    const variaveisPorRef = new Map<string, RefVariavel[]>()
    for (const variavel of (vars || []) as RefVariavel[]) {
      const lista = variaveisPorRef.get(variavel.referencia_tipologia_id) || []
      lista.push(variavel)
      variaveisPorRef.set(variavel.referencia_tipologia_id, lista)
    }

    const componentesPorRef = new Map<string, RefComponente[]>()
    for (const componente of (comps || []) as RefComponente[]) {
      const lista = componentesPorRef.get(componente.referencia_tipologia_id) || []
      lista.push(componente)
      componentesPorRef.set(componente.referencia_tipologia_id, lista)
    }

    const referencias: Record<string, unknown> = {}
    for (const ref of (refs || []) as RefTipologia[]) {
      if (!ref.tipologia_atlas_id) continue
      const componentes = componentesPorRef.get(ref.id) || []
      referencias[ref.tipologia_atlas_id] = {
        referenciaId: ref.id,
        tipologiaId: ref.tipologia_atlas_id,
        linha: ref.linha_raw,
        modelo: ref.modelo_raw,
        imagemUrl: ref.imagem_url,
        ocorrencias: Number(ref.ocorrencias || 0),
        statusMapeamento: ref.status_mapeamento || 'referencia',
        variaveis: (variaveisPorRef.get(ref.id) || []).map(v => ({
          id: v.id,
          variavelId: v.variavel_atlas_id,
          chave: v.variavel_chave_raw,
          label: v.variavel_label_raw || v.variavel_chave_raw,
          valor: v.valor_normalizado || v.valor_raw || '',
          valorRaw: v.valor_raw,
          origemTipo: v.origem_tipo,
          confianca: Number(v.confianca ?? 1),
          evidencia: v.evidencia,
          statusMapeamento: v.status_mapeamento || 'referencia',
        })),
        componentes: componentes.map(c => ({
          tipo: c.tipo,
          produtoId: c.produto_atlas_id,
          codigo: c.codigo || c.codigo_wvetro,
          codigoWvetro: c.codigo_wvetro,
          nome: c.nome,
          cor: c.cor,
          unidadeOrigem: c.unidade_origem,
          unidadeAtlas: c.produto_atlas_id ? (produtosPorId.get(String(c.produto_atlas_id))?.unidade_origem || produtosPorId.get(String(c.produto_atlas_id))?.unidade || null) : null,
          custoAtlas: c.produto_atlas_id ? Number(produtosPorId.get(String(c.produto_atlas_id))?.custo || 0) || null : null,
          pesoKgM: c.produto_atlas_id ? Number(produtosPorId.get(String(c.produto_atlas_id))?.peso_kg_m || 0) || null : null,
          tamanhoBarraMm: c.produto_atlas_id ? Number(produtosPorId.get(String(c.produto_atlas_id))?.tamanho_barra_mm || 0) || null : null,
          ncm: c.ncm,
          imagemUrl: c.imagem_url,
          ocorrencias: Number(c.ocorrencias || 0),
          quantidadeMin: c.quantidade_min == null ? null : Number(c.quantidade_min),
          quantidadeMax: c.quantidade_max == null ? null : Number(c.quantidade_max),
          quantidadeMedia: Number(c.ocorrencias || 0) > 0 && c.quantidade_soma != null ? Number(c.quantidade_soma) / Number(c.ocorrencias) : null,
          medidaMin: c.medida_min == null ? null : Number(c.medida_min),
          medidaMax: c.medida_max == null ? null : Number(c.medida_max),
          custoMin: c.custo_min == null ? null : Number(c.custo_min),
          custoMax: c.custo_max == null ? null : Number(c.custo_max),
          custoUltimo: c.custo_ultimo == null ? null : Number(c.custo_ultimo),
          vendaMin: c.venda_min == null ? null : Number(c.venda_min),
          vendaMax: c.venda_max == null ? null : Number(c.venda_max),
          vendaUltimo: c.venda_ultimo == null ? null : Number(c.venda_ultimo),
          ultimoCustoEm: c.ultimo_custo_em,
          posicoes: Array.isArray(c.posicoes) ? c.posicoes : [],
          cortes: Array.isArray(c.cortes) ? c.cortes : [],
          statusMapeamento: c.status_mapeamento || 'referencia',
        })),
        resumoComponentes: {
          perfis: componentes.filter(c => c.tipo === 'perfil').length,
          acessorios: componentes.filter(c => c.tipo === 'acessorio').length,
          vidros: componentes.filter(c => c.tipo === 'vidro').length,
          mapeados: componentes.filter(c => Boolean(c.produto_atlas_id)).length,
        },
      }
    }

    return NextResponse.json({ ok: true, referencias, regras, vidros: { liberados, comPreco } })
  } catch (error) {
    console.error('Erro ao carregar referências W.Vetro para orçamento:', error)
    return NextResponse.json({ error: 'Não foi possível carregar as referências W.Vetro.' }, { status: 500 })
  }
}