'use client'
import { useEffect, useState, type FormEvent } from 'react'
import { tokenAtual, usuarioAtual } from '@/lib/auth'
import Link from 'next/link'

const areas=['Tributária','Contábil','RH','Financeira','Gestão','Outras']
const situacoes=['Pendente','Em análise','Validado']
const hoje=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
type Registro={id:string;data:string;competencia:string;area:string;situacao:string;assunto:string;informacao:string;fonte:string;acao:string;origem:string;autor:string;criadoEm:string}
const inicial=()=>({data:hoje(),competencia:hoje().slice(0,7),area:'Tributária',situacao:'Pendente',assunto:'',informacao:'',fonte:'',acao:''})
const campo='w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900'
export default function CentralConsultoria(){
 const [form,setForm]=useState(inicial),[registros,setRegistros]=useState<Registro[]>([]),[editar,setEditar]=useState(false),[master,setMaster]=useState(false)
 const [erro,setErro]=useState(''),[aviso,setAviso]=useState(''),[ocupado,setOcupado]=useState(false),[offset,setOffset]=useState(0),[mais,setMais]=useState(false)
 const [filtro,setFiltro]=useState('Todas')
 async function api(method='GET',body?:unknown,pagina=0){
   const token=await tokenAtual();if(!token)throw Error('Entre novamente no Atlas.')
   const res=await fetch('/api/consultoria/central?offset='+pagina,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'})
   const j=await res.json();if(!res.ok)throw Error(j.erro||'Falha na consulta.');return j
 }
 async function carregar(pagina=0){
   setOcupado(true);setErro('')
   try{const j=await api('GET',undefined,pagina);setRegistros(pagina?r=>[...r,...j.registros]:j.registros);setEditar(j.editar);setOffset(pagina);setMais(j.mais)}
   catch(e){setErro(e instanceof Error?e.message:'Falha ao consultar.')}
   finally{setOcupado(false)}
 }
 useEffect(()=>{void carregar();void usuarioAtual().then(u=>setMaster(u?.role==='master'))},[])
 async function salvar(e:FormEvent){
   e.preventDefault();setOcupado(true);setErro('');setAviso('')
   try{await api('POST',form);setForm({...inicial(),area:form.area});setAviso('Registro salvo no histórico.');await carregar()}
   catch(e){setErro(e instanceof Error?e.message:'Falha ao salvar.')}
   finally{setOcupado(false)}
 }
 const alterar=(k:keyof ReturnType<typeof inicial>,v:string)=>setForm(f=>({...f,[k]:v}))
 return <main className="mx-auto max-w-6xl space-y-4 p-3 md:p-6 text-slate-900">
  <header className="rounded-xl border bg-white p-4"><h1 className="text-xl font-bold">Central de Consultoria</h1><p className="text-sm text-slate-600">Acompanhamento semanal · quarta-feira · histórico por competência</p>{master&&<nav className="mt-3 flex flex-wrap gap-3 text-sm text-blue-700"><Link href="/consultoria/documentos">Documentos fiscais</Link><Link href="/consultoria/implantacao" className="font-semibold">Implantação e pendências</Link><Link href="/relatorios/esquadrifacio/book?consultoria=1">Gerar caderno / PDF</Link><Link href="/contabilidade">Central Contábil</Link><Link href="/consultoria/validacao">Validação contábil</Link><Link href="/consultoria/especialistas">Especialistas</Link><Link href="/consultoria/alertas">Monitoramento</Link><Link href="/consultoria/prazos">Prazos</Link><Link href="/contabilidade/simulador">Simulador</Link></nav>}{master&&<Link href="/consultoria" className="mt-2 inline-block text-sm text-blue-700 underline">Abrir caderno histórico protegido</Link>}</header>
  <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Áreas de acompanhamento</h2><div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3">{areas.map(area=><button type="button" key={area} onClick={()=>{setFiltro(area);alterar('area',area)}} className="rounded-lg border bg-slate-50 p-3 text-left text-sm font-semibold">{area}</button>)}</div></section>
  <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Integrações e simulador tributário</h2><p className="mt-2 text-sm text-slate-600">A Central Contábil consulta fontes do Atlas, registra complementos e compara cenários manuais. A distribuição fiscal externa, os créditos e o motor de apuração permanecem pendentes de homologação. Nenhum valor fiscal é lançado por esta tela.</p></section>
  {erro&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">{erro}</p>}
  {aviso&&<p role="status" className="rounded-lg border bg-white p-3">{aviso}</p>}
  {editar&&<form onSubmit={salvar} className="space-y-3 rounded-xl border bg-white p-4">
   <h2 className="font-bold">Registrar acompanhamento</h2><p className="text-xs text-slate-600">Informe a fonte e a evidência. Registros são preservados; correções devem ser registradas como nova entrada. Não inclua dados pessoais de RH, credenciais ou informações de saúde.</p>
   <div className="grid gap-3 sm:grid-cols-2">{([['data','Data da reunião','date'],['competencia','Competência','month']] as const).map(([k,label,t])=><label key={k} className="text-sm">{label}<input required className={campo} type={t} value={form[k]} onChange={e=>alterar(k,e.target.value)}/></label>)}
   <label className="text-sm">Área<select className={campo} value={form.area} onChange={e=>alterar('area',e.target.value)}>{areas.map(x=><option key={x}>{x}</option>)}</select></label>
   <label className="text-sm">Situação<select className={campo} value={form.situacao} onChange={e=>alterar('situacao',e.target.value)}>{situacoes.map(x=><option key={x}>{x}</option>)}</select></label></div>
   <label className="block text-sm">Assunto<input required maxLength={160} className={campo} value={form.assunto} onChange={e=>alterar('assunto',e.target.value)}/></label>
   <label className="block text-sm">Informação / diagnóstico<textarea required maxLength={4000} className={campo} rows={4} value={form.informacao} onChange={e=>alterar('informacao',e.target.value)}/></label>
   <label className="block text-sm">Fonte / evidência<input required maxLength={500} className={campo} placeholder="Documento, referência ou responsável pela informação" value={form.fonte} onChange={e=>alterar('fonte',e.target.value)}/></label>
   <label className="block text-sm">Próxima ação e responsável<textarea maxLength={1500} rows={2} className={campo} value={form.acao} onChange={e=>alterar('acao',e.target.value)}/></label>
   <button disabled={ocupado} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Salvar registro</button>
  </form>}
  <section className="space-y-3 rounded-xl border bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Histórico de registros</h2><select aria-label="Filtrar área" className="rounded-lg border p-2 text-sm" value={filtro} onChange={e=>setFiltro(e.target.value)}>{['Todas',...areas].map(x=><option key={x}>{x}</option>)}</select><button disabled={ocupado} onClick={()=>void carregar()} className="rounded-lg border p-2 text-sm">Atualizar</button></div>
  {ocupado&&<p role="status" className="text-sm">Carregando...</p>}{!ocupado&&!registros.length&&!erro&&<p className="text-sm text-slate-600">Nenhum registro cadastrado.</p>}
  {registros.filter(r=>filtro==='Todas'||r.area===filtro).map(r=><article key={r.id} className="space-y-1 rounded-lg border p-3 text-sm break-words"><p className="font-bold">{r.assunto}</p><p className="text-xs text-slate-600">{r.area} · {r.competencia} · {r.data} · {r.situacao} · {r.origem}</p><p className="whitespace-pre-wrap">{r.informacao}</p><p>Fonte: {r.fonte}</p>{r.acao&&<p>Ação: {r.acao}</p>}<p className="text-xs text-slate-500">Registrado por {r.autor} · {new Date(r.criadoEm).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}</p></article>)}
  {mais&&<button disabled={ocupado} onClick={()=>void carregar(offset+20)} className="rounded-lg border p-2 text-sm">Carregar mais</button>}</section>
 </main>
}
