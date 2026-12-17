import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { ACOES_FINANCEIRO_TELAS, podeFinanceiroTela } from '@/lib/financeiroTelasPermissao'
import { definicaoRelatorio, rotuloForma, type ColunaRelatorio, type LinhaRelatorio, type ResultadoRelatorio } from '@/lib/relatoriosFinanceiro'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const cab = { 'Cache-Control': 'private, no-store' }
const erro = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s, headers: cab })
const data = /^\d{4}-\d{2}-\d{2}$/
const r2 = (v: unknown) => Math.round((Number(v) || 0) * 100) / 100
const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const diasEntre = (de: string, ate: string) => Math.floor((Date.parse(ate + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 86400000)

// Paginado; acima do limite avisa em vez de mostrar total parcial como completo.
async function buscarTodos(fazer: (a: number, b: number) => PromiseLike<{ data: any[] | null; error: any }>, max = 20000): Promise<any[]> {
  const todos: any[] = []
  while (true) {
    const { data: pagina, error } = await fazer(todos.length, todos.length + 999)
    if (error) throw error
    const itens = pagina || []
    todos.push(...itens)
    if (itens.length < 1000) return todos
    if (todos.length >= max) throw Error('LIMITE')
  }
}
async function emLotes<T>(ids: string[], fazer: (lote: string[]) => PromiseLike<{ data: T[] | null; error: any }>): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < ids.length; i += 150) {
    const { data: d, error } = await fazer(ids.slice(i, i + 150))
    if (error) throw error
    out.push(...(d || []))
  }
  return out
}
function somar(linhas: LinhaRelatorio[], colunas: ColunaRelatorio[]) {
  const totais: Record<string, number> = {}
  for (const c of colunas) if (c.tipo === 'moeda') totais[c.id] = r2(linhas.reduce((s, l) => s + (Number(l[c.id]) || 0), 0))
  return totais
}
const contem = (busca: string, ...campos: unknown[]) => !busca || campos.some(c => String(c ?? '').toLowerCase().includes(busca))

type Ctx = { empresa: string; inicio: string; fim: string; status: string; busca: string; hoje: string }

// Situação do título como o usuário entende.
function situacaoTitulo(status: string, vencimento: string | null, saldo: number, hoje: string) {
  if (status === 'cancelado') return 'Cancelado'
  if (status === 'pago' || saldo <= 0.005) return 'Pago'
  if (vencimento && vencimento < hoje) return 'Vencido'
  return 'Em aberto'
}

