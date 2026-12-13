'use client'

import { useEffect, useState } from 'react'
import { painelMetas, prepararGravacaoMeta, periodoMeta, relatorioGeralMetas, configurarAgendaMetas, entregasMetas, restaurarMetasDemo, simularEnvioMetas } from '@/lib/metasComerciais'
import type { AtorMetas, ConfigMeta, DadosMetasEmpresa, FrequenciaMeta, IndicadorMeta, AlvosMeta, AgendaMetas, RegistroEntregaMetas } from '@/lib/metasComerciais'

const empresaId='demo-esquadrifacio'
const referencia='2026-12-11'
const membros=['Gabriel','Francis'].map(vendedorId=>({empresaId,vendedorId,ativo:true}))
const autorizados=['Diretoria','Gerência comercial'].map(usuarioId=>({empresaId,usuarioId,ativo:true,podeReceberRelatorioGeral:true}))
const chaveDemo='atlas:metas-preview:ficticio:v1'
const master:AtorMetas={empresaId,usuarioId:'demo-master',papel:'master'}
const dados:DadosMetasEmpresa={
 visitas:membros.flatMap((m,i)=>Array.from({length:i?8:16},(_,j)=>({empresaId,vendedorId:m.vendedorId,id:m.vendedorId+'v'+j,data:'2026-12-08',salva:true,foto:true,gps:true,endereco:''}))),
 orcamentos:membros.flatMap((m,i)=>Array.from({length:i?3:7},(_,j)=>({empresaId,vendedorId:m.vendedorId,id:m.vendedorId+'o'+j,data:'2026-12-09',centavos:1500000,valido:true}))),
 vendas:membros.map(m=>({empresaId,vendedorId:m.vendedorId,id:m.vendedorId+'s',orcamentoId:m.vendedorId+'o0',data:'2026-12-10',centavos:1500000,confirmada:true}))
}
const rotulos:Record<IndicadorMeta,string>={visitas:'Visitas',orcamentos:'Orçamentos',vendas:'Vendas',valorOrcado:'Valor orçado',valorVendido:'Valor vendido'}
const chaves=Object.keys(rotulos) as IndicadorMeta[]
const moeda=(k:IndicadorMeta)=>k==='valorOrcado'||k==='valorVendido'
const fmt=(k:IndicadorMeta,n:number|null)=>n===null?'Sem meta':moeda(k)?(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):n.toLocaleString('pt-BR')
const status:Record<string,string>={atingida:'Atingida',atrasada:'Abaixo do ritmo',no_ritmo:'No ritmo',nao_atingida:'Não atingida',sem_meta:'Sem meta'}
function inicial():ConfigMeta[]{
 return membros.flatMap(m=>(['semanal','mensal'] as const).map(frequencia=>prepararGravacaoMeta(master,membros,[],{vendedorId:m.vendedorId,frequencia,inicio:periodoMeta(referencia,frequencia).inicio,alvos:frequencia==='semanal'?{visitas:20,orcamentos:10,vendas:2,valorOrcado:15000000,valorVendido:3000000}:{visitas:80,orcamentos:40,vendas:8,valorOrcado:60000000,valorVendido:12000000},revisaoEsperada:0})))
}
export default function MetasPreview(){
 const [frequencia,setFrequencia]=useState<FrequenciaMeta>('semanal')
 const [perfil,setPerfil]=useState('master')
 const [configs,setConfigs]=useState(inicial)
 const [erro,setErro]=useState('')
 const [agendas,setAgendas]=useState<AgendaMetas[]>([])
 const [carregado,setCarregado]=useState(false)
 const [historico,setHistorico]=useState<RegistroEntregaMetas[]>([])
 const [dataSim,setDataSim]=useState('2026-12-14')
 const [horaSim,setHoraSim]=useState('08:00')
 useEffect(()=>{try{const salvo=restaurarMetasDemo(localStorage.getItem(chaveDemo),master,membros,autorizados);if(salvo){setConfigs(salvo.configs);setAgendas(salvo.agendas)}}catch{setErro('Armazenamento local indisponível')}finally{setCarregado(true)}},[])
 useEffect(()=>{if(carregado){try{localStorage.setItem(chaveDemo,JSON.stringify({versao:1,configs,agendas}))}catch{setErro('Não foi possível guardar a prévia neste navegador')}}},[carregado,configs,agendas])
 const agenda=agendas.find(a=>a.frequencia===frequencia)
 const geral=perfil==='master'?relatorioGeralMetas(master,membros,configs,dados,frequencia,referencia):null
 const ator:AtorMetas=perfil==='master'?master:{empresaId,usuarioId:'demo-vendedor',papel:'vendedor',vendedorId:perfil}
 const painel=painelMetas(ator,membros,configs,dados,frequencia,referencia)
 if(!carregado)return <main className="p-8">Carregando prévia fictícia…</main>
 return <main className="min-h-screen bg-slate-50 p-4 text-slate-900 md:p-8">
  <header className="mb-5 rounded-2xl bg-slate-900 p-6 text-white"><p className="text-xs font-semibold uppercase tracking-widest text-teal-300">Esquadrifácio · Atlas One</p><h1 className="mt-2 text-3xl font-bold">Metas comerciais</h1><p className="mt-2 text-slate-300">Prévia com dados fictícios. Sem integração com produção. Perfis simulados; alterações fictícias ficam apenas neste navegador.</p></header>
  <div className="mb-5 flex flex-wrap gap-4 rounded-xl bg-white p-4 shadow-sm">
   <label className="grid gap-1 text-sm">Período<select className="rounded border p-2" value={frequencia} onChange={e=>setFrequencia(e.target.value as FrequenciaMeta)}><option value="semanal">Semanal</option><option value="mensal">Mensal</option></select></label>
   <label className="grid gap-1 text-sm">Simular perfil<select className="rounded border p-2" value={perfil} onChange={e=>setPerfil(e.target.value)}><option value="master">Master · equipe</option>{membros.map(m=><option key={m.vendedorId}>{m.vendedorId}</option>)}</select></label>
   <p className="self-center text-sm text-slate-600">{painel.periodo.inicio} a {painel.periodo.fim} · posição em {referencia}</p>
  </div>
  {erro&&<p role="alert" className="mb-4 text-red-700">{erro}</p>}
  {geral&&<section className="mb-5 rounded-xl bg-white p-5 shadow-sm"><h2 className="mb-3 text-xl font-bold">Relatório geral · equipe</h2><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{geral.totais.map(t=><article key={t.indicador} className="rounded border p-3"><p>{rotulos[t.indicador]}</p><p className="text-xl font-bold">{fmt(t.indicador,t.realTotal)}</p><p className="text-sm">Meta: {fmt(t.indicador,t.meta)} · {t.percentual===null?'—':t.percentual.toFixed(1)+'%'}</p><p className="text-xs text-slate-600">{t.vendedoresSemMeta} sem meta; percentual considera apenas vendedores com meta.</p></article>)}</div></section>}
  {perfil==='master'&&<section className="mb-5 rounded-xl bg-white p-5 shadow-sm"><h2 className="text-xl font-bold">Envio programado · simulação</h2><p className="text-sm text-slate-600">Relatório do período anterior encerrado. Nenhum envio real.</p>
   <form key={frequencia} className="mt-3 grid gap-3" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);try{const nova=configurarAgendaMetas(master,autorizados,{frequencia,dia:Number(f.get('dia')),horario:String(f.get('horario')),destinatarios:f.getAll('dest').map(String),ativo:f.get('ativo')==='on'});setAgendas(prev=>[...prev.filter(a=>a.frequencia!==frequencia),nova]);setErro('')}catch(err){setErro(err instanceof Error?err.message:'Agenda inválida')}}}>
    <label>Dia {frequencia==='semanal'?'(1 = segunda, 7 = domingo)':'do mês'} <input className="rounded border p-2" name="dia" type="number" min={1} max={frequencia==='semanal'?7:31} defaultValue={agenda?.dia??1} required/></label>
    <label>Horário de São Paulo <input className="rounded border p-2" name="horario" type="time" defaultValue={agenda?.horario??'08:00'} required/></label>
    <fieldset><legend>Destinatários fictícios autorizados</legend>{autorizados.map(a=><label key={a.usuarioId} className="mr-4 inline-flex gap-2"><input type="checkbox" name="dest" value={a.usuarioId} defaultChecked={agenda?.destinatarios.includes(a.usuarioId)??true}/>{a.usuarioId}</label>)}</fieldset>
    <label><input type="checkbox" name="ativo" defaultChecked={agenda?.ativo??true}/> Ativar simulação</label><button className="w-fit rounded bg-teal-700 px-4 py-2 text-white">Salvar agenda de teste</button>
   </form>{agenda&&<p className="mt-3 text-sm">Agenda {agenda.ativo?'ativa':'inativa'} · {agenda.destinatarios.join(', ')} · entregas previstas na data de referência: {entregasMetas(agenda,autorizados,referencia,'23:59',new Set()).length}</p>}
   {agenda&&<div className="mt-4 border-t pt-4"><h3 className="font-semibold">Simular execução do agendamento</h3><div className="flex flex-wrap items-end gap-3"><label className="grid gap-1">Data simulada<input className="rounded border p-2" type="date" value={dataSim} onChange={e=>setDataSim(e.target.value)}/></label><label className="grid gap-1">Hora simulada<input className="rounded border p-2" type="time" value={horaSim} onChange={e=>setHoraSim(e.target.value)}/></label><button className="rounded bg-slate-800 px-4 py-2 text-white" onClick={()=>{try{const novas=simularEnvioMetas(master,agenda,autorizados,membros,configs,dados,dataSim,horaSim,historico);setHistorico(prev=>[...prev,...novas]);setErro(novas.length?'':'Nenhuma entrega pendente nesta data e hora')}catch(err){setErro(err instanceof Error?err.message:'Falha na simulação')}}}>Executar simulação</button></div></div>}
   {historico.length>0&&<div className="mt-4"><h3 className="font-semibold">Histórico desta sessão · sem envio real</h3>{historico.map(h=><details key={h.chave} className="mt-2 rounded border p-3"><summary>{h.usuarioId} · {h.periodo.inicio} a {h.periodo.fim} · simulada</summary>{h.relatorio.totais.map(t=><p key={t.indicador}>{rotulos[t.indicador]}: {fmt(t.indicador,t.realTotal)} · meta {fmt(t.indicador,t.meta)}</p>)}</details>)}</div>}
  </section>}
  {painel.linhas.map(l=><section key={l.vendedorId} className="mb-5 rounded-2xl bg-white p-5 shadow-sm">
   <h2 className="mb-4 text-xl font-bold">{l.vendedorId}</h2>
   <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{l.indicadores.map(i=><article key={i.indicador} className="rounded-xl border border-slate-200 p-4"><p className="text-sm text-slate-600">{rotulos[i.indicador]}</p><p className="mt-2 text-2xl font-bold">{fmt(i.indicador,i.real)}</p><p className="text-sm">Meta: {fmt(i.indicador,i.meta)}</p><progress className="my-2 w-full accent-teal-600" max={100} value={Math.min(100,i.percentual??0)}/><p className="text-sm">{i.percentual===null?'—':i.percentual.toFixed(1)+'%'} · {status[i.status]}</p></article>)}</div>
   {perfil==='master'&&<form key={frequencia+':'+l.configuracao?.revisao} className="mt-4" onSubmit={e=>{
    e.preventDefault();const form=new FormData(e.currentTarget);const alvos:AlvosMeta={}
    for(const k of chaves){const raw=String(form.get(k)??'').trim();if(raw)alvos[k]=moeda(k)?Math.round(Number(raw)*100):Number(raw)}
    try{const nova=prepararGravacaoMeta(master,membros,configs,{vendedorId:l.vendedorId,frequencia,inicio:painel.periodo.inicio,alvos,revisaoEsperada:l.configuracao?.revisao??0});setConfigs(prev=>[...prev.filter(c=>!(c.vendedorId===nova.vendedorId&&c.frequencia===nova.frequencia&&c.inicio===nova.inicio)),nova]);setErro('')}catch(err){setErro(err instanceof Error?err.message:'Erro ao salvar')}
   }}><h3 className="font-semibold">Editar metas de teste</h3><div className="my-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{chaves.map(k=><label key={k} className="grid gap-1 text-sm">{rotulos[k]}{moeda(k)?' (R$)':''}<input className="rounded border p-2" name={k} type="number" min="0" step={moeda(k)?'0.01':'1'} defaultValue={l.configuracao?.alvos[k]===undefined?'':(l.configuracao.alvos[k]!/(moeda(k)?100:1))}/></label>)}</div><button className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">Salvar meta de teste</button></form>}
  </section>)}
 </main>
}
