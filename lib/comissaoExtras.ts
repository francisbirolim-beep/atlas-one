import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { diaPagamentoComissao, itensPorBeneficiario, vendasDaCompetencia } from '@/lib/comissaoServer'
import { chaveDiaRT, lerDiaRT, proximoDiaSemana, valorDasLinhas, valorPremio, vencimentoSugerido } from '@/lib/comissaoPagamento'
import { consolidarParceiros } from '@/lib/parceirosPedido'
import { hojeBrasil } from '@/lib/rhJornada'

/* eslint-disable @typescript-eslint/no-explicit-any */
export type ExtraCriado = { nome: string; centavos: number }
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase()
async function emLotes(ids: string[], buscar: (lote: string[]) => PromiseLike<{ data: any[] | null; error: any }>) {
  const r: any[] = []
  for (let i = 0; i < ids.length; i += 50) { const x = await buscar(ids.slice(i, i + 50)); if (x.error) throw x.error; if ((x.data || []).length >= 1000) throw Error('Registros demais em um lote'); r.push(...x.data || []) }
  return r
}
async function gravar(linha: Record<string, unknown>) {
  const r = await db.from('comercial_extras_apurados').insert(linha).select('id').single()
  if (r.error?.code === '23505') return false
  if (r.error) throw r.error
  return true
}
export async function diaPagamentoRT(empresaId: string) {
  const r = await db.from('configuracoes_gerais').select('valor').eq('empresa_id', empresaId).eq('chave', chaveDiaRT(empresaId)).maybeSingle()
  if (r.error) throw r.error
  return lerDiaRT(r.data?.valor)
}

/** Parceiro recebe na proporção do que o cliente pagou. Vale o percentual que estava definido no dia da venda. Só registra para aprovar. */
export async function apurarParceiros(empresaId: string): Promise<{ criadas: ExtraCriado[]; semCadastro: { venda: string; nome: string }[] }> {
  const vazio = { criadas: [] as ExtraCriado[], semCadastro: [] as { venda: string; nome: string }[] }
  const [rg, bn, dia] = await Promise.all([
    db.from('comercial_rt_regras').select('beneficiario_id,inicio,percentual_bps').eq('empresa_id', empresaId).order('inicio').limit(1000),
    db.from('comercial_beneficiarios').select('id,nome').eq('empresa_id', empresaId).eq('tipo', 'parceiro').eq('ativo', true).limit(1000),
    diaPagamentoRT(empresaId),
  ])
  if (rg.error || bn.error) throw rg.error || bn.error
  if (!rg.data?.length || !dia) return vazio
  const nomes = new Map((bn.data || []).map(b => [b.id as string, b.nome as string])), porNome = new Map<string, string[]>()
  for (const b of bn.data || []) porNome.set(norm(b.nome), [...porNome.get(norm(b.nome)) || [], b.id])
  const vendas: any[] = []
  for (let p = 0; ; p += 500) {
    const v = await db.from('vendas_obras').select('id,numero,confirmado_em,parceiros_obra_snapshot').eq('empresa_id', empresaId).is('excluida_em', null).neq('status', 'cancelada').not('parceiros_obra_snapshot', 'is', null).order('id').range(p, p + 499)
    if (v.error) throw v.error
    vendas.push(...v.data || []); if ((v.data || []).length < 500) break
  }
  const datas = new Map((await emLotes(vendas.map(v => v.id), l => db.from('vendas_obras_data_comercial').select('id,data_comercial').eq('empresa_id', empresaId).in('id', l))).map(x => [x.id, x.data_comercial as string]))
  const devidos = new Map<string, { benef: string; bps: number; numero: string }[]>()
  for (const v of vendas) for (const p of consolidarParceiros(v.parceiros_obra_snapshot)) {
    // Nome digitado sem escolher o cadastro só vale quando existe um único parceiro com esse nome.
    const iguais = porNome.get(norm(p.nome)) || [], benef = p.beneficiarioId && nomes.has(p.beneficiarioId) ? p.beneficiarioId : !p.beneficiarioId && iguais.length === 1 ? iguais[0] : null
    if (!benef) { vazio.semCadastro.push({ venda: String(v.numero), nome: p.nome }); continue }
    const data = datas.get(v.id) || String(v.confirmado_em).slice(0, 10), regra = rg.data.filter(r => r.beneficiario_id === benef && r.inicio <= data).pop()
    const lista = devidos.get(v.id) || []
    if (regra?.percentual_bps && !lista.some(d => d.benef === benef)) devidos.set(v.id, [...lista, { benef, bps: regra.percentual_bps, numero: String(v.numero) }])
  }
  if (!devidos.size) return vazio
  const contas = await emLotes([...devidos.keys()], l => db.from('financeiro_contas_receber').select('id,venda_obra_id').eq('empresa_id', empresaId).in('venda_obra_id', l)), vendaDaConta = new Map(contas.map(c => [c.id, c.venda_obra_id as string]))
  const aloc = await emLotes(contas.map(c => c.id), l => db.from('financeiro_recebimento_alocacoes').select('id,recebimento_id,conta_receber_id,valor').eq('empresa_id', empresaId).eq('tipo', 'conta').in('conta_receber_id', l))
  const rec = new Map((await emLotes([...new Set(aloc.map(a => a.recebimento_id as string))], l => db.from('financeiro_recebimentos').select('id,data_recebimento,status').eq('empresa_id', empresaId).in('id', l))).map(r => [r.id, r]))
  for (const a of aloc) {
    const r = rec.get(a.recebimento_id), venda = vendaDaConta.get(a.conta_receber_id)!
    if (!r || r.status === 'cancelado') continue
    for (const d of devidos.get(venda) || []) {
      const base = Math.round(Number(a.valor) * 100), valor = Math.round(base * d.bps / 10000)
      if (valor > 0 && await gravar({ empresa_id: empresaId, origem: 'rt', chave: `${a.id}:${d.benef}`, beneficiario_id: d.benef, venda_id: venda, recebimento_id: r.id, competencia: r.data_recebimento.slice(0, 7), descricao: `Comissão de parceiro, venda ${d.numero}`, base_centavos: base, percentual_bps: d.bps, valor_centavos: valor, vencimento: proximoDiaSemana(r.data_recebimento, dia) })) vazio.criadas.push({ nome: nomes.get(d.benef)!, centavos: valor })
    }
  }
  return vazio
}

