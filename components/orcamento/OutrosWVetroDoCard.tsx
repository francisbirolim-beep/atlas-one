'use client'
// Outros orçamentos do W.Vetro guardados neste card, como histórico. Não mudam itens nem valor.
import { useEffect, useState } from 'react'
import { tokenAtual } from '@/lib/auth'
type Outro = { numero: string; valor: number | null; itens: number; data_referencia: string | null; vendedor: string | null; situacao_wvetro: string | null }
export default function OutrosWVetroDoCard({ cardId, principal }: { cardId: string; principal: string }) {
  const [l, setL] = useState<Outro[]>([])
  useEffect(() => {
    let vivo = true
    void (async () => { try { const t = await tokenAtual(); if (!t) return; const r = await fetch(`/api/integracoes/wvetro/fila?card=${encodeURIComponent(cardId)}`, { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' }); const j = await r.json(); if (vivo && r.ok) setL(j.outros || []) } catch { /* sem a lista, o card continua igual */ } })()
    return () => { vivo = false }
  }, [cardId])
  if (!l.length) return null
  return <details className="rounded-xl border border-slate-200 bg-white p-3 text-sm" data-outros-wvetro><summary className="min-h-9 cursor-pointer font-bold text-slate-900">Outros orçamentos do W.Vetro ({l.length})</summary>
    <p className="mt-1 text-xs text-slate-600">O principal deste card é o {principal}.</p>
    <ul className="mt-1 divide-y">{l.map(o => <li key={o.numero} className="flex flex-wrap justify-between gap-x-3 py-2"><span className="font-semibold text-slate-900">W.Vetro {o.numero}</span><span className="text-slate-900">{o.valor ? Number(o.valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'sem valor'}</span><span className="w-full text-xs text-slate-600">{[o.data_referencia?.slice(0, 10).split('-').reverse().join('/'), `${o.itens} ${o.itens === 1 ? 'item' : 'itens'}`, o.vendedor, o.situacao_wvetro].filter(Boolean).join(' · ')}</span></li>)}</ul></details>
}
