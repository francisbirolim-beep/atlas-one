'use client'
// Transforma o pedido do Kanban em orçamento sob medida: uma esquadria por vez, com sugestões do que a empresa já orçou.
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, CheckCircle2, Lightbulb, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { tokenAtual } from '@/lib/auth'
import { listarLinhasTecnicas, type LinhaTecnica } from '@/lib/linhasTecnicas'
import { registrarConfiguracaoTecnicaAtlas } from '@/lib/ai/aprendizadoAtlas'
import { motivoDaTrava, orcamentoTravado } from '@/lib/orcamentoProposta'
import SeletorEsquadria, { type SelecaoEsquadriaOrcamento } from '@/components/orcamento/SeletorEsquadriaInteligente'
import type { SugestaoTipologia } from '@/lib/orcamentoSugestoes'

type Pedido = { id: string; numero?: number | null; cliente_nome: string | null; cidade: string | null; status: string; proposta?: any; revisao_versao?: number; updated_at: string | null; contramarco: string | null; wvetro_fluxo: any; itens: any[] }
const SEQUENCIAL = 'porta_correr_sequencial_suprema'
const texto = (v: unknown) => v === null || v === undefined ? '' : String(v)
const nomeItem = (i: any, n: number) => i?.ambiente || i?.tipo_outro_texto || i?.configuracao_nome || `Esquadria ${n + 1}`
const pronto = (i: any) => !!i?.tipologia_id
const sobMedida = (i: any) => !i?.item_tipo || i.item_tipo === 'sob_medida'
const valorDe = (i: any): SelecaoEsquadriaOrcamento => ({
  modoOrigem: 'manual', produtoId: null, precoUnit: null, tipo: i.tipo_esquadria || 'outro', tipoOutroTexto: i.tipo_outro_texto || i.descricao || i.configuracao_nome || '',
  folhas: texto(i.folhas), largura: texto(i.largura_mm || ''), altura: texto(i.altura_mm || ''), linhaId: i.linha_id || null, linhaNome: i.linha_nome || null, tipologiaId: i.tipologia_id || null,
  configuracaoPresetId: i.configuracao_preset_id || null, configuracaoNome: i.configuracao_nome || null, configuracaoValidada: !!i.configuracao_validada,
  modoConfiguracao: i.modo_configuracao || 'rapido', configuracaoStatus: i.configuracao_status || 'pendente', variaveis: i.variaveis || {},
})
const simples = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export default function OrcamentoSobMedida() {
  const id = String(useParams()?.id || '')
  const [p, setP] = useState<Pedido | null>(null), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [calcular, setCalcular] = useState(false), [ativo, setAtivo] = useState(''), [salvando, setSalvando] = useState(false)
  const [v, setV] = useState<SelecaoEsquadriaOrcamento | null>(null), [versao, setVersao] = useState(0), [mudou, setMudou] = useState(false), [quantidade, setQuantidade] = useState('1')
  const [linhas, setLinhas] = useState<LinhaTecnica[]>([]), [sug, setSug] = useState<SugestaoTipologia[] | null>(null), [trocando, setTrocando] = useState(false)

  const abrir = useCallback((item: any) => { setAtivo(item.id); setTrocando(false); setV(valorDe(item)); setQuantidade(texto(item.quantidade || 1)); setMudou(false); setVersao(n => n + 1) }, [])
  useEffect(() => {
    let vivo = true
    supabase.from('orcamentos').select('id,numero,cliente_nome,cidade,status,proposta,revisao_versao,updated_at,contramarco,wvetro_fluxo,itens').eq('id', id).maybeSingle().then(({ data, error }) => {
      if (!vivo) return
      if (error || !data) { setErro('Não foi possível abrir este pedido.'); return }
      const x = { ...data, itens: Array.isArray(data.itens) ? data.itens : [] } as Pedido
      setP(x); const itens = x.itens.filter(sobMedida), pedida = new URLSearchParams(window.location.search).get('item'), primeiro = itens.find(i => i.id === pedida) || itens.find(i => !pronto(i)) || itens[0]; if (primeiro) abrir(primeiro)
    })
    listarLinhasTecnicas().then(l => { if (vivo) setLinhas(l) }).catch(() => {})
    return () => { vivo = false }
  }, [id, abrir])
  useEffect(() => { if (!mudou) return; const f = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }; window.addEventListener('beforeunload', f); return () => window.removeEventListener('beforeunload', f) }, [mudou])

  const itens = useMemo(() => (p?.itens || []).filter(sobMedida), [p]), item = itens.find(i => i.id === ativo), pedidoTexto = item ? [item.tipo_outro_texto, item.descricao].filter(Boolean).join(' ') || v?.tipoOutroTexto || '' : ''
  const largura = v?.largura || '', altura = v?.altura || ''
  useEffect(() => {
    if (!pedidoTexto.trim()) { setSug([]); return }
    let vivo = true; setSug(null)
    const t = setTimeout(async () => {
      try {
        const r = await fetch('/api/orcamento/sugestoes?' + new URLSearchParams({ texto: pedidoTexto, largura, altura }), { cache: 'no-store', headers: { Authorization: `Bearer ${await tokenAtual() || ''}` } })
        const j = await r.json(); if (vivo) setSug(r.ok ? j.sugestoes || [] : [])
      } catch { if (vivo) setSug([]) }
    }, 500)
    return () => { vivo = false; clearTimeout(t) }
  }, [pedidoTexto, largura, altura])

  const vendido = orcamentoTravado(p), importado = p?.wvetro_fluxo?.origem === 'wvetro_api' || itens.some(i => i.wvetro_item)
  const mudar = (patch: Partial<SelecaoEsquadriaOrcamento>) => { setV(a => a ? { ...a, ...patch } : a); setMudou(true); setAviso(''); if (patch.tipologiaId) setTrocando(false) }
  // Escolheu, escolheu: as outras sugestões e a busca só voltam em Trocar.
  const escolhida = !!v?.tipologiaId && !trocando
  function usar(s: SugestaoTipologia) {
    // Tocar na mesma tipologia não apaga as variáveis já preenchidas.
    if (s.id === v?.tipologiaId) { setTrocando(false); return }
    const linha = linhas.find(l => (l.tipologia_ids || []).includes(s.id)) || linhas.find(l => s.linha && [l.nome, l.chave, ...(l.apelidos || [])].some(x => simples(texto(x)) === simples(s.linha)))
    const seq = s.chave === SEQUENCIAL, folhas = seq ? (['2', '3', '4', '5', '6'].includes(s.folhas) ? s.folhas : '2') : s.folhas
    mudar({ tipologiaId: s.id, tipo: s.chave || 'outro', linhaId: linha?.id || null, linhaNome: linha?.nome || s.linha || null, folhas, configuracaoNome: s.label, configuracaoPresetId: null, configuracaoValidada: false, configuracaoStatus: 'pendente', modoConfiguracao: 'rapido', variaveis: seq ? { numero_folhas: folhas } : {} })
    setVersao(n => n + 1)
  }
  function trocar(i: any) { if (i.id === ativo) return; if (mudou && !window.confirm('Esta esquadria tem mudanças que não foram salvas. Sair assim mesmo?')) return; setErro(''); setAviso(''); abrir(i) }

  async function salvar() {
    if (!p || !v || !item || salvando) return
    const l = Number(v.largura.replace(',', '.')), a = Number(v.altura.replace(',', '.')), q = Number(quantidade), final = item.tipo_medida === 'final'
    if (!v.tipologiaId) { setErro('Escolha a tipologia antes de salvar.'); return }
    if (!final && !(l > 0 && a > 0) || !Number.isInteger(q) || q < 1) { setErro('Confira largura, altura e quantidade.'); return }
    setSalvando(true); setErro(''); setAviso('')
    const novo = {
      ...item, tipologia_id: v.tipologiaId, tipo_esquadria: v.tipo || item.tipo_esquadria, linha_id: v.linhaId, linha_nome: v.linhaNome, folhas: v.folhas || null, quantidade: q,
      ...(final ? {} : { largura_mm: l, altura_mm: a }), configuracao_preset_id: v.configuracaoPresetId, configuracao_nome: v.configuracaoNome, configuracao_validada: v.configuracaoValidada, configuracao_status: v.configuracaoStatus, modo_configuracao: v.modoConfiguracao, variaveis: v.variaveis,
    }
    // O texto que o cliente pediu fica guardado, mesmo depois de escolher a tipologia.
    const lista = p.itens.map(i => i.id === item.id ? novo : i), primeiro = lista[0]
    let g = supabase.from('orcamentos').update({ itens: lista, tipo_esquadria: primeiro.tipo_esquadria, largura_mm: primeiro.largura_mm ?? null, altura_mm: primeiro.altura_mm ?? null, quantidade: primeiro.quantidade ?? 1 }).eq('id', p.id).neq('status', 'vendido')
    g = p.updated_at ? g.eq('updated_at', p.updated_at) : g.is('updated_at', null)
    const { data, error } = await g.select('updated_at').maybeSingle()
    setSalvando(false)
    if (error || !data) { setErro(error ? 'Não foi possível salvar. Tente de novo.' : 'Este pedido foi alterado em outra tela. Recarregue a página antes de salvar.'); return }
    setP({ ...p, itens: lista, updated_at: data.updated_at }); setMudou(false)
    registrarConfiguracaoTecnicaAtlas({ tipo: 'configuracao_usada_no_orcamento', entidade_tipo: 'orcamento_item', entidade_id: item.id, evidencia: 'observado', configuracao: { linha_id: v.linhaId, linha_nome: v.linhaNome, tipologia_id: v.tipologiaId, tipologia_nome: v.configuracaoNome, largura_mm: final ? item.largura_mm : l, altura_mm: final ? item.altura_mm : a, quantidade: q, folhas: v.folhas || null, variaveis: v.variaveis } as any }).catch(() => {})
    const falta = lista.filter(sobMedida).find(i => !pronto(i))
    if (falta) { abrir(falta); setAviso('Salvo. Agora a próxima esquadria.'); window.scrollTo({ top: 0, behavior: 'smooth' }) } else setAviso('Salvo. Todas as esquadrias já têm tipologia.')
    setCalcular(true)
  }

  const campo = 'mt-1 min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-base'
  if (!p) return <main className="grid min-h-[60vh] place-items-center p-6 text-sm text-slate-600">{erro ? <p role="alert">{erro}</p> : <Loader2 className="animate-spin" aria-label="Carregando" />}</main>
  return <main className="mx-auto max-w-3xl px-4 pb-32 pt-4 text-slate-900">
    <div className="mb-4 flex items-center gap-2"><Link href="/kanban" aria-label="Voltar ao Kanban" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-slate-100"><ArrowLeft size={19} /></Link><div className="min-w-0"><h1 className="text-lg font-bold">Orçamento sob medida</h1><p className="truncate text-sm text-slate-600">{[p.numero && `Nº ${p.numero}`, p.cliente_nome, p.cidade].filter(Boolean).join(' · ')}</p></div></div>
    {erro && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}{calcular && <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-700 p-3 text-sm text-white"><b>O orçamento mudou. Falta calcular novamente.</b><Link href={`/orcamento/${id}/precificacao-final`} className="inline-flex min-h-11 items-center rounded-xl !bg-white px-5 font-bold !text-red-800">Ir calcular</Link></div>}{aviso && <p role="status" className="mb-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{aviso}</p>}
    {vendido || importado ? <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{vendido ? motivoDaTrava(p) : 'Este orçamento veio do W.Vetro. Confira as esquadrias dele dentro do card do Kanban.'}</p>
      : !itens.length ? <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Este pedido ainda não tem esquadria sob medida. No card do Kanban, adicione uma tipologia.</p>
      : <div className="space-y-4">
        {itens.length > 1 && <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Esquadrias do pedido">{itens.map((i, n) => <button key={i.id} type="button" aria-pressed={i.id === ativo} onClick={() => trocar(i)} className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm font-semibold ${i.id === ativo ? 'border-blue-700 bg-blue-50 text-blue-900' : 'bg-white'}`}><span className="min-w-0 truncate">{n + 1}. {nomeItem(i, n)}</span>{pronto(i) && <CheckCircle2 size={16} className="shrink-0 text-emerald-700" aria-label="Com tipologia" />}</button>)}</div>}
        {item && v && <>
          <section className="rounded-2xl border bg-white p-4"><h2 className="text-sm font-bold">O que o cliente pediu</h2><p className="mt-1 text-sm text-slate-700">{[item.ambiente, item.tipo_outro_texto || item.descricao].filter(Boolean).join(': ') || 'Sem descrição.'}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3"><label className="text-sm font-semibold">Largura (mm)<input className={campo} inputMode="numeric" value={v.largura} disabled={item.tipo_medida === 'final'} onChange={e => mudar({ largura: e.target.value })} /></label><label className="text-sm font-semibold">Altura (mm)<input className={campo} inputMode="numeric" value={v.altura} disabled={item.tipo_medida === 'final'} onChange={e => mudar({ altura: e.target.value })} /></label><label className="text-sm font-semibold">Quantidade<input className={campo} inputMode="numeric" value={quantidade} onChange={e => { setQuantidade(e.target.value); setMudou(true) }} /></label></div></section>
          {escolhida ? <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-blue-700 bg-white p-4 ring-1 ring-blue-700">{sug?.find(s => s.id === v.tipologiaId)?.foto && <img src={sug.find(s => s.id === v.tipologiaId)!.foto!} alt="" className="h-12 w-14 shrink-0 object-contain" />}<p className="min-w-0 flex-1 basis-40 text-sm"><span className="block text-slate-600">Tipologia escolhida</span><span className="block font-semibold">{v.configuracaoNome || sug?.find(s => s.id === v.tipologiaId)?.label || v.linhaNome}</span></p><button type="button" onClick={() => setTrocando(true)} className="min-h-11 rounded-xl border px-4 text-sm font-semibold">Trocar</button></section>
          : <section className="rounded-2xl border border-blue-200 bg-blue-50 p-4"><h2 className="flex items-center gap-2 text-sm font-bold text-blue-950"><Lightbulb size={17} /> Sugestões do Atlas</h2>
            {sug === null ? <p className="mt-2 text-sm text-slate-600">Procurando nos orçamentos da empresa…</p> : !sug.length ? <p className="mt-2 text-sm text-slate-700">Nada parecido ainda. Escolha a tipologia abaixo: o Atlas aprende com ela.</p>
              : <div className="mt-2 grid gap-2">{sug.map(s => <button key={s.id} type="button" aria-pressed={v.tipologiaId === s.id} onClick={() => usar(s)} className={`flex min-h-11 items-center gap-3 rounded-xl border bg-white p-3 text-left ${v.tipologiaId === s.id ? 'border-blue-700 ring-1 ring-blue-700' : ''}`}>{s.foto && <img src={s.foto} alt="" className="h-12 w-14 shrink-0 object-contain" />}<span className="min-w-0"><span className="block text-sm font-semibold">{s.label}</span><span className="block text-sm text-slate-600">{s.motivo}</span></span></button>)}</div>}{v.tipologiaId && <button type="button" onClick={() => setTrocando(false)} className="mt-3 min-h-11 rounded-xl border bg-white px-4 text-sm font-semibold">Manter a que já está</button>}</section>}
          <section className="rounded-2xl border bg-white p-4"><h2 className="mb-3 text-sm font-bold">{escolhida ? 'Detalhes' : 'Tipologia e detalhes'}</h2><div><SeletorEsquadria key={ativo + versao} value={v} onChange={mudar} escolhida={escolhida} contramarco={item.contramarco || p.contramarco} /></div></section>
          <button type="button" onClick={() => void salvar()} disabled={salvando || !mudou} className="min-h-12 w-full rounded-xl bg-blue-700 px-4 font-semibold text-white disabled:opacity-50">{salvando ? 'Salvando…' : 'Salvar esquadria'}</button>
          {!mudou && itens.every(pronto) && <Link href={`/orcamento/${p.id}/precificacao?etapa=perfis`} className="flex min-h-12 w-full items-center justify-center rounded-xl border border-blue-700 bg-white px-4 font-semibold text-blue-800">Continuar para materiais e preço</Link>}
        </>}
      </div>}
  </main>
}
