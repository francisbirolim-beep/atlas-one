// Fase 3: diagnóstico diário do setor Tributário (estimativa; não substitui o contador).
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { calcularDre } from '@/lib/financeiroDre'
import { enviarResumoTributarioMaster, montarResumo } from './whatsapp'
import { LIMITE_SIMPLES, PREMISSAS_PADRAO, anoRegra, compararRegimes, type Dre, type Premissas, type Resultado } from './motor'

export type Alerta = { nivel: 'info' | 'atencao' | 'critico'; texto: string }
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const ymd = (d: Date) => d.toISOString().slice(0, 10)

export function gerarAlertas(p: Premissas, res: Resultado[], rbt12: number, anterior: { cargaSimples?: number } | null, pendenciaPagar: number): Alerta[] {
  const a: Alerta[] = [], s = res[0], melhor = [...res].sort((x, y) => x.total - y.total)[0]
  if (rbt12 > LIMITE_SIMPLES) a.push({ nivel: 'critico', texto: 'Receita de 12 meses (' + brl(rbt12) + ') acima do limite do Simples de R$ 4,8 mi. Fale com o contador.' })
  else if (rbt12 > LIMITE_SIMPLES * 0.8) a.push({ nivel: 'atencao', texto: 'Receita de 12 meses em ' + (rbt12 / LIMITE_SIMPLES * 100).toFixed(0) + '% do limite do Simples (R$ 4,8 mi).' })
  if (melhor.regime !== s.regime && s.total > 0 && (s.total - melhor.total) / s.total > 0.05)
    a.push({ nivel: 'atencao', texto: 'Na estimativa, ' + melhor.regime + ' sairia ' + ((s.total - melhor.total) / s.total * 100).toFixed(1) + '% mais barato que o Simples no mês (' + brl(s.total - melhor.total) + '). Valide com o contador antes de qualquer decisão.' })
  if (anterior?.cargaSimples != null && Math.abs(s.cargaPct - anterior.cargaSimples) >= 2) a.push({ nivel: 'info', texto: 'Carga do Simples mudou de ' + anterior.cargaSimples.toFixed(2) + '% para ' + s.cargaPct.toFixed(2) + '% da receita.' })
  if (p.folhaMes <= 0) a.push({ nivel: 'info', texto: 'Folha do mês não informada nas Premissas: custo de colaborador e Lucro Real/Presumido ficam subestimados.' })
  if (pendenciaPagar > 0) a.push({ nivel: 'info', texto: brl(pendenciaPagar) + ' em contas a pagar sem classificação ficam fora do DRE.' })
  return a
}

// Roda para uma empresa: último mês fechado, RBT12 e comparativo. Salva (upsert por dia).
export async function diagnosticoEmpresa(empresaId: string, premissasSalvas: Partial<Premissas>, hoje = new Date()) {
  const fimMes = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), 0)), iniMes = new Date(Date.UTC(fimMes.getUTCFullYear(), fimMes.getUTCMonth(), 1))
  // A regra vale pela competência analisada, não pela data de hoje.
  const p: Premissas = { ...PREMISSAS_PADRAO, ...premissasSalvas, ano: anoRegra(ymd(iniMes).slice(0, 7)) }
  const ini12 = new Date(Date.UTC(fimMes.getUTCFullYear(), fimMes.getUTCMonth() - 11, 1))
  const [m, a] = await Promise.all([calcularDre(empresaId, ymd(iniMes), ymd(fimMes)), calcularDre(empresaId, ymd(ini12), ymd(fimMes))])
  const rbt12 = a.linhas.receita_bruta - a.linhas.descontos
  const pr: Premissas = { ...p, rbt12: p.rbt12 > 0 ? p.rbt12 : rbt12 }
  const dre: Dre = { receita: m.linhas.receita_liquida, cmv: m.linhas.cmv, despesasOp: m.linhas.despesas_operacionais, despesasFin: m.linhas.despesas_financeiras, tributosPagos: m.linhas.tributos }
  const res = compararRegimes(pr, dre)
  const { data: ant } = await supabaseAdmin.from('tributario_diagnosticos').select('resultado').eq('empresa_id', empresaId).lt('data', ymd(hoje)).order('data', { ascending: false }).limit(1).maybeSingle()
  const alertas = gerarAlertas(pr, res, pr.rbt12, { cargaSimples: (ant?.resultado as any)?.regimes?.[0]?.cargaPct }, m.pendencias.pagar_sem_classificacao)
  const resultado = { mes: ymd(iniMes).slice(0, 7), dre, rbt12: pr.rbt12, regimes: res.map(r => ({ regime: r.regime, total: r.total, cargaPct: r.cargaPct })), aviso: 'Estimativa; não substitui o contador.' }
  const { error } = await supabaseAdmin.from('tributario_diagnosticos').upsert({ empresa_id: empresaId, data: ymd(hoje), resultado, alertas }, { onConflict: 'empresa_id,data' })
  if (error) throw error
  return { resultado, alertas }
}

export async function executarDiagnosticoDiario() {
  const { data, error } = await supabaseAdmin.from('tributario_premissas').select('empresa_id,dados,atualizado_por')
  if (error) throw error
  const out: { empresa_id: string; ok: boolean; alertas?: number; whatsapp?: string }[] = []
  for (const r of data || []) {
    try { const d = await diagnosticoEmpresa(r.empresa_id, (r.dados || {}) as Partial<Premissas>); let whatsapp: string | undefined
      if (Number((r.dados as any)?.avisoWhatsapp) === 1 && r.atualizado_por) {
        try { whatsapp = await enviarResumoTributarioMaster(r.empresa_id, r.atualizado_por as string, montarResumo(d.resultado, d.alertas)) } catch (e) { console.error('tributario whatsapp: falha', e); whatsapp = 'falha no envio' }
      }
      out.push({ empresa_id: r.empresa_id, ok: true, alertas: d.alertas.length, whatsapp }) }
    catch (e) { console.error('tributario diario: falha', r.empresa_id, e); out.push({ empresa_id: r.empresa_id, ok: false }) }
  }
  return { empresas: out.length, resultados: out }
}
