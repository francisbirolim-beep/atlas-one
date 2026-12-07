'use client'
import {useEffect,useState} from 'react'
import {useParams,useSearchParams} from 'next/navigation'
import Link from 'next/link'
import {RefreshCcw} from 'lucide-react'
import ReciboImpressao from '@/components/financeiro/ReciboImpressao'
import type {ReciboInfo} from '@/lib/financeiroRecibos'
import {tokenAtual} from '@/lib/auth'
export default function ReciboFinanceiroPage(){
 const params=useParams<{tipo:string;id:string}>()
 const busca=useSearchParams()
 const obraId=busca.get('obraId')||''
 const acao=busca.get('acao')==='imprimir'?'imprimir':busca.get('acao')==='pdf'?'pdf':null
 const [dados,setDados]=useState<ReciboInfo|null>(null),[loading,setLoading]=useState(true),[erro,setErro]=useState('')
 const [revalidar,setRevalidar]=useState(0)
 const [consultadoEm,setConsultadoEm]=useState('')
 useEffect(()=>{
  let ativo=true
  async function carregar(){
   setLoading(true);setErro('');setConsultadoEm('')
   try{
    const token=await tokenAtual();if(!token)throw new Error('Sessão expirada.')
    const r=await fetch(`/api/financeiro/recibo?tipo=${encodeURIComponent(params.tipo)}&id=${encodeURIComponent(params.id)}${obraId?`&obraId=${encodeURIComponent(obraId)}`:''}&revalidar=${revalidar}`,{headers:{Authorization:`Bearer ${token}`,'Cache-Control':'no-cache'},cache:'no-store'})
    const j=await r.json();if(!r.ok)throw new Error(j.error||'Erro ao carregar recibo.')
    if(ativo){setDados(j.recibo);setConsultadoEm(new Date().toLocaleTimeString('pt-BR'))}
   }catch(e){if(ativo)setErro(e instanceof Error?e.message:'Erro ao carregar recibo.')}
   finally{if(ativo)setLoading(false)}
  }
  if(params.tipo&&params.id)void carregar()
  return ()=>{ativo=false}
 },[params.id,params.tipo,obraId,revalidar])
 return <main className="atlas-recibo-pagina min-h-screen bg-slate-100 p-4 sm:p-8 print:min-h-0 print:bg-white print:p-0">
  <div className="no-print mx-auto mb-3 flex max-w-[820px] flex-wrap items-center justify-between gap-3">
   <Link className="text-sm font-semibold text-blue-700 underline" href={params.tipo==='pagar'?'/financeiro/contas-pagar':'/financeiro/contas-receber'}>← Voltar para o financeiro</Link>
   <button type="button" disabled={loading} onClick={()=>setRevalidar(v=>v+1)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><RefreshCcw size={16}/> Atualizar saldo do recibo</button>
  </div>
  {consultadoEm&&!loading&&!erro&&<p className="no-print mx-auto mb-3 max-w-[820px] text-right text-xs text-slate-500">Saldo consultado no financeiro às {consultadoEm}.</p>}
  {loading?<p className="text-center text-sm text-slate-600">Carregando recibo...</p>:erro?<p role="alert" className="mx-auto max-w-[820px] rounded-xl bg-red-50 p-4 text-sm text-red-700">{erro}</p>:dados?<ReciboImpressao dados={dados} acaoInicial={acao}/>:<p>Recibo não encontrado.</p>}
 </main>
}
