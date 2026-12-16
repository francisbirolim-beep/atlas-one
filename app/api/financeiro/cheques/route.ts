import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { BUCKET_CHEQUES, podeConsultarCheques, podeMovimentarCheques } from '@/lib/financeiroChequesServer'
import { avisoRecebivel } from '@/lib/financeiroCheques'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const data = /^\d{4}-\d{2}-\d{2}$/
const txt = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max)
const cab = { 'Cache-Control': 'private, no-store' }
const erro = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s, headers: cab })
const SITUACOES = ['em_aberto', 'depositado', 'compensado', 'devolvido', 'cancelado']
const CAMPOS = 'id,tipo,recebimento_origem_id,recebimento_id,cliente_id,cliente_nome,alocacoes,banco,agencia,conta,numero,emitente_nome,emitente_documento,valor,data_recebido,data_emissao,data_bom_para,status,data_deposito,data_compensacao,data_devolucao,motivo_status,foto_frente_path,foto_verso_path,observacoes,criado_por_nome,created_at'

function hojeSP() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}

// Lista cheques e boletos da empresa com links temporários dos arquivos.
// ?resumo=1 devolve só a contagem de avisos (depositar hoje / conferir no extrato).
export async function GET(req: NextRequest) {
  const u = await autenticarCompras(req)
  if (!u) return erro('Sessão expirada ou inválida.', 401)
  if (!(await podeConsultarCheques(u))) return erro('Sem permissão para consultar cheques e boletos.', 403)
  const p = req.nextUrl.searchParams
  const hoje = hojeSP()
  try {
    if (p.get('resumo') === '1') {
      const { data: pend, error } = await supabaseAdmin.from('financeiro_recebiveis').select('tipo,status,valor,data_bom_para,data_deposito')
        .eq('empresa_id', u.empresa_id).in('status', ['em_aberto', 'depositado']).limit(5000)
      if (error) throw error
      const resumo = { depositar: 0, conferir: 0, pendentes: (pend || []).length, valorPendente: 0 }
      for (const r of pend || []) {
        resumo.valorPendente += Number(r.valor)
        const a = avisoRecebivel(r, hoje)
        if (a) resumo[a]++
      }
      resumo.valorPendente = Math.round(resumo.valorPendente * 100) / 100
      return NextResponse.json({ ok: true, ...resumo }, { headers: cab })
    }
    const status = txt(p.get('status'), 20)
    const tipo = txt(p.get('tipo'), 10)
    const clienteId = txt(p.get('clienteId'), 40)
    let q = supabaseAdmin.from('financeiro_recebiveis').select(CAMPOS).eq('empresa_id', u.empresa_id)
    if (status === 'pendentes' || status === 'avisos') q = q.in('status', ['em_aberto', 'depositado'])
    else if (SITUACOES.includes(status)) q = q.eq('status', status)
    if (tipo === 'cheque' || tipo === 'boleto') q = q.eq('tipo', tipo)
    if (uuid.test(clienteId)) q = q.eq('cliente_id', clienteId)
    const { data: lista0, error } = await q.order('data_bom_para', { ascending: true }).order('created_at', { ascending: true }).limit(1000)
    if (error) throw error
    let lista = (lista0 || []).map(r => ({ ...r, valor: Number(r.valor), aviso: avisoRecebivel(r, hoje) }))
    if (status === 'avisos') lista = lista.filter(r => r.aviso)
    // Documentos das parcelas para mostrar o que cada cheque/boleto paga.
    const contaIds = [...new Set(lista.flatMap(r => (Array.isArray(r.alocacoes) ? r.alocacoes : []).map((a: any) => a.conta_receber_id)))].filter(x => uuid.test(String(x)))
    const docs = new Map<string, string>()
    for (let i = 0; i < contaIds.length; i += 80) {
      const { data: cs } = await supabaseAdmin.from('financeiro_contas_receber').select('id,documento,parcela,total_parcelas').eq('empresa_id', u.empresa_id).in('id', contaIds.slice(i, i + 80))
      for (const c of cs || []) docs.set(c.id, c.documento || `Parcela ${c.parcela}/${c.total_parcelas}`)
    }
    const caminhos = [...new Set(lista.flatMap(c => [c.foto_frente_path, c.foto_verso_path]).filter(Boolean) as string[])]
    const links = new Map<string, string>()
    for (let i = 0; i < caminhos.length; i += 100) {
      const { data: assinados } = await supabaseAdmin.storage.from(BUCKET_CHEQUES).createSignedUrls(caminhos.slice(i, i + 100), 900)
      for (const a of assinados || []) if (a.path && a.signedUrl) links.set(a.path, a.signedUrl)
    }
    const itens = lista.map(c => ({
      ...c,
      parcelas: (Array.isArray(c.alocacoes) ? c.alocacoes : []).map((a: any) => ({ documento: docs.get(a.conta_receber_id) || 'Parcela', valor: Number(a.valor) })),
      foto_frente_url: c.foto_frente_path ? links.get(c.foto_frente_path) || null : null,
      foto_verso_url: c.foto_verso_path ? links.get(c.foto_verso_path) || null : null,
    }))
    return NextResponse.json({ ok: true, itens, hoje, podeMovimentar: await podeMovimentarCheques(u) }, { headers: cab })
  } catch (e) {
    console.error('recebiveis lista', e)
    return erro('Não foi possível consultar cheques e boletos.', 500)
  }
}