async function contasPagar(c: Ctx): Promise<ResultadoRelatorio> {
  let q = (a: number, b: number) => {
    let x = supabaseAdmin.from('financeiro_contas_pagar')
      .select('id,fornecedor_nome,documento,parcela,descricao,vencimento,valor,status,data_pagamento,valor_pago,valor_desconto,valor_juros,valor_multa,forma_pagamento,forma_pagamento_prevista')
      .eq('empresa_id', c.empresa)
    x = c.status === 'pago'
      ? x.eq('status', 'pago').gte('data_pagamento', c.inicio).lte('data_pagamento', c.fim)
      : x.gte('vencimento', c.inicio).lte('vencimento', c.fim)
    if (c.status === 'cancelado') x = x.eq('status', 'cancelado')
    else if (c.status !== 'pago') x = x.neq('status', 'cancelado')
    if (c.status === 'aberto' || c.status === 'vencido') x = x.neq('status', 'pago')
    return x.order('vencimento').order('id').range(a, b)
  }
  const titulos = await buscarTodos(q)
  const ids = titulos.map(t => t.id)
  const [classes, plano, vinc, centros] = await Promise.all([
    emLotes<any>(ids, l => supabaseAdmin.from('financeiro_conta_classificacoes').select('conta_pagar_id,plano_conta_id').eq('empresa_id', c.empresa).in('conta_pagar_id', l)),
    buscarTodos((a, b) => supabaseAdmin.from('financeiro_plano_contas').select('id,nome').eq('empresa_id', c.empresa).order('id').range(a, b)),
    emLotes<any>(ids, l => supabaseAdmin.from('financeiro_centro_custo_vinculos').select('origem_id,centro_id').eq('empresa_id', c.empresa).eq('origem', 'pagar').in('origem_id', l)),
    buscarTodos((a, b) => supabaseAdmin.from('financeiro_centros_custo').select('id,nome').eq('empresa_id', c.empresa).order('id').range(a, b)),
  ])
  const nomePlano = new Map(plano.map(p => [p.id, p.nome]))
  const nomeCentro = new Map(centros.map(p => [p.id, p.nome]))
  const cat = new Map(classes.map(x => [x.conta_pagar_id, nomePlano.get(x.plano_conta_id)]))
  const cc = new Map(vinc.map(x => [x.origem_id, nomeCentro.get(x.centro_id)]))
  const linhas: LinhaRelatorio[] = []
  for (const t of titulos) {
    const pago = t.status === 'pago' ? r2(t.valor_pago ?? t.valor) : r2(t.valor_pago)
    const saldo = t.status === 'pago' || t.status === 'cancelado' ? 0 : Math.max(0, r2(r2(t.valor) - r2(t.valor_pago) - r2(t.valor_desconto)))
    const situacao = situacaoTitulo(t.status, t.vencimento, saldo, c.hoje)
    if (c.status === 'vencido' && situacao !== 'Vencido') continue
    if (!contem(c.busca, t.fornecedor_nome, t.documento, t.descricao, cat.get(t.id))) continue
    linhas.push({
      vencimento: t.vencimento, fornecedor: t.fornecedor_nome || '—', documento: [t.documento, t.parcela].filter(Boolean).join(' · ') || t.descricao || '—',
      categoria: cat.get(t.id) || 'A classificar', centro: cc.get(t.id) || '—', valor: r2(t.valor), pago, saldo, situacao,
      pago_em: t.data_pagamento, forma: rotuloForma(t.forma_pagamento || t.forma_pagamento_prevista),
      atraso: situacao === 'Vencido' && t.vencimento ? diasEntre(t.vencimento, c.hoje) : null,
    })
  }
  const colunas: ColunaRelatorio[] = [
    { id: 'vencimento', rotulo: 'Vencimento', tipo: 'data', largura: 9 }, { id: 'fornecedor', rotulo: 'Fornecedor', tipo: 'texto', largura: 18 },
    { id: 'documento', rotulo: 'Documento', tipo: 'texto', largura: 14 }, { id: 'categoria', rotulo: 'Categoria', tipo: 'texto', largura: 13 },
    { id: 'centro', rotulo: 'Centro de custo', tipo: 'texto', largura: 10 }, { id: 'valor', rotulo: 'Valor', tipo: 'moeda', largura: 10 },
    { id: 'pago', rotulo: 'Pago', tipo: 'moeda', largura: 10 }, { id: 'saldo', rotulo: 'Saldo', tipo: 'moeda', largura: 10 },
    { id: 'situacao', rotulo: 'Situação', tipo: 'texto', largura: 8 }, { id: 'pago_em', rotulo: 'Pago em', tipo: 'data', largura: 9 },
    { id: 'forma', rotulo: 'Forma', tipo: 'texto', largura: 9 }, { id: 'atraso', rotulo: 'Dias atraso', tipo: 'numero', largura: 6 },
  ]
  const totais = somar(linhas, colunas)
  const vencido = r2(linhas.filter(l => l.situacao === 'Vencido').reduce((s, l) => s + Number(l.saldo), 0))
  return {
    titulo: 'Contas a pagar', subtitulo: '', colunas, linhas, totais, avisos: [],
    resumo: [{ rotulo: 'Títulos', valor: linhas.length, tipo: 'numero' }, { rotulo: 'Total', valor: totais.valor, tipo: 'moeda' }, { rotulo: 'Pago', valor: totais.pago, tipo: 'moeda' }, { rotulo: 'Em aberto', valor: totais.saldo, tipo: 'moeda' }, { rotulo: 'Vencido', valor: vencido, tipo: 'moeda' }],
  }
}

async function reservadosPorConta(empresa: string) {
  const rec = await buscarTodos((a, b) => supabaseAdmin.from('financeiro_recebiveis').select('alocacoes').eq('empresa_id', empresa).in('status', ['em_aberto', 'depositado']).order('id').range(a, b))
  const m = new Map<string, number>()
  for (const r of rec) for (const a of (Array.isArray(r.alocacoes) ? r.alocacoes : []) as any[]) m.set(a.conta_receber_id, r2((m.get(a.conta_receber_id) || 0) + r2(a.valor)))
  return m
}

