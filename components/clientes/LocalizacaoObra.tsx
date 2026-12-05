'use client'
import {useState} from 'react'
import {MapPin,Navigation,Share2,Copy} from 'lucide-react'
import {dadosLocalizacaoObra} from '@/lib/enderecoObra'
type ObraLocal={endereco?:string|null;numero_endereco?:string|null;cep?:string|null;complemento?:string|null;cidade?:string|null;bairro?:string|null;uf?:string|null;observacoes?:string|null}
export default function LocalizacaoObra({obra}:{obra:ObraLocal}){
 const [mensagem,setMensagem]=useState('')
 const local=dadosLocalizacaoObra(obra)
 async function copiar(){
  if(!local.url)return
  try{await navigator.clipboard.writeText(local.url);setMensagem('Link da localização copiado.')}
  catch{setMensagem('Copie o link no campo abaixo.')}
 }
 async function compartilhar(){
  if(!local.url)return
  if(navigator.share){
   try{await navigator.share({title:'Localização da obra',url:local.url});return}
   catch(e){if(e instanceof Error&&e.name==='AbortError')return}
  }
  await copiar()
 }
 return <section className="mt-3 min-w-0 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
  <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-800"><MapPin size={16}/> Localização da obra</h3>
  <p className="break-words text-xs text-slate-600">{local.endereco||'Endereço não cadastrado'}{obra.complemento?' · '+obra.complemento:''}</p>
  {local.coordenadas?<p className="break-all text-xs font-semibold text-emerald-700">GPS registrado: {local.coordenadas}</p>:<p className="text-xs text-amber-800">{local.url?'Sem GPS registrado. A rota usa o endereço e pode ser aproximada.':'Sem ponto ou endereço suficiente para navegação.'}</p>}
  {local.url&&<><div className="flex flex-wrap gap-2">
   <a href={local.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 rounded-lg border bg-white px-3 py-2 text-xs font-bold text-blue-700"><MapPin size={15}/> Google Maps</a>
   <a href={local.rota!} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 rounded-lg border bg-white px-3 py-2 text-xs font-bold text-blue-700"><Navigation size={15}/> Como chegar</a>
   <button type="button" onClick={()=>void compartilhar()} className="inline-flex min-h-11 items-center gap-1 rounded-lg border bg-white px-3 py-2 text-xs font-bold text-blue-700"><Share2 size={15}/> Compartilhar</button>
   <button type="button" onClick={()=>void copiar()} className="inline-flex min-h-11 items-center gap-1 rounded-lg border bg-white px-3 py-2 text-xs font-bold text-blue-700"><Copy size={15}/> Copiar link</button>
  </div>
  <a href={'https://wa.me/?text='+encodeURIComponent(local.url)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg border bg-white px-3 py-2 text-xs font-semibold text-emerald-800">Enviar pelo WhatsApp</a>
  {mensagem&&<div><p role="status" className="text-xs text-slate-600">{mensagem}</p><input readOnly value={local.url} onFocus={e=>e.target.select()} aria-label="Link da localização da obra" className="mt-1 w-full min-w-0 rounded border p-2 text-xs"/></div>}</>}
 </section>
}
