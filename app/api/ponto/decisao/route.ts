import { NextRequest } from 'next/server'
import { avisarDecisaoPonto, diaCurto } from '@/lib/pontoDecisaoAviso'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { ehMaster } from '@/lib/perfilAcesso'
import { autorizarAprovador, folhaDaPessoa } from '@/lib/rhPontoServer'
import { erroRH, okRH, textoRH, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Grava uma decisão nova. A batida original não é tocada.
export async function POST(req: NextRequest) {
  const a = await autorizarAprovador(req, true); if (a.negado) return a.negado
  try {
    const b = await req.json().catch(() => ({})), motivo = textoRH(b?.motivo, 300)
    if (!uuidRH(b?.marcacao_id)) return erroRH('Batida inválida.')
    if (b.decisao !== 'aprovada' && b.decisao !== 'recusada') return erroRH('Escolha aprovar ou recusar.')
    if (b.decisao === 'recusada' && motivo.length < 5) return erroRH('Escreva o motivo da recusa.')
    const m = await supabaseAdmin.from('rh_ponto_marcacoes').select('id,rh_pessoa_id,usuario_id,data_local').eq('empresa_id', a.u.empresa_id).eq('id', b.marcacao_id).maybeSingle()
    if (m.error) throw m.error
    if (!m.data) return erroRH('Batida não encontrada.', 404)
    if (m.data.usuario_id === a.u.id && !ehMaster(a.u.role)) return erroRH('Você não pode decidir sobre a sua própria batida.', 403)
    // O horário previsto é calculado aqui, nunca recebido da tela.
    const folha = await folhaDaPessoa(a.u.empresa_id, { id: '', rh_pessoa_id: m.data.rh_pessoa_id, usuario_id: m.data.usuario_id, desde: m.data.data_local, ativo: true, encerrado_em: null }, m.data.data_local.slice(0, 7))
    const item = folha.dias.flatMap(d => d.itens).find(i => i.id === m.data!.id)
    if (!item || item.status !== 'pendente') return erroRH('Esta batida não está pendente. Atualize a tela.', 409)
    const { error } = await supabaseAdmin.from('rh_ponto_decisoes').insert({ empresa_id: a.u.empresa_id, marcacao_id: m.data.id, decisao: b.decisao, motivo: motivo || null, considerado_min: b.decisao === 'aprovada' ? item.considerado : item.previsto, decidido_por_id: a.u.id, decidido_por_nome: a.u.nome })
    if (error) throw error
    await avisarDecisaoPonto(a.u.empresa_id, [m.data.usuario_id], a.u.id, b.decisao === 'aprovada' ? { title: 'Batida aprovada', body: `O RH aprovou a sua batida do dia ${diaCurto(m.data.data_local)}.` } : { title: 'Ponto ajustado', body: `O RH ajustou o seu ponto do dia ${diaCurto(m.data.data_local)}. Abra para ver o motivo.` })
    return okRH({}, 201)
  } catch (e) { console.error('Ponto decisão', e); return erroRH('Não foi possível gravar a decisão.', 500) }
}
