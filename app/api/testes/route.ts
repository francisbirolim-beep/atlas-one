// Testes do Atlas pedidos pelo Master. Só lê o cadastro; os testes rodam com banco em memória e não gravam nada.
import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { testarFinanceiroPagar } from '@/lib/testador/financeiroPagar'
import { testarFluxoCompleto } from '@/lib/testador/fluxoCompleto'
import { testarOrcamento, type CenarioOrcamento } from '@/lib/testador/orcamento'
import comum from '@/scripts/fixtures/pc4-suprema-wvetro-20261221.json'
import largo from '@/scripts/fixtures/pc4-suprema-largo-wvetro-20261221.json'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60
const resposta = (corpo: unknown, status = 200) => NextResponse.json(corpo, { status, headers: { 'Cache-Control': 'private, no-store' } })
const uuid = /^[0-9a-f-]{36}$/i

async function master(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return { erro: resposta({ error: 'Sessão inválida.' }, 401) }
  if (u.role !== 'master') return { erro: resposta({ error: 'Só o Master pode rodar os testes.' }, 403) }
  return { u }
}
async function ler<T = any>(q: PromiseLike<{ data: T | null; error: any }>): Promise<T> {
  const { data, error } = await q
  if (error) throw error
  return data as T
}
async function todas(fazer: (a: number, b: number) => PromiseLike<{ data: any[] | null; error: any }>) {
  const linhas: any[] = []
  for (;;) {
    const pagina = await ler(fazer(linhas.length, linhas.length + 999))
    linhas.push(...(pagina || []))
    if ((pagina || []).length < 1000) return linhas
  }
}

async function dadosTipologia(id: string, empresa: string) {
  const [tipologia, formulas, regras, vinculos, refs] = await Promise.all([
    ler<any>(supabaseAdmin.from('tipologias').select('id,label').eq('id', id).maybeSingle()),
    ler<any[]>(supabaseAdmin.from('engenharia_tipologia_formulas_corte').select('*').eq('tipologia_id', id)),
    ler<any[]>(supabaseAdmin.from('engenharia_tipologia_regras').select('*').eq('tipologia_id', id).order('ordem')),
    ler<any[]>(supabaseAdmin.from('engenharia_tipologia_variaveis').select('variavel_id,ordem,obrigatorio,ativo').eq('tipologia_id', id).order('ordem')),
    ler<any[]>(supabaseAdmin.from('wvetro_referencias_tipologias').select('id').eq('tipologia_atlas_id', id)),
  ])
  if (!tipologia) return null
  const ids = vinculos.map(v => v.variavel_id), idsRef = refs.map(r => r.id)
  const [variaveis, opcoes, referencias, precificacao, gerais, catalogo, produtos] = await Promise.all([
    ids.length ? ler<any[]>(supabaseAdmin.from('engenharia_variaveis').select('id,chave,label').in('id', ids)) : [],
    ids.length ? ler<any[]>(supabaseAdmin.from('engenharia_variavel_opcoes').select('variavel_id,chave,label,ordem').in('variavel_id', ids).order('ordem')) : [],
    idsRef.length ? todas((a, b) => supabaseAdmin.from('wvetro_tipologia_componentes').select('*').in('referencia_tipologia_id', idsRef).order('id').range(a, b)) : [],
    ler<any[]>(supabaseAdmin.from('configuracoes_precificacao').select('chave,valor').eq('empresa_id', empresa)),
    ler<any[]>(supabaseAdmin.from('configuracoes_gerais').select('chave,valor').eq('empresa_id', empresa).eq('chave', 'regra_sobra_orcamento')),
    ler<any[]>(supabaseAdmin.from('catalogo_custos_tecnicos').select('*').eq('empresa_id', empresa).eq('ativo', true)),
    todas((a, b) => supabaseAdmin.from('produtos').select('id,codigo,nome,categoria,unidade,unidade_origem,custo,custo_wvetro_ultimo,custo_wvetro_atualizado_em,preco,peso_kg_m,tamanho_barra_mm,tamanho_barra_mm_origem,dados_origem,ativo').eq('empresa_id', empresa).eq('ativo', true).not('codigo', 'is', null).order('id').range(a, b)),
  ])
  return {
    tipologia, engenharia_tipologia_formulas_corte: formulas, regras, referencias, produtos,
    configuracoes_precificacao: precificacao, configuracoes_gerais: gerais, catalogo_custos_tecnicos: catalogo,
    variaveis: vinculos.flatMap(v => {
      const x = variaveis.find(y => y.id === v.variavel_id)
      return x ? [{ chave: x.chave, label: x.label, ordem: v.ordem, obrigatorio: v.obrigatorio, ativo: v.ativo, opcoes: opcoes.filter(o => o.variavel_id === x.id).map(o => ({ chave: o.chave, label: o.label })) }] : []
    }),
  }
}