async function contasReceber(c: Ctx): Promise<ResultadoRelatorio> {
  const titulos = await buscarTodos((a, b) => {
    let x = supabaseAdmin.from('financeiro_contas_receber')
      .select('id,cliente_nome,documento,parcela,total_parcelas,vencimento,valor,status,data_pagamento,valor_pago,valor_desconto,forma')
      .eq('empresa_id', c.empresa)
    x = c.status === 'pago'
      ? x.eq('status', 'pago').gte('data_pagamento', c.inicio).lte('data_pagamento', c.fim)
      : x.gte('vencimento', c.inicio).lte('vencimento', c.fim)
    if (c.status === 'cancelado') x = x.eq('status', 'cancelado')
    else if (c.status !== 'pago') x = x.neq('status', 'cancelado')
    if (c.status === 'aberto' || c.status === 'vencido') x = x.neq('status', 'pago')
    return x.order('vencimento').order('id').range(a, b)
  })
  const reservado = await reservadosPorConta(c.empresa)
  const linhas: LinhaRelatorio[] = []
  for (const t of titulos) {
    const recebido = t.status === 'pago' ? r2(t.valor_pago ?? t.valor) : r2(t.valor_pago)
    const saldo = t.status === 'pago' || t.status === 'cancelado' ? 0 : Math.max(0, r2(r2(t.valor) - r2(t.valor_pago) - r2(t.valor_desconto)))
    const situacao = situacaoTitulo(t.status, t.vencimento, saldo, c.hoje)
    if (c.status === 'vencido' && situacao !== 'Vencido') continue
    if (!contem(c.busca, t.cliente_nome, t.documento)) continue
    linhas.push({
      vencimento: t.vencimento, cliente: t.cliente_nome || '—', documento: t.documento || '—', parcela: `${t.parcela || 1}/${t.total_parcelas || 1}`,
      valor: r2(t.valor), recebido, desconto: r2(t.valor_desconto), saldo, aguardando: saldo > 0 ? r2(reservado.get(t.id) || 0) : 0, situacao,
      recebido_em: t.data_pagamento, atraso: situacao === 'Vencido' && t.vencimento ? diasEntre(t.vencimento, c.hoje) : null,
    })
  }
  const colunas: ColunaRelatorio[] = [
    { id: 'vencimento', rotulo: 'Vencimento', tipo: 'data', largura: 9 }, { id: 'cliente', rotulo: 'Cliente', tipo: 'texto', largura: 18 },
    { id: 'documento', rotulo: 'Documento', tipo: 'texto', largura: 18 }, { id: 'parcela', rotulo: 'Parcela', tipo: 'texto', largura: 6 },
    { id: 'valor', rotulo: 'Valor', tipo: 'moeda', largura: 10 }, { id: 'recebido', rotulo: 'Recebido', tipo: 'moeda', largura: 10 },
    { id: 'desconto', rotulo: 'Desconto', tipo: 'moeda', largura: 8 }, { id: 'saldo', rotulo: 'Saldo', tipo: 'moeda', largura: 10 },
    { id: 'aguardando', rotulo: 'Em cheque/boleto', tipo: 'moeda', largura: 10 }, { id: 'situacao', rotulo: 'Situação', tipo: 'texto', largura: 8 },
    { id: 'recebido_em', rotulo: 'Recebido em', tipo: 'data', largura: 9 }, { id: 'atraso', rotulo: 'Dias atraso', tipo: 'numero', largura: 6 },
  ]
  const totais = somar(linhas, colunas)
  const vencido = r2(linhas.filter(l => l.situacao === 'Vencido').reduce((s, l) => s + Number(l.saldo), 0))
  return {
    titulo: 'Contas a receber', subtitulo: '', colunas, linhas, totais, avisos: [],
    resumo: [{ rotulo: 'Parcelas', valor: linhas.length, tipo: 'numero' }, { rotulo: 'Total', valor: totais.valor, tipo: 'moeda' }, { rotulo: 'Recebido', valor: totais.recebido, tipo: 'moeda' }, { rotulo: 'Em aberto', valor: totais.saldo, tipo: 'moeda' }, { rotulo: 'Vencido', valor: vencido, tipo: 'moeda' }, { rotulo: 'Em cheque/boleto', valor: totais.aguardando, tipo: 'moeda' }],
  }
}

