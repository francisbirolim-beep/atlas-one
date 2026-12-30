'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { tokenAtual } from '@/lib/auth'
import type { CardFila, ConfigFila } from '@/lib/wvetroFila'

type Sugestao = CardFila & { motivo?: string; wvetro?: string }
type Item = { numero: string; cliente_nome: string | null; cidade: string | null; valor: number | null; itens: number; data_referencia: string | null; vendedor?: string | null; situacao_wvetro?: string | null; fonte?: string; assumido_por_id?: string | null; assumido_por_nome?: string | null; sugestoes: Sugestao[]; mesmoCliente?: Sugestao[]; card?: CardFila; estado?: string; motivo?: string | null; resolvido_por_nome?: string | null; orcamento_id?: string | null }
type Dados = { eu: string; ehMaster: boolean; config: ConfigFila; usuarios: { id: string; nome: string }[]; itens: Item[]; repetidos: Item[]; resolvidos: Item[] }
const MOTIVOS = ['Já foi puxado antes', 'Repetido ou teste', 'Não vai ser usado']
const dinheiro = (v: number | null) => v ? Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'sem valor', dia = (d?: string | null) => d ? d.slice(0, 10).split('-').reverse().join('/') : ''
const botao = 'inline-flex min-h-11 items-center justify-center rounded-lg border px-3 text-center text-sm font-bold disabled:opacity-60', azul = ' border-blue-900 bg-blue-900 text-white'

async function api<T = any>(url: string, corpo?: object): Promise<T> {
  const token = await tokenAtual(); if (!token) throw new Error('Sessão expirada. Entre novamente no Atlas.')
  const r = await fetch(url, { method: corpo ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined, cache: 'no-store' })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(j?.error || 'Não foi possível concluir. Tente de novo.'), { nomeDiferente: j?.nomeDiferente === true })
  return j as T
}
const FILA = '/api/integracoes/wvetro/fila'

function Linha({ c, texto, desabilitado, aoEscolher }: { c: Sugestao; texto: string; desabilitado: boolean; aoEscolher: () => void }) {
  return <li className="flex flex-wrap items-center justify-between gap-2 py-2"><div className="min-w-0 flex-1 basis-48 text-sm"><p className="break-words font-semibold text-slate-900">{c.numero ? `Nº ${c.numero} · ` : ''}{c.cliente_nome || 'Sem cliente'}</p><p className="text-xs text-slate-600">{[c.wvetro && `já tem o W.Vetro ${c.wvetro}`, c.motivo, c.coluna, c.cidade, dia(c.created_at), c.criado_por_nome && 'por ' + c.criado_por_nome].filter(Boolean).join(' · ')}</p></div><button type="button" disabled={desabilitado} onClick={aoEscolher} className={botao + azul}>{texto}</button></li>
}

