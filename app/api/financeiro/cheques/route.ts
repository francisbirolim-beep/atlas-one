import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { BUCKET_CHEQUES, podeConsultarCheques, podeMovimentarCheques } from '@/lib/financeiroChequesServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const data = /^\d{4}-\d{2}-\d{2}$/
const txt = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max)
const cab = { 'Cache-Control': 'private, no-store' }
const erro = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s, headers: cab })
const SITUACOES = ['em_carteira', 'depositado', 'compensado', 'devolvido', 'repassado', 'cancelado']
const CAMPOS = 'id,recebimento_id,cliente_id,cliente_nome,banco,agencia,conta,numero,emitente_nome,emitente_documento,valor,data_emissao,data_bom_para,status,data_deposito,data_compensacao,data_devolucao,motivo_status,conta_receber_reaberta_id,foto_frente_path,foto_verso_path,observacoes,criado_por_nome,created_at'

// Lista os cheques da empresa com links temporários das fotos.
export async function GET(req: NextRequest) {
  const u = await autenticarCompras(req)
  if (!u) return erro('Sessão expirada ou inválida.', 401)
  if (!(await podeConsultarCheques(u))) return erro('Sem permissão para consultar cheques.', 403)
  const p = req.nextUrl.searchParams
  const status = txt(p.get('status'), 20)
  const clienteId = txt(p.get('clienteId'), 40)
  const recebimentoId = txt(p.get('recebimentoId'), 40)
  const inicio = txt(p.get('inicio'), 10), fim = txt(p.get('fim'), 10)
  try {
    let q = supabaseAdmin.from('financeiro_cheques').select(CAMPOS).eq('empresa_id', u.empresa_id)
    if (status === 'aguardando') q = q.in('status', ['em_carteira', 'depositado'])
    else if (SITUACOES.includes(status)) q = q.eq('status', status)
    if (uuid.test(clienteId)) q = q.eq('cliente_id', clienteId)
    if (uuid.test(recebimentoId)) q = q.eq('recebimento_id', recebimentoId)
    if (data.test(inicio)) q = q.gte('data_bom_para', inicio)
    if (data.test(fim)) q = q.lte('data_bom_para', fim)
    const { data: cheques, error } = await q.order('data_bom_para', { ascending: true }).order('created_at', { ascending: true }).limit(1000)
    if (error) throw error
    const caminhos = [...new Set((cheques || []).flatMap(c => [c.foto_frente_path, c.foto_verso_path]).filter(Boolean) as string[])]
    const links = new Map<string, string>()
    for (let i = 0; i < caminhos.length; i += 100) {
      const { data: assinados } = await supabaseAdmin.storage.from(BUCKET_CHEQUES).createSignedUrls(caminhos.slice(i, i + 100), 900)
      for (const a of assinados || []) if (a.path && a.signedUrl) links.set(a.path, a.signedUrl)
    }
    const lista = (cheques || []).map(c => ({
      ...c,
      valor: Number(c.valor),
      foto_frente_url: c.foto_frente_path ? links.get(c.foto_frente_path) || null : null,
      foto_verso_url: c.foto_verso_path ? links.get(c.foto_verso_path) || null : null,
    }))
    return NextResponse.json({ ok: true, cheques: lista, podeMovimentar: await podeMovimentarCheques(u) }, { headers: cab })
  } catch (e) {
    console.error('cheques lista', e)
    return erro('Não foi possível consultar os cheques.', 500)
  }
}

// acao=situacao: depositar, compensar, devolver (reabre a dívida), repassar, voltar à carteira.
// acao=foto: incluir ou trocar a foto da frente ou do verso depois do recebimento.
export async function POST(req: NextRequest) {
  const u = await autenticarCompras(req)
  if (!u) return erro('Sessão expirada ou inválida.', 401)
  if (!(await podeMovimentarCheques(u))) return erro('Sem permissão para movimentar cheques.', 403)
  try {
    const b = await req.json()
    const id = txt(b.id, 40)
    if (!uuid.test(id)) return erro('Cheque inválido.')
    if (process.env.VERCEL_ENV === 'preview') return NextResponse.json({ ok: true, simulado: true }, { headers: cab })
    if (b.acao === 'foto') {
      const lado = b.lado === 'verso' ? 'verso' : 'frente'
      const path = txt(b.path, 300)
      if (!path.startsWith(u.empresa_id + '/')) return erro('Foto inválida.')
      const { data: atual, error: e1 } = await supabaseAdmin.from('financeiro_cheques').select('id,status').eq('empresa_id', u.empresa_id).eq('id', id).maybeSingle()
      if (e1) throw e1
      if (!atual) return erro('Cheque não encontrado.', 404)
      const campo = lado === 'verso' ? 'foto_verso_path' : 'foto_frente_path'
      const { error: e2 } = await supabaseAdmin.from('financeiro_cheques').update({ [campo]: path, updated_at: new Date().toISOString() }).eq('empresa_id', u.empresa_id).eq('id', id)
      if (e2) throw e2
      await supabaseAdmin.from('financeiro_cheques_historico').insert({ empresa_id: u.empresa_id, cheque_id: id, acao: 'foto_' + lado, status_anterior: atual.status, status_novo: atual.status, usuario_id: u.id, usuario_nome: u.nome })
      return NextResponse.json({ ok: true }, { headers: cab })
    }
    if (b.acao !== 'situacao') return erro('Ação inválida.')
    const status = txt(b.status, 20)
    if (!['em_carteira', 'depositado', 'compensado', 'devolvido', 'repassado'].includes(status)) return erro('Situação inválida.')
    const dia = txt(b.data, 10)
    if (dia && !data.test(dia)) return erro('Data inválida.')
    const { data: r, error } = await supabaseAdmin.rpc('atualizar_cheque_status_v1', {
      p_cheque_id: id, p_status: status, p_data: dia || null, p_motivo: txt(b.motivo, 500) || null,
      p_usuario_id: u.id, p_usuario_nome: u.nome,
    })
    if (error) {
      const msg = String(error.message || '')
      const conhecida = ['já está nesta situação', 'devolvido não muda', 'compensado só pode', 'Informe o motivo', 'não pode ser futura', 'não encontrado'].find(t => msg.includes(t))
      console.error('cheque situacao', error)
      return erro(conhecida ? msg : 'Não foi possível atualizar o cheque.', conhecida ? 409 : 500)
    }
    return NextResponse.json({ ok: true, ...(r || {}) }, { headers: cab })
  } catch (e) {
    console.error('cheques post', e)
    return erro('Não foi possível atualizar o cheque.', 500)
  }
}
