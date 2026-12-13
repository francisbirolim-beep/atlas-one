import {NextRequest} from 'next/server'
import {supabaseAdmin as db} from '@/lib/supabaseAdmin'
import {consolidarDesempenhoVendedores,type ObraComercial,type VinculoComercial} from '@/lib/desempenhoVendedores'
import type {PoliticaComissao,ItemApuracao} from '@/lib/comissaoMotor'
import type {UsuarioTenant} from '@/lib/tenantServer'

export type AcessoComissao={consultar:boolean;configurar:boolean;aprovar:boolean;master:boolean}
/** Master tem tudo; os demais só o que o Master concedeu em comercial_comissao_acessos. */
export async function acessoComissao(u:UsuarioTenant):Promise<AcessoComissao>{
 if(u.role==='master')return {consultar:true,configurar:true,aprovar:true,master:true}
 const r=await db.from('comercial_comissao_acessos').select('consultar,configurar,aprovar').eq('empresa_id',u.empresa_id).eq('usuario_id',u.id).maybeSingle()
 if(r.error)throw Error('Acessos indisponíveis')
 const d=r.data
 return {consultar:!!d&&(d.consultar||d.configurar||d.aprovar),configurar:!!d?.configurar,aprovar:!!d?.aprovar,master:false}
}
export function fimDoMes(competencia:string){const [a,m]=competencia.split('-').map(Number);return new Date(Date.UTC(a,m,0)).toISOString().slice(0,10)}
export const politicaDoBanco=(p:any):PoliticaComissao=>({id:p.id,empresaId:p.empresa_id,beneficiarioId:p.beneficiario_id,inicio:p.inicio,fim:p.fim,estado:p.estado,base:p.base,gatilho:p.gatilho,modo:p.modo,faixas:Array.isArray(p.faixas)?p.faixas:[]})

/** Vendas confirmadas da competência, com o vendedor identificado pelo vínculo da obra (mesma regra do painel de desempenho). */
export async function vendasDaCompetencia(empresaId:string,competencia:string){
 const inicio=competencia+'-01',fim=fimDoMes(competencia)
 const v=await db.from('vendas_obras_data_comercial').select('id,numero,cliente_id,orcamento_id,confirmado_em,valor_venda,data_comercial').eq('empresa_id',empresaId).is('excluida_em',null).not('confirmado_em','is',null).eq('status','ativa').gte('data_comercial',inicio).lte('data_comercial',fim).limit(1001)
 if(v.error)throw Error('Vendas indisponíveis')
 if((v.data||[]).length>1000)throw Error('Competência com registros demais.')
 const vendas=[] as any[]
 const ids=(v.data||[]).map(x=>x.id)
 for(let i=0;i<ids.length;i+=100){
  const r=await db.from('vendas_obras').select('id,obra_id,cliente_id,orcamento_id').eq('empresa_id',empresaId).in('id',ids.slice(i,i+100))
  if(r.error)throw Error('Vendas indisponíveis')
  const mapa=new Map((r.data||[]).map(x=>[x.id,x]))
  for(const x of (v.data||[]).slice(i,i+100)){
   const vin=mapa.get(x.id)
   if(!vin||vin.cliente_id!==x.cliente_id||vin.orcamento_id!==x.orcamento_id)throw Error('Venda divergente')
   vendas.push({...x,obra_id:vin.obra_id})
  }
 }
 const obraIds=[...new Set(vendas.map(x=>x.obra_id).filter((x:any):x is string=>!!x))]
 const obras:ObraComercial[]=[],vinculos:VinculoComercial[]=[]
 for(let i=0;i<obraIds.length;i+=100){
  const lote=obraIds.slice(i,i+100)
  const [a,b]=await Promise.all([
   db.from('obras').select('id,cliente_id').eq('empresa_id',empresaId).in('id',lote),
   db.from('obra_responsavel_comercial').select('obra_id,vendedor_id,vendedor_nome,registrado_em,retroativo').eq('empresa_id',empresaId).in('obra_id',lote)
  ])
  if(a.error||b.error)throw Error('Vínculos indisponíveis')
  obras.push(...a.data||[]);vinculos.push(...b.data||[])
 }
 return consolidarDesempenhoVendedores([],[],vendas,obras,vinculos).fila
}
export function itensPorBeneficiario(fila:Array<{id:string;valorVenda:number;vendedorId:string|null}>,beneficiarioPorUsuario:Map<string,string>):{itens:ItemApuracao[];semVinculo:number}{
 const itens:ItemApuracao[]=[];let semVinculo=0
 for(const f of fila){
  const b=f.vendedorId?beneficiarioPorUsuario.get(f.vendedorId):undefined
  if(!b){semVinculo++;continue}
  itens.push({vendaId:f.id,vendedorId:b,baseCentavos:Math.round(f.valorVenda*100),estado:'ativo'})
 }
 return {itens,semVinculo}
}
