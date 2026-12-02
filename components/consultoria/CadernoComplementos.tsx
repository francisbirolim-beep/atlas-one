'use client'
import {useEffect,useState} from 'react'
import {tokenAtual} from '@/lib/auth'
import {complementos,periodoMensal} from '@/lib/contabilidade/fontes'
import {compararCenario,type CompetenciaFiscal} from '@/lib/contabilidade/cenarios'
import {requisitosFiscais,type RevisaoFiscal} from '@/lib/contabilidade/validacao'

type Automaticos={notas:{quantidade:number;valor:number|null}|null;folha:{quantidade:number;proventos:number|null;descontos:number|null;liquido:number|null}|null}
type Dados={registro:CompetenciaFiscal;automaticos:Automaticos}
const moeda=(n:number|null|undefined)=>n==null?'Não apurado':n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const rotulo=(v:string|undefined)=>v?.trim()||'Pendente'
export function competenciaCompleta(inicio:string,fim:string){
 const mes=inicio.slice(0,7)
 try{const p=periodoMensal(mes);return p.inicio===inicio&&p.fim===fim?mes:null}catch{return null}
}
export default function CadernoComplementos({inicio,fim,revisao,onPronto}:{inicio:string;fim:string;revisao:number;onPronto:(pronto:boolean)=>void}){
 const [dados,setDados]=useState<Dados|null>(null),[fiscal,setFiscal]=useState<RevisaoFiscal[]|null>(null),[avisos,setAvisos]=useState<string[]>([]),[ocupado,setOcupado]=useState(true)
 const mes=competenciaCompleta(inicio,fim)
 useEffect(()=>{
  const ctrl=new AbortController()
  setDados(null);setFiscal(null);setAvisos([]);setOcupado(true);onPronto(false)
  async function consultar(){
   try{
    const token=await tokenAtual();if(!token)throw Error('Sessão expirada.')
    const ler=async(path:string)=>{const r=await fetch(path,{headers:{Authorization:'Bearer '+token},signal:ctrl.signal,cache:'no-store'});if(!r.ok)throw Error('Consulta indisponível');return r.json()}
    const [perfil,competencia]=await Promise.allSettled([ler('/api/consultoria/validacao'),mes?ler('/api/consultoria/competencia?mes='+mes):Promise.resolve(null)])
    if(ctrl.signal.aborted)return
    const erros:string[]=[]
    if(perfil.status==='fulfilled')setFiscal(perfil.value.registros)
    else erros.push('Cadastro fiscal indisponível; não foi possível confirmar a situação atual.')
    if(competencia.status==='fulfilled')setDados(competencia.value)
    else erros.push('Complementos da competência indisponíveis; não foram estimados valores.')
    if(!mes)erros.push('Os complementos contábeis mensais não são agregados em períodos parciais ou de vários meses. Selecione um mês completo para consultá-los.')
    setAvisos(erros)
   }catch(e){if(!ctrl.signal.aborted)setAvisos([e instanceof Error?e.message:'Consulta indisponível.'])}
   finally{if(!ctrl.signal.aborted){setOcupado(false);onPronto(true)}}
  }
  void consultar()
  return ()=>ctrl.abort()
 },[inicio,fim,revisao,mes,onPronto])
 return <section className="book-pagina text-slate-900">
  <header className="mb-5 border-b-2 border-blue-700 pb-4"><img src="/branding/esquadrifacio-logo-r-transparente-claro.webp" alt="Esquadrifácio" width={1280} height={236} className="h-auto w-full max-w-[188px]"/><h2 className="mt-3 text-2xl font-bold">Complementos da Consultoria</h2><p className="text-xs">Dados consultados na emissão · {inicio} a {fim}</p></header>
  {ocupado&&<p role="status">Consultando fontes e registros de conferência...</p>}
  {avisos.map(a=><p key={a} className="my-2 rounded border border-amber-300 bg-amber-50 p-2 text-xs">{a}</p>)}
  <h3 className="mt-4 font-bold">Cadastro fiscal — situação atual</h3>
  <p className="text-xs text-slate-600">Não é um retrato histórico da situação fiscal no período selecionado. Sugestões não registradas ou dados sem comprovação não são considerados validados.</p>
  <table className="livro-tabela mt-2 w-full border-collapse text-[10px]"><thead><tr className="bg-slate-100"><th className="border p-2 text-left">Requisito</th><th className="border p-2 text-left">Situação</th></tr></thead><tbody>{requisitosFiscais.map(([id,n])=><tr key={id}><td className="border p-2">{n}</td><td className="border p-2">{fiscal===null?'Não consultado':fiscal.find(x=>x.campo===id)?.situacao||'Pendente'}</td></tr>)}</tbody></table>
  {mes&&<><h3 className="mt-5 font-bold">Fontes automáticas da competência {mes}</h3><p className="text-xs">Notas fiscais de entrada confirmadas: {dados?.automaticos.notas?dados.automaticos.notas.quantidade+' registros · '+moeda(dados.automaticos.notas.valor):'Não apurado'}. Não equivalem ao CMV realizado nem ao crédito fiscal.</p><p className="mt-2 text-xs">Holerites emitidos: {dados?.automaticos.folha?dados.automaticos.folha.quantidade+' registros · proventos '+moeda(dados.automaticos.folha.proventos)+' · líquido '+moeda(dados.automaticos.folha.liquido):'Não apurado'}. Não equivale à folha completa ou aos encargos.</p>
  <h3 className="mt-5 font-bold">Complementos informados pelo responsável</h3><p className="text-xs">Última revisão: {dados?.registro.criadoEm?new Date(dados.registro.criadoEm).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Nenhuma revisão registrada'}. Informações manuais não representam fechamento homologado.</p>
  <table className="livro-tabela mt-2 w-full table-fixed border-collapse text-[10px]"><thead><tr className="bg-slate-100"><th className="w-1/4 border p-2 text-left">Grupo</th><th className="border p-2 text-left">Informação</th><th className="w-1/4 border p-2 text-left">Fonte</th></tr></thead><tbody>{complementos.map(([k,n])=><tr key={k}><td className="border p-2 align-top">{n}</td><td className="break-words whitespace-pre-wrap border p-2 align-top">{dados?rotulo(dados.registro.complementos[k]?.valor):'Não consultado'}</td><td className="break-words border p-2 align-top">{dados?rotulo(dados.registro.complementos[k]?.fonte):'Não consultado'}</td></tr>)}</tbody></table>
  <h3 className="mt-5 font-bold">Cenários tributários · comparação manual</h3><p className="text-xs">Valores informados com memória de cálculo; sem apuração automática, sem recomendação de mudança. Receita fiscal comparável: {rotulo(dados?.registro.receitaComparavel)}.</p>
  <table className="livro-tabela mt-2 w-full border-collapse text-[10px]"><thead><tr className="bg-slate-100">{['Regime','Aplicabilidade','Tributos líquidos','Custo total'].map(n=><th key={n} className="border p-2 text-left">{n}</th>)}</tr></thead><tbody>{dados?.registro.cenarios.map(c=>{const r=compararCenario(c,dados.registro.receitaComparavel);return <tr key={c.regime}><td className="border p-2">{c.regime}</td><td className="border p-2">{c.viabilidade}</td><td className="border p-2">{moeda(r?.imposto)}</td><td className="border p-2">{moeda(r?.total)}</td></tr>})||<tr><td colSpan={4} className="border p-2">Dados não consultados.</td></tr>}</tbody></table></>}
  <footer className="book-rodape mt-8 border-t pt-2 text-[10px] text-slate-500">Atlas One · Consultoria · Informações de leitura, sem alteração de lançamentos.</footer>
 </section>
}
