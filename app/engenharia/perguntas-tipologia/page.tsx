'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff, Loader2, Plus, Save, Search, ShieldAlert } from 'lucide-react'
import { tokenAtual, usuarioAtual } from '@/lib/auth'
import { temAcessoTotal } from '@/lib/perfilAcesso'

type Opcao = { id: string; chave: string; label: string; ordem: number }
type Variavel = { id: string; chave: string; label: string; ordem: number; opcoes: Opcao[] }
type Tipologia = { id: string; label: string; categoria?: string }
type Linha = { variavelId: string; ativo: boolean; obrigatorio: boolean }

const input = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-indigo-500'

async function api(url: string, init?: RequestInit) {
  const token = await tokenAtual()
  const r = await fetch(url, { ...init, cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '') } })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw Error(data.error || 'Falha na operação.')
  return data
}

export default function PerguntasTipologiaPage() {
  const [permitido, setPermitido] = useState<boolean | null>(null)
  const [tipologias, setTipologias] = useState<Tipologia[]>([])
  const [variaveis, setVariaveis] = useState<Variavel[]>([])
  const [busca, setBusca] = useState('')
  const [tipologiaId, setTipologiaId] = useState('')
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [flagDisponivel, setFlagDisponivel] = useState(true)
  const [carregando, setCarregando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [alterado, setAlterado] = useState(false)
  const [msg, setMsg] = useState('')
  const [erro, setErro] = useState('')
  const [existenteId, setExistenteId] = useState('')
  const [novaPergunta, setNovaPergunta] = useState('')
  const [novasOpcoes, setNovasOpcoes] = useState('')
  const [novaObrigatoria, setNovaObrigatoria] = useState(false)

  useEffect(() => { void usuarioAtual().then(u => setPermitido(!!u && temAcessoTotal(u.role))) }, [])

  const carregar = useCallback(async (id: string) => {
    setCarregando(true); setErro('')
    try {
      const d = await api('/api/engenharia/perguntas-tipologia' + (id ? '?tipologiaId=' + id : ''))
      setTipologias(d.tipologias || []); setVariaveis(d.variaveis || []); setFlagDisponivel(d.flagDisponivel !== false)
      setLinhas((d.vinculos || []).map((v: { variavel_id: string; ativo: boolean; obrigatorio: boolean }) => ({ variavelId: v.variavel_id, ativo: v.ativo !== false, obrigatorio: !!v.obrigatorio })))
      setAlterado(false)
    } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao carregar.') }
    finally { setCarregando(false) }
  }, [])
  useEffect(() => { if (permitido) void carregar(tipologiaId) }, [permitido, tipologiaId, carregar])

  const porId = useMemo(() => new Map(variaveis.map(v => [v.id, v])), [variaveis])
  const tipologiasFiltradas = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return tipologias.filter(t => !b || t.label.toLowerCase().includes(b)).slice(0, 200)
  }, [tipologias, busca])
  const disponiveis = variaveis.filter(v => v.chave !== 'folhas' && !linhas.some(l => l.variavelId === v.id))

  function mover(i: number, d: -1 | 1) {
    const j = i + d
    if (j < 0 || j >= linhas.length) return
    const n = [...linhas];[n[i], n[j]] = [n[j], n[i]]
    setLinhas(n); setAlterado(true); setMsg('')
  }
  function alterar(i: number, campo: 'ativo' | 'obrigatorio', valor: boolean) {
    setLinhas(linhas.map((l, k) => k === i ? { ...l, [campo]: valor } : l)); setAlterado(true); setMsg('')
  }
  async function salvar() {
    setSalvando(true); setErro(''); setMsg('')
    try { await api('/api/engenharia/perguntas-tipologia', { method: 'POST', body: JSON.stringify({ acao: 'salvar', tipologiaId, itens: linhas.map((l, i) => ({ ...l, ordem: i + 1 })) }) }); await carregar(tipologiaId); setMsg('Ordem e perguntas salvas. O orçamento já usa esta sequência.') }
    catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao salvar.') }
    finally { setSalvando(false) }
  }
  async function vincular() {
    if (!existenteId) return
    if (alterado) { setErro('Salve a ordem antes de adicionar outra pergunta.'); return }
    setSalvando(true); setErro('')
    try { await api('/api/engenharia/perguntas-tipologia', { method: 'POST', body: JSON.stringify({ acao: 'vincular', tipologiaId, variavelId: existenteId }) }); setExistenteId(''); await carregar(tipologiaId); setMsg('Pergunta adicionada no fim da lista.') }
    catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao adicionar.') }
    finally { setSalvando(false) }
  }
  async function criar() {
    if (alterado) { setErro('Salve a ordem antes de criar outra pergunta.'); return }
    const opcoes = novasOpcoes.split(/\r?\n/).map(o => o.trim()).filter(Boolean)
    if (novaPergunta.trim().length < 2) { setErro('Escreva a pergunta.'); return }
    if (opcoes.length === 1) { setErro('Cadastre pelo menos duas opções, uma por linha (ou deixe vazio para número).'); return }
    setSalvando(true); setErro('')
    try {
      await api('/api/engenharia/perguntas-tipologia', { method: 'POST', body: JSON.stringify({ acao: 'criar', tipologiaId, label: novaPergunta, opcoes, obrigatorio: novaObrigatoria }) })
      setNovaPergunta(''); setNovasOpcoes(''); setNovaObrigatoria(false)
      await carregar(tipologiaId)
      setMsg('Pergunta criada e ligada no fim da lista. Ela aparece no orçamento, mas só entra no cálculo quando a engenharia ligar a fórmula.')
    } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao criar.') }
    finally { setSalvando(false) }
  }

  if (permitido === null) return <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-500"><Loader2 className="animate-spin" size={18} /> Carregando...</div>
  if (!permitido) return <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-slate-500"><ShieldAlert size={36} className="text-slate-300" /> Somente o Master configura as perguntas das tipologias.</div>

  const tipologia = tipologias.find(t => t.id === tipologiaId)
  return <main className="mx-auto max-w-4xl space-y-4 p-3 pb-24 sm:p-6">
    <header className="rounded-2xl border bg-white p-3 sm:p-4">
      <h1 className="text-xl font-black sm:text-2xl">Perguntas por tipologia</h1>
      <p className="mt-1 text-sm text-slate-500">Escolha a tipologia e defina a ordem das perguntas do orçamento, quais aparecem e quais são obrigatórias. Também dá para criar uma pergunta nova.</p>
    </header>

    <section className="space-y-2 rounded-2xl border bg-white p-3 sm:p-4">
      <label className="block text-xs font-bold">Pesquisar tipologia
        <span className="relative mt-1 block"><Search size={16} className="absolute left-3 top-3.5 text-slate-400" />
          <input className={input + ' pl-9'} value={busca} onChange={e => setBusca(e.target.value)} placeholder="Ex.: porta de correr 04 folhas" /></span>
      </label>
      <label className="block text-xs font-bold">Tipologia
        <select className={input + ' mt-1'} value={tipologiaId} onChange={e => { if (alterado && !confirm('Descartar a ordem não salva?')) return; setTipologiaId(e.target.value); setMsg('') }}>
          <option value="">Selecione a tipologia</option>
          {tipologiasFiltradas.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </label>
    </section>

    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
    {msg && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{msg}</p>}
    {!flagDisponivel && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">A opção de ligar/desligar perguntas será liberada quando esta atualização for publicada no banco.</p>}
    {carregando && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="animate-spin" size={16} /> Carregando perguntas...</p>}

    {tipologia && !carregando && <section className="space-y-2 rounded-2xl border bg-white p-3 sm:p-4">
      <h2 className="text-base font-black">{tipologia.label}</h2>
      <p className="text-xs text-slate-500">Use as setas para mudar a ordem. &quot;Aparece: não&quot; esconde a pergunta no orçamento sem apagar nada.</p>
      {!linhas.length && <p className="rounded-xl border border-dashed p-4 text-sm text-slate-500">Esta tipologia ainda não tem perguntas.</p>}
      <ol className="space-y-2">
        {linhas.map((l, i) => {
          const v = porId.get(l.variavelId)
          return <li key={l.variavelId} className={'rounded-xl border p-3 ' + (l.ativo ? 'border-slate-200 bg-white' : 'border-dashed border-slate-300 opacity-60')}>
            <div className="flex items-start gap-2">
              <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-black text-indigo-800">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <b className="block break-words text-sm">{v?.label || 'Pergunta'}</b>
                <span className="block break-words text-[11px] text-slate-500">{v?.opcoes.length ? v.opcoes.map(o => o.label).join(' · ') : 'Valor numérico'}</span>
              </div>
              <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)} className="flex h-10 w-10 items-center justify-center rounded-lg border disabled:opacity-30"><ArrowUp size={16} /></button>
                <button type="button" aria-label="Descer" disabled={i === linhas.length - 1} onClick={() => mover(i, 1)} className="flex h-10 w-10 items-center justify-center rounded-lg border disabled:opacity-30"><ArrowDown size={16} /></button>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-2 pl-9">
              <button type="button" disabled={!flagDisponivel} onClick={() => alterar(i, 'ativo', !l.ativo)} aria-pressed={l.ativo}
                className={'inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3 text-xs font-bold disabled:opacity-50 ' + (l.ativo ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-slate-300 bg-white text-slate-600')}>
                {l.ativo ? <Eye size={15} /> : <EyeOff size={15} />} Aparece: {l.ativo ? 'sim' : 'não'}
              </button>
              <label className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3 text-xs font-semibold">
                <input type="checkbox" className="h-4 w-4" checked={l.obrigatorio} onChange={e => alterar(i, 'obrigatorio', e.target.checked)} /> Obrigatória
              </label>
            </div>
          </li>
        })}
      </ol>
      <div className="sticky bottom-2 z-10 flex justify-end">
        <button type="button" disabled={!alterado || salvando} onClick={salvar} className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-indigo-700 px-5 text-sm font-bold text-white shadow-lg disabled:opacity-40">
          {salvando ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />} Salvar ordem
        </button>
      </div>
    </section>}

    {tipologia && !carregando && <section className="grid gap-3 md:grid-cols-2">
      <div className="space-y-2 rounded-2xl border bg-white p-3 sm:p-4">
        <h3 className="text-sm font-black">Adicionar pergunta que já existe</h3>
        <select className={input} value={existenteId} onChange={e => setExistenteId(e.target.value)}>
          <option value="">Escolha a pergunta</option>
          {disponiveis.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
        <button type="button" disabled={!existenteId || salvando} onClick={vincular} className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-indigo-300 bg-indigo-50 text-sm font-bold text-indigo-800 disabled:opacity-40"><Plus size={16} /> Adicionar</button>
      </div>
      <div className="space-y-2 rounded-2xl border bg-white p-3 sm:p-4">
        <h3 className="text-sm font-black">Criar pergunta nova</h3>
        <input className={input} maxLength={90} value={novaPergunta} onChange={e => setNovaPergunta(e.target.value)} placeholder="Ex.: Tem trinco?" />
        <textarea className={input + ' resize-y'} rows={4} value={novasOpcoes} onChange={e => setNovasOpcoes(e.target.value)} placeholder={'Opções, uma por linha\nSim\nNão'} />
        <p className="text-[11px] text-slate-500">Sem opções = a pergunta pede um número (ex.: mm).</p>
        <label className="flex min-h-[40px] items-center gap-2 text-xs font-semibold"><input type="checkbox" className="h-4 w-4" checked={novaObrigatoria} onChange={e => setNovaObrigatoria(e.target.checked)} /> Obrigatória</label>
        <button type="button" disabled={salvando} onClick={criar} className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 text-sm font-bold text-white disabled:opacity-40"><Plus size={16} /> Criar e adicionar</button>
      </div>
    </section>}
  </main>
}
