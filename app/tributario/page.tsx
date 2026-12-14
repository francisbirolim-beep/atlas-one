'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { tokenAtual, usuarioAtual } from '@/lib/auth'
import { AVISO_ESTIMATIVA, PREMISSAS_PADRAO, compararRegimes, type Dre, type Premissas, type Retorno } from '@/lib/tributario/motor'

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const campo = 'w-full rounded-lg border p-3 text-base'
const mesAtual = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date())
const periodo = (m: string) => { const [a, b] = m.split('-').map(Number); return { inicio: m + '-01', fim: m + '-' + String(new Date(a, b, 0).getDate()).padStart(2, '0') } }
const doze = (m: string) => { const [a, b] = m.split('-').map(Number); const d = new Date(a, b - 12, 1); return { inicio: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01', fim: periodo(m).fim } }
const NUM: [keyof Premissas, string][] = [['folhaMes', 'Salários do mês (R$)'], ['proLaboreMes', 'Pró-labore do mês (R$)'], ['folha12', 'Folha 12 meses (R$, Fator R)'], ['rbt12', 'Receita 12 meses (R$)'],
  ['ratPct', 'RAT × FAP (%)'], ['terceirosPct', 'Terceiros / Sistema S (%)'], ['icmsPct', 'ICMS médio (%)'], ['issPct', 'ISS (%)'], ['creditoComprasPct', 'Compras com crédito (%)'],
  ['presuncaoIrpjPct', 'Presunção IRPJ (%)'], ['presuncaoCsllPct', 'Presunção CSLL (%)'], ['cbsPct', 'CBS (%)'], ['ibsPct', 'IBS (%)']]

export default function Tributario() {
  const [master, setMaster] = useState<boolean | null>(null)
  const [mes, setMes] = useState(mesAtual)
  const [p, setP] = useState<Premissas>(PREMISSAS_PADRAO)
  const [dre, setDre] = useState<Dre>({ receita: 0, cmv: 0, despesasOp: 0, despesasFin: 0, tributosPagos: 0 })
  const [simular, setSimular] = useState('')
  const [rfb, setRfb] = useState<Retorno | undefined>()
  const [msg, setMsg] = useState<string[]>([])
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => { let a = true; void usuarioAtual().then(u => { if (a) setMaster(u?.role === 'master') }).catch(() => { if (a) setMaster(false) }); return () => { a = false } }, [])
  async function api(url: string, init?: RequestInit) {
    const t = await tokenAtual(); if (!t) throw Error('Sessão inválida')
    const r = await fetch(url, { ...init, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, cache: 'no-store' })
    if (!r.ok) throw Error('Falha (' + r.status + ')'); return r.json()
  }
  async function carregar() {
    setOcupado(true); setMsg([]); setRfb(undefined)
    try {
      const [pr, m, a] = await Promise.all([api('/api/tributario/premissas'), api('/api/financeiro/dre?' + new URLSearchParams(periodo(mes))), api('/api/financeiro/dre?' + new URLSearchParams(doze(mes)))])
      const l = m.linhas, rbt = a.linhas.receita_bruta - a.linhas.descontos
      setDre({ receita: l.receita_liquida, cmv: l.cmv, despesasOp: l.despesas_operacionais, despesasFin: l.despesas_financeiras, tributosPagos: l.tributos })
      setP(x => ({ ...pr.premissas, rbt12: pr.premissas.rbt12 || rbt, ano: pr.premissas.ano || x.ano }))
      setMsg([...(m.pendencias.pagar_sem_classificacao > 0 ? ['Há ' + moeda(m.pendencias.pagar_sem_classificacao) + ' em despesas sem classificação, fora do DRE.'] : []), 'Folha e RBT12: informe/confirme em Premissas; o DRE não separa salários.'])
    } catch (e) { setMsg([e instanceof Error ? e.message : 'Falha ao carregar']) } finally { setOcupado(false) }
  }
  useEffect(() => { if (master) void carregar() }, [master, mes]) // eslint-disable-line react-hooks/exhaustive-deps
  const base: Dre = useMemo(() => { const s = Number(simular.replace(',', '.')); return s > 0 ? { ...dre, receita: s, cmv: dre.receita > 0 ? dre.cmv * s / dre.receita : 0, despesasOp: dre.despesasOp } : dre }, [dre, simular])
  const res = useMemo(() => compararRegimes(p, base, rfb), [p, base, rfb])
  const melhor = Math.min(...res.map(r => r.total))
  async function consultarRfb() {
    setOcupado(true)
    try { const j = await api('/api/tributario/rfb', { method: 'POST', body: JSON.stringify({ ano: p.ano, receita: base.receita, compras: base.cmv * p.creditoComprasPct / 100, cbsPct: p.cbsPct, ibsPct: p.ibsPct }) })
      if (j.ok) { setRfb(j.retorno); setMsg(['CBS/IBS calculados pela calculadora oficial da Receita.']) } else { setRfb(undefined); setMsg([j.error]) }
    } catch (e) { setMsg([e instanceof Error ? e.message : 'Falha']) } finally { setOcupado(false) }
  }
  async function salvar() { try { await api('/api/tributario/premissas', { method: 'PUT', body: JSON.stringify(p) }); setMsg(['Premissas salvas.']) } catch (e) { setMsg([e instanceof Error ? e.message : 'Falha ao salvar']) } }
  if (master !== true) return <main className="p-6">{master === null ? 'Verificando acesso…' : 'Acesso reservado ao Master nesta etapa.'}</main>
  const set = (k: keyof Premissas, v: string) => setP(x => ({ ...x, [k]: ['atividade', 'anexo'].includes(k) ? v : Number(v.replace(',', '.')) || 0 }))
  return <main className="mx-auto max-w-6xl space-y-4 p-3 md:p-6 text-slate-900">
    <header className="rounded-xl border bg-white p-4"><h1 className="text-xl font-bold">Tributário · comparativo de regimes</h1><p className="text-sm text-slate-600">{AVISO_ESTIMATIVA}</p>
      <Link href="/contabilidade/simulador" className="text-sm text-blue-700 underline">Simulador manual do contador</Link></header>
    <section className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-sm">Competência<input type="month" className={campo} value={mes} onChange={e => setMes(e.target.value)} /></label>
      <label className="text-sm">Simular faturamento do mês (R$)<input inputMode="decimal" placeholder="vazio = DRE real" className={campo} value={simular} onChange={e => setSimular(e.target.value)} /></label>
      <div className="text-sm"><p>Receita do cenário</p><strong>{moeda(base.receita)}</strong></div>
      <div className="text-sm"><p>Tributos hoje no DRE</p><strong>{moeda(dre.tributosPagos)}</strong></div>
    </section>
    <section className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">{res.map(r => <article key={r.regime} className={'space-y-1 rounded-xl border bg-white p-4 ' + (r.total === melhor ? 'border-emerald-500' : '')}>
      <h2 className="font-bold">{r.regime}</h2><p className="text-2xl font-bold">{moeda(r.total)}</p><p className="text-sm">Carga {r.cargaPct.toFixed(2)}% da receita</p>
      <p className="text-xs">Tributos {moeda(r.tributosReceita)} · IRPJ/CSLL {moeda(r.irpjCsll)} · Folha extra {moeda(r.encargosFolha)}</p>
      <details className="text-xs"><summary>Memória de cálculo</summary><ul className="list-disc pl-4">{Object.entries(r.detalhe).map(([k, v]) => <li key={k}>{k}: {v.toLocaleString('pt-BR')}</li>)}{r.observacoes.map(o => <li key={o}>{o}</li>)}</ul></details></article>)}</section>
    <section className="space-y-3 rounded-xl border bg-white p-4"><h2 className="font-bold">Premissas (editáveis, a confirmar com o contador)</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">Ano<input inputMode="numeric" className={campo} value={p.ano} onChange={e => set('ano', e.target.value)} /></label>
        <label className="text-sm">Atividade<select className={campo} value={p.atividade} onChange={e => set('atividade', e.target.value)}><option value="industria">Indústria</option><option value="comercio">Comércio</option><option value="servico">Serviço</option></select></label>
        <label className="text-sm">Anexo do Simples<select className={campo} value={p.anexo} onChange={e => set('anexo', e.target.value)}>{['I', 'II', 'III', 'IV', 'V'].map(a => <option key={a}>{a}</option>)}</select></label>
        {NUM.map(([k, n]) => <label key={k} className="text-sm">{n}<input inputMode="decimal" className={campo} value={String(p[k])} onChange={e => set(k, e.target.value)} /></label>)}
      </div>
      <div className="flex flex-wrap gap-2"><button disabled={ocupado} onClick={salvar} className="min-h-11 rounded-lg bg-slate-900 px-4 text-white">Salvar premissas</button>
        <button disabled={ocupado} onClick={consultarRfb} className="min-h-11 rounded-lg border px-4">Calcular CBS/IBS na calculadora da Receita</button></div>
      {rfb && <p className="text-xs">Fonte CBS/IBS: calculadora oficial da Receita Federal (CBS {moeda(rfb.cbs)} · IBS {moeda(rfb.ibs)} · créditos {moeda(rfb.creditoCbs + rfb.creditoIbs)}). IRPJ, CSLL, INSS e Lucro Real: tabelas próprias.</p>}
      {msg.map(m => <p key={m} role="status" className="text-sm text-amber-800">{m}</p>)}</section>
  </main>
}
