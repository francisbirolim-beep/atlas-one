import { NextRequest, NextResponse } from 'next/server'
import { usuarioPodeAcaoServer } from '@/lib/acessoUsuarioServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarUsuarioWVetro, type UsuarioWVetro } from '@/lib/wvetroAcessoServer'
import { chaveFila, lerConfigFila, sugerirCards, type CardFila } from '@/lib/wvetroFila'
import { configFila, fecharJaVinculados, resolverNaFila } from '@/lib/wvetroFilaServer'
import { sincronizar } from '../orcamentos/sincronizar/route'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const ok = (d: object) => NextResponse.json({ ok: true, ...d }, { headers: { 'Cache-Control': 'no-store' } })
const erro = (e: string, status = 400) => NextResponse.json({ error: e }, { status })
const txt = (v: unknown, n = 300) => String(v ?? '').trim().slice(0, n)
const COLUNAS = 'numero,cliente_nome,cliente_telefone,cidade,valor,itens,data_referencia,vendedor,situacao_wvetro,fonte,estado,assumido_por_id,assumido_por_nome,orcamento_id,motivo,resolvido_por_nome,resolvido_em,created_at'
const CARD = 'id,numero,cliente_nome,cliente_whatsapp,cidade,valor_estimado,coluna_id,created_at,criado_por_nome'

const GUARDADO = 'Outro orçamento do mesmo card'
const pode = (u: UsuarioWVetro) => usuarioPodeAcaoServer({ usuarioId: u.id, role: u.role, empresaId: u.empresa_id, setorId: 'fazer-orcamento-msanfyvj', acaoId: 'comercial.orcamento.editar', minimo: 'edicao' })
const colunas = async (empresa: string) => { const r = await supabaseAdmin.from('kanban_colunas').select('id,nome').eq('empresa_id', empresa).order('ordem'); if (r.error) throw r.error; return new Map((r.data || []).map(c => [c.id as string, c.nome as string])) }
// Cards que ainda podem receber um orçamento: no quadro, versão atual e sem número do W.Vetro.
const cardsLivres = (empresa: string) => supabaseAdmin.from('orcamentos').select(CARD).eq('empresa_id', empresa).eq('revisao_atual', true).is('kanban_retirado_em', null).neq('modo_entrada', 'wvetro_api_vinculado').is('wvetro_fluxo->>numero', null).is('eh_assistencia', false)
// Cards que já têm um orçamento do W.Vetro: recebem outro só como histórico, sem trocar itens, medidas ou valor.
const cardsComWVetro = (empresa: string) => supabaseAdmin.from('orcamentos').select(CARD + ',wvetro:wvetro_fluxo->>numero').eq('empresa_id', empresa).eq('revisao_atual', true).is('kanban_retirado_em', null).neq('modo_entrada', 'wvetro_api_vinculado').not('wvetro_fluxo->>numero', 'is', null).is('eh_assistencia', false)
const daTela = (c: any, cols: Map<string, string>): CardFila => ({ id: c.id, numero: c.numero, cliente_nome: c.cliente_nome, cliente_whatsapp: c.cliente_whatsapp, cidade: c.cidade, valor_estimado: c.valor_estimado, coluna: cols.get(c.coluna_id) || null, created_at: c.created_at, criado_por_nome: c.criado_por_nome })

