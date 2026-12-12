'use client'
import {useState} from 'react'
import Link from 'next/link'
import {tokenAtual} from '@/lib/auth'
import type {consolidarDesempenhoVendedores} from '@/lib/desempenhoVendedores'
type Dados=ReturnType<typeof consolidarDesempenhoVendedores>
const moeda=(n:number)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
export default function DesempenhoVendedores(){
 const [inicio,setInicio]=useState(()=>new Date().toLocaleDateString('sv-SE').slice(0,7)+'-01')
 const [fim,setFim]=useState(()=>new Date().toLocaleDateString('sv-SE'))
 const [dados,setDados]=useState<Dados|null>(null),[erro,setErro]=useState(''),[ocupado,setOcupado]=useState(false),[vendedor,setVendedor]=useState('')
 const [periodo,setPeriodo]=useState('')
 async function consultar(){
  setOcupado(true);setErro('');setDados(null);setVendedor('')
  try{
   const token=await tokenAtual();if(!token)throw Error('Sessão expirada.')
   const r=await fetch('/api/relatorios/desempenho-vendedores?'+new URLSearchParams({inicio,fim}),{headers:{Authorization:'Bearer '+token},cache:'no-store'})
   const d=await r.json();if(!r.ok)throw Error(d.error)
   setDados(d);setPeriodo(inicio+' a '+fim)
  }catch(e){setErro(e instanceof Error?e.message:'Falha na consulta.')}
  finally{setOcupado(false)}
 }
 const selecionados=dados?.linhas.filter(l=>!vendedor||(l.id||'pendente')===vendedor)||[]
 const fila=dados?.fila.filter(l=>!vendedor||(l.vendedorId||'pendente')===vendedor)||[]
 return <main className="mx-auto max-w-7xl space-y-4 p-4">
  <Link href="/relatorios" className="text-sm text-blue-700">Voltar aos relatórios</Link>
  <h1 className="text-xl font-bold">Desempenho dos vendedores e conferência de comissões</h1>
  <Link href="/relatorios/comissoes" className="inline-block rounded border px-3 py-2 text-sm font-bold text-blue-700">Simular comissões (sem lançamento financeiro)</Link>
  <p className="text-sm text-slate-600">Painel Master. Prospecções pelo responsável atual; registros de orçamento pela criação; vendas confirmadas pela competência comercial já registrada no Atlas. Registros anteriores ao vínculo confirmado ficam em revisão; não se atribui venda antiga ao criador do orçamento. Nenhum cálculo ou lançamento financeiro é efetuado.</p>
  <div className="flex flex-wrap items-end gap-3 text-sm"><label>De <input type="date" value={inicio} disabled={ocupado} onChange={e=>setInicio(e.target.value)} className="rounded border p-2"/></label><label>Até <input type="date" value={fim} disabled={ocupado} onChange={e=>setFim(e.target.value)} className="rounded border p-2"/></label><button type="button" disabled={ocupado||!inicio||!fim||inicio>fim} onClick={()=>void consultar()} className="rounded bg-blue-700 px-3 py-2 text-white disabled:opacity-50">{ocupado?'Consultando…':'Consultar'}</button></div>
  {erro&&<p role="alert" className="text-sm text-red-700">{erro}</p>}
  {dados&&<><p className="text-xs text-slate-500">Período consultado: {periodo}</p><label className="text-sm">Vendedor <select value={vendedor} onChange={e=>setVendedor(e.target.value)} className="max-w-full rounded border p-2"><option value="">Todos</option>{dados.linhas.map(l=><option key={l.id||'pendente'} value={l.id||'pendente'}>{l.nome}</option>)}</select></label>
  <div className="overflow-x-auto rounded border"><table className="w-full min-w-[580px] text-sm"><thead><tr>{['Vendedor','Prospecções','Registros de orçamento','Vendas','Valor das vendas'].map(h=><th key={h} className="p-2 text-left">{h}</th>)}</tr></thead><tbody>{selecionados.map(l=><tr key={l.id||'pendente'} className="border-t">{[l.nome,l.prospeccoes,l.orcamentos,l.vendas,moeda(l.valorVendas)].map((v,i)=><td className="p-2" key={i}>{v}</td>)}</tr>)}</tbody></table>{!selecionados.length&&<p className="p-3 text-sm">Nenhum registro no período.</p>}</div>
  <h2 className="font-bold">Vendas para conferência de comissão</h2>
  <p className="text-xs text-slate-600">Lista derivada das vendas confirmadas e não canceladas. Não é uma conta a pagar, comissão aprovada ou registro de pagamento. Regras de cálculo, base e vencimento ainda precisam ser definidas.</p>
  {fila.map(v=><article key={v.id} className="space-y-1 rounded border p-3 text-sm"><p className="font-bold">Venda #{v.numero??'—'} · {moeda(v.valorVenda)}</p><p>{v.vendedorNome||'Vendedor a conferir'}{v.dataComercial?' · '+v.dataComercial.split('-').reverse().join('/'):''}</p><p className="text-xs text-slate-600">{v.situacao}{v.motivo?' · '+v.motivo:''}</p>{v.obraId&&<Link href={'/obras/'+v.obraId} className="inline-block text-blue-700">Abrir obra</Link>}</article>)}
  {!fila.length&&<p className="text-sm">Nenhuma venda confirmada neste período.</p>}
  </>}
 </main>
}
