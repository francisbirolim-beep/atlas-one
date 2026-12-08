import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { usuarioPodeAcaoServer } from '@/lib/acessoUsuarioServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { consolidarParceiros } from '@/lib/parceirosPedido'
export const dynamic='force-dynamic'
const resp=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(req:NextRequest){
 try{
  const u=await autenticarTenant(req);if(!u)return resp({error:'Sessão inválida'},401)
  if(!await usuarioPodeAcaoServer({usuarioId:u.id,role:u.role,empresaId:u.empresa_id,setorId:'orcamentos',acaoId:'comercial.pedido_orcamento.consultar',minimo:'consulta'}))return resp({error:'Acesso indisponível'},403)
  const id=req.nextUrl.searchParams.get('obraId')||'';if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return resp({error:'Obra inválida'},400)
  const obra=await db.from('obras').select('id').eq('empresa_id',u.empresa_id).eq('id',id).maybeSingle();if(obra.error)throw obra.error;if(!obra.data)return resp({error:'Obra não encontrada'},404)
  const {data,error}=await db.from('vendas_obras').select('id,orcamento_id,parceiros_obra_snapshot').eq('empresa_id',u.empresa_id).eq('obra_id',id).order('created_at',{ascending:false}).limit(101)
  if(error)throw error;if((data||[]).length>100)return resp({error:'Muitas vendas nesta obra. Consulte o histórico individual.'},422)
  return resp({vendas:(data||[]).map(v=>({id:v.id,orcamentoId:v.orcamento_id,parceiros:consolidarParceiros(v.parceiros_obra_snapshot)})).filter(v=>v.parceiros.length)})
 }catch{return resp({error:'Consulta de parceiros indisponível.'},503)}
}
