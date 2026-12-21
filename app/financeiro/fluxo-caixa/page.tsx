'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {ArrowDownCircle,ArrowUpCircle,RefreshCw,Wallet,Landmark,ShieldCheck} from 'lucide-react'
import {tokenAtual} from '@/lib/auth'
import AvisoChequesBoletos from '@/components/financeiro/AvisoChequesBoletos'
import ContasBancarias,{chamarContas,chamarMovimento,type ContaBancaria} from './ContasBancarias'

type Movimento={canal?:'obra'|'balcao'|'outros';centro?:string;id:string;tipo:'entrada'|'saida';situacao:'realizado'|'previsto';data:string;descricao:string;origem:string;valor:number;categoria:string;grupo:string}
type Resumo={entradasRealizadas:number;saidasRealizadas:number;entradasPrevistas:number;saidasPrevistas:number}
type Plano={id:string;nome:string;grupo:string}
type Dados={movimentos:Movimento[];resumo:Resumo;avisos:string[];dre:Record<string,number>;porCentro:Record<string,number>;semClassificar:number;planos:Plano[]}
const money=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v||0)
function mesAtual(){
 const agora=new Date()
 const f=new Date(agora.getTime()-agora.getTimezoneOffset()*60000).toISOString().slice(0,10)
 return {inicio:f.slice(0,7)+'-01',fim:f}
}
const classes='rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm'
export default function FluxoCaixaPage(){
 const [periodo,setPeriodo]=useState(mesAtual)
 const [dados,setDados]=useState<Dados|null>(null)
 const [erro,setErro]=useState('')
 const [loading,setLoading]=useState(true)
 const [tab,setTab]=useState<'todos'|'realizado'|'previsto'>('todos')
 const [busca,setBusca]=useState('')
 const [canal,setCanal]=useState<'todos'|'obra'|'balcao'|'outros'>('todos')
 const [centros,setCentros]=useState<{id:string;nome:string}[]>([])
 const [novoCentro,setNovoCentro]=useState('')
 const [contas,setContas]=useState<ContaBancaria[]>([])
 const [vinculos,setVinculos]=useState<Record<string,string>>({})
 const carregar=useCallback(async()=>{
  setLoading(true);setErro('')
  try{
   const token=await tokenAtual()
   if(!token)throw Error('Faça login para visualizar o fluxo de caixa.')
   const query=new URLSearchParams({inicio:periodo.inicio,fim:periodo.fim})
   const r=await fetch('/api/financeiro/fluxo-caixa?'+query.toString(),{headers:{Authorization:'Bearer '+token},cache:'no-store'})
   const j=await r.json()
   if(!r.ok)throw Error(j.error||'Não foi possível carregar o fluxo de caixa.')
   const rc=await fetch('/api/financeiro/contas-bancarias',{headers:{Authorization:'Bearer '+token},cache:'no-store'})
   if(rc.ok){const jc=await rc.json();setContas(jc.contas||[]);setVinculos(Object.fromEntries((jc.vinculos||[]).map((v:any)=>[(v.origem==='recebimento'?'rec-':'pagar-')+v.origem_id,v.conta_id])))}
   const rcc=await fetch('/api/financeiro/centros-custo',{headers:{Authorization:'Bearer '+token},cache:'no-store'})
   if(rcc.ok){const jcc=await rcc.json();setCentros(jcc.centros||[])}
   setDados({movimentos:j.movimentos||[],resumo:j.resumo,avisos:j.avisos||[],dre:j.dre||{},porCentro:j.porCentro||{},semClassificar:j.semClassificar||0,planos:j.planos||[]})
  }catch(e){setErro(e instanceof Error?e.message:'Falha na consulta.');setDados(null)}
  finally{setLoading(false)}
 },[periodo.inicio,periodo.fim])
 useEffect(()=>{void carregar()},[carregar])
 async function classificar(id:string,plano:string){
  if(!plano)return
  try{
   const token=await tokenAtual()
   if(!token)throw Error('Faça login novamente.')
   const rec=id.startsWith('rec-')
   const r=await fetch(rec?'/api/financeiro/classificar-receita':'/api/financeiro/lancamentos-manuais',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(rec?{recebimento_id:id.slice(4),plano_conta_id:plano}:{tipo:'pagar',operacao:'classificar',tituloId:id.slice(6),categoriaId:plano})})
   const j=await r.json().catch(()=>({}))
   if(!r.ok)throw Error(j.error||'Falha ao classificar.')
   await carregar()
  }catch(e){setErro(e instanceof Error?e.message:'Falha ao classificar.')}
 }
 async function chamarCentros(corpo:object){
  try{
   const token=await tokenAtual()
   if(!token)throw Error('Faça login novamente.')
   const r=await fetch('/api/financeiro/centros-custo',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(corpo)})
   const j=await r.json().catch(()=>({}))
   if(!r.ok)throw Error(j.error||'Falha ao salvar.')
   await carregar()
  }catch(e){setErro(e instanceof Error?e.message:'Falha ao salvar.')}
 }
 async function estornar(id:string){
  const motivo=window.prompt('Motivo do estorno deste lançamento manual:')
  if(!motivo)return
  try{await chamarMovimento({acao:'estornar',id:id.slice(4),motivo});await carregar()}
  catch(e){setErro(e instanceof Error?e.message:'Falha ao estornar.')}
 }
 async function vincular(id:string,conta_id:string){
  try{const i=id.indexOf('-');await chamarContas({acao:'vincular',origem:id.slice(0,i)==='rec'?'recebimento':'pagar',origem_id:id.slice(i+1),conta_id});await carregar()}
  catch(e){setErro(e instanceof Error?e.message:'Falha ao vincular.')}
 }
 const movimentos=useMemo(()=>dados?.movimentos.filter(m=>
  (tab==='todos'||m.situacao===tab)&&
  (canal==='todos'||(m.tipo==='entrada'&&(m.canal||'outros')===canal))&&
  (!busca.trim()||(m.descricao+' '+m.origem+' '+m.categoria+' '+m.grupo).toLowerCase().includes(busca.toLowerCase().trim())))||[],[dados,tab,busca,canal])
 const r=dados?.resumo
 const saldo=r?(r.entradasRealizadas-r.saidasRealizadas):0
 const previsto=r?(r.entradasPrevistas-r.saidasPrevistas):0
 const cards=[
  {nome:'Entradas realizadas',valor:r?.entradasRealizadas||0,cor:'text-emerald-700',icon:ArrowUpCircle},
  {nome:'Saídas realizadas',valor:r?.saidasRealizadas||0,cor:'text-red-700',icon:ArrowDownCircle},
  {nome:'Diferença do período',valor:saldo,cor:'text-blue-700',icon:Wallet},
  {nome:'Diferença prevista',valor:previsto,cor:'text-amber-700',icon:Landmark}
 ]
 return <main className="min-h-screen bg-slate-50 p-4 sm:p-6"><div className="mx-auto max-w-7xl space-y-5">
  <header className="flex flex-wrap items-start justify-between gap-3">
   <div><div className="text-xs font-bold uppercase tracking-wider text-slate-500">Financeiro · Homologação</div>
    <h1 className="mt-1 text-2xl font-extrabold text-slate-950">Fluxo de Caixa</h1>
    <p className="mt-1 text-sm text-slate-600">Consulta das movimentações do Contas a Pagar e do Contas a Receber, sem duplicar lançamentos.</p></div>
   <div className="flex flex-wrap gap-2">
    <Link href="/financeiro/contas-pagar" className={classes}>Contas a Pagar</Link>
    <Link href="/financeiro/contas-receber" className={classes}>Contas a Receber</Link>
    <Link href="/financeiro/inadimplencia" className={classes}>Inadimplência</Link>
    <Link href="/financeiro/cheques" className={classes}>Cheques e boletos</Link>
    <Link href="/financeiro/dre" className={classes}>DRE</Link>
    <button className={classes} disabled={loading} onClick={()=>void carregar()}><RefreshCw size={16} className={'inline mr-1 '+(loading?'animate-spin':'')}/>Atualizar</button>
   </div>
  </header>
  <AvisoChequesBoletos />
  <section className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
    <div className="flex items-start gap-2"><ShieldCheck className="shrink-0" size={19}/><div><b>Fluxo de Caixa integrado — acesso conforme a permissão do financeiro.</b>
     <p className="mt-1">Os números vêm das contas existentes. Esta tela não cria pagamentos, altera o banco nem calcula saldo bancário oficial.
       A vinculação com bancos, conciliação diária e DRE por competência ainda exige validação contábil e técnica.</p></div></div>
  </section>
  <section className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
    <label className="text-xs font-semibold text-slate-600">De<input type="date" value={periodo.inicio} max={periodo.fim} onChange={e=>setPeriodo(p=>({...p,inicio:e.target.value}))} className={'mt-1 block '+classes}/></label>
    <label className="text-xs font-semibold text-slate-600">Até<input type="date" value={periodo.fim} min={periodo.inicio} onChange={e=>setPeriodo(p=>({...p,fim:e.target.value}))} className={'mt-1 block '+classes}/></label>
    <span className="ml-auto text-xs text-slate-500">Período selecionado · datas de liquidação e vencimento</span>
  </section>
  {erro&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{erro}</div>}
  {loading?<p className="p-5 text-sm text-slate-500">Consultando dados financeiros...</p>:dados&&<>
   <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{cards.map(c=><div key={c.nome} className="rounded-xl border bg-white p-5"><p className="flex items-center gap-2 text-xs font-semibold text-slate-500"><c.icon size={17}/>{c.nome}</p><p className={'mt-3 text-xl font-bold tabular-nums '+c.cor}>{money(c.valor)}</p></div>)}</div>
   <div className="grid gap-4 lg:grid-cols-[1fr_310px]">
    <section className="min-w-0 rounded-xl border bg-white p-4">
     <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-bold text-slate-900">Movimentações</h2>
      <div className="flex gap-2">{(['todos','realizado','previsto'] as const).map(op=><button key={op} onClick={()=>setTab(op)} className={'rounded-lg px-3 py-1.5 text-xs font-bold '+(tab===op?'bg-blue-700 text-white':'border bg-white text-slate-600')}>{op==='todos'?'Todas':op==='realizado'?'Realizadas':'Previstas'}</button>)}</div>
      <label className="flex items-center gap-2 text-xs font-bold text-slate-600">Origem da venda
       <select aria-label="Origem da venda" value={canal} onChange={e=>setCanal(e.target.value as any)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs">
        <option value="todos">Todas</option><option value="obra">Obra / orçamento</option><option value="balcao">Balcão</option><option value="outros">Outras entradas</option>
       </select></label>
     </div>
     <input aria-label="Buscar movimentações" placeholder="Buscar descrição, origem ou grupo DRE..." value={busca} onChange={e=>setBusca(e.target.value)} className={'my-4 w-full '+classes}/>
     <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-left text-xs"><thead className="bg-slate-100 text-slate-600"><tr><th className="p-3">Data</th><th className="p-3">Descrição</th><th className="p-3">Grupo / categoria DRE</th><th className="p-3">Origem</th><th className="p-3">Situação</th><th className="p-3 text-right">Valor</th></tr></thead>
      <tbody>{movimentos.map(m=><tr key={m.id} className="border-t"><td className="p-3">{m.data.split('-').reverse().join('/')}</td><td className="p-3 font-semibold text-slate-800">{m.descricao}</td><td className="p-3"><span>{m.categoria}</span>{m.situacao==='realizado'&&(m.id.startsWith('rec-')||m.id.startsWith('pagar-'))&&<select aria-label="Classificar no plano de contas" value="" onChange={e=>void classificar(m.id,e.target.value)} className="mt-1 block max-w-[170px] rounded border border-slate-300 bg-white px-1 py-1 text-[11px]"><option value="">Classificar...</option>{dados.planos.filter(p=>m.tipo==='entrada'?p.grupo==='receita':p.grupo!=='receita').map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}</select>}<div className="text-[10px] text-slate-500">{m.grupo==='nao_classificado'?'Classificação pendente':m.grupo}</div></td><td className="p-3">{m.origem}{m.tipo==='entrada'&&m.canal&&m.canal!=='outros'&&<div className="text-[10px] font-bold text-slate-500">{m.canal==='balcao'?'Balcão':'Obra / orçamento'}</div>}</td><td className="p-3">{m.situacao==='realizado'?'Realizado':'Previsto'}{(m.id.startsWith('man-')||m.id.startsWith('rec-')||m.id.startsWith('pagar-'))&&m.situacao==='realizado'&&centros.length>0&&<select aria-label="Centro de custo" value="" onChange={e=>{if(e.target.value)void chamarCentros({acao:'vincular',origem:m.id.startsWith('man-')?'movimento':m.id.startsWith('rec-')?'recebimento':'pagar',origem_id:m.id.slice(m.id.indexOf('-')+1),centro_id:e.target.value})}} className="mt-1 block max-w-[140px] rounded border border-slate-300 bg-white px-1 py-1 text-[11px]"><option value="">{m.centro?'Centro: '+m.centro:'Centro de custo...'}</option>{centros.map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select>}{m.id.startsWith('man-')&&<button onClick={()=>void estornar(m.id)} className="mt-1 block rounded border px-2 py-1 text-[11px] font-bold text-red-700">Estornar</button>}{m.situacao==='realizado'&&(m.id.startsWith('rec-')||m.id.startsWith('pagar-'))&&contas.length>0&&<select aria-label="Conta da baixa" disabled={!!vinculos[m.id]} value={vinculos[m.id]||''} onChange={e=>{if(e.target.value)void vincular(m.id,e.target.value)}} className="mt-1 block max-w-[140px] rounded border border-slate-300 bg-white px-1 py-1 text-[11px]"><option value="">Sem conta</option>{contas.map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select>}</td><td className={'p-3 text-right font-bold tabular-nums '+(m.tipo==='entrada'?'text-emerald-700':'text-red-700')}>{m.tipo==='entrada'?'+':'−'} {money(m.valor)}</td></tr>)}
      {!movimentos.length&&<tr><td colSpan={6} className="p-8 text-center text-slate-500">Nenhuma movimentação neste filtro.</td></tr>}</tbody></table>
     </div>
    </section>
    <aside className="space-y-4">
     <ContasBancarias contas={contas} onMudou={()=>void carregar()}/>
     <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Resultado por grupo (caixa)</h2>
       <ul className="mt-2 space-y-1 text-sm">{Object.entries(dados.dre).map(([g,v])=><li key={g} className="flex justify-between gap-2"><span>{g.replace(/_/g,' ')}</span><b className={'tabular-nums '+(v>=0?'text-emerald-700':'text-red-700')}>{money(v)}</b></li>)}
        {!Object.keys(dados.dre).length&&<li className="text-slate-500">Nenhuma movimentação classificada no período.</li>}</ul>
       {dados.semClassificar>0&&<p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs font-semibold text-amber-800">{dados.semClassificar} movimentação(ões) realizada(s) sem classificação ficam fora deste resultado.</p>}
       <p className="mt-2 text-xs text-slate-500">Regime de caixa, não competência. Estoque, investimento e transferência não entram como resultado.</p></section>
     <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Centros de custo (caixa)</h2>
       <ul className="mt-2 space-y-1 text-sm">{Object.entries(dados.porCentro).map(([g,v])=><li key={g} className="flex justify-between gap-2"><span>{g}</span><b className={'tabular-nums '+(v>=0?'text-emerald-700':'text-red-700')}>{money(v)}</b></li>)}
        {!Object.keys(dados.porCentro).length&&<li className="text-slate-500">Nenhuma movimentação com centro no período.</li>}</ul>
       <div className="mt-3 flex gap-2"><input aria-label="Novo centro de custo" placeholder="Novo centro (ex.: Obras)" value={novoCentro} onChange={e=>setNovoCentro(e.target.value)} className={'min-w-0 flex-1 '+classes}/>
        <button onClick={()=>{if(novoCentro.trim()){void chamarCentros({acao:'criar',nome:novoCentro.trim()});setNovoCentro('')}}} className="rounded-xl border px-3 py-2 text-xs font-bold">Criar</button></div></section>
    </aside>
   </div>
   <section className="rounded-xl border bg-slate-50 p-4 text-xs text-slate-600"><b>Limites desta homologação</b><ul className="mt-2 list-inside list-disc space-y-1">{dados.avisos.map(a=><li key={a}>{a}</li>)}</ul></section>
  </>}
 </div></main>
}