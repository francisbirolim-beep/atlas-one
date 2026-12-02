'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import {tokenAtual,usuarioAtual} from '@/lib/auth'
import {requisitosFiscais,type RevisaoFiscal,type SugestaoFiscal} from '@/lib/contabilidade/validacao'
import {complementos} from '@/lib/contabilidade/fontes'
import type {CompetenciaFiscal} from '@/lib/contabilidade/cenarios'
import {dataBrasilia} from '@/lib/contabilidade/prazos'
type Fiscal={registros:RevisaoFiscal[];sugestoes:SugestaoFiscal[];erroCadastro:boolean}
type Competencia={registro:CompetenciaFiscal;automaticos:{notas:{quantidade:number;valor:number|null}|null;folha:{quantidade:number;proventos:number|null}|null}}
type Monitor={ativado:boolean;rodadas:{data:string;resultados:{situacao:string}[]}[]}
const documentos=[
 ['Certificado digital A1 (.pfx ou .p12)','Representante legal','Habilitar configuração segura, validação do titular, validade, cadeia ICP-Brasil e teste de conexão antes de ativar consulta.'],
 ['Autorização e credencial CBS','Representante legal / contador','Autorizar somente consultas; verificar escopo e revogação no portal oficial.'],
 ['XMLs de entrada e saída anteriores','Contador / emissor','Recuperar documentos que não estão disponíveis na distribuição oficial.'],
 ['Notas de serviços e transporte','Contador / fiscal','Conferir municípios, modelos e serviços de distribuição aplicáveis.'],
 ['Conciliação de faturamento, CMV e despesas','Contador / financeiro','Fornecer informações por competência, sem duplicar compras, estoque ou fluxo de caixa.'],
 ['Folha, encargos e convenção coletiva','RH / contador','Informar totais, enquadramento sindical e obrigações aplicáveis.']
] as const
export default function ImplantacaoConsultoria(){
 const [master,setMaster]=useState<boolean|null>(null),[mes,setMes]=useState(()=>dataBrasilia().slice(0,7))
 const [fiscal,setFiscal]=useState<Fiscal|null>(null),[comp,setComp]=useState<Competencia|null>(null),[monitor,setMonitor]=useState<Monitor|null>(null),[erros,setErros]=useState<string[]>([]),[ocupado,setOcupado]=useState(false)
 useEffect(()=>{let ativo=true;void usuarioAtual().then(u=>{if(ativo)setMaster(u?.role==='master')}).catch(()=>{if(ativo)setMaster(false)});return()=>{ativo=false}},[])
 useEffect(()=>{
  if(master!==true)return
  const ctrl=new AbortController()
  setOcupado(true);setFiscal(null);setComp(null);setMonitor(null);setErros([])
  async function carregar(){
   try{
    const token=await tokenAtual();if(!token)throw Error('Sessão expirada.')
    const ler=async(path:string)=>{const r=await fetch(path,{headers:{Authorization:'Bearer '+token},signal:ctrl.signal,cache:'no-store'});if(!r.ok)throw Error('Consulta indisponível');return r.json()}
    const rs=await Promise.allSettled([ler('/api/consultoria/validacao'),ler('/api/consultoria/competencia?mes='+mes),ler('/api/consultoria/monitoramento')])
    if(ctrl.signal.aborted)return
    if(rs[0].status==='fulfilled')setFiscal(rs[0].value)
    if(rs[1].status==='fulfilled')setComp(rs[1].value)
    if(rs[2].status==='fulfilled')setMonitor(rs[2].value)
    setErros(rs.flatMap((r,i)=>r.status==='rejected'?[['Validação fiscal','Competência','Monitoramento'][i]+' indisponível.']:[]))
   }catch(e){if(!ctrl.signal.aborted)setErros([e instanceof Error?e.message:'Falha ao consultar.'])}
   finally{if(!ctrl.signal.aborted)setOcupado(false)}
  }
  void carregar();return()=>ctrl.abort()
 },[master,mes])
 if(master!==true)return <main className="p-4">{master===null?'Verificando acesso...':'Acesso reservado ao Master nesta fase.'}</main>
 return <main className="mx-auto max-w-6xl space-y-4 p-3 md:p-6 text-slate-900">
 <header className="rounded-xl border bg-white p-4"><h1 className="text-xl font-bold">Implantação e pendências · Consultoria</h1><p className="text-sm">Informações automáticas, documentos necessários e próximos passos. Nenhum valor fiscal é estimado quando falta a fonte.</p><Link href="/consultoria/central" className="text-sm text-blue-700 underline">Central de Consultoria</Link></header>
 <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-white p-4"><label className="text-sm">Competência <input type="month" className="rounded border p-2" value={mes} disabled={ocupado} onChange={e=>setMes(e.target.value)}/></label>{ocupado&&<p role="status" className="text-sm">Consultando pendências...</p>}</div>
 {erros.map(e=><p key={e} role="alert" className="rounded border border-amber-300 bg-amber-50 p-2 text-sm">{e}</p>)}
 <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Validação fiscal · {fiscal?fiscal.registros.filter(r=>r.situacao==='Validado').length+' de '+requisitosFiscais.length+' validados':'Não consultado'}</h2><div className="mt-3 grid gap-2 md:grid-cols-2">{requisitosFiscais.map(([id,n,e])=>{const r=fiscal?.registros.find(x=>x.campo===id);return <article className="rounded border p-3 text-sm" key={id}><strong>{n}</strong><p>{!fiscal?'Não consultado':r?.situacao||(fiscal.sugestoes.some(s=>s.campo===id)?'Sugestão a conferir':'Pendente')}</p><p className="text-xs text-slate-600">Documento: {e}</p></article>})}</div><Link href="/consultoria/validacao" className="mt-3 block text-sm text-blue-700 underline">Preencher e revisar cadastro fiscal</Link></section>
 <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Dados do Atlas e complementos da competência</h2><p className="text-sm">Notas confirmadas: {comp?.automaticos.notas?comp.automaticos.notas.quantidade+' registros':'Não apurado'} · Holerites emitidos: {comp?.automaticos.folha?comp.automaticos.folha.quantidade+' registros':'Não apurado'}</p><div className="mt-2 grid gap-2 md:grid-cols-2">{complementos.map(([k,n])=><div className="rounded border p-2 text-sm" key={k}>{n}<p className="text-xs text-slate-600">{!comp?'Não consultado':comp.registro.complementos[k]?.valor&&comp.registro.complementos[k]?.fonte?'Informado com fonte; a conferir':'Pendente de informação ou fonte'}</p></div>)}</div><Link href="/contabilidade/simulador" className="mt-3 block text-sm text-blue-700 underline">Complementar dados e comparar regimes</Link></section>
 <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Certificado A1 e documentos externos</h2><p className="text-sm text-amber-900">A1 informado pelo responsável. Anexo e consulta automática ainda indisponíveis: cofre de credenciais e validação do certificado precisam ser homologados. Não envie o certificado ou a senha por campos de texto, e-mail ou chat.</p><div className="mt-3 grid gap-2 md:grid-cols-2">{documentos.map(([nome,resp,passo])=><article key={nome} className="rounded border p-3 text-sm"><strong>{nome}</strong><p className="text-xs">Responsável: {resp}</p><p className="mt-1 text-xs text-slate-600">{passo}</p></article>)}</div><Link href="/consultoria/documentos" className="mt-3 block text-sm font-semibold text-blue-700 underline">Central de documentos fiscais — consultar período</Link><Link href="/compras/notas" className="mt-3 block text-sm text-blue-700 underline">Notas de entrada e importação existentes</Link></section>
 <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Monitoramento e caderno</h2><p className="text-sm">Consulta às 02h: {monitor===null?'Não verificado':monitor.ativado?'Configuração ativada':'Desativada'}. Última rodada: {monitor?.rodadas[0]?.data||'Nenhuma rodada disponível'}.</p><div className="mt-3 flex flex-wrap gap-3 text-sm text-blue-700"><Link href="/consultoria/alertas">Fontes oficiais</Link><Link href="/consultoria/prazos">Calendário de obrigações</Link><Link href="/relatorios/esquadrifacio/book?consultoria=1">Gerar caderno / PDF</Link></div></section>
 </main>
}
