export const areasPrazos=['Tributária','Contábil','RH','Financeira','Jurídica','Gestão'] as const
export const situacoesPrazos=['A confirmar','Aplicável','Não aplicável','Cumprido','Substituído'] as const
export type PrazoLegal={id:string;obrigacao:string;area:string;vencimento:string;ato:string;url:string;situacao:typeof situacoesPrazos[number];responsavel:string;autor:string;criadoEm:string}
export function dataBrasilia(agora=new Date()){
 const partes=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(agora)
 return ['year','month','day'].map(k=>partes.find(p=>p.type===k)?.value).join('-')
}
export function dataValida(v:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false
 const n=Date.parse(v+'T00:00:00Z')
 return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v
}
export function alertaPrazo(p:Pick<PrazoLegal,'vencimento'|'situacao'>,hoje=dataBrasilia()){
 if(!dataValida(p.vencimento)||!dataValida(hoje))return {dias:null,rotulo:'Data inválida'}
 const dias=(Date.parse(p.vencimento+'T00:00:00Z')-Date.parse(hoje+'T00:00:00Z'))/86400000
 if(p.situacao!=='Aplicável')return {dias,rotulo:p.situacao}
 return {dias,rotulo:dias<0?'Vencido':dias===0?'Vence hoje':dias<=1?'Alerta de 1 dia':dias<=7?'Alerta de 7 dias':dias<=15?'Alerta de 15 dias':dias<=30?'Alerta de 30 dias':'Programado'}
}