export async function GET(req: NextRequest) {
  const { u, erro } = await master(req)
  if (!u) return erro
  try {
    const id = req.nextUrl.searchParams.get('tipologiaId') || ''
    if (id) {
      if (!uuid.test(id)) return resposta({ error: 'Tipologia inválida.' }, 400)
      const d = await dadosTipologia(id, u.empresa_id)
      if (!d) return resposta({ error: 'Tipologia não encontrada.' }, 404)
      return resposta({
        ok: true, perguntas: d.variaveis.filter(v => v.ativo && v.chave !== 'folhas' && v.opcoes.length),
        vidros: [...new Set(d.referencias.filter((c: any) => c.tipo === 'vidro').map((c: any) => String(c.nome)))],
      })
    }
    const formulas = await ler<any[]>(supabaseAdmin.from('engenharia_tipologia_formulas_corte').select('tipologia_id').eq('ativo', true).eq('status', 'validada'))
    const tipologias = formulas.length ? await ler<any[]>(supabaseAdmin.from('tipologias').select('id,label').in('id', formulas.map(f => f.tipologia_id)).order('label')) : []
    // Quem pode ser o vendedor do teste: os vendedores cadastrados ou, se não houver, os usuários da empresa.
    const vendedores = await ler<any[]>(supabaseAdmin.from('comercial_beneficiarios').select('nome').eq('empresa_id', u.empresa_id).eq('tipo', 'vendedor').eq('ativo', true).order('nome'))
    const pessoas = vendedores.length ? vendedores : await ler<any[]>(supabaseAdmin.from('usuarios').select('nome').eq('empresa_id', u.empresa_id).order('nome'))
    return resposta({ ok: true, tipologias, vendedores: pessoas.map(p => p.nome), vendedoresCadastrados: vendedores.length > 0 })
  } catch (e) { console.error('testes GET', e); return resposta({ error: 'Não foi possível carregar os testes.' }, 500) }
}

// Amostras do W.Vetro já conferidas da porta de correr 4 folhas Suprema.
function amostraWvetro(chave: string, c: CenarioOrcamento, respostas: Record<string, string>) {
  if (chave !== 'l_suprema_porta_de_correr_04_folhas') return null
  const base = Object.values(comum.amostras as Record<string, any>).map(a => ({ ...a, opcoes: { largura_inferior_folha: 'perfil_su246', montante_mao_amigo: 'comum_reforco_externo', arremate: a.contramarco ? 'face_interna' : 'sem', ...(a.contramarco ? { perfil_contramarco: 'cm200', montagem_contramarco: 'conector_plastico' } : {}) } }))
  return [...base, ...Object.values(largo.amostras as Record<string, any>)].find(a =>
    a.largura === c.largura && a.altura === c.altura && a.contramarco === (c.contramarco === 'com') &&
    Object.entries(a.opcoes).every(([k, v]) => respostas[k] === v)) || null
}

