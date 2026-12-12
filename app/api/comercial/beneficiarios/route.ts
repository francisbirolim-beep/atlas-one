import {randomUUID} from 'node:crypto'
import {cifrarPix,pixConfigurado} from '@/lib/comercialPixServer'
import {NextRequest,NextResponse} from 'next/server'
import {autenticarTenant} from '@/lib/tenantServer'
import {supabaseAdmin as db} from '@/lib/supabaseAdmin'
import {validarBeneficiario,validarRegra} from '@/lib/cadastroBeneficiarios'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const resp=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(req:NextRequest){
 const u=await autenticarTenant(req)
 if(!u)return resp({error:'Sessão inválida.'},401)
 if(u.role!=='master')return resp({error:'Acesso exclusivo do Master.'},403)
 try{
  const [usuarios,rh,beneficiarios,regras]=await Promise.all([
   db.from('usuarios').select('id,nome,cargo').eq('empresa_id',u.empresa_id).order('nome').limit(1000),
   db.from('rh_pessoas').select('id,nome,cargo').eq('empresa_id',u.empresa_id).eq('tipo','funcionario').eq('ativo',true).order('nome').limit(1000),
   db.from('comercial_beneficiarios').select('id,nome,tipo,categoria,ativo,usuario_id,rh_pessoa_id,telefone,nascimento,pix_tipo').eq('empresa_id',u.empresa_id).order('nome').limit(1000),
   db.from('comercial_regras_comissao').select('*').eq('empresa_id',u.empresa_id).order('inicio',{ascending:false}).limit(1000)
  ])
  if([usuarios,rh,beneficiarios,regras].some(r=>r.error||(r.data||[]).length>=1000))throw Error('Consulta incompleta')
  return resp({usuarios:usuarios.data,rh:rh.data,beneficiarios:beneficiarios.data,regras:regras.data,preview:process.env.VERCEL_ENV==='preview',pixDisponivel:pixConfigurado()})
 }catch{return resp({error:'Cadastro comercial indisponível. Nenhuma alteração realizada.'},503)}
}
export async function POST(req:NextRequest){
 const u=await autenticarTenant(req)
 if(!u)return resp({error:'Sessão inválida.'},401)
 if(u.role!=='master')return resp({error:'Acesso exclusivo do Master.'},403)
 if(process.env.VERCEL_ENV==='preview')return resp({error:'Prévia somente leitura.'},403)
 const b=await req.json().catch(()=>null)
 try{
  if(b?.acao==='beneficiario'){
   const d=validarBeneficiario(b)
   if(d.tipo==='vendedor'){
    const [a,r]=await Promise.all([db.from('usuarios').select('id,nome').eq('empresa_id',u.empresa_id).eq('id',d.usuario_id).maybeSingle(),db.from('rh_pessoas').select('id,nome').eq('empresa_id',u.empresa_id).eq('id',d.rh_pessoa_id).eq('ativo',true).eq('tipo','funcionario').maybeSingle()])
    if(a.error||r.error)return resp({error:'Não foi possível validar os cadastros.'},503)
    if(!a.data||!r.data)return resp({error:'Usuário ou funcionário inválido nesta empresa.'},422)
    d.nome=r.data.nome
   }
   const id=randomUUID()
   const {pix_chave,...dados}=d.tipo==='parceiro'?d:{...d,pix_chave:null}
   if(pix_chave&&!pixConfigurado())return resp({error:'Proteção do Pix ainda não configurada. Cadastre sem Pix.'},503)
   const pix_cifrado=pix_chave?cifrarPix(pix_chave,u.empresa_id,id):null
   const r=await db.from('comercial_beneficiarios').insert({...dados,id,pix_cifrado,empresa_id:u.empresa_id,criado_por:u.id})
   if(r.error?.code==='23505')return resp({error:'Beneficiário já cadastrado.'},409)
   if(r.error)return resp({error:'Não foi possível cadastrar.'},503)
  }else if(b?.acao==='regra'){
   if(typeof b.beneficiarioId!=='string'||!/^[a-f0-9-]{36}$/i.test(b.beneficiarioId))return resp({error:'Beneficiário inválido.'},422)
   const p=await db.from('comercial_beneficiarios').select('tipo,categoria').eq('empresa_id',u.empresa_id).eq('id',b.beneficiarioId).eq('ativo',true).maybeSingle()
   if(p.error)return resp({error:'Consulta indisponível.'},503)
   if(!p.data)return resp({error:'Beneficiário inválido nesta empresa.'},422)
   const d=validarRegra(b,p.data)
   const r=await db.from('comercial_regras_comissao').insert({...d,empresa_id:u.empresa_id,criado_por:u.id})
   if(r.error?.code==='23505')return resp({error:'Já existe proposta para esta vigência.'},409)
   if(r.error)return resp({error:'Não foi possível registrar a proposta.'},503)
  }else return resp({error:'Ação inválida.'},400)
  return resp({ok:true})
 }catch(e){return resp({error:e instanceof Error&&/^(Confirme|Categoria|Informe|Telefone|Nascimento|Chave Pix|Tipo de Pix|Formato|Beneficiário|Vigência|Percentual|Gatilho|Arquiteto|Dia de referência|Meta ou prêmio|Metas e referência)/.test(e.message)?e.message:'Não foi possível validar o cadastro.'},422)}
}
