'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {tokenAtual} from '@/lib/auth'

type Dre={linhas:Record<string,number>;fora_do_resultado:Record<string,number>;pendencias:Record<string,number>;avisos:string[]}
const money=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v||0)
const nomes:[string,string,boolean][]=[['receita_bruta','Receita bruta',false],['descontos','(−) Descontos',false],['receita_liquida','Receita líquida',true],['cmv','(−) CMV',false],['tributos','(−) Tributos',false],['despesas_operacionais','(−) Despesas operacionais',false],['despesas_financeiras','(−) Despesas financeiras',false],['resultado','Resultado do período',true]]
const campo='rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm'
export default function DrePage(){
 const hoje=new Date(Date.now()-3*3600*1000).toISOString().slice(0,10)
 const [p,setP]=useState({inicio:hoje.slice(0,7)+'-01',fim:hoje})
 const [d,setD]=useState<Dre|null>(null)
 const [erro,setErro]=useState('')
 const carregar=useCallback(async()=>{
  setErro('')
  try{
   const token=await tokenAtual()
   if(!token)throw Error('Faça login para visualizar.')
   const r=await fetch('/api/financeiro/dre?'+new URLSearchParams(p),{headers:{Authorization:'Bearer '+token},cache:'no-store'})
   const j=await r.json()
   if(!r.ok)throw Error(j.error||'Falha na consulta.')
   setD(j)
  }catch(e){setErro(e instanceof Error?e.message:'Falha na consulta.');setD(null)}
 },[p])
 useEffect(()=>{void carregar()},[carregar])
 return <main className="min-h-screen bg-slate-50 p-4 sm:p-6"><div className="mx-auto max-w-3xl space-y-4">
  <header className="flex flex-wrap items-start justify-between gap-3"><div><div className="text-xs font-bold uppercase tracking-wider text-slate-500">Financeiro</div>
   <h1 className="text-2xl font-extrabold text-slate-950">DRE por competência</h1>
   <p className="text-sm text-slate-600">Pela data de emissão dos títulos, não pelo pagamento. Somente consulta.</p></div>
   <Link href="/financeiro/fluxo-caixa" className="rounded-xl border bg-white px-3 py-2 text-sm">Fluxo de Caixa</Link></header>
  <section className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
   <label className="text-xs font-semibold text-slate-600">De<input type="date" value={p.inicio} max={p.fim} onChange={e=>setP({...p,inicio:e.target.value})} className={'mt-1 block '+campo}/></label>
   <label className="text-xs font-semibold text-slate-600">Até<input type="date" value={p.fim} min={p.inicio} onChange={e=>setP({...p,fim:e.target.value})} className={'mt-1 block '+campo}/></label></section>
  {erro&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{erro}</div>}
  {d&&<>
   <section className="rounded-xl border bg-white p-4"><table className="w-full text-sm"><tbody>{nomes.map(([k,n,forte])=><tr key={k} className={'border-t first:border-0 '+(forte?'font-bold':'')}><td className="py-2">{n}</td><td className={'py-2 text-right tabular-nums '+(k==='resultado'?(d.linhas[k]>=0?'text-emerald-700':'text-red-700'):'')}>{money(d.linhas[k])}</td></tr>)}</tbody></table></section>
   {(d.pendencias.pagar_sem_classificacao>0||d.pendencias.manuais_sem_classificacao>0)&&<div className="rounded-xl bg-amber-50 p-4 text-sm font-semibold text-amber-800">Fora do resultado até classificar: {money(d.pendencias.pagar_sem_classificacao)} em contas a pagar e {money(d.pendencias.manuais_sem_classificacao)} em lançamentos manuais. Classifique no Fluxo de Caixa.</div>}
   <section className="rounded-xl border bg-white p-4 text-sm"><h2 className="font-bold">Fora do resultado</h2><p className="text-xs text-slate-500">Estoque, investimento e transferências não são despesa do período.</p>
    <ul className="mt-2 space-y-1">{Object.entries(d.fora_do_resultado).map(([k,v])=><li key={k} className="flex justify-between"><span className="capitalize">{k}</span><b className="tabular-nums">{money(v)}</b></li>)}</ul></section>
   <ul className="list-inside list-disc text-xs text-slate-500">{d.avisos.map(a=><li key={a}>{a}</li>)}</ul>
  </>}
 </div></main>
}
