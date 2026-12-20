'use client'

import { useEffect, useState } from 'react'
import { tokenAtual } from '@/lib/auth'
import CampoMoeda from '@/components/CampoMoeda'

type LocalSaldo = { id: string; codigo: string; nome: string; unidadeCodigo: string; unidadeNome: string; quantidade: number; reservado: number; custoMedio: number | null }

const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 })

// Saldo do produto por local e ajuste manual (saldo inicial ou contagem).
// Quem não tem permissão no Estoque vê a mensagem da API e não consegue gravar.
export default function EstoqueProdutoPainel({ produtoId, unidade, onFechar }: { produtoId: string; unidade?: string | null; onFechar: () => void }) {
  const [locais, setLocais] = useState<LocalSaldo[]>([])
  const [carregando, setCarregando] = useState(true)
  const [localId, setLocalId] = useState('')
  const [quantidade, setQuantidade] = useState('')
  const [custo, setCusto] = useState('')
  const [motivo, setMotivo] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')

  async function carregar() {
    setCarregando(true); setErro('')
    try {
      const t = await tokenAtual(); if (!t) throw new Error('Sessão expirada.')
      const r = await fetch(`/api/estoque/ajuste?produtoId=${encodeURIComponent(produtoId)}`, { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' })
      const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Não foi possível carregar o estoque.')
      setLocais(j.locais || []); setLocalId(atual => atual || j.locais?.[0]?.id || '')
    } catch (e: any) { setErro(e?.message || 'Não foi possível carregar o estoque.') }
    setCarregando(false)
  }
  useEffect(() => { carregar() }, [produtoId])

  async function salvar() {
    setErro(''); setOk('')
    const q = Number(quantidade.replace(',', '.'))
    if (!quantidade.trim() || !Number.isFinite(q)) return setErro('Informe a quantidade que existe agora.')
    setSalvando(true)
    try {
      const t = await tokenAtual(); if (!t) throw new Error('Sessão expirada.')
      const r = await fetch('/api/estoque/ajuste', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ produtoId, localId: localId || null, quantidade: q, custoUnitario: custo || null, motivo }) })
      const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Não foi possível ajustar o estoque.')
      setOk(`Estoque ajustado de ${fmt(Number(j.anterior || 0))} para ${fmt(Number(j.atual || 0))}.`)
      setQuantidade(''); setCusto(''); setMotivo('')
      await carregar()
    } catch (e: any) { setErro(e?.message || 'Não foi possível ajustar o estoque.') }
    setSalvando(false)
  }

  const selecionado = locais.find(l => l.id === localId)
  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-800">Estoque deste produto</h3>
        <button type="button" onClick={onFechar} className="text-xs text-slate-500 underline">Fechar</button>
      </div>
      {carregando ? <p className="text-xs text-slate-400">Carregando...</p> : (
        <div className="space-y-1">
          {locais.map(l => (
            <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs">
              <span className="text-slate-600">{l.unidadeNome} • {l.nome}</span>
              <span className={l.quantidade < 0 ? 'font-semibold text-red-600' : 'font-semibold text-slate-800'}>
                {fmt(l.quantidade)} {unidade || ''}{l.reservado > 0 ? ` (reservado ${fmt(l.reservado)})` : ''}{l.quantidade < 0 ? ' — negativo, conferir' : ''}
              </span>
            </div>
          ))}
          {!locais.length && !erro && <p className="text-xs text-slate-400">Nenhum local de estoque cadastrado.</p>}
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs text-slate-500">Local
          <select value={localId} onChange={e => setLocalId(e.target.value)} className="mt-1 w-full border rounded-xl p-2.5 text-sm bg-white">
            {locais.map(l => <option key={l.id} value={l.id}>{l.unidadeNome} • {l.nome}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-500">Quantidade que tem agora
          <input inputMode="decimal" value={quantidade} onChange={e => setQuantidade(e.target.value)} placeholder={selecionado ? fmt(selecionado.quantidade) : '0'} className="mt-1 w-full border rounded-xl p-2.5 text-sm" />
        </label>
        <label className="text-xs text-slate-500">Custo unitário (opcional)
          <CampoMoeda value={custo} onValue={setCusto} className="mt-1 w-full border rounded-xl p-2.5 text-sm" />
        </label>
        <label className="text-xs text-slate-500">Motivo (opcional)
          <input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ex.: saldo inicial, contagem" className="mt-1 w-full border rounded-xl p-2.5 text-sm" />
        </label>
      </div>
      <p className="text-[11px] text-slate-500">Informe quanto existe de verdade agora. O Atlas registra a diferença como ajuste no histórico do estoque.</p>
      {erro && <p className="text-xs text-red-600">{erro}</p>}
      {ok && <p className="text-xs text-emerald-700">{ok}</p>}
      <button type="button" onClick={salvar} disabled={salvando || !locais.length} className="w-full sm:w-auto rounded-xl bg-brand-navy px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{salvando ? 'Salvando...' : 'Salvar estoque'}</button>
    </div>
  )
}
