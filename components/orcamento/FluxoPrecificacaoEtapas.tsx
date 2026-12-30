'use client'

import Link from 'next/link'
import { Check, LockKeyhole } from 'lucide-react'

type Etapa = 'composicao' | 'custos' | 'final' | 'proposta'

const ETAPAS: Array<{ id: Etapa; label: string }> = [
  { id: 'composicao', label: 'Composição técnica' },
  { id: 'custos', label: 'Conferência de custos' },
  { id: 'final', label: 'Precificação final' },
  { id: 'proposta', label: 'Proposta' },
]

export default function FluxoPrecificacaoEtapas({ orcamentoId, atual, bloqueado, pendencias }: { orcamentoId: string; atual: Etapa; bloqueado?: boolean; pendencias?: string[] }) {
  const atualIndex = ETAPAS.findIndex(etapa => etapa.id === atual), trancado = bloqueado ?? Boolean(pendencias?.length)
  const custos = `/orcamento/${orcamentoId}/precificacao?etapa=perfis`
  const href = { composicao: `/orcamento/${orcamentoId}/composicao`, custos, final: `/orcamento/${orcamentoId}/precificacao-final`, proposta: `/orcamento/${orcamentoId}/imprimir` }

  return <section className="rounded-2xl border bg-white p-4">
    <div className="mb-3"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Fluxo do orçamento sob medida</p><h2 className="font-bold text-slate-900">1. Dados, medidas e tipologias <span className="text-emerald-700">concluído</span></h2></div>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{ETAPAS.map((etapa, index) => {
      const ativa = etapa.id === atual, concluida = index < atualIndex, travada = trancado && ['final', 'proposta'].includes(etapa.id)
      // Etapa travada leva direto ao que falta resolver.
      return <Link key={etapa.id} href={travada ? custos : href[etapa.id]} aria-current={ativa ? 'step' : undefined} className={`rounded-xl border px-3 py-2 text-left text-xs ${ativa ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : travada ? 'bg-slate-50 text-slate-600 hover:bg-amber-50' : 'bg-white text-slate-700 hover:bg-slate-50'}`}><span className="flex items-center gap-1 font-bold">{travada ? <LockKeyhole size={13} /> : concluida ? <Check size={13} /> : null}{index + 2}. {etapa.label}</span><span className="mt-1 block">{travada ? 'Falta conferir custos. Toque para resolver' : ativa ? 'Tela atual' : concluida ? 'Concluída' : 'Próxima etapa'}</span></Link>
    })}</div>
    {!!pendencias?.length && <details className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950"><summary className="cursor-pointer font-bold">O que está travando: {pendencias.length} {pendencias.length === 1 ? 'material' : 'materiais'}</summary><ul className="mt-2 list-disc space-y-1 pl-5 text-xs">{pendencias.map((p, i) => <li key={i}>{p}</li>)}</ul></details>}
  </section>
}
