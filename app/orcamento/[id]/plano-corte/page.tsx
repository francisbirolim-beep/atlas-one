'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { ArrowLeft, Loader2, Printer } from 'lucide-react'
import SoDocumentoNaImpressao from '@/components/orcamento/SoDocumentoNaImpressao'
import DesenhoPerfil from '@/components/DesenhoPerfil'
import { DesenhoBarras, nomeDoPerfil } from '@/components/orcamento/BarrasOrcamento'
import { carregarPrecificacaoOrcamento, type PrecificacaoOrcamento } from '@/lib/orcamentoPrecificacao'
import { nomeDoItem, refDoItem } from '@/lib/orcamentoProposta'
import { agruparBarras } from '@/lib/orcamentoSobra'

const mm = (v: number) => `${Math.round(v).toLocaleString('pt-BR')} mm`

export default function PlanoCorteOrcamentoPage() {
  const id = String(useParams()?.id || ''), sp = useSearchParams(), refs = useMemo(() => new Set((sp?.get('refs') || '').split(',').filter(Boolean)), [sp])
  const [dados, setDados] = useState<PrecificacaoOrcamento | null>(null), [carregando, setCarregando] = useState(true)
  useEffect(() => { if (id) void carregarPrecificacaoOrcamento(id).then(setDados).finally(() => setCarregando(false)) }, [id])
  if (carregando) return <div className="grid min-h-screen place-items-center bg-slate-50"><Loader2 className="animate-spin" /></div>
  if (!dados) return <div className="grid min-h-screen place-items-center bg-slate-50">Orçamento não encontrado.</div>
  // Barra dividida entre esquadrias aparece inteira: cortar só um pedaço dela mudaria a sobra.
  const usadas = new Set((dados.cortes || []).filter((c: any) => !refs.size || refs.has(String(c.item_ref || ''))).map((c: any) => String(c.barra_id)))
  const grupos = agruparBarras(dados.barras.filter((b: any) => usadas.has(String(b.id))), dados.cortes), itens: any[] = Array.isArray(dados.orcamento.itens) ? dados.orcamento.itens : [], produto = new Map(dados.produtos.map(p => [String(p.id), p]))
  const nomeItem = (ref: string | null) => { const i = itens.findIndex((x, n) => refDoItem(x, n) === ref); return i >= 0 ? `Item ${i + 1}: ${nomeDoItem(itens[i], i)}` : 'Geral' }
  return <main className="min-h-screen bg-slate-50 p-4 md:p-7 print:bg-white print:p-0">
    <SoDocumentoNaImpressao paisagem />
    <div className="documento-impresso mx-auto max-w-7xl space-y-4"><header className="flex flex-wrap items-end justify-between gap-4 border-b pb-3"><div><Link href={`/orcamento/${id}/precificacao?etapa=perfis`} className="nao-imprimir mb-1 inline-flex min-h-11 items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16} /> Voltar aos perfis</Link><h1 className="text-2xl font-bold">Plano de corte · Orçamento {dados.orcamento.numero}</h1><p className="text-sm text-slate-700">{dados.orcamento.cliente_nome} · {refs.size ? `${refs.size} item(ns)` : 'todos os itens'} · {grupos.reduce((s, g) => s + g.barras, 0)} barras novas · verde é sobra, vermelho é sucata, cinza é perda</p></div><button onClick={() => window.print()} className="nao-imprimir inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white"><Printer size={16} /> Imprimir / PDF</button></header>
      {grupos.map(g => { const p = produto.get(g.produtoId); return <section key={g.chave} className="rounded-xl border bg-white p-3"><div className="mb-2 flex items-center gap-3 break-after-avoid"><DesenhoPerfil url={p?.foto_url} nome={nomeDoPerfil(p)} tamanho="h-16 w-16" /><h2 className="font-bold">{nomeDoPerfil(p)} · {g.cor} <span className="font-normal">({g.barras} {g.barras === 1 ? 'barra' : 'barras'}, sobra {mm(g.sobraMm)}, sucata {mm(g.sucataMm)})</span></h2></div><DesenhoBarras grupo={g} nomeItem={nomeItem} /></section> })}</div>
  </main>
}
