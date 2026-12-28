// Comissão que entra no holerite: só de quem está marcado para receber por ele, e só o que ainda não foi pago.
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { calcularComissao } from '@/lib/comissaoServer'

export type ComissaoHolerite = { situacao: 'nenhuma' | 'separada' | 'aprovada' | 'pendente'; centavos: number; apuracaoIds: string[] }

export async function comissaoParaHolerite(empresaId: string, pessoaId: string, competencia: string): Promise<ComissaoHolerite> {
  const nada = (situacao: ComissaoHolerite['situacao']): ComissaoHolerite => ({ situacao, centavos: 0, apuracaoIds: [] })
  const b = await db.from('comercial_beneficiarios').select('id,pagar_no_holerite').eq('empresa_id', empresaId).eq('tipo', 'vendedor').eq('rh_pessoa_id', pessoaId).eq('ativo', true).maybeSingle()
  if (b.error) throw b.error
  if (!b.data) return nada('nenhuma')
  if (!b.data.pagar_no_holerite) return nada('separada')
  const r = await db.from('comercial_apuracoes_comissao').select('id,competencia,valor_centavos,estado,conta_pagar_id,holerite_id').eq('empresa_id', empresaId).eq('beneficiario_id', b.data.id).neq('estado', 'cancelada').lte('competencia', competencia).limit(1000)
  if (r.error) throw r.error
  // Mês anterior que ficou sem pagar (complemento, estorno) entra junto.
  const abertas = (r.data || []).filter(x => !x.conta_pagar_id && !x.holerite_id && x.estado !== 'paga')
  let centavos = abertas.reduce((s, x) => s + Number(x.valor_centavos), 0), pendente = abertas.some(x => x.estado !== 'aprovada')
  if (!(r.data || []).some(x => x.competencia === competencia)) {
    const v = await calcularComissao(empresaId, b.data.id, competencia)
    if (v.suportada && v.calc.estado === 'calculada' && v.calc.comissaoCentavos) { centavos += v.calc.comissaoCentavos; pendente = true }
  }
  if (!centavos && !abertas.length) return nada('nenhuma')
  return { situacao: pendente ? 'pendente' : 'aprovada', centavos, apuracaoIds: abertas.filter(x => x.estado === 'aprovada').map(x => x.id as string) }
}

/** Reserva as comissões para este holerite. Se alguma já foi paga em outro, desfaz e devolve false. */
export async function reservarComissoes(empresaId: string, pessoaId: string, holeriteId: string, ids: string[]) {
  if (!ids.length) return true
  const b = await db.from('comercial_beneficiarios').select('id').eq('empresa_id', empresaId).eq('tipo', 'vendedor').eq('rh_pessoa_id', pessoaId).eq('pagar_no_holerite', true).maybeSingle()
  if (b.error) throw b.error
  if (!b.data) return false
  const r = await db.from('comercial_apuracoes_comissao').update({ holerite_id: holeriteId }).eq('empresa_id', empresaId).eq('beneficiario_id', b.data.id).eq('estado', 'aprovada').is('conta_pagar_id', null).is('holerite_id', null).in('id', ids).select('id')
  if (r.error) throw r.error
  if (r.data?.length === ids.length) return true
  // Solta só o que esta chamada reservou: outra emissão do mesmo holerite pode ter dado certo.
  const minhas = (r.data || []).map(x => x.id as string)
  if (minhas.length) await soltarComissoes(empresaId, holeriteId, minhas)
  return false
}
export async function soltarComissoes(empresaId: string, holeriteId: string, ids: string[]) {
  const r = await db.from('comercial_apuracoes_comissao').update({ holerite_id: null }).eq('empresa_id', empresaId).eq('holerite_id', holeriteId).in('id', ids)
  if (r.error) console.error('Holerite: comissão ficou reservada', holeriteId, r.error.message)
}
