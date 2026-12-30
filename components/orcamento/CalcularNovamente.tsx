'use client'
// Tarja vermelha: algo mudou depois do último cálculo. Um toque refaz o orçamento inteiro.
import { useEffect, useState } from 'react'
import { Loader2, RefreshCw, TriangleAlert } from 'lucide-react'
import { gerarBasePrecificacao, motivosParaRecalcular, type PrecificacaoOrcamento } from '@/lib/orcamentoPrecificacao'
import { orcamentoTravado } from '@/lib/orcamentoProposta'

const money = (v: unknown) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export default function CalcularNovamente({ dados, aoCalcular, aoConferir }: { dados: PrecificacaoOrcamento; aoCalcular: () => Promise<PrecificacaoOrcamento | null | void>; aoConferir?: (motivos: string[]) => void }) {
  const [motivos, setMotivos] = useState<string[] | null>(null), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState(''), [pronto, setPronto] = useState('')
  const o = dados.orcamento
  useEffect(() => { let vivo = true; void motivosParaRecalcular(dados).catch(() => []).then(m => { if (vivo) { setMotivos(m); aoConferir?.(m) } }); return () => { vivo = false } }, [dados]) // eslint-disable-line react-hooks/exhaustive-deps
  if (orcamentoTravado(o)) return null
  async function calcular() {
    setOcupado(true); setErro(''); setPronto(''); const antes = Number(o.valor_estimado || 0)
    try {
      const r = await gerarBasePrecificacao(o.id, { perdaCorteMm: 0, minimoSobraReaproveitavelMm: 300 }); if (!r.ok) { setErro(r.error); return }
      const d = await aoCalcular(), agora = Number((d || undefined)?.orcamento?.valor_estimado ?? antes)
      setPronto(!d ? 'Orçamento calculado de novo.' : Math.abs(agora - antes) < 0.01 ? `Calculado de novo. O total continua ${money(agora)}.` : `Calculado de novo. O total foi de ${money(antes)} para ${money(agora)}.`)
    } catch { setErro('Não foi possível calcular. Tente de novo.') } finally { setOcupado(false) }
  }
  const mudou = !!motivos?.length, icone = ocupado ? <Loader2 size={18} className="animate-spin" /> : <RefreshCw size={18} />
  return <div className="nao-imprimir space-y-2">
    {mudou ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-red-700 bg-red-700 p-4 text-white"><div className="flex min-w-0 flex-1 basis-60 items-start gap-3"><TriangleAlert className="mt-0.5 shrink-0" /><div><p className="text-lg font-bold">Calcular novamente</p><p className="text-sm">Mudou depois do último cálculo: {motivos!.join('; ').replace(/; ([^;]*)$/, ' e $1').toLowerCase()}. O preço abaixo ainda é o antigo.</p></div></div><button type="button" disabled={ocupado} onClick={() => void calcular()} className="inline-flex min-h-12 items-center gap-2 rounded-xl !bg-white px-6 text-base font-bold !text-red-800 disabled:opacity-70">{icone}{ocupado ? 'Calculando…' : 'Calcular'}</button></div>
      : <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white px-4 py-2 text-sm"><span className="text-slate-700">{motivos ? 'Orçamento calculado, nada mudou depois.' : 'Conferindo se algo mudou…'}</span><button type="button" disabled={ocupado} onClick={() => void calcular()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 font-semibold disabled:opacity-60">{icone}{ocupado ? 'Calculando…' : 'Recalcular tudo'}</button></div>}
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}{pronto && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{pronto}</p>}
  </div>
}
