import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenantCentral as autenticarTenant } from '@/lib/atlasChatEntradaServer'
import { usuarioPodeAcaoServer } from '@/lib/acessoUsuarioServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const UUID = /^[a-f\d]{8}-([a-f\d]{4}-){3}[a-f\d]{12}$/i
const ok = (d: object) => NextResponse.json({ ok: true, ...d }, { headers: { 'Cache-Control': 'private, no-store' } })
const erro = (e: string, status = 400) => NextResponse.json({ error: e }, { status })
type Quem = NonNullable<Awaited<ReturnType<typeof autenticarTenant>>>

async function podeEditar(u: Quem) {
  if (u.role === 'master') return true
  const p = { usuarioId: u.id, role: u.role, empresaId: u.empresa_id, acaoId: 'comercial.orcamento.editar', minimo: 'edicao' as const }
  return (await Promise.all(['fazer-orcamento-msanfyvj', 'orcamentos'].map(setorId => usuarioPodeAcaoServer({ ...p, setorId })))).some(Boolean)
}
const registrar = async (u: Quem, orcamentoId: string, acao: string, detalhes?: string) => {
  const r = await supabaseAdmin.from('historico').insert({ empresa_id: u.empresa_id, orcamento_id: orcamentoId, usuario_id: u.id, usuario_nome: u.nome, acao, detalhes: detalhes || null })
  if (r.error) console.error('Histórico do pedido do grupo:', r.error.message)
}

/** Mensagens do grupo que não pareciam pedido e por isso não viraram card. */
export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return erro('Sessão inválida.', 401)
  try {
    if (!await podeEditar(u)) return ok({ conversas: [] })
    const r = await supabaseAdmin.from('atendimento_whatsapp_intakes').select('id,participante_nome,conteudo_bruto,ultima_mensagem_em,anexos')
      .eq('empresa_id', u.empresa_id).eq('status', 'conversa').gte('created_at', new Date(Date.now() - 7 * 864e5).toISOString()).order('created_at', { ascending: false }).limit(50)
    if (r.error) throw r.error
    return ok({ conversas: (r.data || []).map(x => ({ id: x.id, quem: x.participante_nome, texto: String(x.conteudo_bruto || '').replace(/^\[[^\]\n]{1,80}\]\s?/gm, '').trim().slice(0, 600), em: x.ultima_mensagem_em })) })
  } catch (e) { console.error('Pedido do grupo GET', e); return erro('Não foi possível carregar as mensagens do grupo.', 500) }
}

export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return erro('Sessão inválida.', 401)
  try {
    if (!await podeEditar(u)) return erro('Sem permissão para editar orçamentos.', 403)
    const b = await req.json().catch(() => ({})), id = String(b?.id || ''), agora = new Date().toISOString()
    if (!UUID.test(id)) return erro('Registro inválido.')
    const intakes = () => supabaseAdmin.from('atendimento_whatsapp_intakes')

    if (b.acao === 'criar_card' || b.acao === 'nao_e_pedido') {
      const mudanca = b.acao === 'criar_card'
        ? { status: 'erro', forcar_card: true, ai_status: 'pendente', ai_tentativas: 0, ai_proxima_tentativa_em: agora, updated_at: agora }
        : { status: 'dispensado', updated_at: agora }
      const r = await intakes().update(mudanca).eq('empresa_id', u.empresa_id).eq('id', id).eq('status', 'conversa').select('id').maybeSingle()
      if (r.error) throw r.error
      return r.data ? ok({}) : erro('Outra pessoa já resolveu esta mensagem.', 409)
    }

    const o = await supabaseAdmin.from('orcamentos').select('id,assumido_por_id,assumido_por_nome').eq('empresa_id', u.empresa_id).eq('id', id).maybeSingle()
    if (o.error) throw o.error
    if (!o.data) return erro('Orçamento não encontrado.', 404)

    if (b.acao === 'ler_de_novo') {
      const r = await intakes().update({ ai_status: 'erro', ai_tentativas: 0, ai_proxima_tentativa_em: agora, forcar_card: true, updated_at: agora })
        .eq('empresa_id', u.empresa_id).eq('orcamento_id', id).neq('ai_status', 'processando').select('id')
      if (r.error) throw r.error
      if (!r.data?.length) return erro('A leitura já está em andamento, ou este card não tem a mensagem original.', 409)
      await registrar(u, id, 'Pediu para a IA ler a mensagem do grupo de novo')
      return ok({})
    }

    const CAMPOS = 'assumido_por_id,assumido_por_nome,assumido_em,updated_at'
    const gravar = (d: object) => supabaseAdmin.from('orcamentos').update({ ...d, updated_at: agora }).eq('empresa_id', u.empresa_id).eq('id', id)
    if (b.acao === 'assumir') {
      if (o.data.assumido_por_id === u.id) return ok({ patch: {} })
      // Quem assume primeiro fica: a gravação só passa se o card ainda estiver livre. O Master pode passar para ele.
      let q = gravar({ assumido_por_id: u.id, assumido_por_nome: u.nome, assumido_em: agora })
      if (u.role !== 'master') q = q.is('assumido_por_id', null)
      const r = await q.select(CAMPOS).maybeSingle()
      if (r.error) throw r.error
      if (!r.data) return erro(`${o.data.assumido_por_nome || 'Outra pessoa'} já assumiu este orçamento.`, 409)
      await registrar(u, id, 'Assumiu o orçamento', o.data.assumido_por_nome ? `Antes estava com ${o.data.assumido_por_nome}` : undefined)
      return ok({ patch: r.data })
    }
    if (b.acao === 'soltar') {
      if (!o.data.assumido_por_id) return ok({ patch: { assumido_por_id: null, assumido_por_nome: null, assumido_em: null } })
      if (o.data.assumido_por_id !== u.id && u.role !== 'master') return erro(`Está com ${o.data.assumido_por_nome}.`, 409)
      const r = await gravar({ assumido_por_id: null, assumido_por_nome: null, assumido_em: null }).eq('assumido_por_id', o.data.assumido_por_id).select(CAMPOS).maybeSingle()
      if (r.error) throw r.error
      if (!r.data) return erro('O card mudou de mãos agora. Abra de novo.', 409)
      await registrar(u, id, 'Soltou o orçamento', `Estava com ${o.data.assumido_por_nome}`)
      return ok({ patch: r.data })
    }
    return erro('Ação inválida.')
  } catch (e) { console.error('Pedido do grupo POST', e); return erro('Não foi possível gravar. Tente de novo.', 500) }
}