async function porPessoa(c: Ctx, lado: 'fornecedores' | 'clientes'): Promise<ResultadoRelatorio> {
  const tabela = lado === 'fornecedores' ? 'financeiro_contas_pagar' : 'financeiro_contas_receber'
  const nomeCampo = lado === 'fornecedores' ? 'fornecedor_nome' : 'cliente_nome'
  const titulos = await buscarTodos((a, b) => supabaseAdmin.from(tabela)
    .select(`id,${nomeCampo},vencimento,valor,status,data_pagamento,valor_pago,valor_desconto`)
    .eq('empresa_id', c.empresa).neq('status', 'cancelado').gte('vencimento', c.inicio).lte('vencimento', c.fim).order('id').range(a, b))
  const mapa = new Map<string, { nome: string; titulos: number; total: number; pago: number; aberto: number; vencido: number; ultimo: string | null; proximo: string | null }>()
  for (const t of titulos) {
    const nome = String(t[nomeCampo] || 'Sem nome').trim()
    const k = nome.toLowerCase()
    const g = mapa.get(k) || { nome, titulos: 0, total: 0, pago: 0, aberto: 0, vencido: 0, ultimo: null, proximo: null }
    const pago = t.status === 'pago' ? r2(t.valor_pago ?? t.valor) : r2(t.valor_pago)
    const saldo = t.status === 'pago' ? 0 : Math.max(0, r2(r2(t.valor) - r2(t.valor_pago) - r2(t.valor_desconto)))
    g.titulos++; g.total += r2(t.valor); g.pago += pago; g.aberto += saldo
    if (saldo > 0.005 && t.vencimento && t.vencimento < c.hoje) g.vencido += saldo
    if (t.data_pagamento && (!g.ultimo || t.data_pagamento > g.ultimo)) g.ultimo = t.data_pagamento
    if (saldo > 0.005 && t.vencimento && t.vencimento >= c.hoje && (!g.proximo || t.vencimento < g.proximo)) g.proximo = t.vencimento
    mapa.set(k, g)
  }
  let grupos = [...mapa.values()].filter(g => contem(c.busca, g.nome))
  if (c.status === 'aberto') grupos = grupos.filter(g => g.aberto > 0.005)
  if (c.status === 'vencido') grupos = grupos.filter(g => g.vencido > 0.005)
  grupos.sort((a, b) => b.total - a.total)
  const ehF = lado === 'fornecedores'
  const linhas: LinhaRelatorio[] = grupos.map(g => ({ nome: g.nome, titulos: g.titulos, total: r2(g.total), pago: r2(g.pago), aberto: r2(g.aberto), vencido: r2(g.vencido), ultimo: g.ultimo, proximo: g.proximo }))
  const colunas: ColunaRelatorio[] = [
    { id: 'nome', rotulo: ehF ? 'Fornecedor' : 'Cliente', tipo: 'texto', largura: 26 }, { id: 'titulos', rotulo: ehF ? 'Títulos' : 'Parcelas', tipo: 'numero', largura: 7 },
    { id: 'total', rotulo: 'Total', tipo: 'moeda', largura: 12 }, { id: 'pago', rotulo: ehF ? 'Pago' : 'Recebido', tipo: 'moeda', largura: 12 },
    { id: 'aberto', rotulo: 'Em aberto', tipo: 'moeda', largura: 12 }, { id: 'vencido', rotulo: 'Vencido', tipo: 'moeda', largura: 12 },
    { id: 'ultimo', rotulo: ehF ? 'Último pagamento' : 'Último recebimento', tipo: 'data', largura: 10 }, { id: 'proximo', rotulo: 'Próximo vencimento', tipo: 'data', largura: 10 },
  ]
  const totais = somar(linhas, colunas)
  return {
    titulo: ehF ? 'Contas a pagar por fornecedor' : 'Contas a receber por cliente', subtitulo: '', colunas, linhas, totais, avisos: [],
    resumo: [{ rotulo: ehF ? 'Fornecedores' : 'Clientes', valor: linhas.length, tipo: 'numero' }, { rotulo: 'Total', valor: totais.total, tipo: 'moeda' }, { rotulo: ehF ? 'Pago' : 'Recebido', valor: totais.pago, tipo: 'moeda' }, { rotulo: 'Em aberto', valor: totais.aberto, tipo: 'moeda' }, { rotulo: 'Vencido', valor: totais.vencido, tipo: 'moeda' }],
  }
}

