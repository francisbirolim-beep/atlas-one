import {randomUUID} from 'node:crypto'
import {NextRequest,NextResponse} from 'next/server'
import {autenticarTenant} from '@/lib/tenantServer'
import {supabaseAdmin} from '@/lib/supabaseAdmin'
import {requisitosFiscais,sugerirCadastroFiscal,type RevisaoFiscal,type RequisitoFiscal} from '@/lib/contabilidade/validacao'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const bucket='atlas-consultoria-dados-privado'
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function acesso(req:NextRequest){
 const u=await autenticarTenant(req)
 if(!u)return {erro:json({erro:'Sessão expirada.'},401)}
 if(u.role!=='master')return {erro:json({erro:'Validação contábil reservada ao Master nesta fase.'},403)}
 const b=await supabaseAdmin.storage.getBucket(bucket)
 if(b.error||!b.data||b.data.public)return {erro:json({erro:'Armazenamento privado indisponível.'},503)}
 return {u,pasta:u.empresa_id+'/validacao-contabil-v1'}
}
export async function GET(req:NextRequest){
 try{
  const a=await acesso(req);if(a.erro)return a.erro
  const storage=supabaseAdmin.storage.from(bucket)
  const campo=req.nextUrl.searchParams.get('campo')
  if(campo&&!requisitosFiscais.some(r=>r[0]===campo))return json({erro:'Campo inválido.'},400)
  const campos=requisitosFiscais.filter(r=>!campo||r[0]===campo)
  const registros=await Promise.all(campos.map(async ([id])=>{
   const pasta=a.pasta+'/'+id
   const l=await storage.list(pasta,{limit:campo?20:1,sortBy:{column:'name',order:'desc'}})
   if(l.error)throw l.error
   return Promise.all((l.data||[]).filter(x=>/^\d{13}-[a-f0-9-]+\.json$/.test(x.name)).map(async x=>{
    const d=await storage.download(pasta+'/'+x.name)
    if(d.error||!d.data)throw Error('Revisão indisponível.')
    return JSON.parse(await d.data.text()) as RevisaoFiscal
   }))
  }))
  const cfg=await supabaseAdmin.from('configuracoes_gerais').select('valor').eq('empresa_id',a.u.empresa_id).eq('chave','dados_empresa').maybeSingle()
  let cadastro:unknown=null
  if(!cfg.error&&cfg.data?.valor){try{cadastro=typeof cfg.data.valor==='string'?JSON.parse(cfg.data.valor):cfg.data.valor}catch{cadastro=null}}
  const sugestoes=cfg.error?[]:sugerirCadastroFiscal(cadastro,a.u.empresa_id)
  return json({registros:registros.flat(),sugestoes,erroCadastro:!!cfg.error})
 }catch{return json({erro:'Não foi possível consultar as revisões.'},503)}
}
export async function POST(req:NextRequest){
 if(process.env.VERCEL_ENV==='preview'&&process.env.ATLAS_CONSULTORIA_PREVIEW_WRITE!=='true')return json({erro:'Homologação sem gravação.'},423)
 try{
  const a=await acesso(req);if(a.erro)return a.erro
  if(Number(req.headers.get('content-length')||0)>12000)return json({erro:'Registro extenso.'},413)
  const raw=await req.text();if(raw.length>12000)return json({erro:'Registro extenso.'},413)
  const b=JSON.parse(raw)
  const campo=requisitosFiscais.find(r=>r[0]===b.campo)?.[0] as RequisitoFiscal|undefined
  const valor=typeof b.valor==='string'?b.valor.trim():''
  const evidencia=typeof b.evidencia==='string'?b.evidencia.trim():''
  const situacao=b.situacao
  if(!campo||!valor||valor.length>2500||!evidencia||evidencia.length>700||!['Informado','Validado'].includes(situacao))return json({erro:'Preencha informação, evidência e situação.'},400)
  if(campo==='cbs'&&/(bearer\s+|-----BEGIN|client_secret|api[_ -]?key\s*[:=]|senha\s*[:=])/i.test(valor+' '+evidencia))return json({erro:'Nunca registre credenciais nesta tela.'},400)
  if(situacao==='Validado'&&b.confirmacao!==true)return json({erro:'Confirme a conferência documental.'},400)
  const id=Date.now()+'-'+randomUUID()
  const registro:RevisaoFiscal={id,campo,valor,evidencia,situacao,autor:a.u.nome,criadoEm:new Date().toISOString()}
  const {error}=await supabaseAdmin.storage.from(bucket).upload(a.pasta+'/'+campo+'/'+id+'.json',Buffer.from(JSON.stringify(registro)),{contentType:'application/json',upsert:false})
  if(error)throw error
  return json({registro},201)
 }catch{return json({erro:'Não foi possível salvar a revisão.'},503)}
}
