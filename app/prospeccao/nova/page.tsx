'use client'

import { fetchAutenticado } from '@/lib/fetchAutenticado'
import { useState } from 'react'
import ConferenciaTerritorio from '@/components/comercial/ConferenciaTerritorio'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Check, LocateFixed, MapPin } from 'lucide-react'
import { criarProspeccao, registrarInteracao, buscarProspeccao, type StatusProspeccao } from '@/lib/prospeccao'
import SeletorFotosLocal from '@/components/prospeccao/SeletorFotosLocal'
import { enviarFotoProspeccao } from '@/lib/prospeccaoFotos'
import { escolherCepPorFaixa, type OpcaoCep } from '@/lib/geocodificacaoCep'

const RESULTADOS: Array<{id:string; titulo:string; descricao:string; status:StatusProspeccao; proxima?:string}> = [
  {id:'identificada',titulo:'Só identifiquei a obra',descricao:'Passei pelo local e apenas marquei.',status:'nova'},
  {id:'ninguem',titulo:'Não encontrei ninguém',descricao:'Não havia ninguém na obra.',status:'tentando_contato',proxima:'Retornar à obra'},
  {id:'conversa',titulo:'Conversei com alguém',descricao:'Falei com alguém no local.',status:'contato_realizado'},
  {id:'contato',titulo:'Consegui contato',descricao:'Obtive telefone ou outro contato.',status:'contato_realizado'},
  {id:'retornar',titulo:'Preciso retornar',descricao:'É necessário fazer uma nova visita.',status:'aguardando_retorno',proxima:'Retornar à obra'},
  {id:'oportunidade',titulo:'Virou oportunidade',descricao:'Há potencial comercial para orçamento.',status:'oportunidade_qualificada'},
  {id:'sem_interesse',titulo:'Sem interesse',descricao:'Sem interesse comercial no momento.',status:'sem_interesse'},
]

