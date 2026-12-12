import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { usuarioPodeAcaoServer } from '@/lib/acessoUsuarioServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
export const dynamic='force-dynamic'
const resposta=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(req:NextRequest){
 try{
  const u=await autenticarTenant(req);if(!u)return resposta({error:'Sessão inválida'},401)
  const comum={usuarioId:u.id,role:u.role,empresaId:u.empresa_id,minimo:'edicao' as const,setorId:'orcamentos'}
  const permissoes=await Promise.all(['criar','editar'].map(a=>usuarioPodeAcaoServer({...comum,acaoId:'comercial.pedido_orcamento.'+a})))
  if(!permissoes.some(Boolean))return resposta({error:'Acesso indisponível'},403)
  const q=(req.nextUrl.searchParams.get('q')||'').trim().replace(/[%_\\]/g,'').slice(0,100)
  if(q.length<2)return resposta({parceiros:[]})
  const {data,error}=await supabaseAdmin.from('comercial_beneficiarios').select('id,nome,categoria').eq('empresa_id',u.empresa_id).eq('tipo','parceiro').eq('ativo',true).ilike('nome','%'+q+'%').order('nome').limit(20)
  if(error)return resposta({error:'Cadastro indisponível'},503)
  return resposta({parceiros:data||[]})
 }catch{return resposta({error:'Consulta indisponível'},503)}
}