export default function OrcamentosWVetroParaVincular() {
  const [d, setD] = useState<Dados | null>(null), [erro, setErro] = useState(''), [aviso, setAviso] = useState<{ texto: string; card?: string } | null>(null), [ocupado, setOcupado] = useState(''), [aberto, setAberto] = useState(''), [modo, setModo] = useState<'' | 'dispensar'>(''), [busca, setBusca] = useState(''), [achados, setAchados] = useState<{ cards: Sugestao[]; comWVetro: Sugestao[] } | null>(null), [confirmar, setConfirmar] = useState<{ item: Item; card: Sugestao; texto: string } | null>(null), [cfg, setCfg] = useState<ConfigFila | null>(null)
  const pedido = useRef(0)
  const carregar = useCallback(async () => { const n = ++pedido.current; const x = await api<Dados>(FILA); if (n === pedido.current) setD(x) }, [])
  useEffect(() => { carregar().catch(e => setErro(e.message)); const t = setInterval(() => { if (document.visibilityState === 'visible') carregar().catch(() => {}) }, 60_000); return () => clearInterval(t) }, [carregar])
  useEffect(() => { const q = busca.trim(); if (q.length < 2) { setAchados(null); return } let vivo = true; const t = setTimeout(() => { api<{ cards: Sugestao[]; comWVetro?: Sugestao[] }>(`${FILA}?buscar=${encodeURIComponent(q)}`).then(r => { if (vivo) setAchados({ cards: r.cards, comWVetro: r.comWVetro || [] }) }, e => { if (vivo) setErro(e.message) }) }, 350); return () => { vivo = false; clearTimeout(t) } }, [busca])
  function abrir(numero: string) { setAberto(a => a === numero ? '' : numero); setModo(''); setBusca(''); setAchados(null); setErro('') }
  async function fazer(chave: string, f: () => Promise<{ texto: string; card?: string } | null>) {
    setOcupado(chave); setErro(''); setAviso(null)
    try { const a = await f(); await carregar(); if (a) { setAviso(a); setAberto(''); setModo('') } } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível concluir.'); carregar().catch(() => {}) } finally { setOcupado('') }
  }
  const vincular = (item: Item, card: Sugestao, confirmouNomeDiferente = false) => fazer('v' + item.numero, async () => {
    if (!item.card) await api(FILA, { acao: 'assumir', numero: item.numero })
    try {
      const r = await api<{ mensagem?: string; avisoAnexo?: string }>('/api/integracoes/wvetro/orcamentos/kanban', { acao: 'vincular', cardId: card.id, numeroWvetro: item.numero, dataReferencia: item.data_referencia, confirmouNomeDiferente })
      setConfirmar(null); return { texto: r.mensagem || `W.Vetro ${item.numero} vinculado.`, card: card.id }
    } catch (e) { if ((e as { nomeDiferente?: boolean }).nomeDiferente) { setConfirmar({ item, card, texto: (e as Error).message }); return null } throw e }
  })
  const lista = (l: Sugestao[], item: Item) => <ul className="divide-y">{l.map(c => <Linha key={c.id} c={c} texto="Vincular" desabilitado={!!ocupado} aoEscolher={() => void vincular(item, c)} />)}</ul>
  // O card já tem um orçamento do W.Vetro: este entra só como histórico, sem mexer no que está lá.
  const guardar = (item: Item, card: Sugestao) => fazer('g' + item.numero, async () => { await api(FILA, { acao: 'guardar', numero: item.numero, cardId: card.id }); return { texto: `W.Vetro ${item.numero} guardado no card nº ${card.numero || ''}. O principal continua o ${card.wvetro}.`, card: card.id } })
  const guardaveis = (l: Sugestao[], item: Item) => <ul className="divide-y">{l.map(c => <Linha key={c.id} c={c} texto="Guardar neste card" desabilitado={!!ocupado} aoEscolher={() => void guardar(item, c)} />)}</ul>
  const cartao = (i: Item) => {
    const outro = !!i.assumido_por_id && i.assumido_por_id !== d!.eu, meu = i.assumido_por_id === d!.eu, este = aberto === i.numero
    return <article key={i.numero} className="rounded-xl border bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words font-bold text-slate-900">W.Vetro {i.numero} · {i.cliente_nome || 'Sem cliente'}</h3><p className="text-xs text-slate-600">{[dinheiro(i.valor), `${i.itens} ${i.itens === 1 ? 'item' : 'itens'}`, i.cidade, dia(i.data_referencia), i.vendedor, i.fonte === 'pedido' && 'já é pedido'].filter(Boolean).join(' · ')}</p>{i.card && <p className="mt-1 text-sm text-slate-700">Já criou sozinho o card <Link className="font-bold underline" href={'/kanban/comercial?orcamento=' + i.card.id}>nº {i.card.numero}</Link>{i.card.coluna ? ` (${i.card.coluna})` : ''}, mas existe outro parecido.</p>}</div>
        {!i.card && <span className={`rounded-full px-2 py-1 text-xs font-bold ${outro ? 'bg-slate-100 text-slate-700' : meu ? 'bg-blue-50 text-blue-800' : 'bg-amber-100 text-amber-900'}`}>{outro ? `Com ${i.assumido_por_nome}` : meu ? 'Com você' : 'Em aberto'}</span>}</div>
      {outro ? <div className="mt-2">{d!.ehMaster && <button disabled={!!ocupado} onClick={() => void fazer('l' + i.numero, async () => { await api(FILA, { acao: 'liberar', numero: i.numero }); return { texto: 'Liberado para outra pessoa pegar.' } })} className={botao}>Liberar</button>}</div> : <>
        {i.sugestoes.length > 0 && !este && <div className="mt-2 rounded-lg bg-slate-50 px-3 py-1"><p className="pt-2 text-xs font-bold text-slate-600">{i.card ? 'Juntar com' : 'Parece ser'}</p>{lista(i.sugestoes.slice(0, 1), i)}</div>}
        {!i.card && !este && !!i.mesmoCliente?.length && <div className="mt-2 rounded-lg bg-slate-50 px-3 py-1"><p className="pt-2 text-xs font-bold text-slate-600">É outro orçamento do mesmo cliente?</p>{guardaveis(i.mesmoCliente.slice(0, 1), i)}</div>}
        <div className="mt-2 flex flex-wrap gap-2"><button disabled={!!ocupado} onClick={() => { if (!este && !i.card && !meu) void fazer('a' + i.numero, async () => { await api(FILA, { acao: 'assumir', numero: i.numero }); return null }); abrir(i.numero) }} aria-expanded={este} className={botao}>{este ? 'Fechar' : i.sugestoes.length ? 'Escolher outro card' : 'Escolher o card'}</button>
          {i.card ? <button disabled={!!ocupado} onClick={() => void fazer('m' + i.numero, async () => { await api(FILA, { acao: 'manter', numero: i.numero, cardId: i.card!.id }); return { texto: 'Certo, os dois cards ficam.' } })} className={botao}>São orçamentos diferentes</button>
            : <><button disabled={!!ocupado} onClick={() => void fazer('c' + i.numero, async () => { const r = await api<{ orcamento_id: string }>(FILA, { acao: 'criar', numero: i.numero }); return { texto: `Card criado para o W.Vetro ${i.numero}.`, card: r.orcamento_id } })} className={botao}>{ocupado === 'c' + i.numero ? 'Criando...' : 'Criar card novo'}</button><button disabled={!!ocupado} onClick={() => { if (!este) abrir(i.numero); setModo('dispensar') }} className={botao}>Dispensar</button>{meu && <button disabled={!!ocupado} onClick={() => void fazer('l' + i.numero, async () => { await api(FILA, { acao: 'liberar', numero: i.numero }); return { texto: 'Voltou para a lista em aberto.' } })} className="min-h-11 px-2 text-xs font-bold underline">Soltar</button>}</>}</div>
        {este && modo === 'dispensar' && <div className="mt-3 rounded-lg border p-3"><p className="text-sm font-bold">Por que dispensar?</p><div className="mt-2 flex flex-wrap gap-2">{MOTIVOS.map(m => <button key={m} disabled={!!ocupado} onClick={() => void fazer('d' + i.numero, async () => { await api(FILA, { acao: 'dispensar', numero: i.numero, motivo: m }); return { texto: `W.Vetro ${i.numero} dispensado. Dá para reabrir no fim da página.` } })} className={botao}>{m}</button>)}</div></div>}
        {este && modo === '' && <div className="mt-3 space-y-2 rounded-lg border p-3">{lista(i.sugestoes, i)}<label className="block text-xs font-semibold text-slate-700">Procurar card pelo cliente ou número<input value={busca} onChange={e => setBusca(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base" /></label>{achados && <>{achados.cards.length > 0 && lista(achados.cards, i)}{!i.card && achados.comWVetro.length > 0 && <div><p className="text-xs font-bold text-slate-600">Já têm orçamento do W.Vetro. Este entra como outro orçamento do mesmo card:</p>{guardaveis(achados.comWVetro, i)}</div>}{!achados.cards.length && (i.card || !achados.comWVetro.length) && <p className="text-sm text-slate-600">Nenhum card com esse nome ou número.</p>}</>}</div>}
      </>}
      {ocupado === 'v' + i.numero && <p role="status" className="mt-2 text-sm font-semibold text-blue-800">Trazendo os itens do W.Vetro para o card...</p>}
    </article>
  }
  return <div className="mx-auto max-w-4xl space-y-4 px-3 py-4 sm:px-4 sm:py-6">
    <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><h1 className="text-xl font-bold text-slate-900">Orçamentos do W.Vetro para vincular</h1><p className="text-sm text-slate-600">O orçamento só entra no quadro quando alguém escolhe o card dele.</p></div><Link href="/kanban/comercial" className={botao + ' bg-white'}>Abrir o quadro</Link></div>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {aviso && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{aviso.texto} {aviso.card && <Link href={'/kanban/comercial?orcamento=' + aviso.card} className="underline">Abrir card</Link>}</p>}
    {!d && !erro && <p className="text-sm text-slate-600">Carregando...</p>}
    {d && <>
      {d.config.criar_sozinho && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">A criação automática está ligada: o W.Vetro cria card sozinho e nada novo entra nesta lista.</p>}
      {!d.itens.length ? <p className="rounded-xl border bg-white p-6 text-center text-sm text-slate-600">Nenhum orçamento esperando.</p> : <section className="space-y-3"><h2 className="font-bold text-slate-900">Esperando ({d.itens.length})</h2>{d.itens.map(cartao)}</section>}
      {d.repetidos.length > 0 && <section className="space-y-3"><h2 className="font-bold text-slate-900">Talvez repetidos ({d.repetidos.length})</h2><p className="text-xs text-slate-600">Cards que o W.Vetro criou sozinho antes desta lista. Juntar leva os itens e o PDF para o card escolhido e tira o repetido do quadro.</p>{d.repetidos.map(cartao)}</section>}
      {d.resolvidos.length > 0 && <details className="rounded-xl border bg-white p-3"><summary className="min-h-9 cursor-pointer text-sm font-bold">Últimos resolvidos</summary><ul className="mt-1 divide-y text-sm">{d.resolvidos.map(r => <li key={r.numero} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0 break-words">W.Vetro {r.numero} · {r.cliente_nome || 'sem nome'}<span className="block text-xs text-slate-600">{r.estado === 'dispensado' ? 'Dispensado' : 'Vinculado'}{r.motivo ? `: ${r.motivo}` : ''}{r.resolvido_por_nome ? ` · ${r.resolvido_por_nome}` : ''}</span></span>{r.estado === 'dispensado' ? <button disabled={!!ocupado} onClick={() => void fazer('r' + r.numero, async () => { await api(FILA, { acao: 'reabrir', numero: r.numero }); return { texto: 'Voltou para a lista.' } })} className={botao}>Reabrir</button> : r.orcamento_id && <Link href={'/kanban/comercial?orcamento=' + r.orcamento_id} className={botao}>Abrir card</Link>}</li>)}</ul></details>}
      {d.ehMaster && <details className="rounded-xl border bg-white p-3" onToggle={e => { if ((e.target as HTMLDetailsElement).open) setCfg(c => c || d.config) }}><summary className="min-h-9 cursor-pointer text-sm font-bold">Quem recebe o aviso</summary>{cfg && <form onSubmit={e => { e.preventDefault(); void fazer('cfg', async () => { const r = await api<{ config: ConfigFila }>(FILA, { acao: 'config', config: cfg }); setCfg(r.config); return { texto: 'Configuração salva.' } }) }} className="mt-2 space-y-3">
        <fieldset><legend className="text-xs font-semibold text-slate-700">Estas pessoas recebem o aviso. Quem edita orçamento também pode pegar.</legend><div className="mt-1 grid gap-x-4 sm:grid-cols-2">{d.usuarios.map(u => <label key={u.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={cfg.responsaveis.includes(u.id)} onChange={e => setCfg({ ...cfg, responsaveis: e.target.checked ? [...cfg.responsaveis, u.id] : cfg.responsaveis.filter(x => x !== u.id) })} />{u.nome}</label>)}</div></fieldset>
        <label className="block text-xs font-semibold text-slate-700">Lembrar a cada (minutos)<input type="number" inputMode="numeric" min={10} max={480} required value={cfg.aviso_min} onChange={e => setCfg({ ...cfg, aviso_min: Number(e.target.value) })} className="mt-1 block w-32 rounded-lg border border-slate-300 px-3 py-2.5 text-base" /></label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={cfg.criar_sozinho} onChange={e => setCfg({ ...cfg, criar_sozinho: e.target.checked })} />Voltar a criar card sozinho, sem passar por esta lista</label>
        <button disabled={!!ocupado} className={botao + azul}>Salvar</button></form>}</details>}
    </>}
    {confirmar && <div role="dialog" aria-modal="true" aria-label="Nome diferente" className="fixed inset-0 !m-0 z-[95] overflow-y-auto bg-slate-950/60 p-4"><div className="mx-auto mt-10 max-w-md space-y-3 rounded-2xl bg-white p-4"><h2 className="text-lg font-bold">Os nomes são diferentes</h2><p className="text-sm text-slate-700">No W.Vetro: <strong>{confirmar.item.cliente_nome}</strong>. No card nº {confirmar.card.numero}: <strong>{confirmar.card.cliente_nome}</strong>.</p><p className="text-sm text-slate-700">Se for o mesmo cliente, pode vincular. O nome do card não muda.</p><div className="flex gap-2"><button onClick={() => setConfirmar(null)} disabled={!!ocupado} className={botao + ' flex-1'}>Voltar</button><button disabled={!!ocupado} onClick={() => void vincular(confirmar.item, confirmar.card, true)} className={botao + azul + ' flex-1'}>{ocupado ? 'Vinculando...' : 'É o mesmo, vincular'}</button></div></div></div>}
  </div>
}
