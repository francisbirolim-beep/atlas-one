import {NextRequest,NextResponse} from 'next/server'
import {autenticarTenant} from '@/lib/tenantServer'
import {supabaseAdmin as db} from '@/lib/supabaseAdmin'
export const dynamic='force-dynamic'
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v)
const resposta=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function obraDaEmpresa(id:string,clienteId:string,empresaId:string){
 const {data,error}=await db.from('obras').select('id').eq('id',id).eq('cliente_id',clienteId).eq('empresa_id',empresaId).maybeSingle()
 if(error)throw error
 return data
}
export async function GET(req:NextRequest){
 try{
  const u=await autenticarTenant(req)
  if(!u)return resposta({error:'Sessão inválida.'},401)
  if(u.role!=='master')return resposta({error:'Confirmação comercial disponível para Master.'},403)
  const obraId=req.nextUrl.searchParams.get('obraId'),clienteId=req.nextUrl.searchParams.get('clienteId')
  if(!uuid(obraId)||!uuid(clienteId))return resposta({error:'Vínculo inválido.'},400)
  if(!await obraDaEmpresa(obraId,clienteId,u.empresa_id))return resposta({error:'Obra não encontrada.'},404)
  const vinculo=await db.from('obra_responsavel_comercial').select('vendedor_id,vendedor_nome,origem,registrado_em').eq('obra_id',obraId).eq('empresa_id',u.empresa_id).maybeSingle()
  if(vinculo.error)throw vinculo.error
  if(vinculo.data)return resposta({vinculo:vinculo.data,usuarios:[]})
  const usuarios=await db.from('usuarios').select('id,nome,cargo').eq('empresa_id',u.empresa_id).order('nome').limit(1001)
  if(usuarios.error||(usuarios.data||[]).length>=1000)throw Error('Consulta de usuários incompleta')
  return resposta({vinculo:null,usuarios:usuarios.data||[]})
 }catch{return resposta({error:'Cadastro comercial indisponível.'},503)}
}
export async function POST(req:NextRequest){
 try{
  const u=await autenticarTenant(req)
  if(!u)return resposta({error:'Sessão inválida.'},401)
  if(u.role!=='master')return resposta({error:'Apenas Master pode confirmar o vínculo inicial.'},403)
  const body=await req.json().catch(()=>null)
  if(!body||!uuid(body.obraId)||!uuid(body.clienteId)||!uuid(body.vendedorId))return resposta({error:'Vínculo inválido.'},400)
  if(!await obraDaEmpresa(body.obraId,body.clienteId,u.empresa_id))return resposta({error:'Obra não encontrada.'},404)
  const vendedor=await db.from('usuarios').select('id,nome').eq('empresa_id',u.empresa_id).eq('id',body.vendedorId).maybeSingle()
  if(vendedor.error)throw vendedor.error
  if(!vendedor.data)return resposta({error:'Usuário não pertence à empresa.'},400)
  const r=await db.from('obra_responsavel_comercial').insert({obra_id:body.obraId,empresa_id:u.empresa_id,vendedor_id:vendedor.data.id,vendedor_nome:vendedor.data.nome,origem:'confirmacao_manual',registrado_por:u.id})
  if(r.error?.code==='23505')return resposta({error:'A obra já possui vínculo comercial. Não será sobrescrito.'},409)
  if(r.error)throw r.error
  return resposta({ok:true})
 }catch{return resposta({error:'Não foi possível confirmar o vendedor.'},503)}
}
