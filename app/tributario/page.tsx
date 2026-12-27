'use client'
import CampoMoeda from '@/components/CampoMoeda'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { tokenAtual, usuarioAtual } from '@/lib/auth'
import { AVISO_ESTIMATIVA, PREMISSAS_PADRAO, compararRegimes, custoColaborador, empresaCompleta, type Dre, type Premissas, type Retorno } from '@/lib/tributario/motor'

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const campo = 'w-full rounded-lg border p-3 text-base'
const mesAtual = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date())
const periodo = (m: string) => { const [a, b] = m.split('-').map(Number); return { inicio: m + '-01', fim: m + '-' + String(new Date(a, b, 0).getDate()).padStart(2, '0') } }
const doze = (m: string) => { const [a, b] = m.split('-').map(Number); const d = new Date(a, b - 12, 1); return { inicio: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01', fim: periodo(m).fim } }
const NUM: [keyof Premissas, string][] = [['folhaMes', 'Salários do mês (R$)'], ['proLaboreMes', 'Pró-labore do mês (R$)'], ['folha12', 'Folha 12 meses (R$, Fator R)'], ['rbt12', 'Receita 12 meses (R$)'],
  ['ratPct', 'RAT × FAP (%)'], ['terceirosPct', 'Terceiros / Sistema S (%)'], ['icmsPct', 'ICMS médio (%)'], ['issPct', 'ISS (%)'], ['creditoComprasPct', 'Compras com crédito (%)'],
  ['presuncaoIrpjPct', 'Presunção IRPJ (%)'], ['presuncaoCsllPct', 'Presunção CSLL (%)'], ['cbsPct', 'CBS (%)'], ['ibsPct', 'IBS (%)'],
  ['beneficiosMes', 'Benefícios do mês (R$)'], ['contadorSimplesMes', 'Contador no Simples (R$/mês)'], ['contadorPresumidoMes', 'Contador no Presumido (R$/mês)'], ['contadorRealMes', 'Contador no Real (R$/mês)']]

export default function Tributario() {
  const [master, setMaster] = useState<boolean | null>(null)
  const [mes, setMes] = useState(mesAtual)
  const [p, setP] = useState<Premissas>(PREMISSAS_PADRAO)
  const [dre, setDre] = useState<Dre>({ receita: 0, cmv: 0, despesasOp: 0, despesasFin: 0, tributosPagos: 0 })
  const [simular, setSimular] = useState('')
  const [rfb, setRfb] = useState<Retorno | undefined>()
  const [msg, setMsg] = useState<string[]>([])
  const [ocupado, setOcupado] = useState(false)
  const [salario, setSalario] = useState('3000')
  const [rh, setRh] = useState<{ funcionarios: number; semSalario: number; totalSalarios: number } | null>(null)
  const [cresce, setCresce] = useState('0')
  const [contrata, setContrata] = useState('0')
  const [diag, setDiag] = useState<any[]>([])
  useEffect(() => { let a = true; void usuarioAtual().then(u => { if (a) setMaster(u?.role === 'master') }).catch(() => { if (a) setMaster(false) }); return () => { a = false } }, [])
  async function api(url: string, init?: RequestInit) {
    const t = await tokenAtual(); if (!t) throw Error('Sessão inválida')
    const r = await fetch(url, { ...init, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, cache: 'no-store' })
    if (!r.ok) throw Error('Falha (' + r.status + ')'); return r.json()
  }
  async function carregar() {
    setOcupado(true); setMsg([]); setRfb(undefined)
    try {
      const [pr, m, a, f] = await Promise.all([api('/api/tributario/premissas'), api('/api/financeiro/dre?' + new URLSearchParams(periodo(mes))), api('/api/financeiro/dre?' + new URLSearchParams(doze(mes))), api('/api/tributario/folha').catch(() => null)])
      const l = m.linhas, rbt = a.linhas.receita_bruta - a.linhas.descontos
      setDre({ receita: l.receita_liquida, cmv: l.cmv, despesasOp: l.despesas_operacionais, despesasFin: l.despesas_financeiras, tributosPagos: l.tributos })
      setP(x => ({ ...pr.premissas, rbt12: pr.premissas.rbt12 || rbt, folhaMes: pr.premissas.folhaMes || f?.totalSalarios || 0, ano: pr.premissas.ano || x.ano }))
      setRh(f)
      setMsg([...(m.pendencias.pagar_sem_classificacao > 0 ? ['Há ' + moeda(m.pendencias.pagar_sem_classificacao) + ' em despesas sem classificação, fora do DRE.'] : []), (pr.premissas.folhaMes ? 'Folha: valor salvo em Premissas.' : f?.totalSalarios ? 'Folha: soma dos salários de ' + f.funcionarios + ' funcionários ativos do RH.' : 'Folha: informe em Premissas.') + ' Confira a receita de 12 meses com o PGDAS do contador.'])
    } catch (e) { setMsg([e instanceof Error ? e.message : 'Falha ao carregar']) } finally { setOcupado(false) }
  }
  async function lerDiag() { try { const j = await api('/api/tributario/diagnostico'); setDiag(j.diagnosticos || []) } catch { /* sem histórico ainda */ } }
  async function rodarDiag() { setOcupado(true); try { await api('/api/tributario/diagnostico', { method: 'POST', body: '{}' }); await lerDiag() } catch (e) { setMsg([e instanceof Error ? e.message : 'Falha no diagnóstico']) } finally { setOcupado(false) } }
  useEffect(() => { if (master) void lerDiag() }, [master]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (master) void carregar() }, [master, mes]) // eslint-disable-line react-hooks/exhaustive-deps
  const base: Dre = useMemo(() => { const s = Number(simular.replace(',', '.')); return s > 0 ? { ...dre, receita: s, cmv: dre.receita > 0 ? dre.cmv * s / dre.receita : 0, despesasOp: dre.despesasOp } : dre }, [dre, simular])
  const res = useMemo(() => compararRegimes(p, base, rfb), [p, base, rfb])
  // Cenário: receita e compras crescem juntas; contratações usam o salário informado no custo do colaborador.
  const completa = useMemo(() => {
    const k = 1 + (Number(cresce.replace(',', '.')) || 0) / 100, n = Number(contrata) || 0
    return empresaCompleta({ ...p, rbt12: p.rbt12 * k, folhaMes: p.folhaMes + n * (Number(salario.replace(',', '.')) || 0) }, { ...base, receita: base.receita * k, cmv: base.cmv * k }, k === 1 ? rfb : undefined)
  }, [p, base, rfb, cresce, contrata, salario])
  const maiorLucro = Math.max(...completa.map(c => c.lucro))
  const col = useMemo(() => custoColaborador(p, Number(salario.replace(',', '.')) || 0), [p, salario])
  const melhor = Math.min(...res.map(r => r.total))
  async function consultarRfb() {
    setOcupado(true)
    try { const j = await api('/api/tributario/rfb', { method: 'POST', body: JSON.stringify({ ano: p.ano, receita: base.receita, compras: base.cmv * p.creditoComprasPct / 100, cbsPct: p.cbsPct, ibsPct: p.ibsPct }) })
      if (j.ok) { setRfb(j.retorno); setMsg(['CBS/IBS calculados pela calculadora oficial da Receita.']) } else { setRfb(undefined); setMsg([j.error]) }
    } catch (e) { setMsg([e instanceof Error ? e.message : 'Falha']) } finally { setOcupado(false) }
  }
  async function salvar() { try { await api('/api/tributario/premissas', { method: 'PUT', body: JSON.stringify(p) }); setMsg(['Premissas salvas.']) } catch (e) { setMsg([e instanceof Error ? e.message : 'Falha ao salvar']) } }
  if (master !== true) return <main className="p-6">{master === null ? 'Verificando acesso…' : 'Acesso reservado ao Master nesta etapa.'}</main>
  const set = (k: keyof Premissas, v: string) => setP(x => ({ ...x, [k]: ['atividade', 'anexo', 'regimeAtual'].includes(k) ? v : Number(v.replace(',', '.')) || 0 }))
  return <main className="mx-auto max-w-6xl space-y-4 p-3 md:p-6 text-slate-900">
    <header className="rounded-xl border bg-white p-4"><h1 className="text-xl font-bold">Tributário · comparativo de regimes</h1><p className="text-sm text-slate-600">{AVISO_ESTIMATIVA}</p>
      <Link href="/contabilidade/simulador" className="text-sm text-blue-700 underline">Simulador manual do contador</Link>
      <Link href="/juridico" className="mt-3 flex min-h-11 w-fit items-center rounded-lg bg-slate-900 px-4 text-white">Jurídico e Fiscal: mudanças de lei: o que está mudando</Link></header>
    <section className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-sm">Competência<input type="month" className={campo} value={mes} onChange={e => setMes(e.target.value)} /></label>
      <label className="text-sm">Simular faturamento do mês (R$)<CampoMoeda placeholder="vazio = DRE real" className={campo} value={simular} onValue={setSimular} /></label>
      <div className="text-sm"><p>Receita do cenário</p><strong>{moeda(base.receita)}</strong></div>
      <div className="text-sm"><p>Tributos hoje no DRE</p><strong>{moeda(dre.tributosPagos)}</strong></div>
    </section>
    <section className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">{res.map(r => <article key={r.regime} className={'space-y-1 rounded-xl border bg-white p-4 ' + (r.total === melhor ? 'border-emerald-500' : '')}>
      <h2 className="font-bold">{r.regime}</h2><p className="text-2xl font-bold">{moeda(r.total)}</p><p className="text-sm">Carga {r.cargaPct.toFixed(2)}% da receita</p>
      <p className="text-xs">Tributos {moeda(r.tributosReceita)} · IRPJ/CSLL {moeda(r.irpjCsll)} · Folha extra {moeda(r.encargosFolha)}</p>
      <details className="text-xs"><summary>Memória de cálculo</summary><ul className="list-disc pl-4">{Object.entries(r.detalhe).map(([k, v]) => <li key={k}>{k}: {v.toLocaleString('pt-BR')}</li>)}{r.observacoes.map(o => <li key={o}>{o}</li>)}</ul></details></article>)}</section>
    <section className="space-y-3 rounded-xl border bg-white p-4"><h2 className="font-bold">Empresa completa: quanto sobra em cada regime</h2>
      <p className="text-sm">Por mês, depois de compras, despesas, pessoal, contador e impostos. {p.ano >= 2027 ? 'Usa as regras que valem a partir de março de 2027.' : 'Usa as regras de PIS e Cofins, que valem até fevereiro de 2027.'}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-sm">E se faturar a mais (%)<input inputMode="decimal" className={campo} value={cresce} onChange={e => setCresce(e.target.value)} /></label>
        <label className="text-sm">E se contratar (pessoas)<input inputMode="numeric" className={campo} value={contrata} onChange={e => setContrata(e.target.value)} /></label>
        <label className="text-sm">Salário de cada contratado (R$)<CampoMoeda className={campo} value={salario} onValue={setSalario} /></label>
      </div>
      {rh && rh.semSalario > 0 && <p className="text-sm text-amber-800">{rh.semSalario} funcionário(s) do RH sem salário cadastrado: o pessoal está menor que o real.</p>}
      {base.receita <= 0 && <p className="text-sm text-amber-800">Sem receita neste mês. Escolha outra competência ou simule um faturamento.</p>}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">{completa.map(c => <article key={c.regime} className={'rounded-xl border p-4 text-sm ' + (c.lucro === maiorLucro && base.receita > 0 ? 'border-emerald-500' : '')}>
        <h3 className="font-bold">{c.regime}</h3><p className={'text-2xl font-bold ' + (c.lucro < 0 ? 'text-red-700' : '')}>{moeda(c.lucro)}</p><p>{c.margemPct.toFixed(1)}% da receita · {moeda(c.lucro * 12)} em 12 meses iguais</p>
        <dl className="mt-2 space-y-1">{([['Receita', c.receita], ['Compras', -c.compras], ['Despesas', -c.despesas], ['Pessoal', -c.pessoal], ['INSS da empresa e outros', -c.encargosExtras], ['Contador', -c.contador], ['Impostos', -c.impostos]] as [string, number][]).map(([n, v]) => <div key={n} className="flex justify-between gap-2"><dt>{n}</dt><dd className="whitespace-nowrap">{moeda(v || 0)}</dd></div>)}</dl></article>)}</div>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={p.folhaNasDespesas === 1} onChange={e => setP(x => ({ ...x, folhaNasDespesas: e.target.checked ? 1 : 0 }))} /> Salários, FGTS, pró-labore e benefícios já estão nas despesas do mês (evita contar duas vezes)</label></section>
    <section className="space-y-3 rounded-xl border bg-white p-4"><h2 className="font-bold">Premissas (editáveis, a confirmar com o contador)</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">Ano<input inputMode="numeric" className={campo} value={p.ano} onChange={e => set('ano', e.target.value)} /></label>
        <label className="text-sm">Regime atual<select className={campo} value={p.regimeAtual} onChange={e => set('regimeAtual', e.target.value)}><option value="simples">Simples Nacional</option><option value="hibrido">Simples híbrido</option><option value="presumido">Lucro Presumido</option><option value="real">Lucro Real</option></select></label>
        <label className="text-sm">Atividade<select className={campo} value={p.atividade} onChange={e => set('atividade', e.target.value)}><option value="industria">Indústria</option><option value="comercio">Comércio</option><option value="servico">Serviço</option></select></label>
        <label className="text-sm">Anexo do Simples<select className={campo} value={p.anexo} onChange={e => set('anexo', e.target.value)}>{['I', 'II', 'III', 'IV', 'V'].map(a => <option key={a}>{a}</option>)}</select></label>
        {NUM.map(([k, n]) => <label key={k} className="text-sm">{n}<input inputMode="decimal" className={campo} value={String(p[k])} onChange={e => set(k, e.target.value)} /></label>)}
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={p.avisoWhatsapp === 1} onChange={e => setP(x => ({ ...x, avisoWhatsapp: e.target.checked ? 1 : 0 }))} /> Enviar o resumo diário no meu WhatsApp (precisa do WhatsApp no seu usuário e do canal conectado)</label>
      <div className="flex flex-wrap gap-2"><button disabled={ocupado} onClick={salvar} className="min-h-11 rounded-lg bg-slate-900 px-4 text-white">Salvar premissas</button>
        <button disabled={ocupado} onClick={consultarRfb} className="min-h-11 rounded-lg border px-4">Calcular CBS/IBS na calculadora da Receita</button></div>
      {rfb && <p className="text-xs">Fonte CBS/IBS: calculadora oficial da Receita Federal (CBS {moeda(rfb.cbs)} · IBS {moeda(rfb.ibs)} · créditos {moeda(rfb.creditoCbs + rfb.creditoIbs)}). IRPJ, CSLL, INSS e Lucro Real: tabelas próprias.</p>}
      {msg.map(m => <p key={m} role="status" className="text-sm text-amber-800">{m}</p>)}</section>
    <section className="space-y-2 rounded-xl border bg-white p-4"><h2 className="font-bold">Custo do colaborador por regime</h2>
      <label className="block text-sm sm:max-w-xs">Salário bruto (R$)<CampoMoeda className={campo} value={salario} onValue={setSalario} /></label>
      <div className="grid gap-3 sm:grid-cols-3 text-sm"><div className="rounded border p-3"><p>Simples (sem INSS patronal)</p><strong>{moeda(col.totalSimples)}</strong></div>
        <div className="rounded border p-3"><p>Lucro Presumido / Real</p><strong>{moeda(col.totalRegular)}</strong></div>
        <div className="rounded border p-3"><p>Diferença por colaborador</p><strong>{moeda(col.diferenca)} (+{col.difPct.toFixed(1)}%)</strong></div></div>
      <p className="text-xs">Inclui 13º e férias com 1/3 provisionados, FGTS 8%; fora do Simples soma INSS patronal {moeda(col.inssPatronal)}, RAT {moeda(col.rat)} e terceiros {moeda(col.terceiros)} por mês. Vale-transporte, alimentação e outros benefícios não entram.</p></section>
    <section className="space-y-2 rounded-xl border bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Agente tributário · diagnóstico diário</h2>
      <button disabled={ocupado} onClick={rodarDiag} className="min-h-11 rounded-lg border px-4">Rodar agora</button></div>
      <p className="text-xs">Roda todo dia às 6h (Brasília) sobre o último mês fechado, só se as Premissas estiverem salvas. Não substitui o contador.</p>
      {diag.length === 0 ? <p className="text-sm">Nenhum diagnóstico ainda. Salve as Premissas e use Rodar agora.</p> : diag.slice(0, 5).map((d: any) => <article key={d.data} className="rounded border p-3 text-sm"><p className="font-semibold">{d.data} · competência {d.resultado?.mes}</p>
        {(d.alertas || []).length === 0 ? <p>Sem alertas.</p> : <ul className="list-disc pl-4">{d.alertas.map((a: any) => <li key={a.texto} className={a.nivel === 'critico' ? 'text-red-700' : a.nivel === 'atencao' ? 'text-amber-800' : ''}>{a.texto}</li>)}</ul>}</article>)}</section>
  </main>
}
