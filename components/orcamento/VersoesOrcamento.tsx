'use client'
// Em que versão estamos, o que mudou desde a anterior e o botão para abrir a próxima.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { listarRevisoesOrcamento, type RevisaoOrcamentoResumo } from '@/lib/orcamentoRevisoes'
import { diferencas, motivoDaTrava, numeroDaVersao, orcamentoTravado } from '@/lib/orcamentoProposta'
import { novaVersao } from '@/lib/orcamentoPropostaDados'

const money = (v: unknown) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const quando = (v?: string | null) => v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''
const comps = async (id: string) => (await supabase.from('orcamento_precificacao_componentes').select('categoria,codigo,descricao,custo_unitario,referencia_custo_dados').eq('orcamento_id', id).eq('excluido', false)).data || []

export default function VersoesOrcamento({ orcamento, verCusto }: { orcamento: any; verCusto: boolean }) {
  const router = useRouter(), [versoes, setVersoes] = useState<RevisaoOrcamentoResumo[]>([]), [mudou, setMudou] = useState<string[] | null>(null)
  const [abrindo, setAbrindo] = useState(false), [motivo, setMotivo] = useState(''), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  const travado = orcamentoTravado(orcamento), atual = orcamento.revisao_atual !== false, origem = orcamento.revisao_origem_id, parcial = orcamento.proposta?.venda_parcial
  useEffect(() => { let vivo = true; void listarRevisoesOrcamento(orcamento.id).then(v => { if (vivo) setVersoes(v) }); return () => { vivo = false } }, [orcamento.id])
  useEffect(() => {
    if (!origem) { setMudou(null); return }
    let vivo = true
    void (async () => {
      const { data: antes } = await supabase.from('orcamentos').select('*').eq('id', origem).maybeSingle(); if (!antes) return
      const [a, b] = await Promise.all([comps(origem), comps(orcamento.id)]); if (vivo) setMudou(diferencas({ orcamento: antes, componentes: a }, { orcamento, componentes: b }, verCusto))
    })().catch(() => {})
    return () => { vivo = false }
  }, [origem, orcamento, verCusto])
  if (!travado && versoes.length < 2 && atual) return null
  async function criar() {
    setOcupado(true); setErro('')
    const r = await novaVersao(orcamento.id, motivo).catch(() => ({ ok: false as const, error: 'Não foi possível criar a nova versão.' }))
    setOcupado(false); if (!r.ok) { setErro(r.error); return }
    router.push(`/orcamento/${r.id}/precificacao-final`)
  }
  return <section className="rounded-2xl border bg-white p-4 text-sm"><div className="flex flex-wrap items-center justify-between gap-3"><p><b>Versão {numeroDaVersao(orcamento)}</b>{travado ? ` · ${motivoDaTrava(orcamento)}` : ''}{!atual ? ' · Existe uma versão mais nova.' : ''}</p>
      {travado && atual && !abrindo && <button type="button" onClick={() => setAbrindo(true)} className="min-h-11 rounded-xl bg-blue-900 px-4 font-bold text-white">Criar nova versão para mudar</button>}</div>
    {abrindo && <form onSubmit={e => { e.preventDefault(); void criar() }} className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3"><label className="block font-semibold">O que o cliente pediu para mudar<input data-preserve-case="true" autoFocus value={motivo} maxLength={300} onChange={e => setMotivo(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base" /></label><p className="text-xs text-slate-700">Tudo é copiado: medidas, textos, observações, margens e valores na mão. Os preços da tabela entram atualizados e a tela mostra o que mudou.</p><div className="flex gap-2"><button type="button" disabled={ocupado} onClick={() => setAbrindo(false)} className="min-h-11 rounded-xl border bg-white px-4 font-semibold">Voltar</button><button disabled={ocupado} className="min-h-11 rounded-xl bg-blue-900 px-5 font-bold text-white disabled:opacity-50">{ocupado ? 'Criando…' : 'Criar'}</button></div></form>}
    {erro && <p role="alert" className="mt-2 rounded-xl bg-red-50 p-3 text-red-800">{erro}</p>}
    {parcial && <p className="mt-2 rounded-xl bg-amber-50 p-3 text-amber-950">Parte deste orçamento foi vendida. O que não foi continua guardado aqui, com os mesmos preços. <Link className="font-bold underline" href={`/orcamento/${parcial.versao_id}/precificacao-final`}>Ver o que foi vendido</Link></p>}
    {mudou && <details className="mt-2" open><summary className="min-h-9 cursor-pointer py-1 font-bold">O que mudou da versão anterior ({mudou.length})</summary>{mudou.length ? <ul className="list-disc space-y-1 pl-5 text-slate-800">{mudou.map((m, i) => <li key={i}>{m}</li>)}</ul> : <p className="text-slate-700">Nada mudou por enquanto.</p>}</details>}
    {versoes.length > 1 && <details className="mt-1"><summary className="min-h-9 cursor-pointer py-1 font-bold">Todas as versões ({versoes.length})</summary><ul className="divide-y">{versoes.map(v => <li key={v.id} className="flex flex-wrap justify-between gap-2 py-2"><span><Link className="font-bold underline" href={`/orcamento/${v.id}/precificacao-final`}>{numeroDaVersao(v)}</Link>{v.id === orcamento.id ? ' (aberta)' : ''}{v.revisao_motivo ? ` · ${v.revisao_motivo}` : ''}<span className="block text-xs text-slate-600">{quando(v.revisao_criada_em || v.created_at)}{v.revisao_criada_por_nome ? ` · ${v.revisao_criada_por_nome}` : ''}</span></span><b>{money(v.valor_estimado)}</b></li>)}</ul></details>}
  </section>
}