export default function NovaProspeccaoPage(){
  const router=useRouter()
  const [numero,setNumero]=useState('')
  const [cidade,setCidade]=useState('')
  const [ufTerritorio,setUfTerritorio]=useState('')
  const [territorioConfirmado,setTerritorioConfirmado]=useState<{cidade:string;bairro:string;uf:string}|null>(null)
  const [bairro,setBairro]=useState('')
  const [cep,setCep]=useState('')
  const [cepOpcoes,setCepOpcoes]=useState<OpcaoCep[]>([])
  const [consultandoCep,setConsultandoCep]=useState(false)
  const [endereco,setEndereco]=useState('')
  const [observacoes,setObservacoes]=useState('')
  const [resultado,setResultado]=useState('identificada')
  const [latitude,setLatitude]=useState<number|null>(null)
  const [longitude,setLongitude]=useState<number|null>(null)
  const [precisao,setPrecisao]=useState<number|null>(null)
  const [capturando,setCapturando]=useState(false)
  const [salvando,setSalvando]=useState(false)
  const [erro,setErro]=useState('')
  const [avisoEndereco,setAvisoEndereco]=useState('')
  const [fotos,setFotos]=useState<File[]>([])
  const [avisoFotos,setAvisoFotos]=useState('')
  const [registroCriadoId,setRegistroCriadoId]=useState<string|null>(null)

  async function buscarPeloCep(){
    if(cep.replace(/\D/g,'').length!==8){setAvisoEndereco('Informe um CEP com 8 dígitos.');return}
    setConsultandoCep(true)
    setAvisoEndereco('Consultando a base postal...')
    try{
      const resposta=await fetchAutenticado('/api/geocodificacao/cep?cep='+encodeURIComponent(cep))
      const dados=await resposta.json() as {cep?:string;rua?:string;bairro?:string;cidade?:string;uf?:string;error?:string}
      if(!resposta.ok) throw new Error(dados.error||'CEP não encontrado.')
      setCep(dados.cep||cep)
      if(dados.rua) setEndereco(dados.rua)
      if(dados.bairro) setBairro(dados.bairro)
      if(dados.cidade) setCidade(dados.cidade)
      setUfTerritorio(dados.uf||'');setTerritorioConfirmado(null)
      setAvisoEndereco('CEP consultado na base postal. Confira o número e os dados da obra.')
    }catch(e){
      setAvisoEndereco(e instanceof Error?e.message:'Falha na consulta do CEP.')
    }finally{setConsultandoCep(false)}
  }

  async function preencherEndereco(lat:number,lon:number){
    setAvisoEndereco('Identificando cidade, bairro e rua...')
    try{
      const response=await fetchAutenticado(`/api/geocodificacao/reversa?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`)
      if(!response.ok) throw new Error('geocodificacao')
      const dados=await response.json() as {cidade?:string;uf?:string;bairro?:string;rua?:string;numero?:string;cep?:string;cepOrigem?:string|null;cepAviso?:string;cepOpcoes?:OpcaoCep[]}
      if(dados.cidade) setCidade(dados.cidade)
      setUfTerritorio(dados.uf||'');setTerritorioConfirmado(null)
      if(dados.bairro) setBairro(dados.bairro)
      if(dados.rua) setEndereco(dados.rua)
      if(dados.numero) setNumero(dados.numero)
      setCep(dados.cep||'');setCepOpcoes(dados.cep?[]:(dados.cepOpcoes||[]))
      setAvisoEndereco(dados.cepAviso||'GPS capturado. Confira o endereço antes de salvar.')
    }catch{
      setAvisoEndereco('Localização salva. Não foi possível preencher o endereço automaticamente; você pode completar manualmente.')
    }
  }

  function capturarLocalizacao(){
    if(!navigator.geolocation){setErro('Este aparelho não disponibiliza localização.');return}
    setCapturando(true);setErro('');setAvisoEndereco('')
    navigator.geolocation.getCurrentPosition(async pos=>{
      const lat=pos.coords.latitude
      const lon=pos.coords.longitude
      setLatitude(lat);setLongitude(lon);setPrecisao(pos.coords.accuracy)
      await preencherEndereco(lat,lon)
      setCapturando(false)
    },()=>{setErro('Não foi possível obter a localização. Autorize o GPS e tente novamente.');setCapturando(false)},{enableHighAccuracy:true,timeout:15000,maximumAge:0})
  }

  async function salvar(e:React.FormEvent){
    e.preventDefault()
    if(salvando)return
    setErro('')
    setSalvando(true)
    try{
      let id=registroCriadoId
      if(!id){
        const escolha=RESULTADOS.find(r=>r.id===resultado) || RESULTADOS[0]
        const identificacao=[endereco.trim(),numero.trim()].filter(Boolean).join(', ') || `Obra ${numero.trim()||'identificada em campo'}`
        const r=await criarProspeccao({nome_cliente:identificacao,nome_obra:identificacao,cidade,bairro,uf:territorioConfirmado?.cidade===cidade&&territorioConfirmado?.bairro===bairro?territorioConfirmado.uf:undefined,cep,endereco:[endereco.trim(),numero.trim()].filter(Boolean).join(', '),latitude,longitude,precisao_m:precisao,observacoes,proxima_acao:escolha.proxima})
        if(!r.ok||!r.id)throw new Error(r.error||'Não foi possível salvar.')
        id=r.id
        setRegistroCriadoId(id)
        const dados=await buscarProspeccao(id)
        if(dados.prospeccao){
          await registrarInteracao(dados.prospeccao,{tipo:'visita',descricao:`Resultado da passagem: ${escolha.titulo}.${observacoes.trim()?` ${observacoes.trim()}`:''}`,status_novo:escolha.status,proxima_acao:escolha.proxima})
        }
      }

      const pendentes:File[]=[]
      const falhas:string[]=[]
      for(const arquivo of fotos){
        const envio=await enviarFotoProspeccao(id,arquivo)
        if(!envio.ok){pendentes.push(arquivo);falhas.push(`${arquivo.name}: ${envio.error||'Falha no envio'}`)}
      }
      if(falhas.length){
        setFotos(pendentes)
        throw new Error(`Prospecção salva, mas ${falhas.length} foto(s) não foram enviadas. Tente salvar novamente para reenviar apenas as pendentes. ${falhas[0]}`)
      }
      router.push(`/prospeccao/${id}`)
    }catch(error){
      setErro(error instanceof Error?error.message:'Não foi possível concluir o registro.')
    }finally{
      setSalvando(false)
    }
  }

  return <div className="min-h-screen bg-slate-50">
    <header className="sticky top-0 z-20 border-b bg-white/95 backdrop-blur"><div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3"><Link href="/prospeccao" className="rounded-xl border p-2 text-slate-600"><ArrowLeft size={18}/></Link><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-blue-600">Prospecção em campo</p><h1 className="font-bold text-slate-900">Registrar obra aqui</h1></div></div></header>
    <form onSubmit={salvar} className="mx-auto max-w-xl space-y-4 px-4 py-5 pb-32">
      <section className="rounded-2xl border bg-white p-4 shadow-sm"><div className="mb-3 flex items-center justify-between gap-3"><div className="flex items-center gap-2"><MapPin size={18} className="text-blue-600"/><div><h2 className="font-bold">Local da obra</h2><p className="text-xs text-slate-500">Use o GPS para preencher o endereço e complete só o que faltar.</p></div></div><button type="button" onClick={capturarLocalizacao} disabled={capturando} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 disabled:opacity-60"><LocateFixed size={15}/>{capturando?'Localizando...':'Usar localização'}</button></div>{latitude!=null&&longitude!=null&&<p className="mb-2 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700"><Check size={14}/>Localização capturada · precisão aproximada de {Math.round(precisao||0)} m</p>}{avisoEndereco&&<p className="mb-3 rounded-xl bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700">{avisoEndereco}</p>}<div className="grid gap-3 sm:grid-cols-2"><input value={cidade} onChange={e=>{setCidade(e.target.value);setUfTerritorio('');setTerritorioConfirmado(null)}} placeholder="Cidade" className="rounded-xl border px-3 py-3 text-sm"/><input value={bairro} onChange={e=>{setBairro(e.target.value);setTerritorioConfirmado(null)}} placeholder="Bairro" className="rounded-xl border px-3 py-3 text-sm"/><input value={endereco} onChange={e=>setEndereco(e.target.value)} placeholder="Rua / referência" className="rounded-xl border px-3 py-3 text-sm"/><input value={numero} onChange={e=>{setNumero(e.target.value);if(cepOpcoes.length&&!cep&&!cepOpcoes[0].rua){const c=escolherCepPorFaixa(cepOpcoes,e.target.value);if(c){setCep(c);setCepOpcoes([])}}}} inputMode="numeric" placeholder="Número do imóvel" className="rounded-xl border px-3 py-3 text-sm"/><input value={cep} onChange={e=>setCep(e.target.value)} inputMode="numeric" maxLength={9} placeholder="CEP (00000-000)" aria-label="CEP da obra" className="rounded-xl border px-3 py-3 text-sm sm:col-span-2"/>{cepOpcoes.length>0&&!cep&&<div className="grid gap-2 sm:col-span-2" role="group" aria-label="CEPs desta rua"><p className="text-xs font-semibold text-slate-600">{cepOpcoes[0].rua?'O nome está um pouco diferente nos Correios. É esta rua? Toque para usar o CEP:':'Esta rua tem mais de um CEP. Digite o número ou toque no CEP certo:'}</p>{cepOpcoes.map(o=><button key={o.cep} type="button" onClick={()=>{setCep(o.cep);if(o.rua&&o.bairro&&!bairro.trim())setBairro(o.bairro);if(o.rua)setAvisoEndereco('CEP confirmado por você. Confira o número do imóvel.');setCepOpcoes([])}} className="min-h-11 rounded-xl border px-3 py-2 text-left text-xs"><b>{o.cep}</b>{o.rua?' · '+o.rua:''}{o.complemento?' · '+o.complemento:''}{o.bairro?' · '+o.bairro:''}</button>)}</div>}<button type="button" disabled={consultandoCep||cep.replace(/\D/g,'').length!==8} onClick={()=>void buscarPeloCep()} className="rounded-xl border border-blue-300 bg-blue-50 px-3 py-2.5 text-xs font-bold text-blue-700 disabled:opacity-40 sm:col-span-2">{consultandoCep?'Consultando CEP...':'Consultar CEP e preencher endereço'}</button></div><ConferenciaTerritorio cidade={cidade} bairro={bairro} cep={cep} ufSugerida={ufTerritorio} onAlterarUf={uf=>{setUfTerritorio(uf);setTerritorioConfirmado(null)}} onConfirmar={(c,b,uf)=>{setCidade(c);setBairro(b);setUfTerritorio(uf);setTerritorioConfirmado({cidade:c,bairro:b,uf})}}/><textarea value={observacoes} onChange={e=>setObservacoes(e.target.value)} rows={3} placeholder="Observação rápida (opcional)" className="mt-3 w-full rounded-xl border px-3 py-3 text-sm"/></section>
      <section className="rounded-2xl border bg-white p-4 shadow-sm"><h2 className="mb-1 font-bold">Fotos do local</h2><p className="mb-3 text-xs text-slate-500">Fotografe a fachada, o acesso à obra e os pontos de referência para identificar o local na próxima visita.</p><SeletorFotosLocal arquivos={fotos} onChange={setFotos} onAviso={setAvisoFotos} disabled={salvando}/>{avisoFotos&&<p role="alert" className="mt-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{avisoFotos}</p>}</section>
      <section className="rounded-2xl border bg-white p-4 shadow-sm"><h2 className="font-bold">Resultado da passagem</h2><p className="mb-3 text-xs text-slate-500">Isso diferencia obra encontrada de visita ou contato realizado.</p><div className="space-y-2">{RESULTADOS.map(item=><button type="button" key={item.id} onClick={()=>setResultado(item.id)} className={`w-full rounded-xl border p-3 text-left transition ${resultado===item.id?'border-blue-600 bg-blue-50 ring-1 ring-blue-600':'bg-white'}`}><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-bold text-slate-900">{item.titulo}</p><p className="mt-0.5 text-xs text-slate-500">{item.descricao}</p></div><span className={`mt-1 h-4 w-4 rounded-full border ${resultado===item.id?'border-[5px] border-blue-600':'border-slate-300'}`}/></div></button>)}</div></section>
      {erro&&<p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{erro}</p>}
      <div className="fixed inset-x-0 bottom-[calc(4.3rem+env(safe-area-inset-bottom))] z-40 border-t bg-white/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0"><button disabled={salvando||capturando} className="mx-auto flex w-full max-w-xl items-center justify-center gap-2 rounded-xl bg-blue-600 py-3.5 text-sm font-bold text-white shadow-lg disabled:opacity-60"><Check size={17}/>{salvando?'Salvando...':'Salvar registro'}</button></div>
    </form>
  </div>
}
