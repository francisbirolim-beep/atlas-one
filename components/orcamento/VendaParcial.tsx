'use client'
// Vendeu tudo ou só uma parte? A parte vendida vira uma versão nova, pelos preços da proposta.
import { useEffect, useMemo, useState } from 'react'
import { carregarPrecificacaoOrcamento, type PrecificacaoOrcamento } from '@/lib/orcamentoPrecificacao'
import { calcularDesconto, dadosDoItem, servicosDaProposta, vendidoOuConvertido } from '@/lib/orcamentoProposta'
import { versaoDaVendaParcial } from '@/lib/orcamentoPropostaDados'

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const ler = (v: string) => Number(v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v) || 0

export default function VendaParcial({ orcamentoId, aoCriar }: { orcamentoId: string; aoCriar: (id: string) => void }) {
  const [parcial, setParcial] = useState(false), [dados, setDados] = useState<PrecificacaoOrcamento | null>(null), [q, setQ] = useState<Record<string, number>>({}), [fora, setFora] = useState<string[]>([]), [desc, setDesc] = useState<string | null>(null), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  useEffect(() => { if (!parcial || dados?.orcamento?.id === orcamentoId) return; let vivo = true; void carregarPrecificacaoOrcamento(orcamentoId).then(d => { if (vivo) { setDados(d); setQ({}); setFora([]) } }); return () => { vivo = false } }, [parcial, orcamentoId, dados?.orcamento?.id])
  const o = dados?.orcamento, itens = useMemo(() => (Array.isArray(o?.itens) ? o.itens : []).map((x: any, i: number) => dadosDoItem(x, i, o)), [o])
  const venda = new Map<string, number>((dados?.politicas || []).map(p => [p.item_ref, Number(p.preco_venda || 0)])), gerais = (dados?.componentes || []).filter(c => !c.item_ref && servicosDaProposta([c], null).length)
  const escolhidos = itens.filter((i: any) => q[i.ref] > 0), bruto = escolhidos.reduce((s: number, i: any) => s + (venda.get(i.ref) || 0) * q[i.ref] / i.quantidade, 0) + gerais.filter(c => !fora.includes(c.id)).reduce((s, c) => s + Number(c.preco_venda || 0), 0)
  // Em porcentagem o desconto continua igual; em reais, entra a parte proporcional e dá para corrigir.
  const total = Number(o?.valor_estimado || 0) + Number(o?.proposta?.desconto_aplicado || 0), original = calcularDesconto(o?.proposta, total, venda), sugerido = total > 0 ? Math.round(original.total * bruto / total * 100) / 100 : 0, desconto = Math.min(bruto, desc === null ? sugerido : ler(desc))
  const inteiro = itens.length > 0 && itens.every((i: any) => q[i.ref] === i.quantidade) && !fora.length
  if (o && vendidoOuConvertido(o)) return null
  async function criar() {
    if (!o || !escolhidos.length) { setErro('Marque o que foi vendido.'); return }
    if (inteiro) { setParcial(false); return }
    setOcupado(true); setErro('')
    const r = await versaoDaVendaParcial(o, escolhidos.map((i: any) => ({ ref: i.ref, quantidade: q[i.ref] })), fora, desconto).catch(() => ({ ok: false as const, error: 'Não foi possível separar os itens vendidos.' }))
    setOcupado(false); if (!r.ok) setErro(r.error); else aoCriar(r.id)
  }
  return <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">O que foi vendido?</h2><div className="mt-2 grid gap-2 sm:grid-cols-2">{([[false, 'Tudo', 'O orçamento inteiro segue para a venda.'], [true, 'Só uma parte', 'Você marca os itens e o resto fica guardado no original, com lembrete para o vendedor em 7 dias.']] as const).map(([v, t, d]) => <label key={t} className={`flex min-h-11 items-start gap-3 rounded-xl border p-3 text-sm ${parcial === v ? 'border-emerald-700 ring-1 ring-emerald-700' : ''}`}><input type="radio" name="venda" className="mt-0.5 h-5 w-5" checked={parcial === v} onChange={() => setParcial(v)} /><span><b>{t}</b><span className="block text-slate-700">{d}</span></span></label>)}</div>
    {parcial && !dados && <p className="mt-3 text-sm">Carregando os itens…</p>}
    {parcial && dados && <div className="mt-3 text-sm"><label className="flex min-h-11 items-center gap-2 font-semibold"><input type="checkbox" className="h-5 w-5" checked={inteiro} onChange={e => { setQ(e.target.checked ? Object.fromEntries(itens.map((i: any) => [i.ref, i.quantidade])) : {}); if (e.target.checked) setFora([]) }} /> Selecionar tudo</label>
      <ul className="divide-y border-y">{itens.map((i: any, x: number) => <li key={i.ref} className="flex flex-wrap items-center gap-3 py-2"><label className="flex min-h-11 min-w-0 flex-1 items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={q[i.ref] > 0} onChange={e => setQ({ ...q, [i.ref]: e.target.checked ? i.quantidade : 0 })} /><span><b>Item {x + 1}: {i.nome}</b><span className="block text-slate-700">{i.campos.filter((c: string[]) => c[0] === 'Ambiente' || c[0] === 'Medida').map((c: string[]) => c[1]).join(' · ')}</span></span></label>{i.quantidade > 1 && q[i.ref] > 0 && <label className="text-xs">Quantas de {i.quantidade}<select className="ml-2 min-h-11 rounded-lg border px-2 text-base" value={q[i.ref]} onChange={e => setQ({ ...q, [i.ref]: Number(e.target.value) })}>{Array.from({ length: i.quantidade }, (_, k) => <option key={k} value={k + 1}>{k + 1}</option>)}</select></label>}<b>{money((venda.get(i.ref) || 0) * (q[i.ref] || i.quantidade) / i.quantidade)}</b></li>)}
        {gerais.map(c => <li key={c.id} className="flex items-center gap-3 py-2"><label className="flex min-h-11 flex-1 items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={!fora.includes(c.id)} onChange={e => setFora(e.target.checked ? fora.filter(f => f !== c.id) : [...fora, c.id])} />{c.descricao}</label><b>{money(Number(c.preco_venda || 0))}</b></li>)}</ul>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3"><label className="font-semibold">Desconto (R$)<input inputMode="decimal" value={desc ?? sugerido.toFixed(2).replace('.', ',')} onChange={e => setDesc(e.target.value)} className="mt-1 block min-h-11 w-36 rounded-lg border border-slate-300 px-3 text-base" /></label><p className="text-lg font-bold text-emerald-800">Total vendido: {money(Math.max(0, bruto - desconto))}</p></div>
      {erro && <p role="alert" className="mt-2 rounded-xl bg-red-50 p-3 text-red-800">{erro}</p>}<button type="button" disabled={ocupado || !escolhidos.length} onClick={() => void criar()} className="mt-3 min-h-11 rounded-xl bg-emerald-700 px-5 font-bold text-white disabled:opacity-50">{ocupado ? 'Separando…' : inteiro ? 'Vendeu tudo: seguir' : 'Separar e seguir com a venda'}</button></div>}
  </section>
}