export async function POST(req: NextRequest) {
  const { u, erro } = await master(req)
  if (!u) return erro
  try {
    const b = await req.json().catch(() => ({}))
    if (b?.teste === 'financeiro_pagar') return resposta({ ok: true, tipo: 'passos', titulo: 'Conta a pagar e fluxo de caixa', ...(await testarFinanceiroPagar()) })
    if (b?.teste === 'fluxo_completo') {
      const valor = Number(b.valor), comissaoPct = Number(b.comissao), venc = String(b.vencimento || '')
      if (!Number.isFinite(valor) || valor < 1 || valor > 10_000_000) return resposta({ error: 'Informe o valor da venda.' }, 400)
      if (!Number.isFinite(comissaoPct) || comissaoPct <= 0 || comissaoPct > 50) return resposta({ error: 'Informe a comissão, até 50%.' }, 400)
      if (venc && (!/^\d{4}-\d{2}-\d{2}$/.test(venc) || Number.isNaN(Date.parse(venc)))) return resposta({ error: 'Data de pagamento inválida.' }, 400)
      // Só a configuração (colunas e automações) é lida. Clientes, valores e obras de verdade não entram no teste.
      const da = (t: string) => ler<any[]>(supabaseAdmin.from(t).select('*').eq('empresa_id', u.empresa_id).order('ordem'))
      const [workflow_automacoes, setor_kanban_colunas, kanban_colunas, setores, medicao_colunas] = await Promise.all([da('workflow_automacoes'), da('setor_kanban_colunas'), da('kanban_colunas'), ler<any[]>(supabaseAdmin.from('setores').select('*')), ler<any[]>(supabaseAdmin.from('medicao_colunas').select('*').order('ordem'))])
      const r = await testarFluxoCompleto({ workflow_automacoes, setor_kanban_colunas, kanban_colunas, setores, medicao_colunas }, { vendedor: String(b.vendedor || '').slice(0, 80), valor: Math.round(valor * 100) / 100, comissaoPct, vencimentoComissao: venc || undefined })
      return resposta({ ok: true, tipo: 'fluxo', titulo: 'Fluxo completo da obra', ...r })
    }
    if (b?.teste !== 'orcamento') return resposta({ error: 'Teste não encontrado.' }, 400)
    const largura = Number(b.largura), altura = Number(b.altura), margem = Number(b.margem)
    if (!uuid.test(String(b.tipologiaId || ''))) return resposta({ error: 'Escolha a tipologia.' }, 400)
    if (![largura, altura].every(v => Number.isInteger(v) && v >= 200 && v <= 12000)) return resposta({ error: 'Informe largura e altura entre 200 e 12000 mm.' }, 400)
    if (!Number.isFinite(margem) || margem < 0 || margem > 1000) return resposta({ error: 'Informe uma margem entre 0 e 1000%.' }, 400)
    const dados = await dadosTipologia(String(b.tipologiaId), u.empresa_id)
    if (!dados) return resposta({ error: 'Tipologia não encontrada.' }, 404)
    const respostas: Record<string, string> = {}
    for (const v of dados.variaveis) { const r = b.respostas?.[v.chave]; if (v.opcoes.some(o => o.chave === r)) respostas[v.chave] = r }
    const cenario: CenarioOrcamento = {
      id: 'tela', nome: `${largura} × ${altura} mm, ${b.contramarco === 'com' ? 'com' : 'sem'} contramarco`, contramarco: b.contramarco === 'com' ? 'com' : 'sem',
      largura, altura, cor: String(b.cor || 'PRETO').slice(0, 60), vidro: String(b.vidro || '').slice(0, 120), margem_pct: margem, respostas,
    }
    const { chave } = await ler<any>(supabaseAdmin.from('tipologias').select('chave').eq('id', dados.tipologia.id).single())
    let r = await testarOrcamento(dados, cenario)
    const amostra = amostraWvetro(chave, cenario, r.perguntas.respostas)
    if (amostra) r = await testarOrcamento(dados, { ...cenario, wvetro: amostra })
    return resposta({ ok: true, tipo: 'orcamento', titulo: dados.tipologia.label, ...r })
  } catch (e) { console.error('testes POST', e); return resposta({ error: 'O teste parou com erro: ' + (e instanceof Error ? e.message : 'erro desconhecido') }, 500) }
}
