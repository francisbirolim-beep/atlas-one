import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant, type UsuarioTenant } from '@/lib/tenantServer'
import { usuarioPodeAcaoServer } from '@/lib/acessoUsuarioServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'

export const dynamic = 'force-dynamic'
const uuid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
const resp = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
const permitido = (u: UsuarioTenant, editar: boolean) => usuarioPodeAcaoServer({ usuarioId: u.id, role: u.role, empresaId: u.empresa_id, setorId: 'orcamentos', acaoId: editar ? 'comercial.pedido_orcamento.editar' : 'comercial.pedido_orcamento.consultar', minimo: editar ? 'edicao' : 'consulta' })
async function ler(empresaId: string, id: string) {
  const [o, v] = await Promise.all([
    db.from('orcamentos').select('id,vendedor_id,revisao_atual').eq('empresa_id', empresaId).eq('id', id).maybeSingle(),
    db.from('vendas_obras').select('id').eq('empresa_id', empresaId).eq('orcamento_id', id).is('excluida_em', null).limit(1),
  ])
  if (o.error || v.error) throw o.error || v.error
  return o.data ? { ...o.data, vendido: !!v.data?.length } : null
}

// Sem orcamentoId devolve só a lista, para o orçamento que ainda vai ser criado.
export async function GET(req: NextRequest) {
  try {
    const u = await autenticarTenant(req)
    if (!u) return resp({ error: 'Sessão inválida.' }, 401)
    if (!await permitido(u, false)) return resp({ error: 'Acesso indisponível.' }, 403)
    const id = req.nextUrl.searchParams.get('orcamentoId')
    if (id !== null && !uuid(id)) return resp({ error: 'Orçamento inválido.' }, 400)
    const o = id ? await ler(u.empresa_id, id) : null
    if (id && !o) return resp({ error: 'Orçamento não encontrado.' }, 404)
    const [us, be, rh] = await Promise.all([
      db.from('usuarios').select('id,nome,cargo').eq('empresa_id', u.empresa_id).order('nome').limit(1000),
      db.from('comercial_beneficiarios').select('usuario_id').eq('empresa_id', u.empresa_id).eq('tipo', 'vendedor').eq('ativo', true).limit(1000),
      db.from('rh_pessoas').select('usuario_id').eq('empresa_id', u.empresa_id).eq('ativo', false).not('usuario_id', 'is', null).limit(1000),
    ])
    if (us.error || be.error || rh.error) throw us.error || be.error || rh.error
    const cadastrados = new Set((be.data || []).map(b => b.usuario_id)), sairam = new Set((rh.data || []).map(p => p.usuario_id))
    const vendedores = (us.data || []).filter(x => x.id === o?.vendedor_id || !sairam.has(x.id)).map(x => ({ id: x.id, nome: x.nome, cargo: x.cargo, cadastrado: cadastrados.has(x.id) }))
      .sort((a, b) => Number(b.cadastrado) - Number(a.cadastrado))
    return resp({ vendedores, vendedorId: o?.vendedor_id || null, vendido: o?.vendido || false, sugerido: cadastrados.has(u.id) ? u.id : null, editavel: (!o || (o.revisao_atual === true && !o.vendido)) && await permitido(u, true) })
  } catch (e) { console.error('Vendedor do orçamento GET', e); return resp({ error: 'Não foi possível consultar os vendedores.' }, 503) }
}

export async function POST(req: NextRequest) {
  try {
    const u = await autenticarTenant(req)
    if (!u) return resp({ error: 'Sessão inválida.' }, 401)
    if (!await permitido(u, true)) return resp({ error: 'Sem permissão para alterar o vendedor.' }, 403)
    if (process.env.VERCEL_ENV === 'preview') return resp({ error: 'Prévia somente para consulta.' }, 403)
    const b = await req.json().catch(() => null)
    if (!uuid(b?.orcamentoId) || !(b.vendedorId === null || uuid(b.vendedorId))) return resp({ error: 'Dados inválidos.' }, 400)
    const o = await ler(u.empresa_id, b.orcamentoId)
    if (!o) return resp({ error: 'Orçamento não encontrado.' }, 404)
    if (o.vendido) return resp({ error: 'Venda já confirmada. O vendedor é corrigido em Comissões, no vínculo da obra.' }, 409)
    if (o.revisao_atual !== true) return resp({ error: 'Esta é uma revisão antiga do orçamento.' }, 409)
    if (b.vendedorId) {
      const v = await db.from('usuarios').select('id').eq('empresa_id', u.empresa_id).eq('id', b.vendedorId).maybeSingle()
      if (v.error) throw v.error
      if (!v.data) return resp({ error: 'Vendedor inválido.' }, 422)
    }
    const r = await db.from('orcamentos').update({ vendedor_id: b.vendedorId }).eq('empresa_id', u.empresa_id).eq('id', o.id).select('id').maybeSingle()
    if (r.error?.code === '23514') return resp({ error: r.error.message }, 409)
    if (r.error || !r.data) throw r.error || Error('sem linha')
    return resp({ ok: true, vendedorId: b.vendedorId })
  } catch (e) { console.error('Vendedor do orçamento POST', e); return resp({ error: 'Não foi possível salvar o vendedor.' }, 503) }
}
