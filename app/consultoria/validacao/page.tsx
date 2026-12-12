'use client'
import {useEffect,useState,type FormEvent} from 'react'
import Link from 'next/link'
import {tokenAtual} from '@/lib/auth'
import {requisitosFiscais,type RevisaoFiscal,type RequisitoFiscal,type SugestaoFiscal} from '@/lib/contabilidade/validacao'
export default function ValidacaoContabil(){
 const [registros,setRegistros]=useState<RevisaoFiscal[]>([]),[historico,setHistorico]=useState<RevisaoFiscal[]>([])
 const [sugestoes,setSugestoes]=useState<SugestaoFiscal[]>([]),[erroCadastro,setErroCadastro]=useState(false)
 const [campo,setCampo]=useState<RequisitoFiscal>('cnpj'),[valor,setValor]=useState(''),[evidencia,setEvidencia]=useState('')
 const [situacao,setSituacao]=useState<'Informado'|'Validado'>('Informado'),[confirmacao,setConfirmacao]=useState(false)
 const [ocupado,setOcupado]=useState(false),[pronto,setPronto]=useState(false),[erro,setErro]=useState(''),[aviso,setAviso]=useState('')
 async function api(m='GET',body?:unknown,c?:string){
  const token=await tokenAtual();if(!token)throw Error('Entre novamente.')
  const r=await fetch('/api/consultoria/validacao'+(c?'?campo='+c:''),{method:m,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'})
  const j=await r.json();if(!r.ok)throw Error(j.erro||'Falha na consulta.');return j
 }
 async function carregar(){setOcupado(true);setErro('');try{const j=await api();setRegistros(j.registros);setSugestoes(j.sugestoes||[]);setErroCadastro(j.erroCadastro===true);setPronto(true)}catch(e){setPronto(false);setErro(e instanceof Error?e.message:'Falha ao consultar.')}finally{setOcupado(false)}}
 useEffect(()=>{void carregar()},[])
 function escolher(c:RequisitoFiscal){const r=registros.find(x=>x.campo===c)||sugestoes.find(x=>x.campo===c);setCampo(c);setValor(r?.valor||'');setEvidencia(r?.evidencia||'');setSituacao('Informado');setConfirmacao(false);setHistorico([]);setAviso('')}
 async function verHistorico(){setOcupado(true);setErro('');try{setHistorico((await api('GET',undefined,campo)).registros)}catch(e){setErro(e instanceof Error?e.message:'Falha ao consultar.')}finally{setOcupado(false)}}
 async function salvar(e:FormEvent){e.preventDefault();setOcupado(true);setErro('');setAviso('');try{const j=await api('POST',{campo,valor,evidencia,situacao,confirmacao});setRegistros(r=>[...r.filter(x=>x.campo!==campo),j.registro]);setHistorico([]);setConfirmacao(false);setSituacao('Informado');setAviso('Revisão registrada.')}catch(e){setErro(e instanceof Error?e.message:'Falha ao salvar.')}finally{setOcupado(false)}}
 const classe='w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900'
 const validados=registros.filter(r=>r.situacao==='Validado').length
 return <main className="mx-auto max-w-5xl space-y-4 p-3 md:p-6 text-slate-900">
 <header className="rounded-xl border bg-white p-4"><h1 className="text-xl font-bold">Configuração e validação contábil</h1><p className="text-sm text-slate-600">Cadastro inicial · conferência com o contador · sem alterações fiscais automáticas</p><Link href="/contabilidade" className="text-sm text-blue-700 underline">Voltar à Central Contábil</Link></header>
 {erro&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{erro}</p>}
 {!pronto&&<button disabled={ocupado} onClick={()=>void carregar()} className="rounded-lg border bg-white p-3">Consultar cadastro</button>}
 {pronto&&<><section className="rounded-xl border bg-white p-4"><h2 className="font-bold">{validados} de {requisitosFiscais.length} requisitos validados</h2><p className="text-sm">A validação é registrada pelo responsável após conferência documental. Não equivale a autorização eletrônica da Receita.</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{requisitosFiscais.map(([id,n])=><button disabled={ocupado} type="button" key={id} onClick={()=>escolher(id)} className="rounded-lg border bg-slate-50 p-3 text-left"><strong className="block text-sm">{n}</strong><span className="text-xs">{registros.find(r=>r.campo===id)?.situacao||(sugestoes.some(x=>x.campo===id)?'Sugestão a conferir':'Pendente')}</span></button>)}</div></section>
  {erroCadastro&&<p role="status" className="text-sm">Cadastro da empresa indisponível para preenchimento automático; confira em Configurações.</p>}
 {sugestoes.some(x=>x.campo===campo)&&!registros.some(x=>x.campo===campo)&&<button type="button" disabled={ocupado} className="rounded-lg border bg-white p-3 text-sm text-blue-700" onClick={()=>escolher(campo)}>Carregar sugestão do cadastro · conferir antes de salvar</button>}
 <form onSubmit={salvar} className="space-y-3 rounded-xl border bg-white p-4">
 <h2 className="font-bold">{requisitosFiscais.find(r=>r[0]===campo)?.[1]}</h2><p className="text-sm">Documento esperado: {requisitosFiscais.find(r=>r[0]===campo)?.[2]}</p><p className="text-xs text-slate-600">Não informe senhas, chaves de API, certificados ou dados pessoais de empregados.</p>
 <label className="block text-sm">Informação<textarea className={classe} required rows={4} maxLength={2500} value={valor} onChange={e=>{setValor(e.target.value);setConfirmacao(false)}}/></label>
 <label className="block text-sm">Documento / referência e responsável pela conferência<textarea className={classe} required rows={2} maxLength={700} value={evidencia} onChange={e=>{setEvidencia(e.target.value);setConfirmacao(false)}}/></label>
 <label className="block text-sm">Situação<select className={classe} value={situacao} onChange={e=>{setSituacao(e.target.value as 'Informado'|'Validado');setConfirmacao(false)}}><option>Informado</option><option>Validado</option></select></label>
 {situacao==='Validado'&&<label className="flex gap-2 text-sm"><input type="checkbox" required checked={confirmacao} onChange={e=>setConfirmacao(e.target.checked)}/>Confirmo que a informação foi conferida com documentação e responsável indicado.</label>}
 <div className="flex flex-wrap gap-2"><button disabled={ocupado} className="rounded-lg bg-blue-700 p-3 text-sm text-white">Salvar revisão</button><button disabled={ocupado} type="button" onClick={()=>void verHistorico()} className="rounded-lg border p-3 text-sm">Ver últimas 20 revisões</button></div>{aviso&&<p role="status" className="text-sm">{aviso}</p>}
 </form>
 {historico.length>0&&<section className="space-y-2 rounded-xl border bg-white p-4"><h2 className="font-bold">Histórico do campo</h2>{historico.map(r=><article key={r.id} className="rounded border p-3 text-sm break-words"><p>{r.situacao} · {r.autor} · {new Date(r.criadoEm).toLocaleString('pt-BR')}</p><p className="whitespace-pre-wrap">{r.valor}</p><p>Evidência: {r.evidencia}</p></article>)}</section>}
 <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Credencial CBS</h2><p className="text-sm">A integração está desativada até a autorização e configuração segura em servidor.</p><a className="text-sm text-blue-700 underline" href="https://servicos.receitafederal.gov.br" target="_blank" rel="noreferrer">Portal oficial da Receita Federal</a></section></>}
 </main>
}
