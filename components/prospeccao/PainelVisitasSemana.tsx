'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { consolidarMetas, periodoMeta } from '@/lib/metasComerciais'
import { consultarDadosMetas, repositorioMetasSupabase } from '@/lib/metasSupabase'

const META_SEMANAL_PADRAO = 20

// Painel individual: visitas válidas da semana (mesma regra do motor de metas: foto + GPS/endereço).
export default function PainelVisitasSemana({ empresaId, usuarioId, agendadas = 0 }: { empresaId?: string; usuarioId: string; agendadas?: number }) {
  const [visitas, setVisitas] = useState<number | null>(null)
  const [meta, setMeta] = useState(META_SEMANAL_PADRAO)
  const [periodo, setPeriodo] = useState<{ inicio: string; fim: string } | null>(null)

  useEffect(() => {
    if (!empresaId) return
    const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
    const p = periodoMeta(hoje, 'semanal')
    setPeriodo(p)
    // Meta configurada em /crm/metas (visitas, semanal); sem configuração usa o padrão inicial.
    repositorioMetasSupabase.listarConfigs(empresaId, usuarioId)
      .then(cs => { const c = cs.find(x => x.frequencia === 'semanal' && x.alvos.visitas); if (c?.alvos.visitas) setMeta(c.alvos.visitas) })
      .catch(() => undefined)
    consultarDadosMetas(empresaId, usuarioId, p)
      .then(d => setVisitas(consolidarMetas(p, d.visitas, [], [], usuarioId).visitas))
      .catch(() => setVisitas(null))
  }, [empresaId, usuarioId])

  if (visitas === null || !periodo) return null
  const pct = Math.min(100, Math.round((visitas / meta) * 100))
  return (
    <section className="rounded-2xl border bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500">Minhas visitas válidas na semana</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{visitas} <span className="text-sm font-semibold text-slate-400">/ {meta}</span></p>
        </div>
        <Link href="/crm/metas" className="text-xs font-bold text-blue-700">Ver metas</Link>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-emerald-500" style={{ width: pct + '%' }} /></div>
      <p className="mt-1 text-[11px] text-slate-400">Conta prospecção com foto e localização/endereço. Meta semanal: {meta}. Visitas agendadas na semana (ainda não realizadas): {agendadas}.</p>
    </section>
  )
}
