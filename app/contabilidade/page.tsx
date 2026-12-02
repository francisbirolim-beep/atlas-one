'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import {tokenAtual,usuarioAtual} from '@/lib/auth'
import {periodoMensal} from '@/lib/contabilidade/fontes'

type Financeiro={dre:{receitaTotal:number;cmvPrevisto:number;margemBrutaProjetada:number|null};avisos:string[]}
type Notas={resumo:{totalNfs:number;totalItens:number;totalPendentes:number}}
const moeda=(v:number|null|undefined)=>v==null?'Não apurado':v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
export default function Contabilidade(){
 const [master,setMaster]=useState<boolean|null>(null)
 const [mes,setMes]=useState(()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).format(new Date()))
 const [dados,setDados]=useState<Financeiro|null>(null)
 const [notas,setNotas]=useState<Notas|null>(null)
 const [erros,setErros]=useState<string[]>([])
 const [ocupado,setOcupado]=useState(false)
 const [consultado,setConsultado]=useState('')
 useEffect(()=>{let ativo=true;void usuarioAtual().then(u=>{if(ativo)setMaster(u?.role==='master')}).catch(()=>{if(ativo)setMaster(false)});return()=>{ativo=false}},[])
 async function consultar(){
  setOcupado(true);setDados(null);setNotas(null);setErros([]);setConsultado('')
  try{
   const p=periodoMensal(mes),token=await tokenAtual()
   if(!token)throw Error('Sessão inválida')
   const ler=async(url:string)=>{const r=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(!r.ok)throw Error('Consulta indisponível ('+r.status+')');return r.json()}
   const resultados=await Promise.allSettled([ler('/api/relatorios/financeiro?'+new URLSearchParams(p)),ler('/api/compras/nfs?limit=1')])
   if(resultados[0].status==='fulfilled')setDados(resultados[0].value)
   if(resultados[1].status==='fulfilled')setNotas(resultados[1].value)
   setErros(resultados.flatMap((r,i)=>r.status==='rejected'?[['DRE gerencial','Notas de entrada'][i]+': '+String(r.reason?.message||'Falha')]:[]))
   setConsultado(mes)
  }catch(e){setErros([e instanceof Error?e.message:'Falha na consulta'])}finally{setOcupado(false)}
 }
 if(master!==true)return <main className="p-6">{master===null?'Verificando acesso…':'Acesso reservado ao Master nesta etapa.'}</main>
 return <main className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
 <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold">Central Contábil</h1><p className="text-sm text-slate-600">Homologação · consulta somente leitura</p></div><Link href="/consultoria/especialistas" className="rounded-lg border p-3">Consultoria especializada →</Link></div>
 <Link href="/consultoria/implantacao" className="block rounded-xl border bg-white p-4 font-semibold text-blue-700">Implantação e pendências →</Link>
 <Link href="/consultoria/validacao" className="block rounded-xl border bg-white p-4 font-semibold text-blue-700">Configuração e validação contábil →</Link>
 <section className="rounded-xl border bg-white p-4 space-y-3"><h2 className="font-semibold">Competência e fontes automáticas</h2><div className="flex flex-wrap items-center gap-3"><input aria-label="Competência" type="month" value={mes} disabled={ocupado} onChange={e=>{setMes(e.target.value);setDados(null);setNotas(null);setConsultado('');setErros([])}} className="rounded border p-2"/><button disabled={ocupado||!mes} onClick={()=>void consultar()} className="rounded bg-slate-900 px-4 py-2 text-white disabled:opacity-50">{ocupado?'Consultando…':'Consultar Atlas'}</button></div>
 {consultado&&<p className="text-xs">Competência consultada: {consultado}</p>}
 {erros.map(e=><p key={e} role="alert" className="text-red-700 text-sm">{e}</p>)}
 <div className="grid gap-3 sm:grid-cols-3">{[['Receita comercial',dados?.dre.receitaTotal],['CMV previsto',dados?.dre.cmvPrevisto],['Margem projetada',dados?.dre.margemBrutaProjetada]].map(([n,v])=><div key={String(n)} className="rounded border p-3"><p className="text-xs">{n}</p><strong>{moeda(typeof v==='number'?v:null)}</strong></div>)}</div>
 <p className="text-sm">DRE gerencial preliminar; não representa apuração fiscal nem lucro líquido.</p>
 {dados?.avisos.map(a=><p key={a} className="text-xs text-slate-600">{a}</p>)}
 <div className="rounded border p-3"><strong>Notas de entrada (histórico geral, sem filtro mensal)</strong><p className="text-sm">{notas?notas.resumo.totalNfs+' notas registradas · '+notas.resumo.totalPendentes+' itens com vínculo pendente':'Não consultado'}</p><Link className="text-blue-700 text-sm underline" href="/compras/notas">Conferir documentos na origem</Link></div>
 </section>
 <Link href="/contabilidade/simulador" className="block rounded-xl border bg-white p-4 font-semibold text-blue-700">Complementos por competência e comparação manual dos quatro regimes →</Link>
 </main>
}
