import {randomUUID} from 'node:crypto'
import {NextRequest,NextResponse} from 'next/server'
import {autenticarTenant} from '@/lib/tenantServer'
import {supabaseAdmin} from '@/lib/supabaseAdmin'
import {areasPrazos,situacoesPrazos,dataValida,type PrazoLegal} from '@/lib/contabilidade/prazos'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const bucket='atlas-consultoria-dados-privado'
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function acesso(req:NextRequest){
 const u=await autenticarTenant(req)
 if(!u)return {erro:json({erro:'Sessão expirada.'},401)}
 if(u.role!=='master')return {erro:json({erro:'Calendário reservado ao Master nesta fase.'},403)}
 const b=await supabaseAdmin.storage.getBucket(bucket)
 if(b.error||!b.data||b.data.public)return {erro:json({erro:'Armazenamento privado indisponível.'},503)}
 return {u,pasta:u.empresa_id+'/prazos-legais-v1'}
}
export async function GET(req:NextRequest){
 try{
  const a=await acesso(req);if(a.erro)return a.erro
  const offset=Number(req.nextUrl.searchParams.get('offset')||0)
  if(!Number.isSafeInteger(offset)||offset<0||offset>10000)return json({erro:'Página inválida.'},400)
  const storage=supabaseAdmin.storage.from(bucket)
  const l=await storage.list(a.pasta,{limit:30,offset,sortBy:{column:'name',order:'asc'}})
  if(l.error)throw l.error
  const registros:PrazoLegal[]=[]
  for(let i=0;i<(l.data||[]).length;i+=5){
   const lote=(l.data||[]).slice(i,i+5).filter(x=>/^[a-f0-9-]{36}$/.test(x.name))
   registros.push(...await Promise.all(lote.map(async x=>{
    const pasta=a.pasta+'/'+x.name
    const ult=await storage.list(pasta,{limit:1,sortBy:{column:'name',order:'desc'}})
    if(ult.error||!ult.data?.[0])throw Error('Revisão indisponível.')
    const d=await storage.download(pasta+'/'+ult.data[0].name)
    if(d.error||!d.data)throw Error('Registro indisponível.')
    return JSON.parse(await d.data.text()) as PrazoLegal
   })))
  }
  return json({registros,mais:(l.data||[]).length===30})
 }catch{return json({erro:'Não foi possível consultar o calendário.'},503)}
}
export async function POST(req:NextRequest){
 if(process.env.VERCEL_ENV==='preview'&&process.env.ATLAS_CONSULTORIA_PREVIEW_WRITE!=='true')return json({erro:'Homologação sem gravação.'},423)
 try{
  const a=await acesso(req);if(a.erro)return a.erro
  if(Number(req.headers.get('content-length')||0)>8000)return json({erro:'Registro extenso.'},413)
  const raw=await req.text();if(raw.length>8000)return json({erro:'Registro extenso.'},413)
  const b=JSON.parse(raw)
  const text=(v:unknown,max:number)=>typeof v==='string'&&v.trim().length<=max?v.trim():''
  const obrigacao=text(b.obrigacao,180),area=text(b.area,40),vencimento=text(b.vencimento,10),ato=text(b.ato,500),url=text(b.url,1000),responsavel=text(b.responsavel,150)
  const situacao=situacoesPrazos.find(s=>s===b.situacao)
  let ref:URL
  try{ref=new URL(url)}catch{return json({erro:'Informe uma referência HTTPS.'},400)}
  if(ref.protocol!=='https:'||ref.username||ref.password||!obrigacao||!areasPrazos.some(x=>x===area)||!dataValida(vencimento)||!ato||!responsavel||!situacao)return json({erro:'Preencha todos os campos com referência HTTPS.'},400)
  if(situacao!=='A confirmar'&&b.confirmacao!==true)return json({erro:'Confirme a revisão documental.'},400)
  const storage=supabaseAdmin.storage.from(bucket)
  let id=randomUUID()
  if(b.id){
   if(typeof b.id!=='string'||!/^[a-f0-9-]{36}$/.test(b.id))return json({erro:'Registro inválido.'},400)
   id=b.id
   const l=await storage.list(a.pasta+'/'+id,{limit:1,sortBy:{column:'name',order:'desc'}})
   if(l.error||!l.data?.[0])return json({erro:'Registro não localizado.'},404)
  }
  const registro:PrazoLegal={id,obrigacao,area,vencimento,ato,url:ref.href,situacao,responsavel,autor:a.u.nome,criadoEm:new Date().toISOString()}
  const {error}=await storage.upload(a.pasta+'/'+id+'/'+Date.now()+'-'+randomUUID()+'.json',Buffer.from(JSON.stringify(registro)),{contentType:'application/json',upsert:false})
  if(error)throw error
  return json({registro},201)
 }catch{return json({erro:'Não foi possível salvar a revisão do prazo.'},503)}
}
