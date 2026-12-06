'use client'
import {useState} from 'react'
import {supabase} from '@/lib/supabase'
import {usuarioAtual,tokenAtual} from '@/lib/auth'
type Vinculo={vendedor_id:string|null;vendedor_nome:string;origem:string;registrado_em:string}
type Usuario={id:string;nome:string;cargo?:string|null}
export default function ResponsavelComercialObra({obraId,clienteId}:{obraId:string;clienteId:string}){
 const [aberto,setAberto]=useState(false),[ocupado,setOcupado]=useState(false)
 const [vinculo,setVinculo]=useState<Vinculo|null>(null),[usuarios,setUsuarios]=useState<Usuario[]>([])
 const [escolhido,setEscolhido]=useState(''),[erro,setErro]=useState(''),[master,setMaster]=useState(false)
 async function consultar(){
  setOcupado(true);setErro('');setVinculo(null);setUsuarios([]);setEscolhido('')
  try{
   const u=await usuarioAtual()
   if(!u)throw Error('Sessão inválida.')
   setMaster(u.role==='master')
   if(u.role==='master'){
    const token=await tokenAtual()
    const r=await fetch('/api/comercial/vendedor-obra?'+new URLSearchParams({obraId,clienteId}),{headers:{Authorization:'Bearer '+token},cache:'no-store'})
    const d=await r.json();if(!r.ok)throw Error(d.error)
    setVinculo(d.vinculo);setUsuarios(d.usuarios)
   }else{
    const r=await supabase.from('obra_responsavel_comercial').select('vendedor_id,vendedor_nome,origem,registrado_em').eq('obra_id',obraId).maybeSingle()
    if(r.error)throw r.error
    setVinculo(r.data as Vinculo|null)
   }
  }catch{setErro('Não foi possível consultar o vínculo comercial com as permissões atuais.')}
  finally{setOcupado(false)}
 }
 async function salvar(){
  if(!escolhido||ocupado||!master)return
  const nome=usuarios.find(u=>u.id===escolhido)?.nome
  if(!nome||!window.confirm('Confirmar '+nome+' como responsável comercial desta obra? O vínculo inicial não será sobrescrito.'))return
  setOcupado(true);setErro('')
  try{
   const token=await tokenAtual()
   const r=await fetch('/api/comercial/vendedor-obra',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({obraId,clienteId,vendedorId:escolhido})})
   const d=await r.json();if(!r.ok)throw Error(d.error)
   await consultar()
  }catch(e){setErro(e instanceof Error?e.message:'Falha no cadastro.')}
  finally{setOcupado(false)}
 }
 return <section className="mt-2 rounded-xl border bg-white p-3 text-xs">
  <button type="button" aria-expanded={aberto} onClick={()=>{setAberto(!aberto);if(!aberto)void consultar()}} className="font-bold text-blue-700">Responsável comercial da obra {aberto?'▴':'▾'}</button>
  {aberto&&<div className="mt-2 space-y-2">
   {ocupado&&<p role="status">Consultando…</p>}
   {erro&&<p role="alert" className="text-red-700">{erro}</p>}
   {vinculo&&<p><strong>{vinculo.vendedor_nome}</strong> · {vinculo.origem==='prospeccao'?'Prospecção de origem':'Confirmado pelo Master'}</p>}
   {!ocupado&&!erro&&!vinculo&&(master?<><p>Sem responsável comercial confirmado. Selecione o vendedor real, não quem cadastrou o orçamento.</p><select aria-label="Vendedor responsável" value={escolhido} onChange={e=>setEscolhido(e.target.value)} className="w-full rounded border p-2"><option value="">Selecionar usuário comercial</option>{usuarios.map(u=><option key={u.id} value={u.id}>{u.nome}{u.cargo?' · '+u.cargo:''}</option>)}</select><button type="button" disabled={!escolhido||ocupado} onClick={()=>void salvar()} className="rounded border px-3 py-2 font-semibold text-blue-700 disabled:opacity-50">Confirmar vínculo inicial</button><p className="text-slate-500">Não gera comissão nem altera a autoria das propostas anteriores.</p></>:<p>Vínculo não disponível para este usuário. Consulte o Master.</p>)}
  </div>}
 </section>
}
