'use client'
import { fetchAutenticado } from '@/lib/fetchAutenticado'
import {useEffect,useRef,useState} from 'react'
import {supabase} from '@/lib/supabase'
import {fontesMunicipais} from '@/lib/fontesTerritoriais'
import {chaveTerritorio,nomeTerritorio,linkGoogleTerritorio} from '@/lib/territorioComercial'
const UFS='AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ')
type Registro={id:string;cidade:string;bairro:string;uf:string}
export default function ConferenciaTerritorio({cidade,bairro,ufSugerida,cep,onAlterarUf,onConfirmar}:{cidade:string;bairro:string;ufSugerida?:string;cep?:string;onAlterarUf?:(uf:string)=>void;onConfirmar:(cidade:string,bairro:string,uf:string)=>void}){
 const [uf,setUf]=useState('')
 const [listaOficial,setListaOficial]=useState<{uf:string;municipios:{id:string;nome:string}[]}|null>(null)
 const [ibgeIndisponivel,setIbgeIndisponivel]=useState(false)
 useEffect(()=>{
  if(!uf)return
  const abort=new AbortController()
  setIbgeIndisponivel(false)
  fetchAutenticado('/api/geocodificacao/municipios?uf='+uf,{signal:abort.signal})
   .then(async r=>{if(!r.ok)throw Error();return r.json()})
   .then(municipios=>{if(!abort.signal.aborted)setListaOficial({uf,municipios})})
   .catch(()=>{if(!abort.signal.aborted)setIbgeIndisponivel(true)})
  return ()=>abort.abort()
 },[uf])
 const oficial=listaOficial?.uf===uf?listaOficial.municipios.find(m=>chaveTerritorio(m.nome)===chaveTerritorio(cidade)):undefined
 const [referenciaBairro,setReferenciaBairro]=useState<{municipio:string;bairros:{id:string;nome:string}[]}|null>(null)
 useEffect(()=>{
  if(!oficial)return
  const abort=new AbortController()
  const municipio=oficial.id
  fetchAutenticado('/api/geocodificacao/municipios?bairros='+municipio,{signal:abort.signal})
   .then(async r=>{if(!r.ok)throw Error();return r.json()})
   .then(d=>{if(!abort.signal.aborted)setReferenciaBairro({municipio,bairros:d.bairros})})
   .catch(()=>{})
  return ()=>abort.abort()
 },[oficial?.id])
 const bairroReferencia=oficial&&referenciaBairro?.municipio===oficial.id?referenciaBairro.bairros:null
 const bairroEncontrado=bairroReferencia?.find(b=>chaveTerritorio(b.nome)===chaveTerritorio(bairro))
 const fontes=oficial?fontesMunicipais(oficial.id):[]
 const fonteBairro=fontes.find(f=>f.bairros?.some(n=>chaveTerritorio(n)===chaveTerritorio(bairro)))
 const [consultaPostal,setConsultaPostal]=useState<{chave:string;mensagem:string}|null>(null)
 const [consultandoPostal,setConsultandoPostal]=useState(false)
 const chavePostal=JSON.stringify([cep,cidade,bairro,uf])
 async function conferirPostal(){
  if(!cep||cep.replace(/\D/g,'').length!==8||consultandoPostal)return
  setConsultandoPostal(true)
  const chave=chavePostal
  try{
   const res=await fetchAutenticado('/api/geocodificacao/cep?cep='+encodeURIComponent(cep),{cache:'no-store'})
   const d=await res.json()
   if(!res.ok)throw Error()
   const cidadeOk=d.uf===uf&&chaveTerritorio(d.cidade)===chaveTerritorio(cidade)
   const bairroOk=!!d.bairro&&chaveTerritorio(d.bairro)===chaveTerritorio(bairro)
   setConsultaPostal({chave,mensagem:cidadeOk&&bairroOk?'Bairro e município correspondem ao CEP consultado ('+d.origem+').':!cidadeOk?'CEP diverge da cidade ou UF informada.':!d.bairro?'CEP genérico, sem bairro confirmado.':'Bairro diverge do CEP consultado: '+d.bairro+'. Confira a prefeitura.'})
  }catch{setConsultaPostal({chave,mensagem:'Consulta postal indisponível ou CEP não encontrado. Confira manualmente.'})}
  finally{setConsultandoPostal(false)}
 }
 const cidadeDivergente=!!cidade.trim()&&listaOficial?.uf===uf&&!oficial

 const [registro,setRegistro]=useState<Registro|null>(null)
 const [situacao,setSituacao]=useState<'inicial'|'buscando'|'novo'|'encontrado'|'erro'>('inicial')
 const [salvando,setSalvando]=useState(false)
 const [mensagem,setMensagem]=useState('')
 const chaveAtual=JSON.stringify([cidade,bairro,uf])
 const chaveRef=useRef(chaveAtual)
 chaveRef.current=chaveAtual
 useEffect(()=>{setUf(ufSugerida||'')},[ufSugerida])
 useEffect(()=>{
  setRegistro(null);setMensagem('');setSituacao('inicial')
  if(!cidade.trim()||!uf)return
  let ativo=true
  setSituacao('buscando')
  const timer=setTimeout(async()=>{
   try{
    const {data,error}=await supabase.from('territorios_comerciais').select('id,cidade,bairro,uf').eq('uf',uf).eq('cidade_chave',chaveTerritorio(cidade)).eq('bairro_chave',chaveTerritorio(bairro)).maybeSingle()
    if(!ativo)return
    if(error){setSituacao('erro');return}
    setRegistro(data as Registro|null);setSituacao(data?'encontrado':'novo')
   }catch{if(ativo)setSituacao('erro')}
  },350)
  return ()=>{ativo=false;clearTimeout(timer)}
 },[cidade,bairro,uf])
 async function confirmar(){
  if(salvando||!uf||!cidade.trim()||cidadeDivergente||!oficial)return
  if(registro){
   if(registro.uf!==uf||chaveTerritorio(registro.cidade)!==chaveTerritorio(cidade)||chaveTerritorio(registro.bairro)!==chaveTerritorio(bairro))return
   onConfirmar(registro.cidade,registro.bairro,uf);setMensagem('Cadastro territorial selecionado.');return
  }
  setSalvando(true);setMensagem('')
  try{
   const {error}=await supabase.from('territorios_comerciais').insert({cidade:oficial?.nome||nomeTerritorio(cidade),bairro:nomeTerritorio(bairro),uf})
   if(error&&error.code!=='23505')throw error
   const {data,error:consulta}=await supabase.from('territorios_comerciais').select('id,cidade,bairro,uf').eq('uf',uf).eq('cidade_chave',chaveTerritorio(cidade)).eq('bairro_chave',chaveTerritorio(bairro)).single()
   if(consulta||!data)throw consulta||Error('Cadastro não localizado')
   if(chaveRef.current!==chaveAtual)return
   setRegistro(data);setSituacao('encontrado');onConfirmar(data.cidade,data.bairro,uf);setMensagem('Cadastro territorial confirmado.')
  }catch{setMensagem('Não foi possível cadastrar. O endereço pode ser salvo normalmente.')}
  finally{setSalvando(false)}
 }
 return <div className="my-2 space-y-2 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700">
  <p className="font-semibold">Conferência de cidade e bairro</p>
  <label className="flex flex-wrap items-center gap-2">UF<select value={uf} onChange={e=>{setUf(e.target.value);onAlterarUf?.(e.target.value)}} className="rounded border p-2"><option value="">Selecione</option>{UFS.map(x=><option key={x}>{x}</option>)}</select></label>
  <p role="status">{situacao==='encontrado'?'Localidade já cadastrada no Atlas.':situacao==='novo'?'Localidade ainda não cadastrada. Confirme o nome antes de cadastrar.':situacao==='buscando'?'Consultando cadastro…':situacao==='erro'?'Cadastro territorial indisponível. Continue com o endereço manual.':'Confira a cidade e o estado. O bairro pode ficar vazio em área rural.'}</p>
  {uf&&cidade.trim()&&<p role="status">{oficial?'Município conferido no IBGE: '+oficial.nome+' (código '+oficial.id+').':cidadeDivergente?'Município não encontrado nessa UF pelo IBGE. Confira a cidade e o estado.':ibgeIndisponivel?'IBGE indisponível. O endereço pode ser salvo sem confirmação territorial.':'Consultando município no IBGE…'}</p>}
  {(situacao==='novo'||situacao==='encontrado')&&!cidadeDivergente&&oficial&&<button type="button" disabled={salvando} onClick={()=>void confirmar()} className="rounded border border-blue-200 px-3 py-2 font-semibold text-blue-700">{salvando?'Cadastrando…':situacao==='novo'?'Confirmar e cadastrar localidade':'Usar cadastro existente'}</button>}
  {fonteBairro&&<p role="status" className="font-semibold text-emerald-800">Criação do bairro documentada em fonte municipal: {fonteBairro.titulo}. Não confirma o endereço exato.</p>}
  {cep?.replace(/\D/g,'').length===8&&<button type="button" onClick={()=>void conferirPostal()} disabled={consultandoPostal} className="rounded border px-3 py-2 text-blue-700">{consultandoPostal?'Consultando CEP…':'Conferir bairro pelo CEP'}</button>}
  {consultaPostal?.chave===chavePostal&&<p role="status">{consultaPostal.mensagem}</p>}
  {fontes.length>0&&<details className="rounded border p-2"><summary className="cursor-pointer font-semibold">Fontes municipais para conferência</summary><div className="mt-2 space-y-2">{fontes.map(f=><a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" className="block text-blue-700 underline">{f.titulo}</a>)}</div><p className="mt-2 text-slate-500">Referências documentais, não uma sincronização automática do cadastro municipal.</p></details>}
  {bairro.trim()&&!fonteBairro&&bairroReferencia&&<p role="status">{bairroEncontrado?'Bairro localizado na referência censitária IBGE 2022.':bairroReferencia.length?'Bairro não consta na referência censitária disponível; confira CEP ou prefeitura.':'Sem cobertura de bairros nesta referência; confirme localmente.'}</p>}
  {cidade.trim()&&uf&&<a href={linkGoogleTerritorio(cidade,uf,bairro)} target="_blank" rel="noopener noreferrer" className="inline-block rounded border px-3 py-2 font-semibold text-blue-700">Conferir cidade e bairro no Google Maps</a>}
  {oficial&&<a href={'/prospeccao?'+new URLSearchParams({uf,municipio:oficial.id}).toString()} target="_blank" rel="noopener noreferrer" className="inline-block rounded border px-3 py-2 font-semibold text-blue-700">Abrir mapa de {oficial.nome}</a>}
  {mensagem&&<p role="status">{mensagem}</p>}
  <p className="text-slate-500">Bairro: confirmação interna, não equivale à delimitação oficial. Confira o CEP ou a prefeitura quando necessário.</p>
 </div>
}
