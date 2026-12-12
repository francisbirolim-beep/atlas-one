'use client'

import { useState } from 'react'
import { painelMetas, prepararGravacaoMeta, periodoMeta } from '@/lib/metasComerciais'
import type { AtorMetas, ConfigMeta, DadosMetasEmpresa, FrequenciaMeta, IndicadorMeta, AlvosMeta } from '@/lib/metasComerciais'

const empresaId='demo-esquadrifacio'
const referencia='2026-12-11'
const membros=['Gabriel','Francis'].map(vendedorId=>({empresaId,vendedorId,ativo:true}))
const master:AtorMetas={empresaId,usuarioId:'demo-master',papel:'master'}
const dados:DadosMetasEmpresa={
 visitas:membros.flatMap((m,i)=>Array.from({length:i?8:16},(_,j)=>({empresaId,vendedorId:m.vendedorId,id:m.vendedorId+'v'+j,data:'2026-12-08',salva:true,foto:true,gps:true,endereco:''}))),
 orcamentos:membros.flatMap((m,i)=>Array.from({length:i?3:7},(_,j)=>({empresaId,vendedorId:m.vendedorId,id:m.vendedorId+'o'+j,data:'2026-12-09',centavos:1500000,valido:true}))),
 vendas:membros.map(m=>({empresaId,vendedorId:m.vendedorId,id:m.vendedorId+'s',orcamentoId:m.vendedorId+'o0',data:'2026-12-10',centavos:1500000,confirmada:true}))
}
const rotulos:Record<IndicadorMeta,string>={visitas:'Visitas',orcamentos:'Orçamentos',vendas:'Vendas',valorOrcado:'Valor orçado',valorVendido:'Valor vendido'}
const chaves=Object.keys(rotulos) as IndicadorMeta[]
const moeda=(k:IndicadorMeta)=>k==='valorOrcado'||k==='valorVendido'
const fmt=(k:IndicadorMeta,n:number|null)=>n===null?'Sem meta':moeda(k)?(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):n.toLocaleString('pt-BR')
const status={atingida:'Atingida',atrasada:'Abaixo do ritmo',no_ritmo:'No ritmo',nao_atingida:'Não atingida',sem_meta:'Sem meta'}
function inicial():ConfigMeta[]{
 return membros.flatMap(m=>(['semanal','mensal'] as const).map(frequencia=>prepararGravacaoMeta(master,membros,[],{vendedorId:m.vendedorId,frequencia,inicio:periodoMeta(referencia,frequencia).inicio,alvos:frequencia==='semanal'?{visitas:20,orcamentos:10,vendas:2,valorOrcado:15000000,valorVendido:3000000}:{visitas:80,orcamentos:40,vendas:8,valorOrcado:60000000,valorVendido:12000000},revisaoEsperada:0})))
}
export default function MetasPreview(){
 const [frequencia,setFrequencia]=useState<FrequenciaMeta>('semanal')
 const [perfil,setPerfil]=useState('master')
 const [configs,setConfigs]=useState(inicial)
 const [erro,setErro]=useState('')
 const ator:AtorMetas=perfil==='master'?master:{empresaId,usuarioId:'demo-vendedor',papel:'vendedor',vendedorId:perfil}
 const painel=painelMetas(ator,membros,configs,dados,frequencia,referencia)
 return <main className="min-h-screen bg-slate-50 p-4 text-slate-900 md:p-8">
  <header className="mb-5 rounded-2xl bg-slate-900 p-6 text-white"><p className="text-xs font-semibold uppercase tracking-widest text-teal-300">Esquadrifácio · Atlas One</p><h1 className="mt-2 text-3xl font-bold">Metas comerciais</h1><p className="mt-2 text-slate-300">Prévia com dados fictícios. Sem integração com produção. Perfis simulados; alterações ficam apenas nesta sessão.</p></header>
  <div className="mb-5 flex flex-wrap gap-4 rounded-xl bg-white p-4 shadow-sm">
   <label className="grid gap-1 text-sm">Período<select className="rounded border p-2" value={frequencia} onChange={e=>setFrequencia(e.target.value as FrequenciaMeta)}><option value="semanal">Semanal</option><option value="mensal">Mensal</option></select></label>
   <label className="grid gap-1 text-sm">Simular perfil<select className="rounded border p-2" value={perfil} onChange={e=>setPerfil(e.target.value)}><option value="master">Master · equipe</option>{membros.map(m=><option key={m.vendedorId}>{m.vendedorId}</option>)}</select></label>
   <p className="self-center text-sm text-slate-600">{painel.periodo.inicio} a {painel.periodo.fim} · posição em {referencia}</p>
  </div>
  {erro&&<p role="alert" className="mb-4 text-red-700">{erro}</p>}
  {painel.linhas.map(l=><section key={l.vendedorId} className="mb-5 rounded-2xl bg-white p-5 shadow-sm">
   <h2 className="mb-4 text-xl font-bold">{l.vendedorId}</h2>
   <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{l.indicadores.map(i=><article key={i.indicador} className="rounded-xl border border-slate-200 p-4"><p className="text-sm text-slate-600">{rotulos[i.indicador]}</p><p className="mt-2 text-2xl font-bold">{fmt(i.indicador,i.real)}</p><p className="text-sm">Meta: {fmt(i.indicador,i.meta)}</p><progress className="my-2 w-full accent-teal-600" max={100} value={Math.min(100,i.percentual??0)}/><p className="text-sm">{i.percentual===null?'—':i.percentual.toFixed(1)+'%'} · {status[i.status]}</p></article>)}</div>
   {perfil==='master'&&<form key={frequencia+':'+l.configuracao?.revisao} className="mt-4" onSubmit={e=>{
    e.preventDefault();const form=new FormData(e.currentTarget);const alvos:AlvosMeta={}
    for(const k of chaves){const raw=String(form.get(k)??'').trim();if(raw)alvos[k]=moeda(k)?Math.round(Number(raw)*100):Number(raw)}
    try{const nova=prepararGravacaoMeta(master,membros,configs,{vendedorId:l.vendedorId,frequencia,inicio:painel.periodo.inicio,alvos,revisaoEsperada:l.configuracao?.revisao??0});setConfigs(prev=>[...prev.filter(c=>!(c.vendedorId===nova.vendedorId&&c.frequencia===nova.frequencia&&c.inicio===nova.inicio)),nova]);setErro('')}catch(err){setErro(err instanceof Error?err.message:'Erro ao salvar')}
   }}><h3 className="font-semibold">Editar metas de teste</h3><div className="my-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{chaves.map(k=><label key={k} className="grid gap-1 text-sm">{rotulos[k]}{moeda(k)?' (R$)':''}<input className="rounded border p-2" name={k} type="number" min="0" step={moeda(k)?'0.01':'1'} defaultValue={l.configuracao?.alvos[k]===undefined?'':(l.configuracao.alvos[k]!/(moeda(k)?100:1))}/></label>)}</div><button className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">Salvar meta de teste</button></form>}
  </section>)}
 </main>
}
