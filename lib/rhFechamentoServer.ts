import { codigoDaFolha, faltaParaFechar } from '@/lib/rhFechamento'
import { limitesMes } from '@/lib/rhPonto'
import { montarEspelho, pessoasDoPonto, type Participante } from '@/lib/rhPontoServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const noMes = (p: Participante, mes: string) => { const { inicio, fim } = limitesMes(mes); return p.desde <= fim && (p.ativo || !p.encerrado_em || p.encerrado_em.slice(0, 10) >= inicio) }
export type ResultadoFechar = { ok: true } | { ok: false; falta: string[] }

export async function fecharFolha(empresaId: string, p: Participante, mes: string, por: { id: string | null; nome: string }): Promise<ResultadoFechar> {
  const ja = await supabaseAdmin.from('rh_ponto_folhas').select('versao,situacao').eq('empresa_id', empresaId).eq('rh_pessoa_id', p.rh_pessoa_id).eq('mes', mes).order('versao', { ascending: false }).limit(1).maybeSingle()
  if (ja.error) throw ja.error
  if (ja.data?.situacao === 'fechada') return { ok: true }
  const conteudo = await montarEspelho(empresaId, p, mes), falta = conteudo.folha.dias.length ? faltaParaFechar(conteudo.folha) : ['Nenhum dia neste mês']
  if (falta.length) return { ok: false, falta }
  const { error } = await supabaseAdmin.from('rh_ponto_folhas').insert({ empresa_id: empresaId, rh_pessoa_id: p.rh_pessoa_id, usuario_id: p.usuario_id, mes, versao: (ja.data?.versao || 0) + 1, conteudo, codigo: codigoDaFolha(conteudo.folha), fechada_por_id: por.id, fechada_por_nome: por.nome })
  // Outra pessoa fechou no mesmo instante: vale a dela.
  if (error && error.code !== '23505') throw error
  return { ok: true }
}
export async function fecharMesDeTodos(mes: string) {
  const { data, error } = await supabaseAdmin.from('rh_ponto_participantes').select('empresa_id').limit(5000)
  if (error) throw error
  for (const empresa of Array.from(new Set((data || []).map(x => x.empresa_id as string)))) for (const p of await pessoasDoPonto(empresa)) {
    if (!noMes(p, mes)) continue
    try { await fecharFolha(empresa, p, mes, { id: null, nome: 'Fechamento automático' }) } catch (e) { console.error('Ponto fechamento', p.rh_pessoa_id, e) }
  }
}
/** Folha fechada trava pedido e inclusão naquele mês: primeiro o RH reabre, com motivo. */
export async function mesFechado(empresaId: string, pessoa: string, data: string) {
  const r = await supabaseAdmin.from('rh_ponto_folhas').select('id').eq('empresa_id', empresaId).eq('rh_pessoa_id', pessoa).eq('mes', data.slice(0, 7)).eq('situacao', 'fechada').maybeSingle()
  if (r.error) throw r.error
  return Boolean(r.data)
}
