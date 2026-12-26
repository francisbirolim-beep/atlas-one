'use client'
import { useState } from 'react'
import { apiRH, dataBR, mensagemErro } from './apiRH'

/** Quem não entrou na última mudança de turno: manter o horário que tinha ou alterar. */
export default function AlertaHorarios({ data, pessoas, podeEditar, aoMudar, alterar }: { data: string; pessoas: { id: string; nome: string; horario: string }[]; podeEditar: boolean; aoMudar: () => Promise<void>; alterar: (id: string) => void }) {
  const [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  async function manter(ids: string[]) {
    setErro(''); setOcupado(true)
    try { await apiRH('jornadas/lote', 'POST', { manter: true, pessoas: ids, vigente_desde: data }); await aoMudar() } catch (e) { setErro(mensagemErro(e)) } finally { setOcupado(false) }
  }
  const n = pessoas.length
  return <section role="alert" className="space-y-3 rounded-xl border border-amber-400 bg-amber-50 p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1"><h2 className="font-bold text-amber-950">{n === 1 ? 'Ficou 1 funcionário de fora' : `Ficaram ${n} funcionários de fora`} da mudança de horário de {dataBR(data)}</h2><p className="mt-1 text-sm text-amber-900">Vai manter o horário {n === 1 ? 'dele' : 'deles'} ou vai alterar?</p></div>
      {podeEditar && n > 1 && <button disabled={ocupado} onClick={() => void manter(pessoas.map(p => p.id))} className="min-h-10 rounded-lg border border-amber-500 bg-white px-3 py-2 text-xs font-bold">Manter todos</button>}
    </div>
    {erro && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    <ul className="max-h-80 divide-y divide-amber-200 overflow-y-auto">{pessoas.map(p => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><div className="min-w-0"><p className="break-words text-sm font-semibold">{p.nome}</p><p className="text-xs text-slate-700">{p.horario}</p></div>
      {podeEditar && <div className="flex gap-2"><button disabled={ocupado} onClick={() => void manter([p.id])} className="min-h-10 rounded-lg border bg-white px-3 py-2 text-xs font-bold">Manter</button><button disabled={ocupado} onClick={() => alterar(p.id)} className="min-h-10 rounded-lg bg-blue-900 px-3 py-2 text-xs font-bold text-white">Alterar</button></div>}
    </li>)}</ul>
  </section>
}