/** Recebimento cancelado depois de calculado: tira da fila o que ainda não foi aprovado. O já aprovado aparece com alerta na tela. */
export async function retirarRecebimentosCancelados(empresaId: string) {
  const x = await db.from('comercial_extras_apurados').select('id,recebimento_id').eq('empresa_id', empresaId).eq('origem', 'rt').eq('estado', 'calculada').limit(1000)
  if (x.error) throw x.error
  const c = new Set((await emLotes([...new Set((x.data || []).map(e => e.recebimento_id as string))], l => db.from('financeiro_recebimentos').select('id').eq('empresa_id', empresaId).eq('status', 'cancelado').in('id', l))).map(r => r.id))
  for (const e of (x.data || []).filter(e => c.has(e.recebimento_id))) { const r = await db.from('comercial_extras_apurados').update({ estado: 'cancelada', motivo: 'Recebimento cancelado' }).eq('empresa_id', empresaId).eq('id', e.id).eq('estado', 'calculada'); if (r.error) throw r.error }
}

/** Prêmio por linha do mês informado (mês já fechado). Só registra para aprovar; repetir não duplica. */
export async function apurarPremios(empresaId: string, competencia: string): Promise<ExtraCriado[]> {
  const pr = await db.from('comercial_premios_linha').select('*').eq('empresa_id', empresaId).lte('inicio', competencia).limit(500)
  if (pr.error) throw pr.error
  const premios = (pr.data || []).filter(p => !p.fim || p.fim >= competencia), criadas: ExtraCriado[] = []
  if (!premios.length) return criadas
  const bn = await db.from('comercial_beneficiarios').select('id,nome,usuario_id').eq('empresa_id', empresaId).eq('tipo', 'vendedor').eq('ativo', true).limit(1000)
  if (bn.error) throw bn.error
  const nomes = new Map((bn.data || []).map(b => [b.id as string, b.nome as string])), { itens } = itensPorBeneficiario(await vendasDaCompetencia(empresaId, competencia), new Map((bn.data || []).filter(b => b.usuario_id).map(b => [b.usuario_id as string, b.id as string])))
  const snap = new Map((await emLotes(itens.map(i => i.vendaId), l => db.from('vendas_obras').select('id,itens_snapshot').eq('empresa_id', empresaId).in('id', l))).map(v => [v.id, v.itens_snapshot]))
  const vence = vencimentoSugerido(competencia, await diaPagamentoComissao(empresaId), hojeBrasil()) || null
  for (const p of premios) {
    const linhas = new Set<string>(p.linhas), soma = new Map<string, number>()
    for (const i of itens) if (!p.beneficiario_id || p.beneficiario_id === i.vendedorId) soma.set(i.vendedorId, (soma.get(i.vendedorId) || 0) + valorDasLinhas(snap.get(i.vendaId), i.baseCentavos / 100, linhas))
    for (const [b, base] of soma) {
      const valor = valorPremio(base, Number(p.meta_centavos), Number(p.premio_centavos), p.repete)
      if (valor > 0 && await gravar({ empresa_id: empresaId, origem: 'premio', chave: `${p.id}:${b}:${competencia}`, beneficiario_id: b, premio_id: p.id, competencia, descricao: `Prêmio ${p.nome} ${competencia.split('-').reverse().join('/')}`, base_centavos: base, valor_centavos: valor, vencimento: vence })) criadas.push({ nome: nomes.get(b)!, centavos: valor })
    }
  }
  return criadas
}
