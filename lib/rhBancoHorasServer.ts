import { bancoDoMes, mesesEntre, saldoBanco, somarDias, type LancamentoBanco, type MesBanco } from '@/lib/rhBancoHoras'
import { hojeBrasil } from '@/lib/rhJornada'
import type { DiaPonto, FolhaMes } from '@/lib/rhPonto'
import { folhasDaPessoa, pessoasDoPonto, type Participante } from '@/lib/rhPontoServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

const COLUNAS = 'id,rh_pessoa_id,tipo,extra_min,banco_min,extra_antes,banco_antes,competencia,data_folga,observacao,estorno_de,criado_por_nome,created_at'
/** Baixas de uma pessoa ou da empresa toda, por pessoa. */
export async function lancamentosBanco(empresaId: string, pessoa?: string) {
  const mapa = new Map<string, LancamentoBanco[]>()
  for (let i = 0; ; i += 1000) {
    let q = supabaseAdmin.from('rh_banco_horas_lancamentos').select(COLUNAS).eq('empresa_id', empresaId)
    if (pessoa) q = q.eq('rh_pessoa_id', pessoa)
    const { data, error } = await q.order('created_at').order('id').range(i, i + 999)
    if (error) throw error
    for (const { rh_pessoa_id, ...l } of (data || []) as (LancamentoBanco & { rh_pessoa_id: string })[]) mapa.set(rh_pessoa_id, [...(mapa.get(rh_pessoa_id) || []), l])
    if ((data || []).length < 1000) return mapa
  }
}
/** Mês fechado vale pela cópia que a pessoa assina. Mês aberto é calculado agora. */
export async function mesesBanco(empresaId: string, p: Participante, de?: string, ate?: string): Promise<{ meses: MesBanco[]; dias: DiaPonto[] }> {
  const primeiro = de && de > p.desde.slice(0, 7) ? de : p.desde.slice(0, 7), atual = hojeBrasil().slice(0, 7), ultimo = ate && ate < atual ? ate : atual, comDias = Boolean(de)
  const lista = mesesEntre(primeiro, ultimo)
  if (!lista.length) return { meses: [], dias: [] }
  const f = await supabaseAdmin.from('rh_ponto_folhas').select(comDias ? 'mes,folha:conteudo->folha' : 'mes,resumo:conteudo->folha->resumo').eq('empresa_id', empresaId).eq('rh_pessoa_id', p.rh_pessoa_id).eq('situacao', 'fechada').gte('mes', primeiro).lte('mes', ultimo).limit(1000)
  if (f.error) throw f.error
  const fechadas = new Map(((f.data || []) as any[]).map(x => [x.mes as string, x as { folha?: FolhaMes; resumo?: FolhaMes['resumo'] }])), abertos = lista.filter(m => !fechadas.has(m))
  const calcular = abertos.length ? await folhasDaPessoa(empresaId, p, abertos[0], abertos[abertos.length - 1]) : null, dias: DiaPonto[] = []
  const meses = lista.map(mes => {
    const x = fechadas.get(mes)
    if (x) { if (x.folha) dias.push(...x.folha.dias); return { mes, fechada: true, confirmado: (x.folha?.resumo || x.resumo)?.saldo || 0, a_validar: 0, dias_a_validar: 0, dias_a_resolver: 0 } }
    const folha = calcular!(mes); if (comDias) dias.push(...folha.dias)
    return { mes, fechada: false, ...somarDias(folha.dias) }
  })
  return { meses, dias }
}
export const bancoDaPessoa = async (empresaId: string, p: Participante) => {
  const [{ meses }, l] = await Promise.all([mesesBanco(empresaId, p), lancamentosBanco(empresaId, p.rh_pessoa_id)]), lancamentos = l.get(p.rh_pessoa_id) || []
  for (let i = 0; i < lancamentos.length; i += 100) {
    const parte = lancamentos.slice(i, i + 100), r = await supabaseAdmin.from('rh_banco_horas_recibos').select('lancamento_id').eq('empresa_id', empresaId).in('lancamento_id', parte.map(x => x.id)).limit(1000)
    if (r.error) throw r.error
    const tem = new Set((r.data || []).map(x => x.lancamento_id)); for (const x of parte) x.tem_recibo = tem.has(x.id)
  }
  return { saldo: saldoBanco(meses, lancamentos), meses, lancamentos }
}
/** Para a folha impressa. A folha fechada não muda: a posição do banco é lida na hora e vai com a data da emissão. */
export async function bancoNaFolha(empresaId: string, pessoa: string, mes: string) {
  try {
    const p = (await pessoasDoPonto(empresaId)).find(x => x.rh_pessoa_id === pessoa)
    if (!p) return null
    const b = await bancoDaPessoa(empresaId, p)
    return bancoDoMes(b.meses, b.lancamentos, mes)
  } catch (e) { console.error('Banco de horas na folha', e); return null }
}
