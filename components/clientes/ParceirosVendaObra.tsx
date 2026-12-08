'use client'
import { useEffect,useState } from 'react'
import Link from 'next/link'
import { tokenAtual } from '@/lib/auth'
import type { ParceiroPedido } from '@/lib/parceirosPedido'
type VendaParceiros={id:string;orcamentoId:string;parceiros:ParceiroPedido[]}
export default function ParceirosVendaObra({obraId}:{obraId:string}){
 const [vendas,setVendas]=useState<VendaParceiros[]>([]),[aviso,setAviso]=useState(''),[carregando,setCarregando]=useState(true),[oculto,setOculto]=useState(false)
 useEffect(()=>{let ativo=true;async function carregar(){try{const token=await tokenAtual();if(!token)throw Error();const r=await fetch('/api/comercial/parceiros-obra?'+new URLSearchParams({obraId}),{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(r.status===403){if(ativo)setOculto(true);return}if(!r.ok)throw Error();const d=await r.json();if(ativo)setVendas(d.vendas||[])}catch{if(ativo)setAviso('Consulta de parceiros temporariamente indisponível.')}finally{if(ativo)setCarregando(false)}}void carregar();return()=>{ativo=false}},[obraId])
 if(oculto)return null
 return <section className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="font-semibold text-slate-800">Parceiros das vendas da obra</h2><p className="mt-1 text-xs text-slate-500">Histórico dos parceiros no momento de cada venda. Não representa autorização de comissão.</p>{carregando?<p className="mt-3 text-xs text-slate-500">Consultando…</p>:aviso?<p role="status" className="mt-3 text-xs text-slate-500">{aviso}</p>:!vendas.length?<p className="mt-3 text-xs text-slate-500">Nenhum parceiro registrado nas vendas desta obra.</p>:vendas.map(v=><div key={v.id} className="mt-3 rounded-xl border p-3"><Link href={'/kanban?orcamento='+encodeURIComponent(v.orcamentoId)} className="text-xs font-bold text-blue-700">Ver orçamento vinculado</Link>{v.parceiros.map(p=><p key={p.id} className="mt-2 text-sm"><b>{p.nome}</b> · {p.atividade}<span className="ml-2 text-xs text-slate-500">{p.beneficiarioId?'Cadastro informado':'Vínculo pendente'}</span></p>)}</div>)}</section>
}
