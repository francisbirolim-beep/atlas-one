export type VinculoComercial={obra_id:string;vendedor_id:string|null;vendedor_nome:string;registrado_em:string;retroativo?:boolean}
export type ObraComercial={id:string;cliente_id:string}
type Prospec={id:string;responsavel_id:string;responsavel_nome:string}
type Proposta={id:string;obra_id:string|null;cliente_id:string|null;created_at:string}
type Venda={id:string;numero:number|null;obra_id:string|null;cliente_id:string|null;confirmado_em:string;data_comercial?:string;valor_venda:number|string;orcamento_id:string}
export type IndicadorVendedor={id:string|null;nome:string;prospeccoes:number;orcamentos:number;vendas:number;valorVendas:number}
export function consolidarDesempenhoVendedores(prospeccoes:Prospec[],orcamentos:Proposta[],vendas:Venda[],obras:ObraComercial[],vinculos:VinculoComercial[]){
 const mapaObras=new Map(obras.map(o=>[o.id,o]))
 const mapaVinculos=new Map(vinculos.map(v=>[v.obra_id,v]))
 const linhas=new Map<string,IndicadorVendedor>()
 function linha(id:string|null,nome:string){
  const chave=id||'sem-vinculo'
  if(!linhas.has(chave))linhas.set(chave,{id,nome:id?nome:'Vínculo a conferir',prospeccoes:0,orcamentos:0,vendas:0,valorVendas:0})
  return linhas.get(chave)!
 }
 function identificar(obraId:string|null,clienteId:string|null,data:string){
  const obra=obraId?mapaObras.get(obraId):null
  const v=obraId?mapaVinculos.get(obraId):null
  if(!obra||!clienteId||obra.cliente_id!==clienteId||!v?.vendedor_id)return {id:null,nome:'',motivo:'Obra ou vendedor sem vínculo confirmado'}
  const instante=Date.parse(data),registro=Date.parse(v.registrado_em)
  if(!Number.isFinite(instante)||!Number.isFinite(registro)||(registro>instante&&!v.retroativo))return {id:null,nome:'',motivo:'Vínculo cadastrado após o evento; revisão histórica necessária'}
  return {id:v.vendedor_id,nome:v.vendedor_nome,motivo:''}
 }
 for(const p of prospeccoes)linha(p.responsavel_id,p.responsavel_nome).prospeccoes++
 for(const o of orcamentos){const v=identificar(o.obra_id,o.cliente_id,o.created_at);linha(v.id,v.nome).orcamentos++}
 const fila=vendas.map(v=>{
  const x=identificar(v.obra_id,v.cliente_id,v.confirmado_em)
  const valor=Number(v.valor_venda)
  if(!Number.isFinite(valor))throw Error('Valor de venda inválido')
  const l=linha(x.id,x.nome);l.vendas++;l.valorVendas=Math.round((l.valorVendas+valor)*100)/100
  return {id:v.id,numero:v.numero,obraId:mapaObras.get(v.obra_id||'')?.cliente_id===v.cliente_id?v.obra_id:null,orcamentoId:v.orcamento_id,confirmadoEm:v.confirmado_em,dataComercial:v.data_comercial||null,valorVenda:valor,vendedorId:x.id,vendedorNome:x.nome||null,situacao:x.id?'Vínculo identificado — regra de comissão pendente':'Revisar atribuição',motivo:x.motivo}
 })
 return {linhas:[...linhas.values()].sort((a,b)=>a.id===null?1:b.id===null?-1:a.nome.localeCompare(b.nome,'pt-BR')),fila}
}
