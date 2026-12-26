import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { calcularComissao } from '@/lib/comissaoServer'

/** Registra, para aprovação, a comissão de cada vendedor no mês informado. Não aprova, não gera conta a pagar.
 * Quem já tem registro no mês (mesmo cancelado) não é tocado: diferença posterior aparece na Apuração. */
export async function fecharComissoesDoMes(empresaId: string, competencia: string) {
  const [po, ja] = await Promise.all([
    db.from('comercial_politicas_comissao').select('beneficiario_id').eq('empresa_id', empresaId).eq('estado', 'aprovada'),
    db.from('comercial_apuracoes_comissao').select('beneficiario_id').eq('empresa_id', empresaId).eq('competencia', competencia),
  ])
  if (po.error || ja.error) throw po.error || ja.error
  const feitos = new Set((ja.data || []).map(x => x.beneficiario_id)), criadas: { nome: string; centavos: number }[] = [], falhas: string[] = []
  for (const id of new Set((po.data || []).map(x => x.beneficiario_id as string))) {
    if (feitos.has(id)) continue
    try {
      const x = await calcularComissao(empresaId, id, competencia), autor = x.politica
        ? (await db.from('comercial_politicas_comissao').select('aprovado_por').eq('id', x.politica.id).eq('empresa_id', empresaId).maybeSingle()).data?.aprovado_por : null
      if (!x.suportada || x.calc.estado !== 'calculada' || !x.calc.comissaoCentavos || !x.politica || !autor) continue
      const r = await db.from('comercial_apuracoes_comissao').insert({ empresa_id: empresaId, beneficiario_id: id, competencia, seq: 1, tipo: 'apuracao', politica_id: x.politica.id, politica_snapshot: x.politica, base_total_centavos: x.calc.baseTotalCentavos, valor_centavos: x.calc.comissaoCentavos, criado_por: autor }).select('id').single()
      if (r.error?.code === '23505') continue
      if (r.error) throw r.error
      const a = await db.from('comercial_comissao_auditoria').insert({ empresa_id: empresaId, entidade: 'apuracao', entidade_id: r.data.id, acao: 'registrada_automatica', dados: { competencia, centavos: x.calc.comissaoCentavos }, usuario_id: autor })
      if (a.error) console.error('Comissão automática: histórico não gravado', a.error.message)
      criadas.push({ nome: x.benef.nome, centavos: x.calc.comissaoCentavos })
    } catch (e) { console.error('Comissão automática', id, e); falhas.push(id) }
  }
  return { criadas, falhas: falhas.length }
}

export async function avisarComissoes(empresaId: string, competencia: string, criadas: { nome: string; centavos: number }[], tipo: 'vendedor' | 'extras' = 'vendedor') {
  if (!criadas.length) return
  const m = await db.from('usuarios').select('id').eq('empresa_id', empresaId).eq('role', 'master')
  if (m.error) throw m.error
  const mes = competencia.split('-').reverse().join('/'), brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const r = await db.from('notificacoes').insert((m.data || []).map(x => ({
    empresa_id: empresaId, usuario_id: x.id, categoria: 'operacao', tipo: 'comissao_aprovar', titulo: tipo === 'extras' ? 'Prêmios e parceiros para aprovar' : `Comissões de ${mes} para aprovar`,
    mensagem: criadas.map(c => `${c.nome}: ${brl(c.centavos)}`).join(' | ').slice(0, 500), href: `/crm/comissoes?aba=${tipo === 'extras' ? 'extras' : 'historico'}`, origem_tipo: 'comissao', origem_id: tipo === 'extras' ? `${empresaId}:extras:${new Date().toISOString().slice(0, 10)}` : `${empresaId}:${competencia}`, push_status: 'pendente',
  })))
  if (r.error) throw r.error
}
