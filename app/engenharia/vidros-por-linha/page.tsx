'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2, Save, Search, ShieldAlert, Star } from 'lucide-react'
import { tokenAtual, usuarioAtual } from '@/lib/auth'
import { temAcessoTotal } from '@/lib/perfilAcesso'

type Vidro = { id: string; descricao: string; ocorrencias: number }
type Permitido = { tipologia_id: string | null; vidro_referencia_id: string; padrao: boolean; ordem: number }

const input = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-sky-500'

async function api(url: string, init?: RequestInit) {
  const token = await tokenAtual()
  const r = await fetch(url, { ...init, cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '') } })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw Error(data.error || 'Falha na operação.')
  return data
}

export default function VidrosPorLinhaPage() {
  const [permitido, setPermitido] = useState<boolean | null>(null)
  const [linhas, setLinhas] = useState<{ id: string; nome: string }[]>([])
  const [tipologias, setTipologias] = useState<{ id: string; label: string }[]>([])
  const [vidros, setVidros] = useState<Vidro[]>([])
  const [todos, setTodos] = useState<Permitido[]>([])
  const [linhaId, setLinhaId] = useState('')
  const [tipologiaId, setTipologiaId] = useState('')
  const [marcados, setMarcados] = useState<string[]>([])
  const [padrao, setPadrao] = useState('')
  const [busca, setBusca] = useState('')
  const [tabelaDisponivel, setTabelaDisponivel] = useState(true)
  const [carregando, setCarregando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState('')
  const [erro, setErro] = useState('')

  useEffect(() => { void usuarioAtual().then(u => setPermitido(!!u && temAcessoTotal(u.role))) }, [])
  const carregar = useCallback(async (linha: string) => {
    setCarregando(true); setErro('')
    try {
      const d = await api('/api/engenharia/vidros-permitidos' + (linha ? '?linhaId=' + linha : ''))
      setLinhas(d.linhas || []); setTipologias(d.tipologias || []); setVidros(d.vidros || []); setTodos(d.permitidos || []); setTabelaDisponivel(d.tabelaDisponivel !== false)
    } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao carregar.') }
    finally { setCarregando(false) }
  }, [])
  useEffect(() => { if (permitido) void carregar(linhaId) }, [permitido, linhaId, carregar])
  useEffect(() => {
    const escopo = todos.filter(p => (p.tipologia_id || '') === tipologiaId).sort((a, b) => a.ordem - b.ordem)
    setMarcados(escopo.map(p => p.vidro_referencia_id)); setPadrao(escopo.find(p => p.padrao)?.vidro_referencia_id || '')
  }, [todos, tipologiaId])

  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return vidros.filter(v => !b || v.descricao.toLowerCase().includes(b))
  }, [vidros, busca])
  const tiposComLista = new Set(todos.filter(p => p.tipologia_id).map(p => p.tipologia_id))

  function marcar(id: string, sim: boolean) {
    setMarcados(sim ? [...marcados, id] : marcados.filter(x => x !== id))
    if (!sim && padrao === id) setPadrao('')
    setMsg('')
  }
  async function salvar() {
    setSalvando(true); setErro(''); setMsg('')
    try {
      await api('/api/engenharia/vidros-permitidos', { method: 'POST', body: JSON.stringify({ linhaId, tipologiaId: tipologiaId || null, itens: marcados.map(id => ({ vidroId: id, padrao: id === padrao })) }) })
      await carregar(linhaId)
      setMsg(marcados.length ? 'Lista salva. O orçamento mostra só estes vidros.' : (tipologiaId ? 'Lista própria removida: a tipologia volta a usar a lista da linha.' : 'Lista removida: a linha volta a mostrar todos os vidros.'))
    } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao salvar.') }
    finally { setSalvando(false) }
  }

  if (permitido === null) return <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-500"><Loader2 className="animate-spin" size={18} /> Carregando...</div>
  if (!permitido) return <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-slate-500"><ShieldAlert size={36} className="text-slate-300" /> Somente o Master configura os vidros por linha.</div>

  return <main className="mx-auto max-w-4xl space-y-4 p-3 pb-24 sm:p-6">
    <header className="rounded-2xl border bg-white p-3 sm:p-4">
      <h1 className="text-xl font-black sm:text-2xl">Vidros por linha</h1>
      <p className="mt-1 text-sm text-slate-500">Marque os vidros que podem ser usados em cada linha e escolha o padrão. Linha sem nenhum vidro marcado mostra todos. Se uma tipologia precisar de lista própria (ex.: Maxim-Ar), escolha a tipologia.</p>
    </header>
    <section className="grid gap-3 rounded-2xl border bg-white p-3 sm:grid-cols-2 sm:p-4">
      <label className="text-xs font-bold">Linha
        <select className={input + ' mt-1'} value={linhaId} onChange={e => { setLinhaId(e.target.value); setTipologiaId(''); setMsg('') }}>
          <option value="">Selecione a linha</option>
          {linhas.map(l => <option key={l.id} value={l.id}>{l.nome}</option>)}
        </select>
      </label>
      <label className="text-xs font-bold">Lista própria de uma tipologia (opcional)
        <select className={input + ' mt-1'} value={tipologiaId} disabled={!linhaId} onChange={e => { setTipologiaId(e.target.value); setMsg('') }}>
          <option value="">Lista geral da linha</option>
          {tipologias.map(t => <option key={t.id} value={t.id}>{t.label}{tiposComLista.has(t.id) ? ' (tem lista própria)' : ''}</option>)}
        </select>
      </label>
    </section>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
    {msg && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{msg}</p>}
    {!tabelaDisponivel && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">O cadastro de vidros por linha será liberado quando esta atualização for publicada no banco.</p>}
    {carregando && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="animate-spin" size={16} /> Carregando...</p>}
    {linhaId && !carregando && <section className="space-y-2 rounded-2xl border bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b className="text-sm">{marcados.length ? marcados.length + ' vidro(s) permitido(s)' : 'Nenhum marcado: aparecem todos'}</b>
        <span className="text-xs text-slate-500">Padrão: {vidros.find(v => v.id === padrao)?.descricao || 'nenhum'}</span>
      </div>
      <label className="relative block"><Search size={16} className="absolute left-3 top-3.5 text-slate-400" />
        <input className={input + ' pl-9'} value={busca} onChange={e => setBusca(e.target.value)} placeholder="Filtrar: 06MM, temperado, espelho..." /></label>
      <ul className="max-h-[60vh] divide-y overflow-y-auto rounded-xl border">
        {lista.map(v => {
          const sim = marcados.includes(v.id)
          return <li key={v.id} className={'flex items-center gap-2 px-3 py-2 ' + (sim ? 'border-l-4 border-l-sky-500' : 'border-l-4 border-l-transparent')}>
            <label className="flex min-h-[40px] min-w-0 flex-1 items-center gap-3 text-sm">
              <input type="checkbox" className="h-5 w-5 shrink-0" checked={sim} onChange={e => marcar(v.id, e.target.checked)} />
              <span className="min-w-0 break-words">{v.descricao}</span>
            </label>
            {sim && <button type="button" onClick={() => setPadrao(padrao === v.id ? '' : v.id)} aria-pressed={padrao === v.id}
              className={'inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold ' + (padrao === v.id ? 'border-amber-300 bg-amber-100 text-amber-900' : 'border-slate-200 text-slate-500')}>
              <Star size={14} /> {padrao === v.id ? 'Padrão' : 'Tornar padrão'}
            </button>}
          </li>
        })}
      </ul>
      <div className="sticky bottom-2 z-10 flex justify-end">
        <button type="button" disabled={salvando || !tabelaDisponivel} onClick={salvar} className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-sky-700 px-5 text-sm font-bold text-white shadow-lg disabled:opacity-40">
          {salvando ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />} Salvar lista
        </button>
      </div>
    </section>}
  </main>
}
