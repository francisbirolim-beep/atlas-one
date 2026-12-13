import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { painelMetas, periodoMeta, relatorioGeralMetas, type AtorMetas, type FrequenciaMeta, type IndicadorMeta } from '@/lib/metasComerciais'
import { consultarDadosMetas, repositorioMetasSupabase } from '@/lib/metasSupabase'
import { relatorioPeriodo } from '@/lib/metasPeriodo'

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

export type ModoRelatorio = 'semanal' | 'quinzenal' | 'mensal'
const somaMes = (d: string, n: number) => { const x = new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1 + n, 1)); return x.toISOString().slice(0, 10) }
// Período do relatório: quinzenal = dia 1 até hoje (dia 15); mensal = fechamento do mês anterior.
export function periodoRelatorio(modo: Exclude<ModoRelatorio, 'semanal'>, data: string) {
  if (modo === 'quinzenal') return { inicio: data.slice(0, 8) + '01', fim: data }
  const ini = somaMes(data.slice(0, 8) + '01', -1), fimD = new Date(Date.parse(data.slice(0, 8) + '01') - 86400_000).toISOString().slice(0, 10)
  return { inicio: ini, fim: fimD }
}
// Enfileira (sem duplicar) os relatórios quinzenal/mensal: gerencial para destinatários e individual para cada vendedor.
async function gerarPeriodico(empresaId: string, data: string, modo: Exclude<ModoRelatorio, 'semanal'>, teste: boolean) {
  const p = periodoRelatorio(modo, data)
  const rel = await relatorioPeriodo(empresaId, p.inicio, p.fim)
  const [dest, avulsos, membros] = await Promise.all([
    db.from('metas_relatorios_destinatarios').select('usuario_id').eq('empresa_id', empresaId).eq('ativo', true),
    db.from('metas_relatorios_contatos').select('id').eq('empresa_id', empresaId).eq('ativo', true),
    repositorioMetasSupabase.listarMembros(empresaId),
  ])
  if (dest.error || avulsos.error) throw Error('Destinatários indisponíveis')
  const titulo = modo === 'quinzenal' ? 'Relatório quinzenal' : 'Fechamento do mês'
  const per = `${fmtData(p.inicio)} a ${fmtData(p.fim)}`
  const resumo = (l: { visitas: number; orcamentos: number; vendas: number; valorVendido: number }) => `Visitas: ${l.visitas} · Orçamentos: ${l.orcamentos} · Vendas: ${l.vendas} (${brl(l.valorVendido)})`
  const registros: { usuario: string; tipo: 'vendedor' | 'gerencial'; texto: string }[] = []
  for (const id of [...(dest.data || []).map(x => x.usuario_id as string), ...(avulsos.data || []).map(x => x.id as string)]) registros.push({ usuario: id, tipo: 'gerencial', texto: `${teste ? '[TESTE] ' : ''}Atlas One · ${titulo} · ${per}\n${rel.total ? resumo(rel.total) : ''}` })
  for (const m of membros) { const l = rel.vendedores.find(x => x.vendedorId === m.vendedorId); if (l) registros.push({ usuario: m.vendedorId, tipo: 'vendedor', texto: `${teste ? '[TESTE] ' : ''}Atlas One · ${titulo} · ${per}\n${resumo(l)}` }) }
  let novos = 0
  for (const r of registros) {
    const chave = [empresaId, modo, r.tipo, r.usuario, data, teste ? 'teste' : 'agenda'].join('|')
    const ins = await db.from('metas_relatorios_envios').upsert({ chave, empresa_id: empresaId, usuario_id: r.usuario, tipo: r.tipo, teste, data, conteudo: r.texto, modo }, { onConflict: 'chave', ignoreDuplicates: true }).select('chave')
    if (ins.error) throw Error('Fila indisponível')
    novos += (ins.data || []).length
  }
  return { gerados: novos, total: registros.length }
}

export async function executarAgendaMetas(instante = new Date()) {
  const { data, diaSemana, hora } = agoraSP(instante)
  const cfgs = await db.from('metas_relatorios_config').select('empresa_id,dias_semana,hora,quinzenal_ativo,quinzenal_hora,mensal_ativo,mensal_hora').eq('ativo', true)
  if (cfgs.error) throw Error('Agenda indisponível')
  const out: Record<string, { gerados: number; total: number } | string> = {}
  for (const c of cfgs.data || []) {
    const empresa = c.empresa_id as string
    let rodou = false
    try {
      if ((c.dias_semana as number[]).includes(diaSemana) && Number(c.hora) === hora) { out[empresa] = await gerar(empresa, data, false); rodou = true }
      if (c.quinzenal_ativo && data.endsWith('-15') && Number(c.quinzenal_hora) === hora) { await gerarPeriodico(empresa, data, 'quinzenal', false); rodou = true; out[empresa] = out[empresa] ?? { gerados: 0, total: 0 } }
      if (c.mensal_ativo && data.endsWith('-01') && Number(c.mensal_hora) === hora) { await gerarPeriodico(empresa, data, 'mensal', false); rodou = true; out[empresa] = out[empresa] ?? { gerados: 0, total: 0 } }
    } catch { out[empresa] = 'falha' }
    void rodou
  }
  return out
}
export const gerarTesteMetas = (empresaId: string, instante = new Date()) => gerar(empresaId, agoraSP(instante).data, true)
