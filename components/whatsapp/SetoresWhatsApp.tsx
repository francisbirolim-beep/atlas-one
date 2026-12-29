'use client'
import { useCallback, useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'

type Setor = { id?: string; nome: string; responsavel_id: string | null; prazo_minutos: number | string | null }
type Pessoa = { id: string; nome: string; particular: 'sem_numero' | 'desligado' | 'recebe' }
type Dados = { setores: Setor[]; pessoas: Pessoa[]; distribuicao: boolean; particular: { ativo: boolean; prazo: number } }
const URL = '/api/integracoes/whatsapp/setores', SUGESTOES = ['Orçamento', 'Financeiro', 'Compras', 'RH']
const campo = 'mt-1 min-h-11 w-full min-w-0 rounded-xl border bg-white px-3 py-2 font-normal'
const ESTADO = { sem_numero: 'ainda não conectou o celular', desligado: 'conectou, mas não ligou o recebimento', recebe: 'recebe no particular' }

/** Setores do atendimento e o aviso no particular. Salva à parte: não mexe na distribuição. */
export default function SetoresWhatsApp() {
  const [d, setD] = useState<Dados | null>(null), [lista, setLista] = useState<Setor[]>([]), [ativo, setAtivo] = useState(false), [prazo, setPrazo] = useState('10'), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [salvando, setSalvando] = useState(false)
  const chamar = useCallback(async (corpo?: unknown) => {
    const r = await fetch(URL, { method: corpo ? 'PUT' : 'GET', cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await tokenAtual() || ''}` }, body: corpo ? JSON.stringify(corpo) : undefined }), j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error || 'Não foi possível concluir.')
    return j
  }, [])
  const carregar = useCallback(async () => { const x = await chamar() as Dados; setD(x); setLista(x.setores); setAtivo(x.particular.ativo); setPrazo(String(x.particular.prazo)) }, [chamar])
  useEffect(() => { carregar().catch(e => setErro(e.message)) }, [carregar])
  const mudar = (i: number, m: Partial<Setor>) => { setAviso(''); setLista(l => l.map((s, k) => k === i ? { ...s, ...m } : s)) }
  const juntar = (nome = '') => { setAviso(''); setLista(l => [...l, { nome, responsavel_id: null, prazo_minutos: null }]) }
  async function salvar() {
    setErro(''); setAviso(''); setSalvando(true)
    try { await chamar({ setores: lista, particular: { ativo, prazo: Number(prazo) } }); await carregar(); setAviso('Setores salvos.') } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível salvar.') } finally { setSalvando(false) }
  }
  const faltam = SUGESTOES.filter(n => !lista.some(s => s.nome.trim().toLowerCase() === n.toLowerCase()))
  return <section className="rounded-2xl border p-4">
    <h2 className="font-bold text-slate-900">Setores e responsáveis</h2>
    <p className="mt-1 text-sm text-slate-600">Ao transferir uma conversa, escolha o setor e ela vai para o responsável.</p>
    {d && <>
      <div className="mt-3 space-y-3">{lista.map((s, i) => { const p = d.pessoas.find(x => x.id === s.responsavel_id); return <div key={s.id || i} className="rounded-xl border bg-slate-50 p-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-end">
          <label className="min-w-0 text-sm font-semibold text-slate-700">Setor<input className={campo} maxLength={40} value={s.nome} onChange={e => mudar(i, { nome: e.target.value })} /></label>
          <label className="min-w-0 text-sm font-semibold text-slate-700">Responsável<select className={campo} value={s.responsavel_id || ''} onChange={e => mudar(i, { responsavel_id: e.target.value || null })}><option value="">Escolha</option>{d.pessoas.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
          <label className="min-w-0 text-sm font-semibold text-slate-700">Prazo (min)<input className={campo} inputMode="numeric" placeholder={prazo} value={s.prazo_minutos ?? ''} onChange={e => mudar(i, { prazo_minutos: e.target.value.replace(/\D/g, '') || null })} /></label>
          <button type="button" aria-label={`Retirar o setor ${s.nome || i + 1}`} onClick={() => { setAviso(''); setLista(l => l.filter((_, k) => k !== i)) }} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-red-700"><Trash2 size={16} /><span className="sm:hidden">Retirar</span></button>
        </div>
        {ativo && p && <p className={`mt-2 text-xs ${p.particular === 'recebe' ? 'text-slate-600' : 'rounded-lg bg-amber-50 px-2 py-1 text-amber-900'}`}>{p.nome}: {ESTADO[p.particular]}.</p>}
      </div> })}</div>
      <div className="mt-3 flex flex-wrap gap-2">{faltam.map(n => <button key={n} type="button" onClick={() => juntar(n)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border bg-white px-3 text-sm font-semibold text-slate-700"><Plus size={15} />{n}</button>)}<button type="button" onClick={() => juntar()} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border bg-white px-3 text-sm font-semibold text-slate-700"><Plus size={15} />Outro setor</button></div>
      <div className="mt-5 border-t pt-4">
        <label className="flex min-h-11 cursor-pointer items-start gap-3"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-blue-700" checked={ativo} onChange={e => { setAviso(''); setAtivo(e.target.checked) }} /><span className="min-w-0 text-sm"><span className="font-semibold text-slate-900">Mandar para o celular particular quando a pessoa demorar</span><span className="block text-slate-600">No almoço vai na hora. Se ela também não responder no prazo, segue para quem recebe fora do horário. À noite e no fim de semana nada muda.</span></span></label>
        <label className="mt-2 block max-w-[14rem] text-sm font-semibold text-slate-700">Prazo sem resposta (min)<input className={campo} inputMode="numeric" value={prazo} onChange={e => { setAviso(''); setPrazo(e.target.value.replace(/\D/g, '')) }} /></label>
        <p className="mt-2 text-sm text-slate-600">Cada pessoa conecta o próprio celular em Conversa da equipe, botão Meu WhatsApp, e liga “Receber clientes quando eu demorar”.</p>
        {ativo && !d.distribuicao && <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Antes, ligue e salve o primeiro atendimento, acima.</p>}
      </div>
      <button type="button" disabled={salvando} onClick={() => void salvar()} className="mt-4 min-h-11 rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{salvando ? 'Salvando...' : 'Salvar setores'}</button>
    </>}
    {!d && !erro && <p className="mt-3 text-sm text-slate-600">Carregando…</p>}
    {aviso && <p role="status" className="mt-2 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{aviso}</p>}{erro && <p role="alert" className="mt-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">{erro}</p>}
  </section>
}
