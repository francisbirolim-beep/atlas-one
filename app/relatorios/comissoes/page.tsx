'use client'
import {useMemo,useState} from 'react'
import Link from 'next/link'
import {tokenAtual} from '@/lib/auth'
import {simularComissoes,type VendaComissao,type RegraSimulada,type EstadoSimulacao} from '@/lib/simulacaoComissoes'
const moeda=(n:number)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const hoje=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})
const rotulos:Record<EstadoSimulacao,string>={simulada:'Prévia calculada',vendedor_pendente:'Responsável a conferir',regra_pendente:'Informe percentual e vencimento',regra_invalida:'Percentual inválido (0 a 100, até 2 casas)',valor_invalido:'Valor de venda inválido',data_invalida:'Confira competência e vencimento'}
export default function SimuladorComissoes(){
 const [inicio,setInicio]=useState(()=>hoje().slice(0,7)+'-01'),[fim,setFim]=useState(hoje)
 const [vendas,setVendas]=useState<VendaComissao[]|null>(null),[regras,setRegras]=useState<Record<string,RegraSimulada>>({})
 const [periodo,setPeriodo]=useState(''),[erro,setErro]=useState(''),[ocupado,setOcupado]=useState(false)
 const vendedores=useMemo(()=>Array.from(new Map((vendas||[]).filter(v=>v.vendedorId).map(v=>[v.vendedorId!,v.vendedorNome||'Vendedor'])).entries()).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')),[vendas])
 const calculo=useMemo(()=>{try{return {resultado:simularComissoes(vendas||[],regras),erro:''}}catch(e){return {resultado:null,erro:e instanceof Error?e.message:'Falha na simulação'}}},[vendas,regras])
 async function consultar(){
  if(ocupado||!inicio||!fim||inicio>fim)return
  setOcupado(true);setVendas(null);setRegras({});setErro('')
  try{
   const token=await tokenAtual();if(!token)throw Error('Sessão expirada.')
   const r=await fetch('/api/relatorios/desempenho-vendedores?'+new URLSearchParams({inicio,fim}),{headers:{Authorization:'Bearer '+token},cache:'no-store'})
   const d=await r.json();if(!r.ok)throw Error(d.error||'Consulta indisponível.')
   if(!Array.isArray(d.fila))throw Error('Resposta incompleta.')
   setVendas(d.fila);setPeriodo(inicio+' a '+fim)
  }catch(e){setErro(e instanceof Error?e.message:'Falha na consulta.')}
  finally{setOcupado(false)}
 }
 function editar(id:string,campo:keyof RegraSimulada,valor:string){setRegras(atual=>({...atual,[id]:{percentual:atual[id]?.percentual||'',vencimento:atual[id]?.vencimento||'',[campo]:valor}}))}
 return <main className="mx-auto max-w-6xl space-y-4 p-4">
  <Link href="/relatorios/desempenho-vendedores" className="text-sm text-blue-700">Voltar ao desempenho dos vendedores</Link>
  <h1 className="text-xl font-bold">Simulador de comissões comerciais</h1>
  <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Somente simulação. Base disponível: valor bruto da venda confirmada, por competência comercial. Não considera recebimentos, impostos, margem, estornos posteriores ou regras trabalhistas. Nenhuma regra é salva, aprovada ou enviada ao financeiro.</p>
  <div className="flex flex-wrap items-end gap-3 text-sm"><label>De <input type="date" value={inicio} disabled={ocupado} onChange={e=>{setInicio(e.target.value);setVendas(null);setRegras({})}} className="rounded border p-2"/></label><label>Até <input type="date" value={fim} disabled={ocupado} onChange={e=>{setFim(e.target.value);setVendas(null);setRegras({})}} className="rounded border p-2"/></label><button type="button" onClick={()=>void consultar()} disabled={ocupado||!inicio||!fim||inicio>fim} className="rounded bg-blue-700 px-3 py-2 text-white disabled:opacity-50">{ocupado?'Consultando…':'Consultar vendas'}</button></div>
  {(erro||calculo.erro)&&<p role="alert" className="text-red-700 text-sm">{erro||calculo.erro}</p>}
  {vendas&&<><p className="text-xs text-slate-500">Período consultado: {periodo}. Não use uma prévia como autorização de pagamento.</p>
  <h2 className="font-bold">Percentual e vencimento propostos por vendedor</h2>
  {!vendedores.length&&<p className="rounded border p-3 text-sm">Nenhuma venda com responsável confirmado neste período. As pendências não recebem comissão simulada.</p>}
  <div className="grid gap-3 sm:grid-cols-2">{vendedores.map(([id,nome])=><section key={id} className="rounded-xl border p-3 space-y-2"><strong>{nome}</strong><label className="block text-sm">Percentual (%)<input aria-label={'Percentual de '+nome} inputMode="decimal" value={regras[id]?.percentual||''} onChange={e=>editar(id,'percentual',e.target.value)} placeholder="Informe o percentual" className="block w-full rounded border p-2"/></label><label className="block text-sm">Vencimento proposto<input aria-label={'Vencimento de '+nome} type="date" value={regras[id]?.vencimento||''} onChange={e=>editar(id,'vencimento',e.target.value)} className="block w-full rounded border p-2"/></label></section>)}</div>
  {calculo.resultado&&<><div className="grid gap-3 sm:grid-cols-3">{[['Comissão simulada',moeda(calculo.resultado.totalCentavos/100)],['Vendas calculadas',calculo.resultado.simuladas],['Vendas pendentes',calculo.resultado.pendentes]].map(([n,v])=><div key={n} className="rounded border p-3"><p className="text-xs text-slate-600">{n}</p><strong className="text-xl">{v}</strong></div>)}</div>
  <div className="overflow-x-auto rounded border"><table className="w-full min-w-[720px] text-sm"><thead><tr>{['Venda','Vendedor','Valor bruto','Comissão simulada','Vencimento proposto','Situação'].map(h=><th className="p-2 text-left" key={h}>{h}</th>)}</tr></thead><tbody>{calculo.resultado.linhas.map(l=><tr key={l.id} className="border-t">{[l.numero??'—',l.vendedorNome||'A conferir',moeda(l.valorVenda),l.comissaoCentavos===null?'—':moeda(l.comissaoCentavos/100),l.vencimento?.split('-').reverse().join('/')||'—',rotulos[l.estado]].map((v,i)=><td className="p-2" key={i}>{v}</td>)}</tr>)}</tbody></table></div></>}
  </>}
 </main>
}
