import { NextRequest } from 'next/server'
import { ehMaster } from '@/lib/perfilAcesso'
import { somarDias } from '@/lib/rhAfastamento'
import { mesFechado } from '@/lib/rhFechamentoServer'
import { dataValida, hojeBrasil } from '@/lib/rhJornada'
import { minutoLocal } from '@/lib/rhPonto'
import { autenticarPonto, autorizarAprovador } from '@/lib/rhPontoServer'
import { erroRH, okRH, textoRH, uuidRH } from '@/lib/rhRotaServer'
import { avisarDecisaoPonto, diaCurto } from '@/lib/pontoDecisaoAviso'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

function conferir(b: any): string {
  const hoje = hojeBrasil(), data = textoRH(b?.data, 10), hora = textoRH(b?.hora, 5)
  if (!dataValida(data) || !HORA.test(hora)) return 'Informe o dia e a hora.'
  if (data > hoje || data === hoje && Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3)) > minutoLocal(new Date().toISOString())) return 'Este horário ainda não chegou.'
  if (data < somarDias(hoje, -90)) return 'Este dia passou há mais de 90 dias. Fale com o RH.'
  return textoRH(b?.motivo, 300).length < 3 ? 'Escreva o motivo.' : ''
}
const donoDe = async (empresa: string, pessoa: string) => {
  const r = await supabaseAdmin.from('rh_ponto_participantes').select('usuario_id').eq('empresa_id', empresa).eq('rh_pessoa_id', pessoa).limit(20)
  if (r.error) throw r.error
  return (r.data || []).map(x => x.usuario_id as string)
}

// 'pedir' e 'cancelar': a própria pessoa. 'incluir': o RH lança direto, já aceita, com motivo.
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({})), rh = b?.acao === 'incluir'
  const a = rh ? await autorizarAprovador(req, true) : await autenticarPonto(req, true); if (a.negado) return a.negado
  try {
    if (!uuidRH(b?.id)) return erroRH('Pedido inválido. Atualize a tela.')
    let pessoa = b.pessoa as string
    if (rh) {
      if (!uuidRH(pessoa)) return erroRH('Colaborador inválido.')
      const donos = await donoDe(a.u.empresa_id, pessoa)
      if (!donos.length) return erroRH('Colaborador não encontrado.', 404)
      if (donos.includes(a.u.id) && !ehMaster(a.u.role)) return erroRH('Este ponto é seu. Outra pessoa precisa incluir.', 403)
    } else {
      const p = await supabaseAdmin.from('rh_ponto_participantes').select('rh_pessoa_id').eq('empresa_id', a.u.empresa_id).eq('usuario_id', a.u.id).eq('ativo', true).maybeSingle()
      if (p.error) throw p.error
      if (!p.data) return erroRH('Você ainda não participa do ponto. Fale com o RH.', 403)
      pessoa = p.data.rh_pessoa_id
      if (b.acao === 'cancelar') {
        const c = await supabaseAdmin.from('rh_ponto_ajustes').update({ situacao: 'cancelada' }).eq('empresa_id', a.u.empresa_id).eq('id', b.id).eq('rh_pessoa_id', pessoa).eq('situacao', 'pendente').select('id').maybeSingle()
        if (c.error) throw c.error
        return c.data ? okRH({}) : erroRH('O RH já respondeu este pedido. Atualize a tela.', 409)
      }
      if (b.acao !== 'pedir') return erroRH('Ação inválida.')
    }
    const erro = conferir(b); if (erro) return erroRH(erro)
    if (await mesFechado(a.u.empresa_id, pessoa, b.data)) return erroRH(rh ? 'A folha deste mês está fechada. Reabra antes de incluir.' : 'A folha deste mês já está fechada. Peça a correção na folha.', 409)
    const agora = new Date().toISOString()
    const { error } = await supabaseAdmin.from('rh_ponto_ajustes').insert({ id: b.id, empresa_id: a.u.empresa_id, rh_pessoa_id: pessoa, data: b.data, hora: b.hora, motivo: textoRH(b.motivo, 300), pedido_por_id: a.u.id, pedido_por_nome: a.u.nome, ...(rh ? { situacao: 'aceita', decidido_por_id: a.u.id, decidido_por_nome: a.u.nome, decidido_em: agora } : {}) })
    if (error) {
      if (error.code !== '23505') throw error
      const j = await supabaseAdmin.from('rh_ponto_ajustes').select('id').eq('empresa_id', a.u.empresa_id).eq('id', b.id).eq('pedido_por_id', a.u.id).maybeSingle()
      if (!j.data) return erroRH('Já existe um pedido para este dia e horário.', 409)
    } else if (rh) await avisarDecisaoPonto(a.u.empresa_id, await donoDe(a.u.empresa_id, pessoa), a.u.id, { title: 'Ponto ajustado', body: `O RH incluiu a batida das ${b.hora} do dia ${diaCurto(b.data)}.` })
    return okRH({}, 201)
  } catch (e) { console.error('Ponto ajuste POST', e); return erroRH('Não foi possível gravar. Tente de novo.', 500) }
}

export async function PATCH(req: NextRequest) {
  const a = await autorizarAprovador(req, true); if (a.negado) return a.negado
  try {
    const b = await req.json().catch(() => ({})), resposta = textoRH(b?.resposta, 300)
    if (!uuidRH(b?.id)) return erroRH('Pedido inválido.')
    if (b.decisao !== 'aceita' && b.decisao !== 'recusada') return erroRH('Escolha aceitar ou recusar.')
    if (b.decisao === 'recusada' && resposta.length < 5) return erroRH('Escreva o motivo da recusa.')
    const j = await supabaseAdmin.from('rh_ponto_ajustes').select('id,rh_pessoa_id,data').eq('empresa_id', a.u.empresa_id).eq('id', b.id).maybeSingle()
    if (j.error) throw j.error
    if (!j.data) return erroRH('Pedido não encontrado.', 404)
    if (!ehMaster(a.u.role) && (await donoDe(a.u.empresa_id, j.data.rh_pessoa_id)).includes(a.u.id)) return erroRH('Este pedido é seu. Outra pessoa precisa responder.', 403)
    if (b.decisao === 'aceita' && await mesFechado(a.u.empresa_id, j.data.rh_pessoa_id, j.data.data)) return erroRH('A folha deste mês está fechada. Reabra antes de aceitar.', 409)
    const r = await supabaseAdmin.from('rh_ponto_ajustes').update({ situacao: b.decisao, resposta: resposta || null, decidido_por_id: a.u.id, decidido_por_nome: a.u.nome, decidido_em: new Date().toISOString() }).eq('empresa_id', a.u.empresa_id).eq('id', b.id).eq('situacao', 'pendente').select('id').maybeSingle()
    if (r.error) throw r.error
    if (!r.data) return erroRH('Este pedido já foi respondido. Atualize a tela.', 409)
    await avisarDecisaoPonto(a.u.empresa_id, await donoDe(a.u.empresa_id, j.data.rh_pessoa_id).catch(() => []), a.u.id, b.decisao === 'aceita' ? { title: 'Ponto ajustado', body: `O RH aceitou o seu pedido do dia ${diaCurto(j.data.data)}.` } : { title: 'Pedido de ponto respondido', body: `O RH não aceitou o pedido do dia ${diaCurto(j.data.data)}. Abra para ver o motivo.` })
    return okRH({})
  } catch (e) { console.error('Ponto ajuste PATCH', e); return erroRH('Não foi possível gravar.', 500) }
}
