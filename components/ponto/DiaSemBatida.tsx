'use client'
import { useState } from 'react'
import { TIPOS_AFASTAMENTO, type TipoAfastamento } from '@/lib/rhAfastamento'
import { apiRH, mensagemErro } from '@/components/rh/apiRH'
import { diaBR } from './FolhaPonto'

/** Dia de trabalho sem nenhuma batida: o RH diz o que foi. */
export default function DiaSemBatida({ pessoaId, nome, data, trava, aoMudar }: { pessoaId: string; nome: string; data: string; trava: boolean; aoMudar: () => Promise<void> }) {
  const [salvando, setSalvando] = useState(''), [erro, setErro] = useState('')
  async function lancar(tipo: TipoAfastamento) {
    setErro(''); setSalvando(tipo)
    try { const r = await apiRH<{ gravados: number }>('afastamentos', 'POST', { tipo, inicio: data, fim: data, pessoas: [pessoaId] }); if (!r.gravados) throw new Error('Este dia já tem lançamento. Atualize a tela.'); await aoMudar() }
    catch (e) { setErro(mensagemErro(e)) } finally { setSalvando('') }
  }
  return <article className="rounded-xl border bg-white p-3">
    <h2 className="font-bold text-slate-900">{nome}</h2><p className="text-xs text-slate-600">{diaBR(data)} · nenhuma batida no dia. O que foi?</p>
    {erro && <p role="alert" className="mt-1 text-sm text-red-800">{erro}</p>}
    {trava ? <p className="mt-1 text-xs text-slate-600">Este dia é seu. Outra pessoa precisa decidir.</p> : <div className="mt-2 flex flex-wrap gap-2">{(Object.entries(TIPOS_AFASTAMENTO) as [TipoAfastamento, string][]).map(([v, t]) => <button key={v} disabled={!!salvando} onClick={() => void lancar(v)} className="min-h-11 rounded-lg border px-3 text-sm font-bold disabled:opacity-60">{salvando === v ? 'Gravando...' : t}</button>)}</div>}
  </article>
}
