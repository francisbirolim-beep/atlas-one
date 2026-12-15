'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'

// Painel individual: visitas válidas da semana (mesma regra do motor de metas: foto + GPS/endereço).
export default function PainelVisitasSemana({ empresaId, usuarioId, agendadas = 0 }: { empresaId?: string; usuarioId: string; agendadas?: number }) {
  const [visitas, setVisitas] = useState<number | null>(null)
  const [meta, setMeta] = useState<number | null>(null)
  const [periodo, setPeriodo] = useState<{ inicio: string; fim: string } | null>(null)

  useEffect(() => {
    if (!empresaId) return
    let ativo = true
    const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
    // Dados vêm da API de metas (servidor); o navegador não usa chave administrativa.
    ;(async () => {
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (!token) return
      const r = await fetch(`/api/comercial/metas?modo=painel&frequencia=semanal&referencia=${hoje}`, { headers: { Authorization: 'Bearer ' + token } })
      if (!r.ok) throw Error('x')
      const j = await r.json() as { periodo: { inicio: string; fim: string }; linhas: { vendedorId: string; indicadores: { indicador: string; real: number; meta: number | null }[] }[] }
      const l = j.linhas.find(x => x.vendedorId === usuarioId)
      const v = l?.indicadores.find(i => i.indicador === 'visitas')
      if (!ativo || !l || !v) return
      setPeriodo(j.periodo); setMeta(v.meta && v.meta > 0 ? v.meta : null); setVisitas(v.real)
    })().catch(() => { if (ativo) setVisitas(null) })
    return () => { ativo = false }
  }, [empresaId, usuarioId])

  if (visitas === null || !periodo) return null
  // Sem meta definida pelo Master: não inventa meta padrão.
  const pct = meta ? Math.min(100, Math.round((visitas / meta) * 100)) : 0
  return (
    <section className="rounded-2xl border bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500">Minhas visitas válidas na semana</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{visitas} <span className="text-sm font-semibold text-slate-400">/ {meta ?? 'sem meta'}</span></p>
        </div>
        <Link href="/crm/metas" className="text-xs font-bold text-blue-700">Ver metas</Link>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-emerald-500" style={{ width: pct + '%' }} /></div>
      <p className="mt-1 text-[11px] text-slate-400">Conta prospecção com foto e localização/endereço. Meta semanal: {meta ?? 'não definida pelo Master'}. Visitas agendadas na semana (ainda não realizadas): {agendadas}.</p>
    </section>
  )
}
