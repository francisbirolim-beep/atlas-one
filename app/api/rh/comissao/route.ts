import { NextRequest } from 'next/server'
import { validarFaixas, type Faixa } from '@/lib/comissaoMotor'
import { diaPagamentoComissao } from '@/lib/comissaoServer'
import { chaveDiaComissao, diaValido, mesValido } from '@/lib/comissaoPagamento'
import { autorizarRH, erroRH, okRH, uuidRH } from '@/lib/rhRotaServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function situacao(empresaId: string, pessoaId: string) {
  const p = await db.from('rh_pessoas').select('id,nome,tipo,ativo,usuario_id').eq('empresa_id', empresaId).eq('id', pessoaId).maybeSingle()
  if (p.error) throw p.error
  if (!p.data) return null
  const b = await db.from('comercial_beneficiarios').select('id,usuario_id,pagar_no_holerite').eq('empresa_id', empresaId).eq('tipo', 'vendedor').eq('rh_pessoa_id', pessoaId).maybeSingle()
  if (b.error) throw b.error
  const r = b.data ? await db.from('comercial_politicas_comissao').select('id,inicio,fim,estado,base,gatilho,modo,faixas').eq('empresa_id', empresaId).eq('beneficiario_id', b.data.id).order('inicio', { ascending: false }).limit(100) : null
  if (r?.error) throw r.error
  return { pessoa: p.data, vendedor: b.data, regras: r?.data || [] }
}
const auditar = async (empresa: string, id: string, acao: string, dados: unknown, usuario: string) => {
  const r = await db.from('comercial_comissao_auditoria').insert({ empresa_id: empresa, entidade: 'politica', entidade_id: id, acao, dados, usuario_id: usuario })
  if (r.error) console.error('Comissão no RH: histórico não gravado', r.error.message)
}

// Comissão é do Master, mesmo para quem edita o RH: a tela se esconde quando permitido=false.
export async function GET(req: NextRequest) {
  const a = await autorizarRH(req, false); if (a.negado) return a.negado
  if (a.u.role !== 'master') return okRH({ permitido: false })
  const id = req.nextUrl.searchParams.get('pessoa')
  if (!uuidRH(id)) return erroRH('Colaborador inválido.')
  try {
    const s = await situacao(a.u.empresa_id, id)
    if (!s) return erroRH('Colaborador não encontrado.', 404)
    return okRH({ permitido: true, temLogin: !!s.pessoa.usuario_id, vendedor: !!s.vendedor, noHolerite: s.vendedor?.pagar_no_holerite === true, regras: s.regras, diaPagamento: await diaPagamentoComissao(a.u.empresa_id) })
  } catch (e) { console.error('RH comissão GET', e); return erroRH('Não foi possível carregar a comissão.', 500) }
}