// acao=situacao: depositei, compensou (faz a baixa), voltou/devolvido, cancelado (boleto), voltar a em aberto.
// acao=foto: incluir ou trocar a foto/arquivo depois do registro.
export async function POST(req: NextRequest) {
  const u = await autenticarCompras(req)
  if (!u) return erro('Sessão expirada ou inválida.', 401)
  if (!(await podeMovimentarCheques(u))) return erro('Sem permissão para movimentar cheques e boletos.', 403)
  try {
    const b = await req.json()
    const id = txt(b.id, 40)
    if (!uuid.test(id)) return erro('Cheque/boleto inválido.')
    if (process.env.VERCEL_ENV === 'preview') return NextResponse.json({ ok: true, simulado: true }, { headers: cab })
    if (b.acao === 'foto') {
      const lado = b.lado === 'verso' ? 'verso' : 'frente'
      const path = txt(b.path, 300)
      if (!path.startsWith(u.empresa_id + '/')) return erro('Arquivo inválido.')
      const { data: atual, error: e1 } = await supabaseAdmin.from('financeiro_recebiveis').select('id,status').eq('empresa_id', u.empresa_id).eq('id', id).maybeSingle()
      if (e1) throw e1
      if (!atual) return erro('Cheque/boleto não encontrado.', 404)
      const campo = lado === 'verso' ? 'foto_verso_path' : 'foto_frente_path'
      const { error: e2 } = await supabaseAdmin.from('financeiro_recebiveis').update({ [campo]: path, updated_at: new Date().toISOString() }).eq('empresa_id', u.empresa_id).eq('id', id)
      if (e2) throw e2
      await supabaseAdmin.from('financeiro_recebiveis_historico').insert({ empresa_id: u.empresa_id, recebivel_id: id, acao: 'arquivo_' + lado, status_anterior: atual.status, status_novo: atual.status, usuario_id: u.id, usuario_nome: u.nome })
      return NextResponse.json({ ok: true }, { headers: cab })
    }
    if (b.acao !== 'situacao') return erro('Ação inválida.')
    const status = txt(b.status, 20)
    if (!SITUACOES.includes(status)) return erro('Situação inválida.')
    const dia = txt(b.data, 10)
    if (dia && !data.test(dia)) return erro('Data inválida.')
    const { data: r, error } = await supabaseAdmin.rpc('atualizar_recebivel_status_v1', {
      p_recebivel_id: id, p_status: status, p_data: dia || null, p_motivo: txt(b.motivo, 500) || null,
      p_usuario_id: u.id, p_usuario_nome: u.nome,
    })
    if (error) {
      const msg = String(error.message || '')
      const conhecida = ['Já está nesta situação', 'já foi encerrado', 'Situação inválida', 'Para cheque use', 'Informe o motivo', 'não pode ser futura', 'não encontrado', 'saldo em aberto suficiente'].some(t => msg.includes(t))
      console.error('recebivel situacao', error)
      return erro(conhecida ? msg : 'Não foi possível atualizar.', conhecida ? 409 : 500)
    }
    return NextResponse.json({ ok: true, ...(r || {}) }, { headers: cab })
  } catch (e) {
    console.error('recebiveis post', e)
    return erro('Não foi possível atualizar.', 500)
  }
}
