'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Bot, Loader2, ShieldAlert } from 'lucide-react'
import { tokenAtual, usuarioAtual } from '@/lib/auth'

// Histórico do Assistente do Cliente 360 — só o Master (regra do Francis, 21/12/2026).
type Frequente = { rotulo: string; exemplo: string; vezes: number; clientes: string[]; ultima: string }
type ResumoUsuario = { usuario_id: string; nome: string; total: number; ia: number; bloqueadas: number; sem_resposta: number; clientes: number; ultima: string; frequentes: Frequente[] }
type Mensagem = { id: string; usuario_id: string; usuario_nome: string | null; cliente_id: string; cliente_nome: string | null; pergunta: string; origem: string; intencao: string | null; resposta: string; created_at: string }
const dataHora = (s: string) => new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
const ORIGEM: Record<string, string> = { pronta: 'Pergunta pronta', ia: 'IA livre', sem_resposta: 'Sem resposta', bloqueada: 'Bloqueada' }

export default function HistoricoAssistentePage() {
  const [autorizado, setAutorizado] = useState<boolean | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const [dias, setDias] = useState(90)
  const [usuarioSel, setUsuarioSel] = useState('')
  const [busca, setBusca] = useState('')
  const [usuarios, setUsuarios] = useState<ResumoUsuario[]>([])
  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [limitado, setLimitado] = useState(false)

  useEffect(() => { void (async () => { const u = await usuarioAtual(); setAutorizado(u?.role === 'master') })() }, [])

  useEffect(() => {
    if (!autorizado) return
    void (async () => {
      setCarregando(true); setErro('')
      try {
        const t = await tokenAtual(); if (!t) throw new Error('Sessão expirada.')
        const qs = new URLSearchParams({ dias: String(dias) }); if (usuarioSel) qs.set('usuarioId', usuarioSel)
        const r = await fetch('/api/assistente-cliente360/historico?' + qs, { headers: { Authorization: 'Bearer ' + t }, cache: 'no-store' })
        const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Erro ao carregar.')
        if (!usuarioSel) setUsuarios(j.usuarios || [])
        else setUsuarios(prev => { const novo = (j.usuarios || [])[0]; return novo ? prev.map(u => u.usuario_id === novo.usuario_id ? novo : u) : prev })
        setMensagens(j.mensagens || []); setLimitado(Boolean(j.limitado))
      } catch (e: any) { setErro(e?.message || 'Erro ao carregar.') }
      setCarregando(false)
    })()
  }, [autorizado, dias, usuarioSel])

  const filtradas = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return b ? mensagens.filter(m => `${m.pergunta} ${m.cliente_nome || ''} ${m.usuario_nome || ''}`.toLowerCase().includes(b)) : mensagens
  }, [mensagens, busca])
  const selecionado = usuarios.find(u => u.usuario_id === usuarioSel) || null

  if (autorizado === null) return <div className="p-6 text-sm text-slate-500">Carregando...</div>
  if (!autorizado) return <div className="m-4 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"><ShieldAlert size={18} />Somente o Master vê o histórico do assistente.</div>

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-3 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900"><Bot size={20} />Histórico do Assistente do Cliente 360</h1>
          <p className="text-xs text-slate-500">O que cada usuário perguntou, para qual cliente, e as perguntas que mais repete. Liberação do assistente por usuário: Pessoas e Acesso → Cliente 360.</p>
        </div>
        <label className="text-xs font-semibold text-slate-600">Período
          <select value={dias} onChange={e => setDias(Number(e.target.value))} className="ml-2 rounded-lg border bg-white p-2 text-sm">
            <option value={7}>7 dias</option><option value={30}>30 dias</option><option value={90}>90 dias</option><option value={365}>12 meses</option>
          </select>
        </label>
      </div>
      {erro && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      {limitado && <p className="text-xs text-amber-700">Mostrando as 5.000 perguntas mais recentes do período.</p>}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <button type="button" onClick={() => setUsuarioSel('')} className={`rounded-xl border p-3 text-left ${!usuarioSel ? 'border-brand-navy bg-blue-50' : 'bg-white'}`}>
          <p className="text-sm font-bold text-slate-800">Todos os usuários</p>
          <p className="text-xs text-slate-500">{usuarios.reduce((s, u) => s + u.total, 0)} pergunta(s)</p>
        </button>
        {usuarios.map(u => (
          <button key={u.usuario_id} type="button" onClick={() => setUsuarioSel(u.usuario_id)} className={`rounded-xl border p-3 text-left ${usuarioSel === u.usuario_id ? 'border-brand-navy bg-blue-50' : 'bg-white'}`}>
            <p className="text-sm font-bold text-slate-800">{u.nome}</p>
            <p className="text-xs text-slate-500">{u.total} pergunta(s) · {u.clientes} cliente(s) · última {dataHora(u.ultima)}</p>
            <p className="mt-1 text-[11px] text-slate-500">IA livre: {u.ia} · sem resposta: {u.sem_resposta} · bloqueadas: {u.bloqueadas}</p>
          </button>
        ))}
        {!usuarios.length && !carregando && <p className="text-sm text-slate-500">Ninguém usou o assistente neste período.</p>}
      </section>

      {selecionado && (
        <section className="rounded-xl border bg-white p-4">
          <h2 className="text-sm font-bold text-slate-800">Perguntas frequentes de {selecionado.nome}</h2>
          <p className="text-xs text-slate-500">Perguntas iguais ou parecidas agrupadas.</p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="border-b text-left text-xs text-slate-500"><th className="py-2 pr-2">Pergunta</th><th className="py-2 pr-2">Vezes</th><th className="py-2 pr-2">Clientes</th><th className="py-2">Última</th></tr></thead>
              <tbody>{selecionado.frequentes.map((f, i) => (
                <tr key={i} className="border-b align-top last:border-0">
                  <td className="py-2 pr-2"><p className="font-semibold text-slate-800">{f.rotulo}</p>{f.rotulo !== f.exemplo && <p className="text-xs text-slate-500">ex.: “{f.exemplo}”</p>}</td>
                  <td className="py-2 pr-2 font-bold">{f.vezes}</td>
                  <td className="py-2 pr-2 text-xs text-slate-600">{f.clientes.join(', ') || '—'}</td>
                  <td className="py-2 text-xs text-slate-500">{dataHora(f.ultima)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}

      <section className="rounded-xl border bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-800">Conversas {selecionado ? `de ${selecionado.nome}` : 'de todos'}</h2>
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar pergunta, cliente ou usuário" className="w-full rounded-lg border px-3 py-2 text-sm sm:w-72" />
        </div>
        {carregando && <p className="mt-3 flex items-center gap-2 text-xs text-slate-500"><Loader2 size={14} className="animate-spin" />Carregando...</p>}
        <div className="mt-3 space-y-2">
          {filtradas.map(m => (
            <div key={m.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                <span className="font-semibold text-slate-700">{m.usuario_nome || 'Usuário'}</span>
                <Link href={`/clientes/${m.cliente_id}`} className="text-brand-navy underline">{m.cliente_nome || 'Cliente'}</Link>
                <span>{dataHora(m.created_at)}</span>
                <span className={`rounded-full px-2 py-0.5 ${m.origem === 'bloqueada' ? 'bg-red-50 text-red-700' : m.origem === 'ia' ? 'bg-violet-50 text-violet-700' : m.origem === 'sem_resposta' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>{ORIGEM[m.origem] || m.origem}{m.intencao ? ' · ' + m.intencao : ''}</span>
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-800">{m.pergunta}</p>
              <p className="mt-1 whitespace-pre-wrap text-xs text-slate-600">{m.resposta}</p>
            </div>
          ))}
          {!filtradas.length && !carregando && <p className="text-sm text-slate-500">Nenhuma conversa encontrada.</p>}
        </div>
      </section>
    </div>
  )
}
