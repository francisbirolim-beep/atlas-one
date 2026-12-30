'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { ArrowLeft, Loader2, Printer, TriangleAlert } from 'lucide-react'
import FluxoPrecificacaoEtapas from '@/components/orcamento/FluxoPrecificacaoEtapas'
import SoDocumentoNaImpressao from '@/components/orcamento/SoDocumentoNaImpressao'
import CalcularNovamente from '@/components/orcamento/CalcularNovamente'
import PropostaFolha from '@/components/orcamento/PropostaFolha'
import { carregarPrecificacaoOrcamento, type PrecificacaoOrcamento } from '@/lib/orcamentoPrecificacao'
import { calcularDesconto, descontoPrecisaLiberar, numeroDaVersao, orcamentoTravado } from '@/lib/orcamentoProposta'
import { carregarContextoProposta, travarProposta, type ContextoProposta } from '@/lib/orcamentoPropostaDados'

export default function ImprimirOrcamentoPage() {
  const orcamentoId = String(useParams()?.id || ''), pedidos = useSearchParams()?.get('itens') || ''
  const [dados, setDados] = useState<PrecificacaoOrcamento | null>(null), [contexto, setContexto] = useState<ContextoProposta | null>(null), [carregando, setCarregando] = useState(true), [imprimindo, setImprimindo] = useState(false), [velho, setVelho] = useState<string[]>([])

  useEffect(() => {
    if (!orcamentoId) return
    let vivo = true
    void (async () => {
      const d = await carregarPrecificacaoOrcamento(orcamentoId), c = d ? await carregarContextoProposta(d.orcamento) : null
      if (vivo) { setDados(d); setContexto(c); setCarregando(false) }
    })().catch(() => { if (vivo) setCarregando(false) })
    return () => { vivo = false }
  }, [orcamentoId])

  if (carregando) return <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-500"><Loader2 className="animate-spin" /></div>
  if (!dados || !contexto) return <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-500">Orçamento não encontrado.</div>

  const o = dados.orcamento, bruto = Number(o.valor_estimado || 0) + Number(o.proposta?.desconto_aplicado || 0)
  const pct = calcularDesconto(o.proposta, bruto, new Map(dados.politicas.map(p => [p.item_ref, Number(p.preco_venda || 0)]))).pct
  const semLiberar = descontoPrecisaLiberar(pct, o.proposta, contexto.padrao), final = `/orcamento/${orcamentoId}/precificacao-final`
  const trava = dados.pendencias.length ? { texto: `${dados.pendencias.length} material(is) sem preço conferido. Termine a conferência de custos para liberar a proposta.`, href: `/orcamento/${orcamentoId}/precificacao?etapa=perfis`, botao: 'Resolver custos' }
    : semLiberar ? { texto: `O desconto de ${pct.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% passa do limite de ${contexto.padrao.limite_desconto_pct.toLocaleString('pt-BR')}%. A proposta sai depois que o responsável liberar.`, href: final, botao: 'Ver desconto' } : null

  if (trava) return <main className="min-h-screen bg-slate-50 p-4 md:p-7"><div className="mx-auto max-w-6xl space-y-5">
    <FluxoPrecificacaoEtapas orcamentoId={orcamentoId} atual="proposta" pendencias={dados.pendencias} />
    <section className="rounded-2xl border border-amber-300 bg-amber-50 p-6"><div className="flex items-start gap-3"><TriangleAlert className="mt-0.5 shrink-0 text-amber-700" /><div><h1 className="text-lg font-bold text-amber-900">Proposta esperando liberação</h1><p className="mt-1 text-sm text-amber-900">{trava.texto}</p></div></div><Link href={trava.href} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-4 text-sm font-bold text-white">{trava.botao}</Link></section>
  </div></main>

  async function imprimir() {
    setImprimindo(true)
    const ok = await travarProposta(orcamentoId)
    if (ok) setDados(await carregarPrecificacaoOrcamento(orcamentoId))
    setImprimindo(false)
    if (!ok) { window.alert('Não foi possível fechar esta versão. Tente de novo.'); return }
    window.setTimeout(() => window.print(), 100)
  }
  const refs = pedidos ? new Set(pedidos.split(',')) : null
  return <main className="min-h-screen bg-slate-100 p-3 sm:p-6 print:bg-white print:p-0">
    <SoDocumentoNaImpressao />
    <div className="nao-imprimir mx-auto mb-4 max-w-5xl"><FluxoPrecificacaoEtapas orcamentoId={orcamentoId} atual="proposta" pendencias={[]} /></div>
    <div className="nao-imprimir mx-auto mb-4 max-w-5xl"><CalcularNovamente dados={dados} aoConferir={setVelho} aoCalcular={async () => { const d = await carregarPrecificacaoOrcamento(orcamentoId); setDados(d); return d }} /></div>
    <div className="nao-imprimir mx-auto mb-4 flex max-w-5xl flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-3 shadow-sm">
      <Link href={final} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-700"><ArrowLeft size={16} /> Mudar condições, desconto e textos</Link>
      <button disabled={imprimindo || velho.length > 0} title={velho.length ? 'Calcule novamente antes de fechar' : undefined} onClick={() => void imprimir()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-40"><Printer size={16} /> {orcamentoTravado(o) ? 'Imprimir / Salvar PDF' : 'Fechar versão e gerar PDF'}</button>
    </div>
    {!orcamentoTravado(o) && <p className="nao-imprimir mx-auto mb-4 max-w-5xl rounded-xl bg-blue-50 p-3 text-sm text-blue-900">Esta é uma prévia. Ao gerar o PDF, a versão {numeroDaVersao(o)} fica guardada do jeito que o cliente recebeu. Mudança depois disso vira uma nova versão.</p>}
    {contexto.vendedor.semNumero && <p className="nao-imprimir mx-auto mb-4 max-w-5xl rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{contexto.vendedor.nome || 'O vendedor'} não tem WhatsApp no cadastro. Está saindo o número da empresa.</p>}
    {refs && <p className="nao-imprimir mx-auto mb-4 max-w-5xl rounded-xl bg-blue-50 p-3 text-sm text-blue-900">Proposta só com os itens marcados. <Link href={`/orcamento/${orcamentoId}/imprimir`} className="font-bold underline">Ver com todos</Link></p>}
    <PropostaFolha orcamento={o} politicas={dados.politicas} componentes={dados.componentes} contexto={contexto} refs={refs} />
  </main>
}
