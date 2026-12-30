'use client'
// Preço do quilo de cada cor do orçamento, com o peso e o total, e o ajuste do valor.
import { useState } from 'react'

export type LinhaCor = { chave: string; nome: string; corId: string | null; tabela: number | null; valor: number | null; ajustado: boolean; por?: string | null; kg: number; custo: number; sobraKg: number; barras: number }
const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const ler = (v: string) => Number(v.trim().replace(/\./g, v.includes(',') ? '' : '.').replace(',', '.')) || 0

export default function QuiloPorCor({ linhas, podeTabela, ocupado, onSalvar, onVoltar }: { linhas: LinhaCor[]; podeTabela: boolean; ocupado: boolean; onSalvar: (l: LinhaCor, valor: number, sempre: boolean) => Promise<boolean>; onVoltar: (l: LinhaCor) => void }) {
  const [aberta, setAberta] = useState(''), [valor, setValor] = useState(''), [sempre, setSempre] = useState(false)
  return <ul className="mt-2 divide-y">{linhas.map(l => <li key={l.chave} className="py-3 text-sm">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-52"><p className="break-words font-bold text-slate-900">{l.nome}</p>
        {l.valor === null ? <p className="text-amber-800">Cor fora do cadastro. Escolha a cor certa na esquadria ou informe o quilo aqui.</p> : <p className="text-slate-700"><b>{money(l.valor)}</b> por quilo{l.kg > 0 ? ` · ${l.kg.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg · ${money(l.custo)}` : ''}</p>}
        {l.barras > 0 && <p className="text-slate-700">{l.barras} {l.barras === 1 ? 'barra' : 'barras'} · sobra de {l.sobraKg.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg{l.valor ? ` · ${money(l.sobraKg * l.valor)}` : ''}</p>}
        {l.ajustado && <p className="text-slate-600">Ajustado só neste orçamento{l.por ? ` por ${l.por}` : ''}.{l.tabela !== null ? ` Na tabela: ${money(l.tabela)}.` : ''}</p>}</div>
      {aberta !== l.chave && <div className="flex flex-wrap gap-2">{l.ajustado && <button type="button" disabled={ocupado} onClick={() => onVoltar(l)} className="min-h-11 rounded-xl border px-3 font-semibold disabled:opacity-50">Voltar ao da tabela</button>}<button type="button" disabled={ocupado} aria-label={`Ajustar o quilo de ${l.nome}`} onClick={() => { setAberta(l.chave); setValor(l.valor === null ? '' : l.valor.toFixed(2).replace('.', ',')); setSempre(false) }} className="min-h-11 rounded-xl border px-4 font-semibold disabled:opacity-50">Ajustar</button></div>}
    </div>
    {aberta === l.chave && <form onSubmit={async e => { e.preventDefault(); if (ler(valor) > 0 && await onSalvar(l, ler(valor), sempre)) setAberta('') }} className="mt-3 space-y-3 rounded-xl border p-3">
      <label className="block font-semibold">Valor do quilo<input autoFocus inputMode="decimal" value={valor} onChange={e => setValor(e.target.value)} className="mt-1 block min-h-11 w-full max-w-[12rem] rounded-lg border border-slate-300 px-3 text-base" /></label>
      {podeTabela && l.corId && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={sempre} onChange={e => setSempre(e.target.checked)} className="h-5 w-5" /><span>Usar também nos próximos orçamentos</span></label>}
      <div className="flex gap-2"><button type="button" disabled={ocupado} onClick={() => setAberta('')} className="min-h-11 flex-1 rounded-xl border font-semibold sm:flex-none sm:px-6">Voltar</button><button disabled={ocupado || !(ler(valor) > 0)} className="min-h-11 flex-1 rounded-xl bg-blue-900 font-bold text-white disabled:opacity-50 sm:flex-none sm:px-6">{ocupado ? 'Calculando…' : 'Salvar'}</button></div>
    </form>}
  </li>)}</ul>
}
