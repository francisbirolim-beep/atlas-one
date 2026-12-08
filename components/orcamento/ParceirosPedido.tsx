'use client'
import { useState } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { Plus, Trash2, Search } from 'lucide-react'
import { atividadesParceiro, consolidarParceiros, type ParceiroPedido } from '@/lib/parceirosPedido'
import { tokenAtual } from '@/lib/auth'
type Cadastro = {id:string; nome:string; categoria:string}
export default function ParceirosPedido({value,onChange}:{value:ParceiroPedido[];onChange:(v:ParceiroPedido[])=>void}) {
 const [atividade,setAtividade]=useState('Pedreiro'),[nome,setNome]=useState(''),[selecionado,setSelecionado]=useState<Cadastro|null>(null)
 const [resultados,setResultados]=useState<Cadastro[]>([]),[aviso,setAviso]=useState(''),[buscando,setBuscando]=useState(false)
 const campo='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'
 async function buscar(){
  setResultados([]);setAviso('');setBuscando(true)
  try{const token=await tokenAtual();if(!token)throw Error();const r=await fetch('/api/comercial/parceiros-pedido?'+new URLSearchParams({q:nome.trim()}),{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(!r.ok)throw Error();const d=await r.json();setResultados(d.parceiros||[]);if(!d.parceiros?.length)setAviso('Nenhum parceiro encontrado. Você pode informar o nome manualmente.')}
  catch{setAviso('Busca indisponível. Você pode registrar o nome manualmente para vincular depois.')}finally{setBuscando(false)}
 }
 function adicionar(){
  if(!nome.trim()||!atividade.trim())return
  if(value.length>=50){setAviso('Limite de 50 parceiros por pedido.');return}
  const proximo=consolidarParceiros(value,[{id:uuidv4(),nome,atividade,beneficiarioId:selecionado?.id||null}]);if(JSON.stringify(proximo)===JSON.stringify(value)){setAviso('Este parceiro já está na lista.');return}
  onChange(proximo);setNome('');setSelecionado(null);setResultados([]);setAviso('')
 }
 return <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
  <div><h3 className="text-sm font-extrabold">Parceiros da obra <span className="font-normal text-slate-500">(opcional)</span></h3><p className="text-xs text-slate-600">Adicione cada profissional separadamente. Parceiros livres ficam pendentes de vínculo comercial; a inclusão não gera pagamento.</p></div>
  {value.map(p=><div key={p.id} className="flex items-center gap-3 rounded-lg border bg-white p-3"><div className="min-w-0 flex-1"><p className="font-semibold text-sm break-words">{p.nome}</p><p className="text-xs text-slate-500">{p.atividade} · {p.beneficiarioId?'Cadastro selecionado':'Vínculo pendente'}</p></div><button type="button" aria-label={'Remover '+p.nome} onClick={()=>onChange(value.filter(x=>x.id!==p.id))} className="rounded-lg p-2 text-red-600"><Trash2 size={16}/></button></div>)}
  <div className="grid gap-2 sm:grid-cols-2"><label className="text-xs font-semibold">Atividade<input className={campo} list="atividades-parceiros-pedido" value={atividade} maxLength={80} onChange={e=>{setAtividade(e.target.value);setSelecionado(null)}}/><datalist id="atividades-parceiros-pedido">{atividadesParceiro.map(a=><option key={a} value={a}/>)}</datalist></label><label className="text-xs font-semibold">Nome do parceiro<input className={campo} value={nome} maxLength={160} onChange={e=>{setNome(e.target.value);setSelecionado(null);setResultados([])}} placeholder="Nome cadastrado ou livre"/></label></div>
  <div className="flex flex-wrap gap-2"><button type="button" disabled={buscando||nome.trim().length<2} onClick={()=>void buscar()} className="inline-flex items-center gap-1 rounded-lg border bg-white px-3 py-2 text-xs font-bold disabled:opacity-50"><Search size={15}/> {buscando?'Buscando…':'Buscar cadastro'}</button><button type="button" disabled={!nome.trim()||!atividade.trim()} onClick={adicionar} className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><Plus size={15}/> Adicionar parceiro</button></div>
  {aviso&&<p role="status" className="text-xs text-slate-600">{aviso}</p>}
  {resultados.map(p=><button type="button" key={p.id} onClick={()=>{setNome(p.nome);setAtividade(p.categoria==='outro'?atividade:p.categoria);setSelecionado(p);setResultados([])}} className="block w-full rounded-lg border bg-white p-2 text-left text-sm">{p.nome} · {p.categoria}</button>)}
 </section>
}