// Movimentos realizados no período (base de "feitos", "categoria" e "centro de custo").
async function realizadosBase(c: Ctx) {
  const [pagos, recebimentos, manuais, plano, centros] = await Promise.all([
    buscarTodos((a, b) => supabaseAdmin.from('financeiro_contas_pagar').select('id,fornecedor_nome,documento,descricao,valor,valor_pago,data_pagamento,forma_pagamento')
      .eq('empresa_id', c.empresa).eq('status', 'pago').gte('data_pagamento', c.inicio).lte('data_pagamento', c.fim).order('id').range(a, b)),
    buscarTodos((a, b) => supabaseAdmin.from('financeiro_recebimentos').select('id,cliente_nome,referencia,valor,forma,data_recebimento')
      .eq('empresa_id', c.empresa).neq('status', 'cancelado').gte('data_recebimento', c.inicio).lte('data_recebimento', c.fim).order('id').range(a, b)),
    buscarTodos((a, b) => supabaseAdmin.from('financeiro_movimentos_conta').select('id,tipo,data,descricao,valor,plano_conta_id')
      .eq('empresa_id', c.empresa).is('estornado_em', null).neq('tipo', 'transferencia').gte('data', c.inicio).lte('data', c.fim).order('id').range(a, b)),
    buscarTodos((a, b) => supabaseAdmin.from('financeiro_plano_contas').select('id,nome,grupo,codigo').eq('empresa_id', c.empresa).order('id').range(a, b)),
    buscarTodos((a, b) => supabaseAdmin.from('financeiro_centros_custo').select('id,nome').eq('empresa_id', c.empresa).order('id').range(a, b)),
  ])
  const idsP = pagos.map(p => p.id), idsR = recebimentos.map(r => r.id), idsM = manuais.map(m => m.id)
  const [clP, clR, formas, vP, vR, vM] = await Promise.all([
    emLotes<any>(idsP, l => supabaseAdmin.from('financeiro_conta_classificacoes').select('conta_pagar_id,plano_conta_id').eq('empresa_id', c.empresa).in('conta_pagar_id', l)),
    emLotes<any>(idsR, l => supabaseAdmin.from('financeiro_receita_classificacoes').select('recebimento_id,plano_conta_id').eq('empresa_id', c.empresa).in('recebimento_id', l)),
    emLotes<any>(idsR, l => supabaseAdmin.from('financeiro_recebimento_formas').select('recebimento_id,ordem,forma,valor').eq('empresa_id', c.empresa).in('recebimento_id', l)),
    emLotes<any>(idsP, l => supabaseAdmin.from('financeiro_centro_custo_vinculos').select('origem_id,centro_id').eq('empresa_id', c.empresa).eq('origem', 'pagar').in('origem_id', l)),
    emLotes<any>(idsR, l => supabaseAdmin.from('financeiro_centro_custo_vinculos').select('origem_id,centro_id').eq('empresa_id', c.empresa).eq('origem', 'recebimento').in('origem_id', l)),
    emLotes<any>(idsM, l => supabaseAdmin.from('financeiro_centro_custo_vinculos').select('origem_id,centro_id').eq('empresa_id', c.empresa).eq('origem', 'movimento').in('origem_id', l)),
  ])
  const planoPor = new Map(plano.map(p => [p.id, p]))
  const centroNome = new Map(centros.map(p => [p.id, p.nome]))
  const catP = new Map(clP.map(x => [x.conta_pagar_id, x.plano_conta_id]))
  const catR = new Map(clR.map(x => [x.recebimento_id, x.plano_conta_id]))
  const ccP = new Map(vP.map(x => [x.origem_id, x.centro_id]))
  const ccR = new Map(vR.map(x => [x.origem_id, x.centro_id]))
  const ccM = new Map(vM.map(x => [x.origem_id, x.centro_id]))
  const formasPor = new Map<string, any[]>()
  for (const f of formas) formasPor.set(f.recebimento_id, [...(formasPor.get(f.recebimento_id) || []), f])
  type Mov = { data: string; tipo: 'entrada' | 'saida'; pessoa: string; descricao: string; forma: string; valor: number; plano: any; centro: string; origem: string }
  const movs: Mov[] = []
  for (const p of pagos) movs.push({ data: p.data_pagamento, tipo: 'saida', pessoa: p.fornecedor_nome || '—', descricao: p.descricao || p.documento || 'Pagamento', forma: rotuloForma(p.forma_pagamento), valor: r2(p.valor_pago ?? p.valor), plano: planoPor.get(catP.get(p.id)), centro: centroNome.get(ccP.get(p.id)) || '', origem: 'Contas a pagar' })
  for (const r of recebimentos) {
    const partes = r.forma === 'multiplo' ? (formasPor.get(r.id) || []).sort((a, b) => a.ordem - b.ordem) : []
    const forma = partes.length ? partes.map(f => `${rotuloForma(f.forma)} ${r2(f.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`).join(' + ') : rotuloForma(r.forma)
    movs.push({ data: r.data_recebimento, tipo: 'entrada', pessoa: r.cliente_nome || '—', descricao: r.referencia || 'Recebimento', forma, valor: r2(r.valor), plano: planoPor.get(catR.get(r.id)), centro: centroNome.get(ccR.get(r.id)) || '', origem: 'Recebimentos' })
  }
  for (const m of manuais) movs.push({ data: m.data, tipo: m.tipo === 'entrada' ? 'entrada' : 'saida', pessoa: '—', descricao: m.descricao || 'Lançamento manual', forma: 'Lançamento manual', valor: r2(m.valor), plano: planoPor.get(m.plano_conta_id), centro: centroNome.get(ccM.get(m.id)) || '', origem: 'Lançamento manual' })
  return { movs, formasPor, recebimentos }
}