export async function GET(req: NextRequest) {
  const u = await autenticarUsuarioWVetro(req)
  if (!u) return req.nextUrl.searchParams.get('resumo') ? ok({ avisar: false, abertos: 0 }) : erro('Sem acesso à integração W.Vetro.', 401)
  try {
    const config = await configFila(u.empresa_id), q = req.nextUrl.searchParams
    if (q.get('resumo')) {
      const avisar = config.responsaveis.includes(u.id) && !config.criar_sozinho && await pode(u)
      if (!avisar) return ok({ avisar: false, abertos: 0 })
      const r = await supabaseAdmin.from('wvetro_orcamentos_fila').select('numero', { count: 'exact', head: true }).eq('empresa_id', u.empresa_id).eq('estado', 'aberto').or(`assumido_por_id.is.null,assumido_por_id.eq.${u.id}`)
      if (r.error) throw r.error
      return ok({ avisar: true, abertos: r.count || 0, aviso_min: config.aviso_min })
    }
    if (!await pode(u)) return erro('Sem permissão para editar orçamentos.', 403)
    if (q.get('card')) {
      const id = txt(q.get('card'), 36); if (!/^[0-9a-f-]{36}$/i.test(id)) return erro('Card inválido.')
      const r = await supabaseAdmin.from('wvetro_orcamentos_fila').select('numero,cliente_nome,valor,itens,data_referencia,vendedor,situacao_wvetro,resolvido_por_nome,resolvido_em').eq('empresa_id', u.empresa_id).eq('orcamento_id', id).eq('motivo', GUARDADO).order('data_referencia', { ascending: false, nullsFirst: false }).limit(50)
      if (r.error) throw r.error
      return ok({ outros: r.data || [] })
    }
    const cols = await colunas(u.empresa_id), busca = txt(q.get('buscar'), 60).replace(/[%_,()\\]/g, ' ').trim()
    if (busca) {
      let c = cardsLivres(u.empresa_id).order('created_at', { ascending: false }).limit(20)
      c = /^\d{1,7}$/.test(busca) ? c.eq('numero', Number(busca)) : c.ilike('cliente_nome', `%${busca}%`)
      let w = cardsComWVetro(u.empresa_id).order('created_at', { ascending: false }).limit(20)
      w = /^\d{1,7}$/.test(busca) ? w.or(`numero.eq.${Number(busca)},wvetro_fluxo->>numero.eq.${busca}`) : w.ilike('cliente_nome', `%${busca}%`)
      const [r, rw] = await Promise.all([c, w]); if (r.error || rw.error) throw r.error || rw.error
      return ok({ cards: (r.data || []).map(x => daTela(x, cols)), comWVetro: ((rw.data || []) as any[]).map(x => ({ ...daTela(x, cols), wvetro: x.wvetro })) })
    }
    await fecharJaVinculados(u.empresa_id)
    const [abertos, resolvidos, cards, sozinhos, gente, comW] = await Promise.all([
      supabaseAdmin.from('wvetro_orcamentos_fila').select(COLUNAS).eq('empresa_id', u.empresa_id).eq('estado', 'aberto').order('created_at', { ascending: false }).limit(300),
      supabaseAdmin.from('wvetro_orcamentos_fila').select(COLUNAS).eq('empresa_id', u.empresa_id).neq('estado', 'aberto').order('resolvido_em', { ascending: false }).limit(30),
      cardsLivres(u.empresa_id).gte('created_at', new Date(Date.now() - 120 * 864e5).toISOString()).order('created_at', { ascending: false }).limit(1000),
      // Cards que a rotina antiga criou sozinha e ninguém conferiu: podem ser repetidos de um card que já existia.
      supabaseAdmin.from('orcamentos').select(CARD + ',wvetro_fluxo->>numero,wvetro_fluxo->>validacao_status,wvetro_fluxo->>data_referencia,itens').eq('empresa_id', u.empresa_id).eq('modo_entrada', 'wvetro_api').eq('revisao_atual', true).is('kanban_retirado_em', null).gte('created_at', new Date(Date.now() - 30 * 864e5).toISOString()).order('created_at', { ascending: false }).limit(100),
      u.role === 'master' ? supabaseAdmin.from('usuarios').select('id,nome').eq('empresa_id', u.empresa_id).order('nome').limit(300) : Promise.resolve({ data: [], error: null }),
      cardsComWVetro(u.empresa_id).gte('created_at', new Date(Date.now() - 365 * 864e5).toISOString()).order('created_at', { ascending: false }).limit(1000),
    ])
    for (const r of [abertos, resolvidos, cards, sozinhos, gente, comW]) if (r.error) throw r.error
    const doCliente = ((comW.data || []) as any[]).map(c => ({ ...daTela(c, cols), wvetro: c.wvetro as string }))
    const livres = (cards.data || []).map(c => daTela(c, cols)), jaCriados = ((sozinhos.data || []) as any[]).filter(o => o.numero && o.validacao_status !== 'validado')
    const vistos = jaCriados.length ? await supabaseAdmin.from('wvetro_orcamentos_fila').select('numero').eq('empresa_id', u.empresa_id).neq('estado', 'aberto').in('numero', jaCriados.map(o => String(o.numero))) : { data: [], error: null }
    if (vistos.error) throw vistos.error
    const resolvido = new Set((vistos.data || []).map(x => x.numero))
    const etapa = new Map(Array.from(cols.keys()).map((id, i) => [id, i])), etapaDoCard = new Map((cards.data || []).map(c => [c.id as string, etapa.get(c.coluna_id) ?? 0]))
    return ok({
      eu: u.id, ehMaster: u.role === 'master', config, usuarios: gente.data || [],
      itens: (abertos.data || []).map((x: any) => ({ ...x, sugestoes: sugerirCards(x, livres), mesmoCliente: sugerirCards(x, doCliente).filter(c => c.nota >= 3).slice(0, 3) })),
      repetidos: jaCriados.filter(o => !resolvido.has(String(o.numero))).map(o => { const item = { numero: String(o.numero), cliente_nome: o.cliente_nome, cliente_telefone: o.cliente_whatsapp }; return { ...item, cidade: o.cidade, valor: o.valor_estimado, itens: Array.isArray(o.itens) ? o.itens.length : 0, data_referencia: o.data_referencia, card: daTela(o, cols), // Card automático que já andou mais no quadro é o trabalhado: não é oferecido para sair.
        // "Sem cliente" só conta se nasceu perto do card automático; senão qualquer card solto pareceria repetido.
        sugestoes: sugerirCards(item, livres).filter(c => (etapaDoCard.get(c.id) ?? 0) >= (etapa.get(o.coluna_id) ?? 0) && (c.nota > 1 || Math.abs(Date.parse(c.created_at) - Date.parse(o.created_at)) < 2 * 864e5)) } }).filter(o => o.sugestoes.length),
      resolvidos: resolvidos.data || [],
    })
  } catch (e) { console.error('Fila W.Vetro GET', e); return erro('Não foi possível carregar os orçamentos do W.Vetro.', 500) }
}

