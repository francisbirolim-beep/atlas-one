'use client'
import { useState } from 'react'
import { X } from 'lucide-react'
import { hojeBrasil, resumoJornada, semanaPadrao, type DiaJornada, type Turno } from '@/lib/rhJornada'
import EditorSemana, { campoRH } from './EditorSemana'
import { apiRH, mensagemErro } from './apiRH'

type Form = { id: string; nome: string; dias: DiaJornada[]; tolerancia: string; ativo: boolean }

export default function TurnosRH({ turnos, podeEditar, aoMudar, fechar }: { turnos: Turno[]; podeEditar: boolean; aoMudar: () => Promise<void>; fechar: () => void }) {
  const [form, setForm] = useState<Form | null>(null), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false)
  async function salvar(e: React.FormEvent) {
    e.preventDefault(); if (!form) return
    setErro(''); setSalvando(true)
    try {
      await apiRH('turnos', 'POST', { id: form.id || undefined, nome: form.nome, dias: form.dias, tolerancia_min: form.tolerancia, ativo: form.ativo })
      await aoMudar(); setForm(null)
    } catch (x) { setErro(mensagemErro(x)) } finally { setSalvando(false) }
  }
  return <div role="dialog" aria-modal="true" aria-label="Turnos de trabalho" className="fixed inset-0 z-[90] overflow-y-auto bg-slate-950/60 p-3 sm:p-8"><section className="mx-auto max-w-3xl rounded-2xl border bg-white p-4 shadow-xl sm:p-5">
    <header className="mb-4 flex items-center justify-between gap-3"><h2 className="text-xl font-bold">Turnos de trabalho</h2><button onClick={fechar} title="Fechar" className="rounded-lg border p-2"><X size={18} /></button></header>
    {erro && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {form ? <form onSubmit={salvar} className="space-y-3">
      <label className="block text-xs font-semibold">Nome do turno<input required minLength={2} maxLength={80} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} className={campoRH} /></label>
      <EditorSemana dias={form.dias} tolerancia={form.tolerancia} desde={hojeBrasil()} onDias={dias => setForm({ ...form, dias })} onTolerancia={tolerancia => setForm({ ...form, tolerancia })} />
      {form.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.ativo} onChange={e => setForm({ ...form, ativo: e.target.checked })} />Turno ativo</label>}
      {form.id && <p className="text-xs text-slate-600">Quem já está neste turno continua com o horário antigo até você lançar o novo no cadastro da pessoa.</p>}
      <div className="flex justify-end gap-2"><button type="button" onClick={() => setForm(null)} className="rounded-lg border px-4 py-2 text-sm">Voltar</button><button disabled={salvando} className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-60">{salvando ? 'Salvando...' : 'Salvar turno'}</button></div>
    </form> : <div className="space-y-2">
      {turnos.map(t => <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"><div className="min-w-0"><p className="font-semibold">{t.nome}{!t.ativo && ' (inativo)'}</p><p className="text-xs text-slate-600">{resumoJornada(t.dias)} · tolerância de {t.tolerancia_min} min</p></div>{podeEditar && <button onClick={() => { setErro(''); setForm({ id: t.id, nome: t.nome, dias: t.dias, tolerancia: String(t.tolerancia_min), ativo: t.ativo }) }} className="rounded-lg border px-3 py-2 text-xs font-bold">Editar</button>}</div>)}
      {!turnos.length && <p className="p-4 text-center text-sm text-slate-600">Nenhum turno cadastrado.</p>}
      {podeEditar && <button onClick={() => { setErro(''); setForm({ id: '', nome: '', dias: semanaPadrao(), tolerancia: '5', ativo: true }) }} className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-bold text-white">Novo turno</button>}
    </div>}
  </section></div>
}