async function realizados(c: Ctx): Promise<ResultadoRelatorio> {
  const { movs } = await realizadosBase(c)
  const lista = movs.filter(m => (c.status === 'todos' || m.tipo === c.status) && contem(c.busca, m.pessoa, m.descricao, m.forma))
    .sort((a, b) => a.data.localeCompare(b.data) || a.tipo.localeCompare(b.tipo))
  const linhas: LinhaRelatorio[] = lista.map(m => ({ data: m.data, tipo: m.tipo === 'entrada' ? 'Recebimento' : 'Pagamento', pessoa: m.pessoa, descricao: m.descricao, forma: m.forma, categoria: m.plano?.nome || (m.tipo === 'entrada' ? 'Receita a classificar' : 'A classificar'), entrada: m.tipo === 'entrada' ? m.valor : 0, saida: m.tipo === 'saida' ? m.valor : 0 }))
  const colunas: ColunaRelatorio[] = [
    { id: 'data', rotulo: 'Data', tipo: 'data', largura: 9 }, { id: 'tipo', rotulo: 'Tipo', tipo: 'texto', largura: 9 },
    { id: 'pessoa', rotulo: 'Cliente / fornecedor', tipo: 'texto', largura: 18 }, { id: 'descricao', rotulo: 'Descrição', tipo: 'texto', largura: 18 },
    { id: 'forma', rotulo: 'Forma', tipo: 'texto', largura: 14 }, { id: 'categoria', rotulo: 'Categoria', tipo: 'texto', largura: 13 },
    { id: 'entrada', rotulo: 'Entrada', tipo: 'moeda', largura: 10 }, { id: 'saida', rotulo: 'Saída', tipo: 'moeda', largura: 10 },
  ]
  const totais = somar(linhas, colunas)
  // Resumo por forma (recebimento com várias formas entra em cada uma pela parte dela).
  const porForma = new Map<string, number>()
  for (const m of lista) porForma.set(`${m.tipo === 'entrada' ? 'Recebido' : 'Pago'} · ${m.forma.includes(' + ') ? 'Várias formas' : m.forma}`, r2((porForma.get(`${m.tipo === 'entrada' ? 'Recebido' : 'Pago'} · ${m.forma.includes(' + ') ? 'Várias formas' : m.forma}`) || 0) + m.valor))
  return {
    titulo: 'Pagamentos e recebimentos feitos', subtitulo: '', colunas, linhas, totais, avisos: [],
    resumo: [{ rotulo: 'Recebido', valor: totais.entrada, tipo: 'moeda' }, { rotulo: 'Pago', valor: totais.saida, tipo: 'moeda' }, { rotulo: 'Resultado', valor: r2(totais.entrada - totais.saida), tipo: 'moeda' },
      ...[...porForma.entries()].sort((a, b) => b[1] - a[1]).map(([rotulo, valor]) => ({ rotulo, valor, tipo: 'moeda' as const }))],
  }
}

const GRUPO_ROTULO: Record<string, string> = { receita: 'Receitas', cmv: 'Custo das obras (CMV)', despesa_operacional: 'Despesas operacionais', despesa_financeira: 'Despesas financeiras', tributo: 'Tributos', investimento: 'Investimentos', estoque: 'Estoque', transferencia: 'Transferências', nao_classificado: 'Sem classificação' }