export async function POST(req: NextRequest) {
  const u = await autenticarUsuarioWVetro(req); if (!u) return erro('Sem acesso à integração W.Vetro.', 401)
  try {
    const b = await req.json().catch(() => ({})), agora = new Date().toISOString()
    if (b.acao === 'config') {
      if (u.role !== 'master') return erro('Só o Master muda esta configuração.', 403)
      const c = lerConfigFila(b.config), g = await supabaseAdmin.from('usuarios').select('id').eq('empresa_id', u.empresa_id).in('id', c.responsaveis.length ? c.responsaveis : ['00000000-0000-0000-0000-000000000000'])
      if (g.error) throw g.error
      c.responsaveis = (g.data || []).map(x => x.id)
      const r = await supabaseAdmin.from('configuracoes_gerais').upsert({ empresa_id: u.empresa_id, chave: chaveFila(u.empresa_id), valor: JSON.stringify(c), updated_at: agora }, { onConflict: 'chave' })
      if (r.error) throw r.error
      return ok({ config: c })
    }
    if (!await pode(u)) return erro('Sem permissão para editar orçamentos.', 403)
    const numero = txt(b.numero, 40)
    if (!/^[0-9]{1,12}$/.test(numero)) return erro('Orçamento inválido.')
    // Card criado pela rotina antiga e que está certo: só sai da lista, o card não muda.
    if (b.acao === 'manter') {
      const o = await supabaseAdmin.from('orcamentos').select('id,cliente_nome').eq('empresa_id', u.empresa_id).eq('id', txt(b.cardId, 36)).eq('wvetro_fluxo->>numero', numero).maybeSingle()
      if (o.error) throw o.error
      if (!o.data) return erro('Card não encontrado.', 404)
      await resolverNaFila(u.empresa_id, numero, u, { estado: 'vinculado', orcamento_id: o.data.id, motivo: 'O card está certo', item: { cliente_nome: o.data.cliente_nome } })
      return ok({})
    }
    const f = await supabaseAdmin.from('wvetro_orcamentos_fila').select('numero,estado,assumido_por_id,assumido_por_nome,data_referencia').eq('empresa_id', u.empresa_id).eq('numero', numero).maybeSingle()
    if (f.error) throw f.error
    if (!f.data) return erro('Este orçamento não está na lista.', 404)
    const deOutro = f.data.assumido_por_id && f.data.assumido_por_id !== u.id
    if (b.acao === 'reabrir') {
      if (f.data.estado !== 'dispensado') return erro('Só dá para reabrir o que foi dispensado.', 409)
      const r = await supabaseAdmin.from('wvetro_orcamentos_fila').update({ estado: 'aberto', motivo: null, resolvido_em: null, resolvido_por_id: null, resolvido_por_nome: null, assumido_por_id: null, assumido_por_nome: null, assumido_em: null, updated_at: agora }).eq('empresa_id', u.empresa_id).eq('numero', numero).eq('estado', 'dispensado')
      if (r.error) throw r.error
      return ok({})
    }
    if (f.data.estado !== 'aberto') return erro('Este orçamento já foi resolvido. Atualize a tela.', 409)
    if (b.acao === 'liberar') {
      if (deOutro && u.role !== 'master') return erro(`Está com ${f.data.assumido_por_nome}.`, 409)
      const r = await supabaseAdmin.from('wvetro_orcamentos_fila').update({ assumido_por_id: null, assumido_por_nome: null, assumido_em: null, updated_at: agora }).eq('empresa_id', u.empresa_id).eq('numero', numero)
      if (r.error) throw r.error
      return ok({})
    }
    if (deOutro) return erro(`${f.data.assumido_por_nome} já pegou este orçamento.`, 409)
    // Quem pega primeiro fica: a gravação só passa se ninguém tiver assumido no mesmo instante.
    const p = await supabaseAdmin.from('wvetro_orcamentos_fila').update({ assumido_por_id: u.id, assumido_por_nome: u.nome, assumido_em: agora, updated_at: agora }).eq('empresa_id', u.empresa_id).eq('numero', numero).eq('estado', 'aberto').or(`assumido_por_id.is.null,assumido_por_id.eq.${u.id}`).select('numero').maybeSingle()
    if (p.error) throw p.error
    if (!p.data) return erro('Outra pessoa acabou de pegar este orçamento.', 409)
    if (b.acao === 'assumir') return ok({})
    if (b.acao === 'dispensar') {
      const motivo = txt(b.motivo); if (motivo.length < 3) return erro('Escolha ou escreva o motivo.')
      await resolverNaFila(u.empresa_id, numero, u, { estado: 'dispensado', motivo })
      return ok({})
    }
    if (b.acao === 'guardar') {
      const id = txt(b.cardId, 36), o = /^[0-9a-f-]{36}$/i.test(id) ? await cardsComWVetro(u.empresa_id).eq('id', id).maybeSingle() : { data: null, error: null }
      if (o.error) throw o.error
      const card = o.data as any
      if (!card) return erro('Este card não foi encontrado ou ainda não tem orçamento do W.Vetro. Nesse caso, use Vincular.', 409)
      await resolverNaFila(u.empresa_id, numero, u, { estado: 'vinculado', orcamento_id: card.id, motivo: GUARDADO })
      const h = await supabaseAdmin.from('historico').insert({ orcamento_id: card.id, usuario_id: u.id, usuario_nome: u.nome || 'Sistema', acao: 'Guardou outro orçamento do W.Vetro', detalhes: `W.Vetro #${numero} ficou guardado neste card. O principal continua o #${card.wvetro}.` })
      if (h.error) console.error('Histórico do card W.Vetro', h.error)
      return ok({ orcamento_id: card.id })
    }
    if (b.acao !== 'criar') return erro('Ação inválida.')
    const dia = f.data.data_referencia as string | null
    const r = await sincronizar(new NextRequest(new URL('/api/integracoes/wvetro/orcamentos/sincronizar', req.nextUrl.origin), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ numerosWvetro: [numero], modo: 'criar_da_fila', ...(dia ? { inicio: dia, fim: dia } : {}) }) }), u, 7), j = await r.json().catch(() => ({}))
    if (!r.ok) return erro(j?.error || 'O W.Vetro não respondeu. Tente de novo.', 502)
    const card = (j.resultados || []).find((x: any) => x.numeroWvetro === numero && x.id)
    if (!card) return erro('O W.Vetro não devolveu este orçamento agora. Tente de novo em alguns minutos.', 409)
    await resolverNaFila(u.empresa_id, numero, u, { estado: 'vinculado', orcamento_id: card.id, motivo: 'Card criado pela lista' })
    return ok({ orcamento_id: card.id })
  } catch (e) { console.error('Fila W.Vetro POST', e); return erro('Não foi possível gravar. Tente de novo.', 500) }
}
