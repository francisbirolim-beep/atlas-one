'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'

/** Obra salva só com rua e GPS: avisa que falta o número e deixa completar ali mesmo. */
export default function NumeroDaObra({ obraId, clienteId, aoSalvar }: { obraId: string; clienteId: string; aoSalvar: (numero: string) => void }) {
  const [numero, setNumero] = useState(''), [salvando, setSalvando] = useState(false), [erro, setErro] = useState('')
  async function salvar() {
    const n = numero.trim(); if (!n || salvando) return
    setSalvando(true); setErro('')
    try {
      // Só grava se ainda estiver vazio: não troca o número salvo por outra pessoa.
      const { data, error } = await supabase.from('obras').update({ numero_endereco: n }).eq('id', obraId).eq('cliente_id', clienteId).is('numero_endereco', null).select('id').maybeSingle()
      if (error) throw error
      if (!data) { setErro('O número foi alterado em outra sessão. Reabra o orçamento para conferir.'); return }
      aoSalvar(n)
    } catch { setErro('Não foi possível salvar o número. Tente de novo.') } finally { setSalvando(false) }
  }
  return <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900"><p>Número do endereço ainda não informado.</p>
    <div className="mt-1 flex flex-wrap gap-2"><input value={numero} maxLength={20} onChange={e => setNumero(e.target.value)} aria-label="Número do endereço da obra" placeholder="Número ou S/N" className="min-h-11 w-32 rounded-md border border-amber-300 bg-white px-2 text-base" /><button type="button" disabled={!numero.trim() || salvando} onClick={() => void salvar()} className="min-h-11 rounded-md bg-amber-700 px-3 font-semibold text-white disabled:opacity-50">{salvando ? 'Salvando...' : 'Salvar número'}</button></div>
    {erro && <p role="alert" className="mt-1">{erro}</p>}</div>
}
