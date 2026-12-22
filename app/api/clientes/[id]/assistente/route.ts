import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarTenant } from '@/lib/tenantServer'
import { contextoCliente360Server } from '@/lib/cliente360AcessoServer'
import { podeCliente360, type RecursoCliente360 } from '@/lib/cliente360Permissoes'
import { extrairPrevisaoWVetro } from '@/lib/wvetroCmvResumo'
import {
  SUGESTOES_ASSISTENTE, detectarIntencao, numeroCitado, itensDoPayload, filtrarItensCitados, barrasDoPayload,
  acessoriosDosItens, cortesDosItens, perfisAgrupados, planoCorteDosCortes, relatorioListaCorte, relatorioPlanoCorte,
  relatorioTabela, moedaBR, numeroBR, dataBR, r2, num,
} from '@/lib/assistenteObra'
import type { ResultadoRelatorio } from '@/lib/relatoriosFinanceiro'
import { avaliarFluxoVenda } from '@/lib/vendaFluxoResumo'
import { codigosCitados, perguntaSemCodigos, mesmoCodigo, type IntencaoAssistente } from '@/lib/assistenteObra'
import { responderLivreCliente360 } from '@/lib/assistenteObraIA'
import { registrarMensagemAssistente, historicoDoUsuario } from '@/lib/assistenteHistorico'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Assistente do Cliente 360 (sem IA, custo zero): responde perguntas comuns com dados do próprio Atlas.
// Respeita as permissões do Cliente 360 de quem pergunta (financeiro, orçamentos, vendas).
type Resposta = { texto: string; linhas?: string[]; relatorio?: ResultadoRelatorio; links?: { rotulo: string; href: string }[]; orcamento?: { id: string; rotulo: string } | null; sugestoes?: string[] }
const json = (r: Resposta | Record<string, unknown>, status = 200) => NextResponse.json(r, { status, headers: { 'Cache-Control': 'private, no-store' } })
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const semPermissao = (o: string): Resposta => ({ texto: `Seu usuário não tem acesso a ${o} neste Cliente 360.` })
// Grupo de perguntas que o Master libera por usuário (Permissões do Cliente 360).
const GRUPO_INTENCAO: Partial<Record<IntencaoAssistente, RecursoCliente360>> = {
  em_aberto: 'assistente_financeiro', ultimo_pagamento: 'assistente_financeiro', pagamentos: 'assistente_financeiro', recibo: 'assistente_financeiro',
  primeiro_orcamento: 'assistente_obra', orcamentos: 'assistente_obra', etapa_obra: 'assistente_obra', prazo_entrega: 'assistente_obra', vidros: 'assistente_obra',
  tipologias: 'assistente_tecnico', kg_perfil: 'assistente_tecnico', lista_compra: 'assistente_tecnico', acessorios: 'assistente_tecnico', perfis: 'assistente_tecnico', lista_corte: 'assistente_tecnico', plano_corte: 'assistente_tecnico', sobras: 'assistente_tecnico',
  cmv: 'assistente_custos',
}
const ROTULO_GRUPO: Record<string, string> = { assistente_financeiro: 'perguntas de financeiro', assistente_obra: 'perguntas de orçamento e andamento da obra', assistente_tecnico: 'perguntas técnicas da obra', assistente_custos: 'perguntas de custo e CMV' }
const intencaoLiberada = (pode: (r: RecursoCliente360) => boolean, i: IntencaoAssistente | null) => { const g = i ? GRUPO_INTENCAO[i] : undefined; return !g || pode(g) }

type Orc = { id: string; numero: number | null; created_at: string; valor_estimado: number | null; status: string | null; obra_nome: string | null; revisao_atual: boolean | null; wvetro_numero: string | null; tem_itens: string | null }
const numeroWvetro = (o: Orc) => String(o?.wvetro_numero || '').trim()
const temPayload = (o: Orc) => Boolean(o?.tem_itens)
const rotuloOrc = (o: Orc) => [o.numero ? `Orçamento ${o.numero}` : 'Orçamento', numeroWvetro(o) ? `W.Vetro ${numeroWvetro(o)}` : '', o.obra_nome || '', dataBR(o.created_at)].filter(Boolean).join(' · ')

async function contexto(req: NextRequest, clienteId: string) {
  const usuario = await autenticarTenant(req)
  if (!usuario) return { erro: json({ error: 'Não autenticado.' }, 401) }
  if (!uuid.test(clienteId)) return { erro: json({ error: 'Cliente inválido.' }, 400) }
  const acesso = await contextoCliente360Server(usuario)
  const pode = (r: RecursoCliente360) => podeCliente360(acesso, r)
  const { data: cliente, error } = await supabaseAdmin.from('clientes').select('id,nome').eq('id', clienteId).eq('empresa_id', usuario.empresa_id).maybeSingle()
  if (error) throw error
  if (!cliente) return { erro: json({ error: 'Cliente não encontrado.' }, 404) }
  if (!pode('visao') && !pode('orcamentos') && !pode('vendas') && !pode('financeiro')) return { erro: json({ error: 'Cliente 360 não liberado.' }, 403) }
  if (!pode('assistente')) return { erro: json({ error: 'O assistente não está liberado para o seu usuário. Peça ao Master.' }, 403) }
  return { usuario, pode, cliente }
}