export async function POST(req: NextRequest) {
  const a = await autorizarRH(req, true); if (a.negado) return a.negado
  if (a.u.role !== 'master') return erroRH('Só o Master define comissão.', 403)
  const E = a.u.empresa_id
  try {
    const b = await req.json().catch(() => null)
    if (!uuidRH(b?.rh_pessoa_id)) return erroRH('Colaborador inválido.')
    if (b.acao === 'forma') {
      if (typeof b.noHolerite !== 'boolean') return erroRH('Escolha como a comissão é paga.')
      const s = await situacao(E, b.rh_pessoa_id)
      if (!s?.vendedor) return erroRH('Defina a comissão dele primeiro.', 409)
      const r = await db.from('comercial_beneficiarios').update({ pagar_no_holerite: b.noHolerite }).eq('empresa_id', E).eq('id', s.vendedor.id)
      if (r.error) throw r.error
      await auditar(E, s.vendedor.id, 'forma_pagamento', { noHolerite: b.noHolerite }, a.u.id)
      return okRH({})
    }
    if (!mesValido(b.mes)) return erroRH('Informe a partir de qual mês vale.')
    const parar = b.acao === 'parar', inicio = b.mes + '-01'
    if (!parar) {
      const err = validarFaixas(b.faixas as Faixa[]); if (err) return erroRH(err)
      if (!['faixa_total', 'marginal'].includes(b.modo)) return erroRH('Escolha como o percentual é aplicado.')
      if (!diaValido(b.diaPagamento)) return erroRH('Informe o dia do pagamento, de 1 a 28.')
    }
    const s = await situacao(E, b.rh_pessoa_id)
    if (!s) return erroRH('Colaborador não encontrado.', 404)
    if (!parar && (!s.pessoa.ativo || s.pessoa.tipo !== 'funcionario')) return erroRH('Só funcionário ativo pode ser vendedor aqui.')
    if (!parar && !s.pessoa.usuario_id) return erroRH('Ligue primeiro o login dele ao RH, na faixa azul da lista de funcionários.', 409)
    if (s.vendedor && s.pessoa.usuario_id && s.vendedor.usuario_id !== s.pessoa.usuario_id) return erroRH('Este vendedor foi cadastrado com outro login. Confira em Comercial, Vendedores e parceiros.', 409)
    let vendedorId = s.vendedor?.id as string | undefined
    if (vendedorId) {
      const j = await db.from('comercial_apuracoes_comissao').select('competencia').eq('empresa_id', E).eq('beneficiario_id', vendedorId).neq('estado', 'cancelada').gte('competencia', b.mes).order('competencia', { ascending: false }).limit(1)
      if (j.error) throw j.error
      if (j.data?.length) return erroRH(`Já existe comissão registrada em ${j.data[0].competencia.split('-').reverse().join('/')}. Escolha um mês depois desse.`, 409)
    }
    const valendo = s.regras.filter(r => r.estado === 'aprovada' && (!r.fim || r.fim > inicio))
    if (valendo.some(r => r.inicio > inicio)) return erroRH('Já existe uma regra começando depois desse mês. Escolha o mês dela ou um posterior.', 409)
    // Encurta a regra anterior sem encerrar: o mês que ela cobriu ainda pode estar para ser calculado.
    const cortar = async () => { for (const r of valendo.filter(r => r.inicio < inicio)) { const x = await db.from('comercial_politicas_comissao').update({ fim: inicio }).eq('empresa_id', E).eq('id', r.id).eq('estado', 'aprovada'); if (x.error) throw x.error; await auditar(E, r.id, 'fim_definido', { fim: inicio }, a.u.id) } }
    const mesma = s.regras.find(r => r.inicio === inicio)
    if (parar) {
      if (!valendo.length) return erroRH('Não há comissão valendo nesse mês.', 409)
      await cortar()
      if (mesma?.estado === 'aprovada') { const x = await db.from('comercial_politicas_comissao').update({ estado: 'encerrada' }).eq('empresa_id', E).eq('id', mesma.id); if (x.error) throw x.error; await auditar(E, mesma.id, 'encerrada', { mes: b.mes }, a.u.id) }
      return okRH({})
    }
    if (!vendedorId) {
      const n = await db.from('comercial_beneficiarios').insert({ empresa_id: E, tipo: 'vendedor', categoria: 'funcionario', nome: s.pessoa.nome, usuario_id: s.pessoa.usuario_id, rh_pessoa_id: s.pessoa.id, criado_por: a.u.id }).select('id').single()
      if (n.error?.code === '23505') return erroRH('Este login já é vendedor em outro cadastro. Confira em Comercial, Vendedores e parceiros.', 409)
      if (n.error) throw n.error
      vendedorId = n.data.id as string
    }
    const faixas = (b.faixas as Faixa[]).map(f => ({ deCentavos: f.deCentavos, ateCentavos: f.ateCentavos, bps: f.bps }))
    const dados = { base: 'valor_venda', gatilho: 'venda', modo: b.modo, faixas, fim: null }
    // Primeiro como rascunho: se algo falhar no meio, nada é calculado errado e salvar de novo conclui.
    const g = mesma ? await db.from('comercial_politicas_comissao').update({ ...dados, estado: 'rascunho' }).eq('empresa_id', E).eq('id', mesma.id).select('id').single()
      : await db.from('comercial_politicas_comissao').insert({ ...dados, empresa_id: E, beneficiario_id: vendedorId, inicio, estado: 'rascunho', criado_por: a.u.id }).select('id').single()
    if (g.error) throw g.error
    await cortar()
    const dia = await db.from('configuracoes_gerais').upsert({ chave: chaveDiaComissao(E), valor: String(b.diaPagamento), empresa_id: E, updated_at: new Date().toISOString() }, { onConflict: 'chave' })
    if (dia.error) throw dia.error
    const ok = await db.from('comercial_politicas_comissao').update({ estado: 'aprovada', aprovado_por: a.u.id, aprovado_em: new Date().toISOString() }).eq('empresa_id', E).eq('id', g.data.id)
    if (ok.error) throw ok.error
    await auditar(E, g.data.id, 'aprovada', { origem: 'rh', inicio, modo: b.modo, faixas, diaPagamento: b.diaPagamento }, a.u.id)
    return okRH({})
  } catch (e) { console.error('RH comissão POST', e); return erroRH('Não foi possível salvar a comissão. Tente de novo.', 500) }
}
