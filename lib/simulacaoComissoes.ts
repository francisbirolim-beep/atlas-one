/** Prévia não financeira: somente sobre valor bruto de venda ativa confirmada.
 * Não cria direito a comissão, lançamento, aprovação ou conta a pagar.
 * Percentual e vencimento são explicitamente informados pelo Master.
 */
export type VendaComissao={id:string;numero:number|null;vendedorId:string|null;vendedorNome:string|null;valorVenda:number;dataComercial:string|null}
export type RegraSimulada={percentual:string;vencimento:string}
export type EstadoSimulacao='simulada'|'vendedor_pendente'|'regra_pendente'|'regra_invalida'|'valor_invalido'|'data_invalida'
const diaValido=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
export function percentualPontosBase(s:string):number|null{
 const v=s.trim().replace(',','.')
 if(!/^\d{1,3}(?:\.\d{1,2})?$/.test(v))return null
 const [i,d='']=v.split('.'),p=Number(i)*100+Number(d.padEnd(2,'0'))
 return p>=0&&p<=10000?p:null
}
export function simularComissoes(vendas:VendaComissao[],regras:Record<string,RegraSimulada>){
 const vistos=new Set<string>()
 const linhas=vendas.map(v=>{
  if(!v.id||vistos.has(v.id))throw Error('Venda duplicada na consulta. Atualize o relatório.')
  vistos.add(v.id)
  const r=v.vendedorId?regras[v.vendedorId]:undefined
  const baseCentavos=Math.round(v.valorVenda*100)
  let estado:EstadoSimulacao='simulada',comissaoCentavos:number|null=null
  const pontos=r?percentualPontosBase(r.percentual):null
  if(!Number.isFinite(v.valorVenda)||!Number.isSafeInteger(baseCentavos)||baseCentavos<0||Math.abs(baseCentavos/100-v.valorVenda)>1e-7)estado='valor_invalido'
  else if(!v.vendedorId)estado='vendedor_pendente'
  else if(!r||!r.percentual.trim()||!r.vencimento)estado='regra_pendente'
  else if(pontos===null)estado='regra_invalida'
  else if(!v.dataComercial||!diaValido(v.dataComercial)||!diaValido(r.vencimento)||r.vencimento<v.dataComercial)estado='data_invalida'
  else comissaoCentavos=Number((BigInt(baseCentavos)*BigInt(pontos)+BigInt(5000))/BigInt(10000))
  return {...v,estado,comissaoCentavos,percentual:pontos===null?null:pontos/100,vencimento:estado==='simulada'?r!.vencimento:null}
 })
 let total=0
 for(const l of linhas){total+=l.comissaoCentavos??0;if(!Number.isSafeInteger(total))throw Error('Total fora do limite seguro. Reduza o período.')}
 return {linhas,totalCentavos:total,simuladas:linhas.filter(l=>l.estado==='simulada').length,pendentes:linhas.filter(l=>l.estado!=='simulada').length}
}
