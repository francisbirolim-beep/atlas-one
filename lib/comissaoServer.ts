import {NextRequest} from 'next/server'
import {supabaseAdmin as db} from '@/lib/supabaseAdmin'
import {consolidarDesempenhoVendedores,type ObraComercial,type VinculoComercial} from '@/lib/desempenhoVendedores'
import {apurarCompetencia,selecionarPolitica,type PoliticaComissao,type ItemApuracao} from '@/lib/comissaoMotor'
import {chaveDiaComissao,lerDiaComissao} from '@/lib/comissaoPagamento'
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
 const fila=consolidarDesempenhoVendedores([],[],vendas,obras,vinculos).fila
 // Uma obra pode ter orçamentos de vendedores diferentes: vale o vendedor do orçamento que foi vendido.
 const doOrcamento=new Map<string,string>(),orcIds=[...new Set(fila.map(f=>f.orcamentoId).filter(Boolean))]
 for(let i=0;i<orcIds.length;i+=100){
  const r=await db.from('orcamentos').select('id,vendedor_id').eq('empresa_id',empresaId).in('id',orcIds.slice(i,i+100))
  if(r.error)throw Error('Vendedores dos orçamentos indisponíveis')
  for(const o of r.data||[])if(o.vendedor_id)doOrcamento.set(o.id,o.vendedor_id)
 }
 return fila.map(f=>doOrcamento.has(f.orcamentoId)?{...f,vendedorId:doOrcamento.get(f.orcamentoId)!}:f)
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

export const combinacaoSuportada=(base:string,gatilho:string)=>(base==='valor_venda'&&gatilho==='venda')||(base==='valor_recebido'&&gatilho==='recebimento')

/** Valor recebido na competência: alocações tipo 'conta' de recebimentos não cancelados, pela data do recebimento.
 * Descontos e créditos não contam. Vendedor = vínculo da obra da alocação (retroativo ou registrado até o dia do recebimento). */
export async function recebidoDaCompetencia(empresaId:string,competencia:string,beneficiarioPorUsuario:Map<string,string>):Promise<{itens:ItemApuracao[];semVinculo:number}>{
 const inicio=competencia+'-01',fim=fimDoMes(competencia)
 const rec:any[]=[]
 for(let p=0;;p+=1000){
  const r=await db.from('financeiro_recebimentos').select('id,obra_id,data_recebimento,status').eq('empresa_id',empresaId).neq('status','cancelado').gte('data_recebimento',inicio).lte('data_recebimento',fim).order('id').range(p,p+999)
  if(r.error)throw Error('Recebimentos indisponíveis')
  rec.push(...r.data||[]);if((r.data||[]).length<1000)break
  if(rec.length>20000)throw Error('Competência com registros demais.')
 }
 const aloc:any[]=[]
 for(let i=0;i<rec.length;i+=100){
  const r=await db.from('financeiro_recebimento_alocacoes').select('id,recebimento_id,obra_id,valor').eq('empresa_id',empresaId).eq('tipo','conta').in('recebimento_id',rec.slice(i,i+100).map(x=>x.id)).limit(5000)
  if(r.error)throw Error('Recebimentos indisponíveis')
  aloc.push(...r.data||[])
 }
 const porRec=new Map(rec.map(x=>[x.id,x]))
 const obraIds=[...new Set(aloc.map(a=>a.obra_id||porRec.get(a.recebimento_id)?.obra_id).filter((x:any):x is string=>!!x))]
 const vinc=new Map<string,any>()
 for(let i=0;i<obraIds.length;i+=100){
  const r=await db.from('obra_responsavel_comercial').select('obra_id,vendedor_id,registrado_em,retroativo').eq('empresa_id',empresaId).in('obra_id',obraIds.slice(i,i+100))
  if(r.error)throw Error('Vínculos indisponíveis')
  for(const v of r.data||[])vinc.set(v.obra_id,v)
 }
 const itens:ItemApuracao[]=[];let semVinculo=0
 for(const a of aloc){
  const re=porRec.get(a.recebimento_id);const obra=a.obra_id||re?.obra_id
  const v=obra?vinc.get(obra):undefined
  const limite=Date.parse(re.data_recebimento+'T23:59:59-03:00')
  const b=v?.vendedor_id?beneficiarioPorUsuario.get(v.vendedor_id):undefined
  if(!b||!(v.retroativo||Date.parse(v.registrado_em)<=limite)){semVinculo++;continue}
  const centavos=Math.round(Number(a.valor)*100)
  if(!Number.isSafeInteger(centavos)||centavos<0)throw Error('Valor recebido inválido.')
  itens.push({vendaId:a.id,vendedorId:b,baseCentavos:centavos,estado:'ativo'})
 }
 return {itens,semVinculo}
}

export async function calcularComissao(empresaId:string,benefId:string,competencia:string){
 const [bn,po]=await Promise.all([
  db.from('comercial_beneficiarios').select('id,nome,usuario_id,rh_pessoa_id,tipo,ativo').eq('empresa_id',empresaId).eq('tipo','vendedor'),
  db.from('comercial_politicas_comissao').select('*').eq('empresa_id',empresaId)
 ])
 if(bn.error||po.error)throw Error('Cadastros indisponíveis')
 const b=(bn.data||[]).find(x=>x.id===benefId&&x.ativo)
 if(!b)throw Error('Vendedor inválido ou inativo.')
 const porUsuario=new Map((bn.data||[]).filter(x=>x.usuario_id).map(x=>[x.usuario_id as string,x.id as string]))
 const politicas=(po.data||[]).map(politicaDoBanco)
 const sel=selecionarPolitica(politicas,empresaId,benefId,competencia+'-01').politica
 const usaRecebido=sel?.base==='valor_recebido'&&sel.gatilho==='recebimento'
 const {itens,semVinculo}=usaRecebido?await recebidoDaCompetencia(empresaId,competencia,porUsuario):itensPorBeneficiario(await vendasDaCompetencia(empresaId,competencia),porUsuario)
 const r=apurarCompetencia(politicas,empresaId,benefId,competencia,itens)
 const pol=politicas.find(p=>p.id===r.politicaId)||null
 const suportada=!pol||combinacaoSuportada(pol.base,pol.gatilho)
 return {benef:b,calc:suportada?r:{...r,estado:'base_nao_suportada' as const,comissaoCentavos:null},politica:pol,semVinculo,suportada}
}

export async function diaPagamentoComissao(empresaId:string){
 const r=await db.from('configuracoes_gerais').select('valor').eq('empresa_id',empresaId).eq('chave',chaveDiaComissao(empresaId)).maybeSingle()
 if(r.error)throw Error('Configuração indisponível')
 return lerDiaComissao(r.data?.valor)
}
