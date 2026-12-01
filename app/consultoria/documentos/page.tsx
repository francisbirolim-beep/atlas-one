'use client'
import {useState} from 'react'
import Link from 'next/link'
import {tokenAtual} from '@/lib/auth'
import {dataBrasilia} from '@/lib/contabilidade/prazos'
type Nota={id:string;numero:string|null;serie:string|null;chave_acesso:string|null;data_emissao:string|null;fornecedor_nome:string|null;valor_total:number|null;status:string;origem_entrada:string}
type Resposta={notas:Nota[];total:number|null;semData?:number|null;fonte:string;mensagem:string}
export default function DocumentosFiscais(){
 const hoje=dataBrasilia(),[inicio,setInicio]=useState(hoje.slice(0,4)+'-01-01'),[fim,setFim]=useState(hoje),[direcao,setDirecao]=useState('entrada'),[resultado,setResultado]=useState<Resposta|null>(null),[pagina,setPagina]=useState(0),[erro,setErro]=useState(''),[ocupado,setOcupado]=useState(false)
 async function consultar(p=0){
  setOcupado(true);setErro('');setResultado(null)
  try{
   const token=await tokenAtual();if(!token)throw Error('Sessão expirada.')
   const params=new URLSearchParams({inicio,fim,direcao,pagina:String(p)})
   const r=await fetch('/api/consultoria/documentos?'+params,{headers:{Authorization:'Bearer '+token},cache:'no-store'})
   const j=await r.json();if(!r.ok)throw Error(j.erro||'Consulta indisponível.')
   setResultado(j);setPagina(p)
  }catch(e){setErro(e instanceof Error?e.message:'Falha ao consultar.')}finally{setOcupado(false)}
 }
 return <main className="mx-auto max-w-6xl space-y-4 p-3 md:p-6 text-slate-900"><header className="rounded-xl border bg-white p-4"><h1 className="text-xl font-bold">Central de documentos fiscais</h1><p className="text-sm">Consulta por data de emissão · somente leitura · registros da empresa autenticada.</p><Link href="/consultoria/implantacao" className="text-sm text-blue-700 underline">Implantação e pendências</Link></header>
 <section className="rounded-xl border bg-white p-4"><p className="text-sm text-amber-900">Distribuição SEFAZ, documentos emitidos, NFS-e, NFC-e e CT-e externos: pendentes de integração e autorização. O cadastro de compras disponível não representa todas as notas do CNPJ. Não informe credenciais aqui.</p><div className="mt-3 flex flex-wrap items-end gap-3">
 <label className="text-sm">De <input className="block rounded border p-2" type="date" value={inicio} disabled={ocupado} onChange={e=>{setInicio(e.target.value);setResultado(null)}}/></label><label className="text-sm">Até <input className="block rounded border p-2" type="date" value={fim} disabled={ocupado} onChange={e=>{setFim(e.target.value);setResultado(null)}}/></label><label className="text-sm">Direção <select className="block rounded border p-2" value={direcao} disabled={ocupado} onChange={e=>{setDirecao(e.target.value);setResultado(null)}}><option value="entrada">Recebidas</option><option value="saida">Emitidas</option></select></label><button disabled={ocupado} onClick={()=>void consultar()} className="rounded bg-blue-700 px-4 py-2 font-semibold text-white">{ocupado?'Consultando…':'Consultar período'}</button></div></section>
 {erro&&<p role="alert" className="rounded bg-red-50 p-3 text-red-800">{erro}</p>}{resultado&&<section className="rounded-xl border bg-white p-4"><h2 className="font-bold">{resultado.total===null?'Fonte pendente':resultado.total+' registros encontrados no Atlas'}</h2><p className="text-sm">{resultado.mensagem}</p>{resultado.semData!=null&&resultado.semData>0&&<p className="text-sm text-amber-900">{resultado.semData} documentos sem data de emissão no cadastro geral; não atribuídos ao período.</p>}
 {resultado.notas.length>0&&<div className="mt-3 overflow-x-auto"><table className="w-full min-w-[660px] text-left text-xs"><thead><tr>{['Nota / série','Emissão','Fornecedor','Valor','Situação','Origem'].map(x=><th key={x} className="border-b p-2">{x}</th>)}</tr></thead><tbody>{resultado.notas.map(n=><tr key={n.id} className="border-b"><td className="p-2">{n.numero||'Não informado'} / {n.serie||'—'}</td><td className="p-2">{n.data_emissao?new Date(n.data_emissao).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Não informada'}</td><td className="p-2">{n.fornecedor_nome||'Não informado'}</td><td className="p-2">{n.valor_total==null?'Não apurado':Number(n.valor_total).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</td><td className="p-2">{n.status}</td><td className="p-2">{n.origem_entrada}</td></tr>)}</tbody></table></div>}
 <div className="mt-3 flex gap-3">{pagina>0&&<button disabled={ocupado} onClick={()=>void consultar(pagina-1)} className="rounded border p-2 text-sm">Anterior</button>}{resultado.total!=null&&(pagina+1)*50<resultado.total&&<button disabled={ocupado} onClick={()=>void consultar(pagina+1)} className="rounded border p-2 text-sm">Próxima página</button>}</div></section>}
 <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Próximos passos</h2><p className="text-sm">Conferir os documentos no módulo de compras, completar informações por competência e utilizar o comparador manual. Apuração automática por nota e recuperação externa não estão habilitadas.</p><div className="mt-2 flex flex-wrap gap-3 text-sm text-blue-700"><Link href="/compras/notas">Notas de entrada</Link><Link href="/contabilidade/simulador">Comparar regimes</Link></div></section></main>
}
