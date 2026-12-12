'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import {tokenAtual} from '@/lib/auth'

type Titulo={id:string;documento:string|null;vencimento:string;atraso:number;faixa:string;saldo:number}
type Cliente={cliente:string;cliente_id:string|null;total:number;maior_atraso:number;titulos:Titulo[]}
type Dados={total:number;faixas:Record<string,number>;clientes:Cliente[]}
const money=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v||0)
export default function InadimplenciaPage(){
 const [d,setD]=useState<Dados|null>(null)
 const [erro,setErro]=useState('')
 const [aberto,setAberto]=useState<string|null>(null)
 useEffect(()=>{(async()=>{
  try{
   const token=await tokenAtual()
   if(!token)throw Error('Faça login para visualizar.')
   const r=await fetch('/api/financeiro/inadimplencia',{headers:{Authorization:'Bearer '+token},cache:'no-store'})
   const j=await r.json()
   if(!r.ok)throw Error(j.error||'Falha na consulta.')
   setD(j)
  }catch(e){setErro(e instanceof Error?e.message:'Falha na consulta.')}
 })()},[])
 return <main className="min-h-screen bg-slate-50 p-4 sm:p-6"><div className="mx-auto max-w-5xl space-y-4">
  <header className="flex flex-wrap items-start justify-between gap-3"><div><div className="text-xs font-bold uppercase tracking-wider text-slate-500">Financeiro</div>
   <h1 className="text-2xl font-extrabold text-slate-950">Inadimplência</h1>
   <p className="text-sm text-slate-600">Títulos a receber vencidos com saldo em aberto, por faixa de atraso. Somente consulta.</p></div>
   <div className="flex gap-2 text-sm"><Link href="/financeiro/contas-receber" className="rounded-xl border bg-white px-3 py-2">Contas a Receber</Link><Link href="/financeiro/fluxo-caixa" className="rounded-xl border bg-white px-3 py-2">Fluxo de Caixa</Link></div></header>
  {erro&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{erro}</div>}
  {!d&&!erro&&<p className="text-sm text-slate-500">Consultando...</p>}
  {d&&<>
   <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
    <div className="rounded-xl border bg-white p-4"><p className="text-xs font-semibold text-slate-500">Total vencido</p><p className="mt-2 text-lg font-bold text-red-700 tabular-nums">{money(d.total)}</p></div>
    {Object.entries(d.faixas).map(([k,v])=><div key={k} className="rounded-xl border bg-white p-4"><p className="text-xs font-semibold text-slate-500">{k} dias</p><p className="mt-2 text-lg font-bold tabular-nums">{money(v)}</p></div>)}
   </div>
   <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Clientes em atraso ({d.clientes.length})</h2>
    <ul className="mt-3 divide-y">{d.clientes.map(c=>{const k=c.cliente_id||c.cliente;return <li key={k} className="py-3">
     <button onClick={()=>setAberto(aberto===k?null:k)} className="flex w-full items-center justify-between gap-3 text-left"><span className="min-w-0"><b className="block truncate">{c.cliente}</b><span className="text-xs text-slate-500">{c.titulos.length} título(s) · maior atraso {c.maior_atraso} dias</span></span><b className="tabular-nums text-red-700">{money(c.total)}</b></button>
     {aberto===k&&<div className="mt-2 overflow-x-auto"><table className="w-full min-w-[420px] text-left text-xs"><thead className="text-slate-500"><tr><th className="p-2">Documento</th><th className="p-2">Vencimento</th><th className="p-2">Atraso</th><th className="p-2 text-right">Saldo</th></tr></thead>
      <tbody>{c.titulos.map(t=><tr key={t.id} className="border-t"><td className="p-2">{t.documento||'—'}</td><td className="p-2">{t.vencimento.split('-').reverse().join('/')}</td><td className="p-2">{t.atraso} dias</td><td className="p-2 text-right tabular-nums">{money(t.saldo)}</td></tr>)}</tbody></table></div>}
    </li>})}{!d.clientes.length&&<li className="py-6 text-center text-sm text-slate-500">Nenhum título vencido em aberto.</li>}</ul></section>
  </>}
 </div></main>
}
