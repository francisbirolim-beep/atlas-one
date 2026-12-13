'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'

type Linha = { vendedorId: string | null; nome: string; visitas: number; orcamentos: number; valorOrcado: number; vendas: number; valorVendido: number; conversaoFinanceira: number | null; metaMes: { indicador: string; real: number; meta: number | null; percentual: number | null }[] }
type Rel = { periodo: { inicio: string; fim: string }; mes: { inicio: string; fim: string }; total: Linha | null; vendedores: Linha[] }
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pct = (n: number | null) => n === null ? '—' : n.toFixed(1).replace('.', ',') + '%'
const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
const somaDias = (d: string, n: number) => new Date(Date.parse(d) + n * 86400_000).toISOString().slice(0, 10)
const rotMeta: Record<string, string> = { visitas: 'Visitas', orcamentos: 'Orçamentos', vendas: 'Vendas', valorOrcado: 'Valor orçado', valorVendido: 'Valor vendido' }
const dinheiro = (k: string) => k === 'valorOrcado' || k === 'valorVendido'

export default function RelatoriosComercial() {
  const [fim, setFim] = useState(hoje)
  const [inicio, setInicio] = useState(() => somaDias(hoje(), -6))
  const [rel, setRel] = useState<Rel | null>(null)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true); setErro('')
    try {
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (!token) throw Error('Sessão expirada')
      const res = await fetch(`/api/comercial/metas/relatorio?inicio=${inicio}&fim=${fim}`, { headers: { Authorization: 'Bearer ' + token } })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw Error(j.erro || 'Não foi possível gerar')
      setRel(j)
    } catch (e) { setRel(null); setErro(e instanceof Error ? e.message : 'Falha') } finally { setCarregando(false) }
  }, [inicio, fim])
  useEffect(() => { carregar() }, [carregar])

  function atalho(tipo: 'semana' | 'mes' | 'mesAnterior' | '30') {
    const h = hoje()
    if (tipo === 'semana') { setInicio(somaDias(h, -6)); setFim(h) }
    if (tipo === '30') { setInicio(somaDias(h, -29)); setFim(h) }
    if (tipo === 'mes') { setInicio(h.slice(0, 8) + '01'); setFim(h) }
    if (tipo === 'mesAnterior') { const p = new Date(Date.parse(h.slice(0, 8) + '01') - 86400_000).toISOString().slice(0, 10); setInicio(p.slice(0, 8) + '01'); setFim(p) }
  }
  function csv() {
    if (!rel) return
    const linhas = [...(rel.total ? [rel.total] : []), ...rel.vendedores]
    const cab = ['Vendedor', 'Visitas', 'Orçamentos', 'Valor orçado (R$)', 'Vendas', 'Valor vendido (R$)', 'Conversão financeira (%)']
    const corpo = linhas.map(l => [l.nome, l.visitas, l.orcamentos, (l.valorOrcado / 100).toFixed(2), l.vendas, (l.valorVendido / 100).toFixed(2), l.conversaoFinanceira === null ? '' : l.conversaoFinanceira.toFixed(1)])
    const texto = [cab, ...corpo].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + texto], { type: 'text/csv;charset=utf-8' })); a.download = `relatorio-comercial-${inicio}-a-${fim}.csv`; a.click()
  }
  const f = (d: string) => d.split('-').reverse().join('/')
  const bloco = (l: Linha) => <section key={l.vendedorId ?? 'total'} className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
    <h2 className="mb-3 text-lg font-bold">{l.nome}</h2>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {([['Visitas (prospecção)', String(l.visitas)], ['Orçamentos', String(l.orcamentos)], ['Valor orçado', brl(l.valorOrcado)], ['Vendas', String(l.vendas)], ['Valor vendido', brl(l.valorVendido)], ['Conversão financeira', pct(l.conversaoFinanceira)]] as const).map(([t, v]) => <article key={t} className="rounded-xl border p-3"><p className="text-xs text-slate-600">{t}</p><p className="text-lg font-bold">{v}</p></article>)}
    </div>
    {l.metaMes.length > 0 && <div className="mt-3"><h3 className="text-sm font-semibold">Meta do mês ({f(rel!.mes.inicio)} a {f(rel!.mes.fim)})</h3>
      <div className="mt-1 grid gap-1 text-sm">{l.metaMes.map(m => <p key={m.indicador}>{rotMeta[m.indicador]}: {dinheiro(m.indicador) ? brl(m.real) : m.real}{m.meta === null ? ' (sem meta)' : ` de ${dinheiro(m.indicador) ? brl(m.meta) : m.meta} · ${pct(m.percentual)}`}</p>)}</div></div>}
  </section>

  return <main className="min-h-screen bg-slate-50 p-3 text-slate-900 sm:p-6">
    <header className="mb-4 rounded-2xl bg-slate-900 p-5 text-white print:hidden">
      <Link href="/crm/comercial" className="text-xs text-teal-300">← Central Comercial</Link>
      <h1 className="mt-1 text-2xl font-bold">Relatórios comerciais</h1>
      <p className="mt-1 text-sm text-slate-300">Prospecção, orçamentos, vendas e metas por vendedor, com dados reais do Atlas. Você vê {rel?.total ? 'toda a equipe' : 'somente os seus números'}.</p>
    </header>
    <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl bg-white p-3 shadow-sm print:hidden">
      <label className="grid gap-1 text-sm">De<input type="date" className="min-h-11 rounded border p-2" value={inicio} max={fim} onChange={e => e.target.value && setInicio(e.target.value)} /></label>
      <label className="grid gap-1 text-sm">Até<input type="date" className="min-h-11 rounded border p-2" value={fim} min={inicio} onChange={e => e.target.value && setFim(e.target.value)} /></label>
      <div className="flex flex-wrap gap-2">{([['semana', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['mes', 'Este mês'], ['mesAnterior', 'Mês anterior']] as const).map(([k, t]) => <button key={k} type="button" onClick={() => atalho(k)} className="min-h-11 rounded-lg border px-3 text-sm font-semibold">{t}</button>)}</div>
      <button type="button" onClick={csv} disabled={!rel} className="min-h-11 rounded-lg bg-teal-700 px-4 font-semibold text-white disabled:opacity-50">Baixar planilha (CSV)</button>
      <button type="button" onClick={() => window.print()} disabled={!rel} className="min-h-11 rounded-lg border px-4 font-semibold disabled:opacity-50">Imprimir / PDF</button>
    </div>
    {erro && <p role="alert" className="mb-3 rounded bg-red-50 p-3 text-red-700">{erro}</p>}
    {carregando && <p>Carregando…</p>}
    {rel && <><p className="mb-3 text-sm text-slate-600">Período: {f(rel.periodo.inicio)} a {f(rel.periodo.fim)}. Visitas contam prospecções com foto e localização/endereço. Orçamentos contam status enviado/vendido com valor. Conversão = valor vendido dos orçamentos do período ÷ valor orçado. O total da empresa inclui itens ainda sem vendedor definido.</p>
      {rel.total && bloco(rel.total)}{rel.vendedores.map(bloco)}
      {rel.vendedores.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-slate-600">Nenhum vendedor com meta cadastrado. O Master adiciona em Metas › Meta individual.</p>}</>}
  </main>
}
