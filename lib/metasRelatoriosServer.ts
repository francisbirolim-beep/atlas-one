import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { painelMetas, periodoMeta, relatorioGeralMetas, type AtorMetas, type FrequenciaMeta, type IndicadorMeta } from '@/lib/metasComerciais'
import { consultarDadosMetas, repositorioMetasSupabase } from '@/lib/metasSupabase'

// Relatórios de metas: gera o conteúdo e registra no outbox (chave única = sem duplicidade).
// Nenhuma mensagem real é enviada aqui: o estado fica 'pendente_canal' até o canal ser homologado.
const rot: Record<IndicadorMeta, string> = { visitas: 'Visitas', orcamentos: 'Orçamentos', vendas: 'Vendas', valorOrcado: 'Valor orçado', valorVendido: 'Valor vendido' }
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const val = (k: IndicadorMeta, n: number) => k === 'valorOrcado' || k === 'valorVendido' ? brl(n) : String(n)
const linha = (i: { indicador: IndicadorMeta; real: number; meta: number | null; percentual: number | null }) =>
  `• ${rot[i.indicador]}: ${val(i.indicador, i.real)}` + (i.meta === null ? ' (sem meta)' : ` de ${val(i.indicador, i.meta)} (${(i.percentual ?? 0).toFixed(0)}%)`)
const fmtData = (d: string) => d.split('-').reverse().join('/')

export function agoraSP(instante = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(instante)
  const g = (t: string) => p.find(x => x.type === t)!.value
  const dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(g('weekday')) + 1
  return { data: `${g('year')}-${g('month')}-${g('day')}`, diaSemana: dow, hora: Number(g('hour')) }
}

async function gerar(empresaId: string, data: string, teste: boolean) {
  const master: AtorMetas = { empresaId, usuarioId: 'sistema', papel: 'master' }
  const sem = periodoMeta(data, 'semanal'), mes = periodoMeta(data, 'mensal')
  const dados = await consultarDadosMetas(empresaId, undefined, { inicio: sem.inicio < mes.inicio ? sem.inicio : mes.inicio, fim: data })
  const [membros, configs] = await Promise.all([repositorioMetasSupabase.listarMembros(empresaId), repositorioMetasSupabase.listarConfigs(empresaId)])
  const nomes = new Map(((await db.from('usuarios').select('id,nome').eq('empresa_id', empresaId)).data || []).map(u => [u.id as string, u.nome as string]))
  const freqs: FrequenciaMeta[] = ['semanal', 'mensal']
  const paineis = freqs.map(f => ({ f, p: painelMetas(master, membros, configs, dados, f, data), g: relatorioGeralMetas(master, membros, configs, dados, f, data) }))
  const cab = (t: string) => `${teste ? '[TESTE] ' : ''}Atlas One · ${t} · ${fmtData(data)}`
  const registros: { usuario: string; tipo: 'vendedor' | 'gerencial'; texto: string }[] = []
  const dest = await db.from('metas_relatorios_destinatarios').select('usuario_id').eq('empresa_id', empresaId).eq('ativo', true)
  if (dest.error) throw Error('Destinatários indisponíveis')
  for (const d of dest.data || []) {
    const partes = paineis.map(x => `${x.f === 'semanal' ? 'Semana' : 'Mês'} (${fmtData(x.p.periodo.inicio)} a ${fmtData(x.p.periodo.fim)})\n` + x.g.totais.map(linha).join('\n'))
    registros.push({ usuario: d.usuario_id as string, tipo: 'gerencial', texto: `${cab('Relatório gerencial de metas')}\n\n${partes.join('\n\n')}\n\nOs números mostram só vendas e orçamentos com vendedor confirmado.` })
  }
  const avulsos = await db.from('metas_relatorios_contatos').select('id').eq('empresa_id', empresaId).eq('ativo', true)
  if (avulsos.error) throw Error('Destinatários indisponíveis')
  for (const d of avulsos.data || []) {
    const partes = paineis.map(x => `${x.f === 'semanal' ? 'Semana' : 'Mês'} (${fmtData(x.p.periodo.inicio)} a ${fmtData(x.p.periodo.fim)})\n` + x.g.totais.map(linha).join('\n'))
    registros.push({ usuario: d.id as string, tipo: 'gerencial', texto: `${cab('Relatório gerencial de metas')}\n\n${partes.join('\n\n')}\n\nOs números mostram só vendas e orçamentos com vendedor confirmado.` })
  }
  for (const m of membros) {
    const blocos = paineis.map(x => ({ x, l: x.p.linhas.find(l => l.vendedorId === m.vendedorId) })).filter(b => b.l && b.l.indicadores.some(i => i.meta !== null))
    if (!blocos.length) continue // sem meta = não aplicável
    const t = blocos.map(b => `${b.x.f === 'semanal' ? 'Semana' : 'Mês'} (${fmtData(b.x.p.periodo.inicio)} a ${fmtData(b.x.p.periodo.fim)})\n` + b.l!.indicadores.filter(i => i.meta !== null).map(linha).join('\n')).join('\n\n')
    registros.push({ usuario: m.vendedorId, tipo: 'vendedor', texto: `${cab('Suas metas, ' + (nomes.get(m.vendedorId) || ''))}\n\n${t}` })
  }
  let novos = 0
  for (const r of registros) {
    const chave = [empresaId, r.tipo, r.usuario, data, teste ? 'teste' : 'agenda'].join('|')
    const ins = await db.from('metas_relatorios_envios').upsert({ chave, empresa_id: empresaId, usuario_id: r.usuario, tipo: r.tipo, teste, data, conteudo: r.texto }, { onConflict: 'chave', ignoreDuplicates: true }).select('chave')
    if (ins.error) throw Error('Fila indisponível')
    novos += (ins.data || []).length
  }
  return { gerados: novos, total: registros.length }
}

export async function executarAgendaMetas(instante = new Date()) {
  const { data, diaSemana, hora } = agoraSP(instante)
  const cfgs = await db.from('metas_relatorios_config').select('empresa_id,dias_semana,hora').eq('ativo', true)
  if (cfgs.error) throw Error('Agenda indisponível')
  const out: Record<string, { gerados: number; total: number } | string> = {}
  for (const c of cfgs.data || []) {
    if (!(c.dias_semana as number[]).includes(diaSemana) || Number(c.hora) !== hora) continue
    try { out[c.empresa_id as string] = await gerar(c.empresa_id as string, data, false) } catch { out[c.empresa_id as string] = 'falha' }
  }
  return out
}
export const gerarTesteMetas = (empresaId: string, instante = new Date()) => gerar(empresaId, agoraSP(instante).data, true)
