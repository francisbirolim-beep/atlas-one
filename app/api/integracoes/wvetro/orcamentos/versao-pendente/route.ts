import { NextRequest, NextResponse } from 'next/server'
import { autenticarUsuarioWVetro } from '@/lib/wvetroAcessoServer'
import { usuarioPodeAcaoServer } from '@/lib/acessoUsuarioServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { aplicarVersaoPendente, descartarVersaoPendente, resumoVersaoPendente } from '@/lib/wvetroVersaoPendente'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const resposta = (corpo: unknown, status = 200) =>
  NextResponse.json(corpo, { status, headers: { 'Cache-Control': 'no-store' } })

// Versão nova do W.Vetro guardada depois da conferência: consultar, aceitar ou descartar.
// Mesma permissão da sincronização do Cliente 360 (edição de orçamento).
export async function POST(req: NextRequest) {
  const usuario = await autenticarUsuarioWVetro(req)
  if (!usuario) return resposta({ error: 'Sessão inválida ou sem acesso à integração W.Vetro.' }, 401)
  const permitido = await usuarioPodeAcaoServer({
    usuarioId: usuario.id, role: usuario.role, empresaId: usuario.empresa_id,
    setorId: 'fazer-orcamento-msanfyvj', acaoId: 'comercial.orcamento.editar', minimo: 'edicao',
  })
  if (!permitido) return resposta({ error: 'Sem permissão para alterar orçamentos W.Vetro.' }, 403)

  const body = await req.json().catch(() => ({})) as Record<string, unknown>
  const orcamentoId = String(body.orcamentoId || '').trim()
  const acao = String(body.acao || 'consultar')
  if (!/^[a-f0-9-]{36}$/i.test(orcamentoId)) return resposta({ error: 'Orçamento inválido.' }, 400)
  if (!['consultar', 'aceitar', 'descartar'].includes(acao)) return resposta({ error: 'Ação desconhecida.' }, 400)

  try {
    const { data: orcamento, error } = await supabaseAdmin.from('orcamentos')
      .select('id,itens,valor_estimado,wvetro_fluxo,updated_at')
      .eq('id', orcamentoId).eq('empresa_id', usuario.empresa_id).eq('revisao_atual', true).maybeSingle()
    if (error) throw error
    if (!orcamento) return resposta({ error: 'Orçamento não encontrado.' }, 404)
    const resumo = resumoVersaoPendente(orcamento)
    if (acao === 'consultar') return resposta({ ok: true, resumo })
    if (!resumo) return resposta({ error: 'Não há versão nova do W.Vetro para este orçamento.' }, 409)
    // O cliente precisa ter visto a mesma versão que está sendo aceita.
    const hashVisto = String(body.payloadHash || '')
    const hashAtual = String((orcamento.wvetro_fluxo as any)?.versao_pendente?.payload_hash || '')
    if (!hashVisto || hashVisto !== hashAtual) return resposta({ error: 'Chegou outra versão do W.Vetro. Abra de novo para conferir.' }, 409)

    const quem = { id: usuario.id, nome: usuario.nome }
    const patch = acao === 'aceitar'
      ? aplicarVersaoPendente(orcamento, quem)
      : { wvetro_fluxo: descartarVersaoPendente(orcamento.wvetro_fluxo, quem) }
    let escrita = supabaseAdmin.from('orcamentos').update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', orcamento.id).eq('empresa_id', usuario.empresa_id)
    escrita = orcamento.updated_at ? escrita.eq('updated_at', orcamento.updated_at) : escrita.is('updated_at', null)
    const { data: salvo, error: erroSalvar } = await escrita.select('id').maybeSingle()
    if (erroSalvar) throw erroSalvar
    if (!salvo) return resposta({ error: 'O orçamento foi alterado por outra pessoa agora. Abra de novo.' }, 409)
    return resposta({
      ok: true,
      acao,
      mensagem: acao === 'aceitar'
        ? 'Versão nova do W.Vetro aceita. Esquadrias que não mudaram continuam conferidas.'
        : 'Versão nova do W.Vetro descartada. O orçamento continua como estava.',
    })
  } catch (e) {
    console.error('[versao pendente W.Vetro]', e)
    return resposta({ error: e instanceof Error ? e.message : 'Falha ao tratar a versão do W.Vetro.' }, 500)
  }
}