// Lista leve (sem o payload do W.Vetro); o payload só é lido do orçamento escolhido.
async function listarOrcamentos(empresaId: string, clienteId: string) {
  const { data, error } = await supabaseAdmin.from('orcamentos')
    .select('id,numero,created_at,valor_estimado,status,obra_nome,revisao_atual,wvetro_numero:wvetro_fluxo->>numero,tem_itens:wvetro_fluxo->payload_bruto->Itens->0->>Id')
    .eq('empresa_id', empresaId).eq('cliente_id', clienteId).order('created_at', { ascending: true }).limit(300)
  if (error) throw error
  return (data || []) as unknown as Orc[]
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const c = await contexto(req, params.id)
    // ?check=1: a tela só pergunta se o botão pode aparecer para este usuário.
    if (req.nextUrl.searchParams.get('check') === '1') return json({ liberado: !c.erro })
    if (c.erro) return c.erro
    const orcamentos = c.pode('orcamentos') || c.pode('vendas') ? await listarOrcamentos(c.usuario.empresa_id, c.cliente.id) : []
    const { data: vendas } = orcamentos.length ? await supabaseAdmin.from('vendas_obras').select('orcamento_id').eq('empresa_id', c.usuario.empresa_id).eq('cliente_id', c.cliente.id).is('excluida_em', null) : { data: [] as any[] }
    const vendidos = new Set((vendas || []).map((v: any) => v.orcamento_id))
    const lista = orcamentos.filter(o => o.revisao_atual !== false).reverse().map(o => ({ id: o.id, rotulo: rotuloOrc(o) + (vendidos.has(o.id) ? ' · vendido' : ''), temWvetro: temPayload(o), vendido: vendidos.has(o.id) }))
    const historico = await historicoDoUsuario(c.usuario.empresa_id, c.usuario.id, c.cliente.id)
    return json({ ok: true, cliente: c.cliente.nome, orcamentos: lista, sugestoes: SUGESTOES_ASSISTENTE.filter(s => intencaoLiberada(c.pode, detectarIntencao(s.pergunta))), historico })
  } catch (e) {
    console.error('Assistente Cliente 360 (GET)', e)
    return json({ error: 'Não foi possível abrir o assistente.' }, 500)
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const c = await contexto(req, params.id)
    if (c.erro) return c.erro
    const { usuario, pode, cliente } = c
    const body = await req.json().catch(() => ({}))
    const pergunta = String(body?.pergunta || '').slice(0, 500)
    const orcamentoEscolhido = uuid.test(String(body?.orcamentoId || '')) ? String(body.orcamentoId) : ''
    const intencao = detectarIntencao(pergunta)
    // Toda resposta desta pergunta fica no histórico do usuário (o Master vê todas).
    const json = async (r: Resposta | Record<string, unknown>, status = 200) => {
      if (status === 200 && pergunta.trim()) await registrarMensagemAssistente({ empresaId: usuario.empresa_id, usuarioId: usuario.id, usuarioNome: usuario.nome || null, clienteId: cliente.id, clienteNome: cliente.nome, orcamentoId: orcamentoEscolhido || null, pergunta, intencao, resposta: r })
      return NextResponse.json(r, { status, headers: { 'Cache-Control': 'private, no-store' } })
    }
    const primeiroNome = String(usuario.nome || '').trim().split(/\s+/)[0]

    if (!intencao && pergunta.trim().length >= 4) {
      const livre = await responderLivreCliente360({ req, usuario, cliente, pode, pergunta, orcamentoId: orcamentoEscolhido || null })
      if (livre) return json(livre)
    }

    if (intencao && !intencaoLiberada(pode, intencao)) return json({ texto: `Seu usuário não está liberado para ${ROTULO_GRUPO[GRUPO_INTENCAO[intencao] as string] || 'essa pergunta'} no assistente. Peça ao Master.` })
    const sugestoesLiberadas = SUGESTOES_ASSISTENTE.filter(s => intencaoLiberada(pode, detectarIntencao(s.pergunta)))
    if (!intencao || intencao === 'ajuda' || intencao === 'saudacao') {
      const inicio = intencao === 'saudacao' ? `Olá${primeiroNome ? ', ' + primeiroNome : ''}! ` : intencao ? '' : 'Ainda não sei responder essa pergunta sozinho. '
      return json({ texto: inicio + `Sou o assistente do cliente ${cliente.nome}. Respondo na hora, com os dados do Atlas, perguntas como estas:`, sugestoes: sugestoesLiberadas.map(s => s.pergunta) })
    }

    // ---------------- Financeiro ----------------
    if (['em_aberto', 'ultimo_pagamento', 'pagamentos', 'recibo'].includes(intencao)) {
      if (!pode('financeiro')) return json(semPermissao('o financeiro'))
      if (intencao === 'em_aberto') {
        const { data, error } = await supabaseAdmin.from('financeiro_contas_receber').select('id,documento,parcela,total_parcelas,vencimento,valor,valor_pago,valor_desconto,status').eq('empresa_id', usuario.empresa_id).eq('cliente_id', cliente.id).eq('status', 'aberto').order('vencimento', { ascending: true }).limit(500)
        if (error) throw error
        const contas = (data || []).map(x => ({ ...x, saldo: Math.max(0, num(x.valor) - num(x.valor_pago) - num(x.valor_desconto)) })).filter(x => x.saldo > 0.004)
        if (!contas.length) return json({ texto: `${cliente.nome} não tem nada em aberto no Atlas.` })
        const hoje = new Date().toISOString().slice(0, 10)
        const total = r2(contas.reduce((s, x) => s + x.saldo, 0))
        const vencidas = contas.filter(x => x.vencimento && x.vencimento < hoje)
        const totalVencido = r2(vencidas.reduce((s, x) => s + x.saldo, 0))
        const linhas = contas.slice(0, 12).map(x => `${dataBR(x.vencimento)} — ${moedaBR(x.saldo)}${x.documento ? ' · ' + x.documento : ''}${x.total_parcelas ? ` (${x.parcela}/${x.total_parcelas})` : ''}${x.vencimento && x.vencimento < hoje ? ' · vencida' : ''}`)
        return json({ texto: `Em aberto: ${moedaBR(total)} em ${contas.length} parcela(s).` + (vencidas.length ? ` Vencido: ${moedaBR(totalVencido)} (${vencidas.length}).` : ' Nenhuma vencida.'), linhas: [...linhas, ...(contas.length > 12 ? [`… e mais ${contas.length - 12} parcela(s).`] : [])] })
      }
      const { data, error } = await supabaseAdmin.from('financeiro_recebimentos').select('id,data_recebimento,valor,valor_desconto,forma,referencia,status,venda_obra_id').eq('empresa_id', usuario.empresa_id).eq('cliente_id', cliente.id).neq('status', 'cancelado').order('data_recebimento', { ascending: false }).limit(200)
      if (error) throw error
      const recs = data || []
      if (!recs.length) return json({ texto: `Não há pagamentos registrados para ${cliente.nome}.` })
      const forma = (f: unknown) => String(f || '').replace(/_/g, ' ')
      if (intencao === 'ultimo_pagamento') {
        const u = recs[0]
        return json({ texto: `O último pagamento foi em ${dataBR(u.data_recebimento)}: ${moedaBR(num(u.valor))}${u.forma ? ' em ' + forma(u.forma) : ''}.`, links: [{ rotulo: 'Abrir recibo deste pagamento', href: `/financeiro/recibo/receber/${u.id}` }] })
      }
      if (intencao === 'recibo') {
        return json({ texto: 'Escolha o pagamento para abrir o recibo (dá para imprimir ou salvar em PDF):', links: recs.slice(0, 15).map(r => ({ rotulo: `${dataBR(r.data_recebimento)} — ${moedaBR(num(r.valor))}${r.forma ? ' · ' + forma(r.forma) : ''}`, href: `/financeiro/recibo/receber/${r.id}` })) })
      }
      const total = r2(recs.reduce((s, r) => s + num(r.valor), 0))
      return json({
        texto: `${recs.length} pagamento(s) registrado(s), somando ${moedaBR(total)}.`,
        linhas: recs.slice(0, 15).map(r => `${dataBR(r.data_recebimento)} — ${moedaBR(num(r.valor))}${r.forma ? ' · ' + forma(r.forma) : ''}${r.referencia ? ' · ' + r.referencia : ''}`),
        relatorio: relatorioTabela(`Pagamentos — ${cliente.nome}`, `${recs.length} pagamento(s)`, [{ id: 'data', rotulo: 'Data', tipo: 'data', largura: 10 }, { id: 'valor', rotulo: 'Valor', tipo: 'moeda', largura: 10 }, { id: 'forma', rotulo: 'Forma', tipo: 'texto', largura: 12 }, { id: 'ref', rotulo: 'Referência', tipo: 'texto', largura: 30 }], recs.map(r => ({ data: r.data_recebimento, valor: num(r.valor), forma: forma(r.forma), ref: r.referencia || '' })), [{ rotulo: 'Total recebido', valor: total, tipo: 'moeda' }]),
      })
    }

    // ---------------- Orçamentos ----------------
    if (!pode('orcamentos') && !pode('vendas')) return json(semPermissao('orçamentos e vendas'))
    const todos = await listarOrcamentos(usuario.empresa_id, cliente.id)
    if (!todos.length) return json({ texto: `${cliente.nome} ainda não tem orçamento no Atlas.` })

    if (intencao === 'primeiro_orcamento' || intencao === 'orcamentos') {
      const atuais = todos.filter(o => o.revisao_atual !== false)
      if (intencao === 'primeiro_orcamento') {
        const p = todos[0]
        return json({ texto: `O primeiro orçamento foi feito em ${dataBR(p.created_at)}: ${rotuloOrc(p)}${p.valor_estimado ? ', ' + moedaBR(num(p.valor_estimado)) : ''}.` })
      }
      return json({ texto: `${atuais.length} orçamento(s), do mais novo para o mais antigo:`, linhas: [...atuais].reverse().slice(0, 15).map(o => rotuloOrc(o) + (o.valor_estimado ? ' — ' + moedaBR(num(o.valor_estimado)) : '') + (o.status ? ' · ' + o.status : '')) })
    }

    // Orçamento alvo: o escolhido no assistente, o número citado ou o último vendido / com W.Vetro.
    const { data: vendas } = await supabaseAdmin.from('vendas_obras').select('id,numero,orcamento_id,obra_id,created_at,confirmado_em,valor_venda').eq('empresa_id', usuario.empresa_id).eq('cliente_id', cliente.id).is('excluida_em', null).order('created_at', { ascending: false })
    const vendaDe = new Map((vendas || []).map((v: any) => [v.orcamento_id, v]))
    const citado = numeroCitado(pergunta)
    const alvo = (orcamentoEscolhido && todos.find(o => o.id === orcamentoEscolhido))
      || (citado && todos.find(o => String(o.numero || '') === citado || numeroWvetro(o) === citado))
      || [...todos].reverse().find(o => vendaDe.has(o.id) && temPayload(o))
      || [...todos].reverse().find(o => temPayload(o) && o.revisao_atual !== false)
      || null

    // ---------------- Etapa, prazo e vidros (andamento da venda) ----------------
    if (intencao === 'etapa_obra' || intencao === 'prazo_entrega' || intencao === 'vidros') {
      const vendaAlvo = ((orcamentoEscolhido && vendaDe.get(orcamentoEscolhido)) || (citado && alvo && vendaDe.get(alvo.id)) || (vendas || [])[0] || null) as any
      const orcVenda = vendaAlvo ? todos.find(o => o.id === vendaAlvo.orcamento_id) || null : (orcamentoEscolhido ? todos.find(o => o.id === orcamentoEscolhido) || null : [...todos].reverse().find(o => o.revisao_atual !== false) || null)
      const refV = orcVenda ? { id: orcVenda.id, rotulo: rotuloOrc(orcVenda) + (vendaAlvo ? ` · venda #${vendaAlvo.numero ?? ''}` : '') } : null
      if (!vendaAlvo) {
        if (intencao === 'etapa_obra' && orcVenda) {
          const { data: oc } = await supabaseAdmin.from('orcamentos').select('coluna_id,status').eq('id', orcVenda.id).eq('empresa_id', usuario.empresa_id).maybeSingle()
          let coluna = ''
          if (oc?.coluna_id) { const { data: col } = await supabaseAdmin.from('kanban_colunas').select('nome,nome_exibicao').eq('id', oc.coluna_id).eq('empresa_id', usuario.empresa_id).maybeSingle(); coluna = String(col?.nome_exibicao || col?.nome || '') }
          return json({ texto: `Ainda não virou venda. O orçamento está no Kanban comercial${coluna ? ` na coluna "${coluna}"` : ''}${oc?.status ? ` (status: ${oc.status})` : ''}.`, orcamento: refV })
        }
        return json({ texto: `${cliente.nome} ainda não tem venda confirmada, então não há ${intencao === 'vidros' ? 'pedido de vidros' : intencao === 'prazo_entrega' ? 'prazo de entrega' : 'andamento de obra'} para mostrar.`, orcamento: refV })
      }

      if (intencao === 'prazo_entrega') {
        const [{ data: obra }, { data: oc }] = await Promise.all([
          vendaAlvo.obra_id ? supabaseAdmin.from('obras').select('nome,previsao_entrega,data_inicio,status').eq('id', vendaAlvo.obra_id).eq('empresa_id', usuario.empresa_id).maybeSingle() : Promise.resolve({ data: null as any }),
          supabaseAdmin.from('orcamentos').select('prazo_entrega_dias').eq('id', vendaAlvo.orcamento_id).eq('empresa_id', usuario.empresa_id).maybeSingle(),
        ])
        const dataVenda = String(vendaAlvo.confirmado_em || vendaAlvo.created_at || '').slice(0, 10)
        const linhas = [`Venda fechada em ${dataBR(dataVenda)}`]
        let previsao = obra?.previsao_entrega ? String(obra.previsao_entrega).slice(0, 10) : ''
        const dias = num(oc?.prazo_entrega_dias)
        if (dias > 0) {
          linhas.push(`Prazo combinado no orçamento: ${dias} dia(s)`)
          if (!previsao && dataVenda) { const d = new Date(dataVenda + 'T12:00:00'); d.setDate(d.getDate() + dias); previsao = d.toISOString().slice(0, 10) }
        }
        if (obra?.status) linhas.push(`Status da obra: ${obra.status}`)
        if (!previsao) return json({ texto: 'Esta venda ainda não tem prazo de entrega cadastrado. Dá para lançar a previsão de entrega na obra ou o prazo em dias no orçamento.', linhas, orcamento: refV })
        const hoje = new Date().toISOString().slice(0, 10)
        const diff = Math.round((new Date(previsao + 'T12:00:00').getTime() - new Date(hoje + 'T12:00:00').getTime()) / 86400000)
        return json({ texto: `Previsão de entrega: ${dataBR(previsao)} (${diff > 0 ? `faltam ${diff} dia(s)` : diff === 0 ? 'é hoje' : `atrasada ${-diff} dia(s)`}).`, linhas, orcamento: refV })
      }

      if (intencao === 'vidros') {
        const { data: pacotes } = await supabaseAdmin.from('pacotes_tecnicos').select('id,status,created_at').eq('empresa_id', usuario.empresa_id).eq('orcamento_id', vendaAlvo.orcamento_id).order('created_at', { ascending: false })
        const pacote = (pacotes || []).find((p: any) => p.status !== 'substituido') || (pacotes || [])[0]
        if (!pacote) return json({ texto: 'A lista de materiais desta venda ainda não foi gerada, então os vidros não entraram em compras.', orcamento: refV })
        const [{ data: mats }, { data: lotes }] = await Promise.all([
          supabaseAdmin.from('pacote_tecnico_materiais').select('id,descricao,codigo,quantidade_tecnica,quantidade_ajustada,unidade,status_compra,excluido').eq('empresa_id', usuario.empresa_id).eq('pacote_id', pacote.id).eq('categoria', 'vidro').limit(500),
          supabaseAdmin.from('venda_cotacao_lotes').select('status,itens,updated_at').eq('empresa_id', usuario.empresa_id).eq('venda_obra_id', vendaAlvo.id).neq('status', 'cancelado'),
        ])
        const vidros = (mats || []).filter((m: any) => !m.excluido)
        if (!vidros.length) return json({ texto: 'Esta venda não tem vidros na lista de materiais.', orcamento: refV })
        const etapaMat = new Map<string, string>()
        for (const l of lotes || []) for (const it of (Array.isArray((l as any).itens) ? (l as any).itens : [])) if (it?.material_id) etapaMat.set(String(it.material_id), String(it.status_etapa || (l as any).status || 'necessidade'))
        const nomeEtapa: Record<string, string> = { necessidade: 'não pedido', cotacao: 'em cotação', comprado: 'pedido feito', aprovado: 'pedido feito', entrega: 'aguardando entrega', aguardando_entrega: 'aguardando entrega', recebido: 'recebido' }
        const pedidos = ['comprado', 'aprovado', 'entrega', 'aguardando_entrega', 'recebido']
        const lista = vidros.map((m: any) => { const e = etapaMat.get(m.id) || m.status_compra || 'necessidade'; return { m, e } })
        const qPedidos = lista.filter(x => pedidos.includes(x.e)).length
        const qRecebidos = lista.filter(x => x.e === 'recebido').length
        const texto = qPedidos === lista.length ? `Sim, todos os ${lista.length} vidro(s) já foram pedidos${qRecebidos === lista.length ? ' e recebidos' : qRecebidos ? ` (${qRecebidos} já recebido(s))` : ''}.`
          : qPedidos === 0 ? `Não, os ${lista.length} vidro(s) desta venda ainda não foram pedidos.` : `Em parte: ${qPedidos} de ${lista.length} vidro(s) pedidos${qRecebidos ? `, ${qRecebidos} recebido(s)` : ''}.`
        return json({ texto, linhas: lista.slice(0, 15).map(x => `${x.m.descricao || x.m.codigo || 'Vidro'}: ${numeroBR(num(x.m.quantidade_ajustada ?? x.m.quantidade_tecnica))} ${String(x.m.unidade || '').toLowerCase()} · ${nomeEtapa[x.e] || x.e}`), orcamento: refV, links: [{ rotulo: 'Abrir compras da venda', href: `/clientes/${cliente.id}/vendas/${vendaAlvo.id}` }] })
      }

      // etapa_obra
      const [necs, ords, insts, contas, posicoes] = await Promise.all([
        vendaAlvo.obra_id ? supabaseAdmin.from('compras_necessidades').select('status,recebido_em').eq('empresa_id', usuario.empresa_id).eq('obra_id', vendaAlvo.obra_id).then(r => r.data || []) : Promise.resolve([] as any[]),
        supabaseAdmin.from('ordens_producao').select('status,bloqueada').eq('empresa_id', usuario.empresa_id).eq('venda_obra_id', vendaAlvo.id).then(r => r.data || []),
        supabaseAdmin.from('venda_instalacao_itens').select('status,quantidade,quantidade_instalada,pendencia,checklist').eq('empresa_id', usuario.empresa_id).eq('venda_obra_id', vendaAlvo.id).then(r => r.data || []),
        pode('financeiro') ? supabaseAdmin.from('financeiro_contas_receber').select('status,valor,valor_pago,valor_desconto').eq('empresa_id', usuario.empresa_id).eq('venda_obra_id', vendaAlvo.id).then(r => r.data || []) : Promise.resolve([] as any[]),
        supabaseAdmin.from('central_kanban_posicoes').select('setor,coluna_id').eq('empresa_id', usuario.empresa_id).eq('venda_obra_id', vendaAlvo.id).then(r => r.data || []),
      ])
      const fluxo = avaliarFluxoVenda({ valorVenda: num(vendaAlvo.valor_venda), contas: contas as any, compras: necs as any, ordens: ords as any, instalacoes: insts as any })
      const etapas = fluxo.etapas.filter(e => e.id !== 'financeiro' || pode('financeiro'))
      const colIds = (posicoes as any[]).map(p => p.coluna_id).filter(Boolean)
      const { data: cols } = colIds.length ? await supabaseAdmin.from('central_kanban_colunas').select('id,setor,nome,nome_exibicao').eq('empresa_id', usuario.empresa_id).in('id', colIds) : { data: [] as any[] }
      const colPorSetor = new Map((cols || []).map((c: any) => [c.setor, c.nome_exibicao || c.nome]))
      // Etapa da obra = primeira etapa operacional não concluída (compras → produção → instalação); o financeiro corre em paralelo.
      const atual = etapas.find(e => !e.concluida && ['compras', 'producao', 'instalacao'].includes(e.id))
      const fin = etapas.find(e => e.id === 'financeiro')
      const linhas = etapas.map(e => `${e.concluida ? '✓' : '•'} ${e.nome}: ${e.detalhe}${colPorSetor.get(e.id) ? ` · Kanban: ${colPorSetor.get(e.id)}` : ''}`)
      return json({ texto: (atual ? `A obra está na etapa de ${atual.nome}.` : 'Compras, produção e instalação estão concluídas.') + (fin && !fin.concluida ? ` Financeiro: ${fin.detalhe}.` : ''), linhas, orcamento: refV, links: [{ rotulo: 'Abrir a venda', href: `/clientes/${cliente.id}/vendas/${vendaAlvo.id}` }] })
    }

    if (!alvo) return json({ texto: 'Não encontrei orçamento importado do W.Vetro para este cliente. As listas de perfis, acessórios e cortes vêm dessa importação.' })
    const refOrc = { id: alvo.id, rotulo: rotuloOrc(alvo) }
    const venda = vendaDe.get(alvo.id) as any
    const { data: orcFluxo, error: erroFluxo } = await supabaseAdmin.from('orcamentos').select('wvetro_fluxo').eq('id', alvo.id).eq('empresa_id', usuario.empresa_id).maybeSingle()
    if (erroFluxo) throw erroFluxo
    const fluxo = (orcFluxo?.wvetro_fluxo || {}) as Record<string, any>
    const payload = fluxo.payload_bruto

    if (intencao === 'cmv') {
      if (!pode('vendas') || !pode('financeiro')) return json(semPermissao('CMV (vendas e financeiro)'))
      let extra: Record<string, unknown> = {}
      const nW = numeroWvetro(alvo)
      if (nW) {
        const { data } = await supabaseAdmin.from('wvetro_orcamentos_historico').select('custo_sem_sobra,custo_com_sobra,valor_total').eq('empresa_id', usuario.empresa_id).eq('wvetro_numero', nW).maybeSingle()
        if (data) extra = data
      }
      const previsto = extrairPrevisaoWVetro({ ...extra, ...fluxo })
      const linhas: string[] = []
      const cat = previsto.categorias
      if (cat.perfil != null) linhas.push(`Perfis: ${moedaBR(cat.perfil)}`)
      if (cat.acessorio != null) linhas.push(`Acessórios: ${moedaBR(cat.acessorio)}`)
      if (cat.vidro != null) linhas.push(`Vidros: ${moedaBR(cat.vidro)}`)
      if (cat.sobra != null) linhas.push(`Sobra: ${moedaBR(cat.sobra)}`)
      let realizado: number | null = null
      if (venda) {
        const { data: lanc, error } = await supabaseAdmin.from('venda_cmv_lancamentos').select('valor,cancelado_em').eq('empresa_id', usuario.empresa_id).eq('venda_obra_id', venda.id)
        if (error) throw error
        realizado = r2((lanc || []).filter((l: any) => !l.cancelado_em).reduce((s: number, l: any) => s + num(l.valor), 0))
        linhas.push(`Lançado até agora na venda (compras reais): ${moedaBR(realizado)}`)
      }
      const texto = previsto.total != null ? `CMV previsto pelo W.Vetro: ${moedaBR(previsto.total)}.` : 'O W.Vetro não trouxe o CMV previsto deste orçamento.'
      return json({ texto: texto + (venda ? '' : ' Este orçamento ainda não virou venda, então não há custos lançados.') + (previsto.aviso ? ' ' + previsto.aviso : ''), linhas, orcamento: refOrc, links: venda ? [{ rotulo: 'Abrir custos da venda', href: `/clientes/${cliente.id}/vendas/${venda.id}` }] : [] })
    }

    if (!payload || !Array.isArray(payload.Itens) || !payload.Itens.length) return json({ texto: 'Este orçamento não tem a composição do W.Vetro importada (perfis, acessórios e cortes). Escolha outro orçamento no seletor.', orcamento: refOrc })
    const todosItens = itensDoPayload(payload)
    // Código citado ("Sul 008", "25-548"): filtra perfis, barras e acessórios só por ele.
    const codigosObra = [...new Set([...barrasDoPayload(payload).map(b => b.codigo), ...cortesDosItens(todosItens).map(c => c.codigo), ...acessoriosDosItens(todosItens).map(a => a.codigo)].filter(Boolean))]
    const codigos = codigosCitados(pergunta, codigosObra)
    const { itens, filtrado } = filtrarItensCitados(todosItens, perguntaSemCodigos(pergunta, codigos))
    const escopo = (filtrado ? ` (só: ${[...new Set(itens.map(i => i.nome))].slice(0, 3).join('; ')})` : '') + (codigos.length ? ` (código ${codigos.join(', ')})` : '')
    const porCodigo = <T extends { codigo: string }>(l: T[]) => codigos.length ? l.filter(x => mesmoCodigo(x.codigo, codigos)) : l

    if (intencao === 'tipologias') {
      const grupos = new Map<string, { nome: string; qtd: number; medidas: string[] }>()
      for (const i of todosItens) { const g = grupos.get(i.nome) || { nome: i.nome, qtd: 0, medidas: [] }; g.qtd += i.quantidade; if (i.largura && i.altura) g.medidas.push(`${i.largura}x${i.altura}${i.ambiente ? ' ' + i.ambiente : ''}`); grupos.set(i.nome, g) }
      return json({ texto: `${grupos.size} tipologia(s), ${numeroBR(todosItens.reduce((s, i) => s + i.quantidade, 0), 0)} peça(s) nesta obra.`, linhas: [...grupos.values()].slice(0, 20).map(g => `${g.nome}: ${numeroBR(g.qtd, 0)} un${g.medidas.length ? ' · ' + g.medidas.slice(0, 4).join('; ') : ''}`), orcamento: refOrc })
    }
    const sub = `${cliente.nome} · ${refOrc.rotulo}${escopo}`

    if (intencao === 'kg_perfil' || intencao === 'lista_compra') {
      const todasBarras = barrasDoPayload(payload)
      const barras = porCodigo(todasBarras)
      if (codigos.length && !barras.length && todasBarras.length) return json({ texto: `O código ${codigos.join(', ')} não aparece nas barras de compra desta obra.`, orcamento: refOrc })
      if (!barras.length) return json({ texto: 'O W.Vetro não trouxe as barras utilizadas deste orçamento, então não tenho o peso nem a lista de compra.', orcamento: refOrc })
      const kg = r2(barras.reduce((s, b) => s + b.pesoKg, 0))
      const nBarras = barras.reduce((s, b) => s + b.barras, 0)
      if (intencao === 'kg_perfil') return json({ texto: `${codigos.length ? `O perfil ${codigos.join(', ')} usa` : 'Esta obra usa'} ${numeroBR(kg)} kg de perfil em ${numeroBR(nBarras, 0)} barra(s), pelas barras do W.Vetro.` + (filtrado ? ' O peso é da obra inteira (o W.Vetro não separa as barras por tipologia).' : ''), orcamento: refOrc })
      const rel = relatorioTabela('Lista de compra de perfis', `${cliente.nome} · ${refOrc.rotulo}`, [{ id: 'codigo', rotulo: 'Código', tipo: 'texto', largura: 10 }, { id: 'nome', rotulo: 'Perfil', tipo: 'texto', largura: 30 }, { id: 'cor', rotulo: 'Cor', tipo: 'texto', largura: 10 }, { id: 'barras', rotulo: 'Barras', tipo: 'numero', largura: 7 }, { id: 'kg', rotulo: 'Peso (kg)', tipo: 'numero', largura: 8 }], barras.map(b => ({ codigo: b.codigo, nome: b.nome, cor: b.cor, barras: b.barras, kg: r2(b.pesoKg) })), [{ rotulo: 'Barras', valor: nBarras, tipo: 'numero' }, { rotulo: 'Peso total (kg)', valor: kg, tipo: 'numero' }])
      return json({ texto: `Lista de compra: ${numeroBR(nBarras, 0)} barra(s), ${numeroBR(kg)} kg.`, linhas: barras.slice(0, 12).map(b => `${b.codigo} — ${b.nome}${b.cor ? ' · ' + b.cor : ''}: ${numeroBR(b.barras, 0)} barra(s), ${numeroBR(b.pesoKg)} kg`), relatorio: rel, orcamento: refOrc })
    }

    if (intencao === 'acessorios') {
      const lista = porCodigo(acessoriosDosItens(itens))
      if (!lista.length && codigos.length) return json({ texto: `Não, o código ${codigos.join(', ')} não está nos acessórios desta obra${escopo}.`, orcamento: refOrc })
      if (!lista.length) return json({ texto: 'Não encontrei acessórios na composição deste orçamento.', orcamento: refOrc })
      const rel = relatorioTabela('Acessórios', sub, [{ id: 'codigo', rotulo: 'Código', tipo: 'texto', largura: 10 }, { id: 'nome', rotulo: 'Acessório', tipo: 'texto', largura: 30 }, { id: 'cor', rotulo: 'Cor', tipo: 'texto', largura: 9 }, { id: 'qtd', rotulo: 'Qtd', tipo: 'numero', largura: 6 }, { id: 'onde', rotulo: 'Tipologias', tipo: 'texto', largura: 30 }], lista.map(a => ({ codigo: a.codigo, nome: a.nome, cor: a.cor, qtd: a.quantidade, onde: [...a.tipologias].join('; ') })))
      return json({ texto: `${lista.length} tipo(s) de acessório${escopo}, ${numeroBR(lista.reduce((s, a) => s + a.quantidade, 0))} peça(s) no total.`, linhas: lista.slice(0, 15).map(a => `${a.codigo || 's/ código'} — ${a.nome}${a.cor ? ' · ' + a.cor : ''}: ${numeroBR(a.quantidade)}`), relatorio: rel, orcamento: refOrc })
    }

    const cortes = porCodigo(cortesDosItens(itens))
    if (!cortes.length && codigos.length) return json({ texto: `Não, esta obra não usa o perfil ${codigos.join(', ')}${filtrado ? ' nessa tipologia' : ''}.`, orcamento: refOrc })
    if (!cortes.length) return json({ texto: 'Não encontrei perfis na composição deste orçamento.', orcamento: refOrc })

    if (intencao === 'perfis') {
      const grupos = perfisAgrupados(cortes)
      const rel = relatorioTabela('Perfis', sub, [{ id: 'codigo', rotulo: 'Código', tipo: 'texto', largura: 10 }, { id: 'nome', rotulo: 'Perfil', tipo: 'texto', largura: 30 }, { id: 'cor', rotulo: 'Cor', tipo: 'texto', largura: 10 }, { id: 'pecas', rotulo: 'Peças', tipo: 'numero', largura: 7 }, { id: 'metros', rotulo: 'Metros', tipo: 'numero', largura: 8 }], grupos.map(g => ({ codigo: g.codigo, nome: g.nome, cor: g.cor, pecas: g.pecas, metros: g.metros })))
      const ondeUsa = codigos.length ? [...new Set(cortes.map(c => c.item))].slice(0, 10) : []
      const texto = codigos.length ? `Sim, esta obra usa o perfil ${codigos.join(', ')}: ${numeroBR(grupos.reduce((s, g) => s + g.pecas, 0), 0)} peça(s), ${numeroBR(grupos.reduce((s, g) => s + g.metros, 0))} m.` : `${grupos.length} perfil(is) diferente(s)${escopo}.`
      return json({ texto, linhas: [...grupos.slice(0, 15).map(g => `${g.codigo} — ${g.nome}${g.cor ? ' · ' + g.cor : ''}: ${numeroBR(g.pecas, 0)} peça(s), ${numeroBR(g.metros)} m`), ...(ondeUsa.length ? ['Onde é usado: ' + ondeUsa.join('; ')] : [])], relatorio: rel, orcamento: refOrc })
    }

    if (intencao === 'lista_corte') {
      const rel = relatorioListaCorte(cortes, 'Lista de corte', sub)
      return json({ texto: `Lista de corte pronta: ${numeroBR(cortes.reduce((s, x) => s + x.quantidade, 0), 0)} peça(s) de perfil${escopo}. Baixe o PDF abaixo.`, relatorio: rel, orcamento: refOrc })
    }

    // plano_corte e sobras usam o otimizador do Atlas
    const codigosPlano = [...new Set(cortes.map(x => x.codigo))]
    const { data: prods } = await supabaseAdmin.from('produtos').select('id,codigo,tamanho_barra_mm').eq('empresa_id', usuario.empresa_id).in('codigo', codigosPlano.slice(0, 300))
    const mapa: Record<string, { id: string; tamanho_barra_mm: number | null }> = {}
    for (const p of prods || []) if (p.codigo) mapa[p.codigo] = { id: p.id, tamanho_barra_mm: p.tamanho_barra_mm == null ? null : Number(p.tamanho_barra_mm) }
    const { data: pacote } = await supabaseAdmin.from('pacotes_tecnicos').select('perda_corte_mm,minimo_sobra_reaproveitavel_mm').eq('empresa_id', usuario.empresa_id).eq('orcamento_id', alvo.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
    const perda = num(pacote?.perda_corte_mm) || 0
    const sobraMin = num(pacote?.minimo_sobra_reaproveitavel_mm) || 300
    const plano = planoCorteDosCortes(cortes, mapa, perda, sobraMin)
    const reaproveitavel = plano.barras.filter(b => b.reaproveitavel).reduce((s, b) => s + b.sobra_mm, 0)

    if (intencao === 'sobras') {
      const previsto = extrairPrevisaoWVetro(fluxo)
      const linhas = [
        `Sobra total no plano do Atlas: ${numeroBR(plano.sobraTotalMm / 1000)} m em ${plano.barrasNovas} barra(s)`,
        `Sobra aproveitável (a partir de ${sobraMin} mm): ${numeroBR(reaproveitavel / 1000)} m`,
        `Aproveitamento das barras: ${plano.aproveitamento ?? 0}%`,
      ]
      if (previsto.categorias.sobra != null) linhas.push(`Valor da sobra no W.Vetro: ${moedaBR(previsto.categorias.sobra)}`)
      return json({ texto: `Sobras${escopo}: ${numeroBR(plano.sobraTotalMm / 1000)} m no total, ${numeroBR(reaproveitavel / 1000)} m aproveitáveis.`, linhas, relatorio: relatorioPlanoCorte(plano, 'Plano de corte e sobras', sub + (perda ? ` · perda de corte ${perda} mm` : '')), orcamento: refOrc })
    }

    const rel = relatorioPlanoCorte(plano, 'Plano de corte', sub + (perda ? ` · perda de corte ${perda} mm` : ''))
    return json({ texto: `Plano de corte pronto${escopo}: ${plano.barrasNovas} barra(s), aproveitamento de ${plano.aproveitamento ?? 0}%. Baixe o PDF abaixo.` + (plano.barraPendente.length ? ` Atenção: ${plano.barraPendente.length} perfil(is) sem tamanho de barra no cadastro, calculei com 6.000 mm.` : ''), relatorio: rel, orcamento: refOrc })
  } catch (e) {
    console.error('Assistente Cliente 360', e)
    return json({ error: 'Não consegui consultar agora. Tente de novo.' }, 500)
  }
}