async function porCategoria(c: Ctx, modo: 'categorias' | 'centros'): Promise<ResultadoRelatorio> {
  const { movs } = await realizadosBase(c)
  const mapa = new Map<string, { grupo: string; codigo: string; nome: string; entradas: number; saidas: number; qtd: number }>()
  for (const m of movs) {
    const chave = modo === 'categorias' ? (m.plano?.id || 'sem-' + m.tipo) : (m.centro || 'sem')
    const g = mapa.get(chave) || (modo === 'categorias'
      ? { grupo: m.plano ? (GRUPO_ROTULO[m.plano.grupo] || m.plano.grupo || '—') : 'Sem classificação', codigo: m.plano?.codigo || '', nome: m.plano?.nome || (m.tipo === 'entrada' ? 'Receita a classificar' : 'Despesa a classificar'), entradas: 0, saidas: 0, qtd: 0 }
      : { grupo: '', codigo: '', nome: m.centro || 'Sem centro de custo', entradas: 0, saidas: 0, qtd: 0 })
    if (m.tipo === 'entrada') g.entradas += m.valor; else g.saidas += m.valor
    g.qtd++
    mapa.set(chave, g)
  }
  const grupos = [...mapa.values()].filter(g => contem(c.busca, g.nome, g.codigo, g.grupo))
    .sort((a, b) => (a.grupo || '').localeCompare(b.grupo || '') || (a.codigo || '').localeCompare(b.codigo || '', 'pt-BR', { numeric: true }) || a.nome.localeCompare(b.nome))
  const linhas: LinhaRelatorio[] = grupos.map(g => ({ ...(modo === 'categorias' ? { grupo: g.grupo, codigo: g.codigo || '—' } : {}), nome: g.nome, qtd: g.qtd, entradas: r2(g.entradas), saidas: r2(g.saidas), resultado: r2(g.entradas - g.saidas) }))
  const colunas: ColunaRelatorio[] = [
    ...(modo === 'categorias' ? [{ id: 'grupo', rotulo: 'Grupo', tipo: 'texto' as const, largura: 12 }, { id: 'codigo', rotulo: 'Código', tipo: 'texto' as const, largura: 7 }] : []),
    { id: 'nome', rotulo: modo === 'categorias' ? 'Categoria' : 'Centro de custo', tipo: 'texto', largura: 24 }, { id: 'qtd', rotulo: 'Lançamentos', tipo: 'numero', largura: 8 },
    { id: 'entradas', rotulo: 'Entradas', tipo: 'moeda', largura: 12 }, { id: 'saidas', rotulo: 'Saídas', tipo: 'moeda', largura: 12 }, { id: 'resultado', rotulo: 'Resultado', tipo: 'moeda', largura: 12 },
  ]
  const totais = somar(linhas, colunas)
  const semClasse = grupos.filter(g => modo === 'categorias' ? g.grupo === 'Sem classificação' : g.nome === 'Sem centro de custo').reduce((s, g) => s + g.entradas + g.saidas, 0)
  return {
    titulo: modo === 'categorias' ? 'Resultado por categoria (plano de contas)' : 'Resultado por centro de custo', subtitulo: '', colunas, linhas, totais,
    avisos: semClasse > 0.005 ? [`${r2(semClasse).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} em lançamentos ainda sem ${modo === 'categorias' ? 'categoria' : 'centro de custo'}.`] : [],
    resumo: [{ rotulo: 'Entradas', valor: totais.entradas, tipo: 'moeda' }, { rotulo: 'Saídas', valor: totais.saidas, tipo: 'moeda' }, { rotulo: 'Resultado', valor: totais.resultado, tipo: 'moeda' }],
  }
}

