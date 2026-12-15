import {NextRequest,NextResponse} from 'next/server'
import {autenticarTenant} from '@/lib/tenantServer'
import {autorizarRelatorio,carregarPermissoesRelatorios} from '@/lib/relatoriosPermissoesServer'
import {supabaseAdmin as db} from '@/lib/supabaseAdmin'
import {agruparOrcamentosTerritorio,agruparVendasTerritorio} from '@/lib/territorioComercial'
export const dynamic='force-dynamic'
const dataValida=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
type Orcamento={id:string;cliente_id:string|null;obra_id:string|null;cidade:string|null;obra_cidade:string|null;obra_bairro:string|null;status:string|null}
type Venda={id:string;orcamento_id:string|null;cliente_id:string|null;obra_id:string|null}
type Obra={id:string;cliente_id:string;cidade:string|null;bairro:string|null;uf:string|null}
const headers={'Cache-Control':'private, no-store'}
export async function GET(req:NextRequest){
 const u=await autenticarTenant(req)
 if(!u)return NextResponse.json({error:'Sessão inválida.'},{status:401,headers})
 const bloqueio=await autorizarRelatorio(req,u,'comercial')
 if(bloqueio)return bloqueio
 const inicio=req.nextUrl.searchParams.get('inicio')||'',fim=req.nextUrl.searchParams.get('fim')||''
 if(!dataValida(inicio)||!dataValida(fim)||inicio>fim)return NextResponse.json({error:'Período inválido.'},{status:400,headers})
 try{
  const acesso=(await carregarPermissoesRelatorios(u)).comercial
  // Filtro opcional: vendedor = quem criou o orçamento. Só vale para quem enxerga a equipe.
  const vendedorParam=req.nextUrl.searchParams.get('vendedor')||''
  const vendedor=!acesso.proprios&&/^[0-9a-f-]{36}$/i.test(vendedorParam)?vendedorParam:''
  const campos='id,cliente_id,obra_id,cidade,obra_cidade,obra_bairro,status'
  const orcamentos=new Map<string,Orcamento>(),obras=new Map<string,Obra>(),vendas=new Map<string,Venda>()
  const unicos=(ids:(string|null)[])=>[...new Set(ids.filter((id):id is string=>!!id))]
  const lotes=async(ids:string[],f:(lote:string[])=>Promise<void>)=>{for(let i=0;i<ids.length;i+=100)await f(ids.slice(i,i+100))}
  let consulta=db.from('orcamentos').select(campos).eq('empresa_id',u.empresa_id).gte('created_at',inicio+'T00:00:00-03:00').lte('created_at',fim+'T23:59:59.999-03:00')
  if(acesso.proprios)consulta=consulta.eq('criado_por_id',u.id)
  else if(vendedor)consulta=consulta.eq('criado_por_id',vendedor)
  const coorte=await consulta.limit(1000)
  if(coorte.error)throw coorte.error
  if((coorte.data||[]).length>=1000)return NextResponse.json({error:'Reduza o período para consultar todos os orçamentos.'},{status:422,headers})
  for(const o of coorte.data||[])orcamentos.set(o.id,o)
  // Competência independente da criação do orçamento; reutiliza a fonte oficial.
  const periodo=await db.from('vendas_obras_data_comercial').select('id,orcamento_id,cliente_id,valor_venda,data_comercial').eq('empresa_id',u.empresa_id).is('excluida_em',null).not('confirmado_em','is',null).eq('status','ativa').gte('data_comercial',inicio).lte('data_comercial',fim).limit(1000)
  if(periodo.error)throw periodo.error
  if((periodo.data||[]).length>=1000)return NextResponse.json({error:'Reduza o período para consultar todas as vendas.'},{status:422,headers})
  await lotes(unicos((periodo.data||[]).map(v=>v.orcamento_id)).filter(id=>!orcamentos.has(id)),async ids=>{
   let q=db.from('orcamentos').select(campos).eq('empresa_id',u.empresa_id).in('id',ids)
   if(acesso.proprios)q=q.eq('criado_por_id',u.id)
   else if(vendedor)q=q.eq('criado_por_id',vendedor)
   const r=await q;if(r.error)throw r.error
   for(const o of r.data||[])orcamentos.set(o.id,o)
  })
  // As vendas da coorte podem ter sido confirmadas em outro período.
  await lotes([...orcamentos.keys()],async ids=>{
   const r=await db.from('vendas_obras').select('id,orcamento_id,cliente_id,obra_id').eq('empresa_id',u.empresa_id).is('excluida_em',null).not('confirmado_em','is',null).eq('status','ativa').in('orcamento_id',ids)
   if(r.error)throw r.error;if((r.data||[]).length>=1000)throw Error('Resultado incompleto')
   for(const v of r.data||[])vendas.set(v.id,v)
  })
  if(!acesso.proprios&&!vendedor)await lotes((periodo.data||[]).map(v=>v.id).filter(id=>!vendas.has(id)),async ids=>{
   const r=await db.from('vendas_obras').select('id,orcamento_id,cliente_id,obra_id').eq('empresa_id',u.empresa_id).is('excluida_em',null).not('confirmado_em','is',null).eq('status','ativa').in('id',ids)
   if(r.error)throw r.error
   for(const v of r.data||[])vendas.set(v.id,v)
  })
  await lotes(unicos([...orcamentos.values()].map(o=>o.obra_id).concat([...vendas.values()].map(v=>v.obra_id))),async ids=>{
   const r=await db.from('obras').select('id,cliente_id,cidade,bairro,uf').eq('empresa_id',u.empresa_id).in('id',ids)
   if(r.error)throw r.error;for(const o of r.data||[])obras.set(o.id,o)
  })
  const vinculo=(v:Venda,o?:Orcamento)=>!!o&&v.cliente_id===o.cliente_id&&(!o.obra_id||!v.obra_id||o.obra_id===v.obra_id)
  const obraValida=(id:string|null|undefined,cliente:string|null|undefined)=>{const b=id?obras.get(id):undefined;return b&&cliente&&b.cliente_id===cliente?b:undefined}
  const fechados=new Set([...vendas.values()].filter(v=>v.orcamento_id&&vinculo(v,orcamentos.get(v.orcamento_id))).map(v=>v.orcamento_id))
  const propostas=agruparOrcamentosTerritorio((coorte.data||[]).map(o=>{
   const b=obraValida(o.obra_id,o.cliente_id)
   return {cidade:b?.cidade||o.obra_cidade||o.cidade,bairro:b?.bairro||o.obra_bairro,uf:b?.uf,status:o.status,vendido:fechados.has(o.id)}
  }))
  const vendasPeriodo=agruparVendasTerritorio((periodo.data||[]).flatMap(p=>{
   const v=vendas.get(p.id);if(!v)return []
   const o=v.orcamento_id?orcamentos.get(v.orcamento_id):undefined
   const valido=vinculo(v,o)
   if((acesso.proprios||vendedor)&&!valido)return []
   const b=obraValida(v.obra_id,v.cliente_id)||(valido?obraValida(o?.obra_id,o?.cliente_id):undefined)
   // Divergências ficam no grupo não informado, sem apagar a venda legítima.
   return [{cidade:b?.cidade||(valido?(o?.obra_cidade||o?.cidade):null),bairro:b?.bairro||(valido?o?.obra_bairro:null),uf:b?.uf,valor:Number(p.valor_venda||0),semObra:!b}]
  }))
  let vendedores:{id:string;nome:string}[]=[]
  if(!acesso.proprios){
   const r=await db.from('usuarios').select('id,nome').eq('empresa_id',u.empresa_id).order('nome').limit(200)
   if(!r.error)vendedores=(r.data||[]).map(x=>({id:String(x.id),nome:String(x.nome||'Sem nome')}))
  }
  return NextResponse.json({propostas,vendasPeriodo,vendedores},{headers})
 }catch{return NextResponse.json({error:'Não foi possível consultar o território completo.'},{status:500,headers})}
}
