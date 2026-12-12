import {NextRequest,NextResponse} from 'next/server'
import {autenticarTenant} from '@/lib/tenantServer'
import {supabaseAdmin as db} from '@/lib/supabaseAdmin'
import {validarFaixas,type Faixa} from '@/lib/comissaoMotor'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const resp=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v)
const dia=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&new Date(s).toISOString().slice(0,10)===s
export async function GET(req:NextRequest){
 const u=await autenticarTenant(req)
 if(!u)return resp({error:'Sessão inválida.'},401)
 if(u.role!=='master')return resp({error:'Acesso exclusivo do Master.'},403)
 const r=await db.from('comercial_politicas_comissao').select('*').eq('empresa_id',u.empresa_id).order('inicio',{ascending:false}).limit(500)
 if(r.error)return resp({error:'Consulta indisponível.'},503)
 return resp({politicas:r.data})
}
/** acao 'proposta': cria RASCUNHO (nunca calcula). acao 'aprovar': aprovação explícita do Master. */
export async function POST(req:NextRequest){
 const u=await autenticarTenant(req)
 if(!u)return resp({error:'Sessão inválida.'},401)
 if(u.role!=='master')return resp({error:'Acesso exclusivo do Master.'},403)
 if(process.env.VERCEL_ENV==='preview')return resp({error:'Prévia somente leitura.'},403)
 const b=await req.json().catch(()=>null)
 if(b?.acao==='proposta'){
  if(!uuid(b.beneficiarioId)||!dia(b.inicio)||(b.fim!=null&&!dia(b.fim))||(b.fim&&b.fim<=b.inicio))return resp({error:'Beneficiário ou vigência inválidos.'},422)
  if(!['valor_venda','margem','valor_recebido'].includes(b.base)||!['venda','recebimento'].includes(b.gatilho)||!['faixa_total','marginal'].includes(b.modo))return resp({error:'Base, gatilho e modo precisam ser escolhidos.'},422)
  const err=validarFaixas(b.faixas as Faixa[]);if(err)return resp({error:err},422)
  const p=await db.from('comercial_beneficiarios').select('tipo').eq('empresa_id',u.empresa_id).eq('id',b.beneficiarioId).eq('ativo',true).maybeSingle()
  if(p.error)return resp({error:'Consulta indisponível.'},503)
  if(p.data?.tipo!=='vendedor')return resp({error:'Beneficiário deve ser um vendedor ativo.'},422)
  const f=(b.faixas as Faixa[]).map(x=>({deCentavos:x.deCentavos,ateCentavos:x.ateCentavos,bps:x.bps}))
  const r=await db.from('comercial_politicas_comissao').insert({empresa_id:u.empresa_id,beneficiario_id:b.beneficiarioId,inicio:b.inicio,fim:b.fim??null,base:b.base,gatilho:b.gatilho,modo:b.modo,faixas:f,estado:'rascunho',criado_por:u.id}).select('id').single()
  if(r.error?.code==='23505')return resp({error:'Já existe política com este início.'},409)
  if(r.error)return resp({error:'Não foi possível registrar.'},503)
  await db.from('comercial_comissao_auditoria').insert({empresa_id:u.empresa_id,entidade:'politica',entidade_id:r.data.id,acao:'proposta',dados:{...b,faixas:f},usuario_id:u.id})
  return resp({ok:true,id:r.data.id})
 }
 if(b?.acao==='aprovar'){
  if(!uuid(b.id)||b.confirmo!==true)return resp({error:'Confirme a aprovação.'},422)
  const r=await db.from('comercial_politicas_comissao').update({estado:'aprovada',aprovado_por:u.id,aprovado_em:new Date().toISOString()}).eq('empresa_id',u.empresa_id).eq('id',b.id).eq('estado','rascunho').select('id').maybeSingle()
  if(r.error)return resp({error:'Não foi possível aprovar.'},503)
  if(!r.data)return resp({error:'Política não encontrada em rascunho.'},404)
  await db.from('comercial_comissao_auditoria').insert({empresa_id:u.empresa_id,entidade:'politica',entidade_id:b.id,acao:'aprovada',dados:null,usuario_id:u.id})
  return resp({ok:true})
 }
 return resp({error:'Ação inválida.'},400)
}