async function chequesBoletos(c: Ctx): Promise<ResultadoRelatorio> {
  const itens = await buscarTodos((a, b) => {
    let x = supabaseAdmin.from('financeiro_recebiveis').select('tipo,cliente_nome,banco,numero,emitente_nome,valor,data_recebido,data_bom_para,status,data_deposito,data_compensacao,data_devolucao,motivo_status')
      .eq('empresa_id', c.empresa).gte('data_bom_para', c.inicio).lte('data_bom_para', c.fim)
    if (c.status === 'pendentes') x = x.in('status', ['em_aberto', 'depositado'])
    else if (c.status === 'compensado') x = x.eq('status', 'compensado')
    else if (c.status === 'devolvido') x = x.in('status', ['devolvido', 'cancelado'])
    return x.order('data_bom_para').order('id').range(a, b)
  })
  const rotulo = (s: string, t: string) => s === 'em_aberto' ? (t === 'boleto' ? 'Em aberto' : 'Em carteira') : s === 'compensado' ? (t === 'boleto' ? 'Pago' : 'Compensado') : ({ depositado: 'Depositado', devolvido: 'Devolvido', cancelado: 'Cancelado' } as Record<string, string>)[s] || s
  const linhas: LinhaRelatorio[] = itens.filter(i => contem(c.busca, i.cliente_nome, i.emitente_nome, i.banco, i.numero)).map(i => ({
    tipo: i.tipo === 'cheque' ? 'Cheque' : 'Boleto', cliente: i.cliente_nome, emitente: i.emitente_nome || '—', banco: i.banco || '—', numero: i.numero || '—',
    recebido: i.data_recebido, bom_para: i.data_bom_para, valor: r2(i.valor), situacao: rotulo(i.status, i.tipo),
    data_situacao: i.data_compensacao || i.data_devolucao || i.data_deposito || null, motivo: i.motivo_status || '',
  }))
  const colunas: ColunaRelatorio[] = [
    { id: 'tipo', rotulo: 'Tipo', tipo: 'texto', largura: 6 }, { id: 'cliente', rotulo: 'Cliente', tipo: 'texto', largura: 16 }, { id: 'emitente', rotulo: 'Emitente', tipo: 'texto', largura: 14 },
    { id: 'banco', rotulo: 'Banco', tipo: 'texto', largura: 10 }, { id: 'numero', rotulo: 'Nº', tipo: 'texto', largura: 7 }, { id: 'recebido', rotulo: 'Recebido em', tipo: 'data', largura: 9 },
    { id: 'bom_para', rotulo: 'Bom para / vence', tipo: 'data', largura: 9 }, { id: 'valor', rotulo: 'Valor', tipo: 'moeda', largura: 10 }, { id: 'situacao', rotulo: 'Situação', tipo: 'texto', largura: 9 },
    { id: 'data_situacao', rotulo: 'Data da situação', tipo: 'data', largura: 9 }, { id: 'motivo', rotulo: 'Motivo', tipo: 'texto', largura: 12 },
  ]
  const totais = somar(linhas, colunas)
  const soma = (f: (l: LinhaRelatorio) => boolean) => r2(linhas.filter(f).reduce((s, l) => s + Number(l.valor), 0))
  return {
    titulo: 'Cheques e boletos', subtitulo: '', colunas, linhas, totais, avisos: [],
    resumo: [{ rotulo: 'Quantidade', valor: linhas.length, tipo: 'numero' }, { rotulo: 'Total', valor: totais.valor, tipo: 'moeda' },
      { rotulo: 'A compensar', valor: soma(l => ['Em carteira', 'Em aberto', 'Depositado'].includes(String(l.situacao))), tipo: 'moeda' },
      { rotulo: 'Compensado / pago', valor: soma(l => ['Compensado', 'Pago'].includes(String(l.situacao))), tipo: 'moeda' },
      { rotulo: 'Devolvido / cancelado', valor: soma(l => ['Devolvido', 'Cancelado'].includes(String(l.situacao))), tipo: 'moeda' }],
  }
}

export async function GET(req: NextRequest) {
  const u = await autenticarCompras(req)
  if (!u) return erro('Sessão expirada ou inválida.', 401)
  if (!(await podeFinanceiroTela(u, ACOES_FINANCEIRO_TELAS.relatorio))) return erro('Sem permissão para os relatórios do Financeiro.', 403)
  const p = req.nextUrl.searchParams
  const tipo = p.get('tipo') || ''
  const def = definicaoRelatorio(tipo)
  if (!def || tipo === 'fluxo') return erro('Relatório inválido.')
  const inicio = p.get('inicio') || '', fim = p.get('fim') || ''
  if (!data.test(inicio) || !data.test(fim) || inicio > fim) return erro('Informe um período válido.')
  if (diasEntre(inicio, fim) > 1100) return erro('Período máximo de 3 anos.')
  const status = def.status.some(s => s.valor === p.get('status')) ? String(p.get('status')) : def.status[0].valor
  const ctx: Ctx = { empresa: u.empresa_id, inicio, fim, status, busca: String(p.get('busca') || '').trim().toLowerCase().slice(0, 80), hoje: hojeSP() }
  try {
    const r = tipo === 'pagar' ? await contasPagar(ctx)
      : tipo === 'receber' ? await contasReceber(ctx)
      : tipo === 'fornecedores' || tipo === 'clientes' ? await porPessoa(ctx, tipo)
      : tipo === 'realizados' ? await realizados(ctx)
      : tipo === 'categorias' || tipo === 'centros' ? await porCategoria(ctx, tipo)
      : await chequesBoletos(ctx)
    r.subtitulo = `${def.baseData}: ${inicio.split('-').reverse().join('/')} a ${fim.split('-').reverse().join('/')} · ${def.status.find(s => s.valor === status)?.rotulo || ''}${ctx.busca ? ` · busca "${ctx.busca}"` : ''}`
    return NextResponse.json({ ok: true, relatorio: r, geradoEm: new Date().toISOString(), geradoPor: u.nome }, { headers: cab })
  } catch (e) {
    if (e instanceof Error && e.message === 'LIMITE') return erro('Muitos lançamentos neste período. Reduza o período.', 413)
    console.error('relatorio financeiro', tipo, e)
    return erro('Não foi possível gerar o relatório.', 500)
  }
}
