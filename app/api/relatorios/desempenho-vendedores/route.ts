import {NextRequest,NextResponse} from 'next/server'
import {autenticarTenant} from '@/lib/tenantServer'
import {supabaseAdmin as db} from '@/lib/supabaseAdmin'
import {consolidarDesempenhoVendedores,type ObraComercial,type VinculoComercial} from '@/lib/desempenhoVendedores'
const dataValida=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
export const dynamic='force-dynamic'
const resposta=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(req:NextRequest){
 try{
  const u=await autenticarTenant(req)
  if(!u)return resposta({error:'Sessão inválida.'},401)
  // Até definir as permissões financeiras específicas, nenhuma comissão é exposta a outros usuários.
  if(u.role!=='master')return resposta({error:'Painel de conferência comercial restrito ao Master.'},403)
  const inicio=req.nextUrl.searchParams.get('inicio')||'',fim=req.nextUrl.searchParams.get('fim')||''
  if(!dataValida(inicio)||!dataValida(fim)||inicio>fim)return resposta({error:'Período inválido.'},400)
  const de=inicio+'T00:00:00-03:00',ate=fim+'T23:59:59.999-03:00'
  const [p,o,v]=await Promise.all([
   db.from('prospeccoes').select('id,responsavel_id,responsavel_nome').eq('empresa_id',u.empresa_id).gte('created_at',de).lte('created_at',ate).limit(1001),
   db.from('orcamentos').select('id,obra_id,cliente_id,created_at').eq('empresa_id',u.empresa_id).or('eh_assistencia.is.null,eh_assistencia.eq.false').or('modo_entrada.is.null,modo_entrada.not.in.(assistencia,balcao)').gte('created_at',de).lte('created_at',ate).limit(1001),
   db.from('vendas_obras_data_comercial').select('id,numero,cliente_id,orcamento_id,confirmado_em,valor_venda,data_comercial').eq('empresa_id',u.empresa_id).is('excluida_em',null).not('confirmado_em','is',null).eq('status','ativa').gte('data_comercial',inicio).lte('data_comercial',fim).limit(1001)
  ])
  if(p.error||o.error||v.error)throw Error('Consulta incompleta')
  if([p,o,v].some(r=>(r.data||[]).length>=1000))return resposta({error:'Reduza o período para consultar todos os registros.'},422)
  const vendas=[] as Array<{id:string;numero:number|null;obra_id:string|null;cliente_id:string|null;orcamento_id:string;confirmado_em:string;valor_venda:number|string;data_comercial:string}>
  // Vínculo da própria venda, sem inferir obra pelo cadastro do cliente.
  const vendaIds=(v.data||[]).map(x=>x.id)
  for(let i=0;i<vendaIds.length;i+=100){
   const r=await db.from('vendas_obras').select('id,obra_id,cliente_id,orcamento_id').eq('empresa_id',u.empresa_id).in('id',vendaIds.slice(i,i+100))
   if(r.error)throw Error('Vendas indisponíveis')
   const mapa=new Map((r.data||[]).map(x=>[x.id,x]))
   for(const x of (v.data||[]).slice(i,i+100)){
    const vinculo=mapa.get(x.id)
    if(!vinculo||vinculo.cliente_id!==x.cliente_id||vinculo.orcamento_id!==x.orcamento_id)throw Error('Venda divergente')
    vendas.push({...x,obra_id:vinculo.obra_id})
   }
  }
  const ids=[...new Set([...(o.data||[]),...vendas].map(x=>x.obra_id).filter((x):x is string=>!!x))]
  const obras:ObraComercial[]=[],vinculos:VinculoComercial[]=[]
  for(let i=0;i<ids.length;i+=100){
   const lote=ids.slice(i,i+100)
   const [a,b]=await Promise.all([
    db.from('obras').select('id,cliente_id').eq('empresa_id',u.empresa_id).in('id',lote),
    db.from('obra_responsavel_comercial').select('obra_id,vendedor_id,vendedor_nome,registrado_em,retroativo').eq('empresa_id',u.empresa_id).in('obra_id',lote)
   ])
   if(a.error||b.error)throw Error('Vínculos indisponíveis')
   obras.push(...a.data||[]);vinculos.push(...b.data||[])
  }
  return resposta(consolidarDesempenhoVendedores(p.data||[],o.data||[],vendas,obras,vinculos))
 }catch{return resposta({error:'Não foi possível consultar o desempenho completo.'},503)}
}
