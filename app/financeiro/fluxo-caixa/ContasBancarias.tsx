'use client'
import { useState } from 'react'
import { Landmark } from 'lucide-react'
import {tokenAtual} from '@/lib/auth'

export type ContaBancaria={id:string;nome:string;tipo:string;banco:string|null;saldo_inicial:number;data_saldo_inicial:string;ativa:boolean;entradas:number;saidas:number;saldo_atual:number}
const money=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v||0)
const campo='w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm'

export async function chamarMovimento(corpo:object){
 const token=await tokenAtual()
 if(!token)throw Error('Faça login novamente.')
 const r=await fetch('/api/financeiro/movimentos-conta',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(corpo)})
 const j=await r.json().catch(()=>({}))
 if(!r.ok)throw Error(j.error||'Falha ao salvar.')
}
export async function chamarContas(corpo:object){
 const token=await tokenAtual()
 if(!token)throw Error('Faça login novamente.')
 const r=await fetch('/api/financeiro/contas-bancarias',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(corpo)})
 const j=await r.json().catch(()=>({}))
 if(!r.ok)throw Error(j.error||'Falha ao salvar.')
}
export default function ContasBancarias({contas,onMudou}:{contas:ContaBancaria[];onMudou:()=>void}){
 const [aberto,setAberto]=useState(false)
 const [f,setF]=useState({nome:'',tipo:'banco',banco:'',saldo_inicial:'',data_saldo_inicial:new Date().toISOString().slice(0,10)})
 const [erro,setErro]=useState('')
 const [salvando,setSalvando]=useState(false)
 async function salvar(){
  setErro('');setSalvando(true)
  try{await chamarContas({acao:'criar',...f,saldo_inicial:Number(f.saldo_inicial.replace(',','.')||0)});setAberto(false);setF(p=>({...p,nome:'',banco:'',saldo_inicial:''}));onMudou()}
  catch(e){setErro(e instanceof Error?e.message:'Falha ao salvar.')}
  finally{setSalvando(false)}
 }
 const [lan,setLan]=useState(false)
 const [m,setM]=useState({tipo:'saida',data:new Date().toISOString().slice(0,10),descricao:'',valor:'',conta_id:'',conta_destino_id:''})
 const [chave,setChave]=useState(()=>crypto.randomUUID())
 const [erroM,setErroM]=useState('')
 async function lancar(){
  setErroM('');setSalvando(true)
  try{await chamarMovimento({acao:'criar',...m,chave,valor:Number(m.valor.replace(',','.'))});setLan(false);setM(p=>({...p,descricao:'',valor:''}));setChave(crypto.randomUUID());onMudou()}
  catch(e){setErroM(e instanceof Error?e.message:'Falha ao salvar.')}
  finally{setSalvando(false)}
 }
 return <section className="rounded-xl border bg-white p-4"><div className="flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-bold"><Landmark size={18}/>Bancos e saldos</h2>
  <button onClick={()=>setAberto(a=>!a)} className="rounded-lg border px-3 py-2 text-xs font-bold">{aberto?'Fechar':'Nova conta'}</button></div>
  {aberto&&<div className="mt-3 space-y-2">
   <input aria-label="Nome da conta" placeholder="Nome (ex.: Itaú PJ)" value={f.nome} onChange={e=>setF({...f,nome:e.target.value})} className={campo}/>
   <select aria-label="Tipo" value={f.tipo} onChange={e=>setF({...f,tipo:e.target.value})} className={campo}><option value="banco">Banco</option><option value="caixa">Caixa</option><option value="cartao">Cartão</option><option value="outro">Outro</option></select>
   <input aria-label="Banco" placeholder="Banco (opcional)" value={f.banco} onChange={e=>setF({...f,banco:e.target.value})} className={campo}/>
   <input aria-label="Saldo inicial" inputMode="decimal" placeholder="Saldo inicial (R$)" value={f.saldo_inicial} onChange={e=>setF({...f,saldo_inicial:e.target.value})} className={campo}/>
   <label className="block text-xs font-semibold text-slate-600">Data de corte do saldo inicial<input type="date" value={f.data_saldo_inicial} onChange={e=>setF({...f,data_saldo_inicial:e.target.value})} className={'mt-1 '+campo}/></label>
   {erro&&<p role="alert" className="text-xs text-red-700">{erro}</p>}
   <button disabled={salvando} onClick={()=>void salvar()} className="w-full rounded-xl bg-blue-700 px-3 py-3 text-sm font-bold text-white disabled:opacity-60">{salvando?'Salvando...':'Salvar conta'}</button>
  </div>}
  {contas.length>0&&<div className="mt-3"><button onClick={()=>setLan(a=>!a)} className="w-full rounded-lg border px-3 py-2 text-xs font-bold">{lan?'Fechar lançamento':'Novo lançamento manual / transferência'}</button>
   {lan&&<div className="mt-2 space-y-2">
    <select aria-label="Tipo do lançamento" value={m.tipo} onChange={e=>setM({...m,tipo:e.target.value})} className={campo}><option value="saida">Saída (tarifa, despesa avulsa)</option><option value="entrada">Entrada (aporte, rendimento)</option><option value="transferencia">Transferência entre contas</option></select>
    <select aria-label="Conta" value={m.conta_id} onChange={e=>setM({...m,conta_id:e.target.value})} className={campo}><option value="">{m.tipo==='transferencia'?'Conta de origem':'Conta'}</option>{contas.map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select>
    {m.tipo==='transferencia'&&<select aria-label="Conta de destino" value={m.conta_destino_id} onChange={e=>setM({...m,conta_destino_id:e.target.value})} className={campo}><option value="">Conta de destino</option>{contas.filter(c=>c.id!==m.conta_id).map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select>}
    <input aria-label="Descrição" placeholder="Descrição" value={m.descricao} onChange={e=>setM({...m,descricao:e.target.value})} className={campo}/>
    <input aria-label="Valor" inputMode="decimal" placeholder="Valor (R$)" value={m.valor} onChange={e=>setM({...m,valor:e.target.value})} className={campo}/>
    <input type="date" aria-label="Data" value={m.data} onChange={e=>setM({...m,data:e.target.value})} className={campo}/>
    {erroM&&<p role="alert" className="text-xs text-red-700">{erroM}</p>}
    <button disabled={salvando} onClick={()=>void lancar()} className="w-full rounded-xl bg-blue-700 px-3 py-3 text-sm font-bold text-white disabled:opacity-60">{salvando?'Salvando...':'Lançar'}</button></div>}</div>}
  <ul className="mt-3 space-y-2">{contas.map(c=><li key={c.id} className="rounded-lg border p-3 text-sm"><div className="font-semibold">{c.nome}</div>
   <div className="text-[11px] text-slate-500">Saldo inicial {money(c.saldo_inicial)} em {c.data_saldo_inicial.split('-').reverse().join('/')}</div>
   <div className="mt-1 text-lg font-bold tabular-nums">{money(c.saldo_atual)}</div>
   <div className="text-[11px] text-slate-500">+{money(c.entradas)} / −{money(c.saidas)} (baixas vinculadas)</div></li>)}
   {!contas.length&&<li className="text-sm text-slate-500">Nenhuma conta cadastrada.</li>}</ul>
  <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs font-semibold text-amber-800">O saldo considera só baixas vinculadas à conta, a partir da data de corte. Baixas sem vínculo não entram.</p>
 </section>
}
