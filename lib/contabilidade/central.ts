import {periodoMensal} from './fontes'
export type FinanceiroCentral={dre:{receitaTotal:number;cmvPrevisto:number;margemBrutaProjetada:number|null};avisos:string[]}
export type AutomaticosCentral={notas:{quantidade:number;valor:number|null}|null;folha:{quantidade:number;proventos:number|null;descontos:number|null;liquido:number|null}|null}
export type NotasCentral={resumo:{totalNfs:number;totalItens:number;totalPendentes:number}}
type Leitor=(url:string)=>Promise<unknown>
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{}
const numero=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)
const dinheiro=(v:unknown):number|null=>numero(v)?v:null
const quantidade=(v:unknown):v is number=>numero(v)&&Number.isSafeInteger(v)&&v>=0
function financeiro(raw:unknown,p:{inicio:string;fim:string}):FinanceiroCentral{
 const r=obj(raw),d=obj(r.dre),periodo=obj(r.periodo)
 if(periodo.inicio!==p.inicio||periodo.fim!==p.fim||!numero(d.receitaTotal)||!numero(d.cmvPrevisto)||!(d.margemBrutaProjetada===null||numero(d.margemBrutaProjetada))||!Array.isArray(r.avisos)||!r.avisos.every(a=>typeof a==='string'))throw Error('Resposta financeira inválida ou de outro período.')
 return {dre:{receitaTotal:d.receitaTotal,cmvPrevisto:d.cmvPrevisto,margemBrutaProjetada:d.margemBrutaProjetada},avisos:r.avisos}
}
function historico(raw:unknown):NotasCentral{
 const n=obj(obj(raw).resumo)
 if(!quantidade(n.totalNfs)||!quantidade(n.totalItens)||!quantidade(n.totalPendentes))throw Error('Resumo histórico indisponível.')
 return {resumo:{totalNfs:n.totalNfs,totalItens:n.totalItens,totalPendentes:n.totalPendentes}}
}
function competencia(raw:unknown,mes:string):AutomaticosCentral{
 const r=obj(raw)
 if(obj(r.registro).mes!==mes||!r.automaticos||typeof r.automaticos!=='object')throw Error('Resposta da competência inválida ou de outro mês.')
 const auto=obj(r.automaticos),n=obj(auto.notas),f=obj(auto.folha)
 return {notas:quantidade(n.quantidade)?{quantidade:n.quantidade,valor:dinheiro(n.valor)}:null,folha:quantidade(f.quantidade)?{quantidade:f.quantidade,proventos:dinheiro(f.proventos),descontos:dinheiro(f.descontos),liquido:dinheiro(f.liquido)}:null}
}
export async function consultarCentral(mes:string,ler:Leitor){
 const p=periodoMensal(mes)
 const rs=await Promise.allSettled([
  Promise.resolve().then(()=>ler('/api/relatorios/financeiro?'+new URLSearchParams(p))).then(r=>financeiro(r,p)),
  Promise.resolve().then(()=>ler('/api/compras/nfs?limit=1')).then(historico),
  Promise.resolve().then(()=>ler('/api/consultoria/competencia?mes='+encodeURIComponent(mes))).then(r=>competencia(r,mes))
 ] as const)
 const [d,n,a]=rs
 const erros=rs.flatMap((r,i)=>r.status==='rejected'?[['DRE gerencial','Histórico de notas','Notas e folha da competência'][i]+': '+(r.reason instanceof Error?r.reason.message:'Falha na consulta')]:[])
 return {dados:d.status==='fulfilled'?d.value:null,notas:n.status==='fulfilled'?n.value:null,automaticos:a.status==='fulfilled'?a.value:null,erros}
}
