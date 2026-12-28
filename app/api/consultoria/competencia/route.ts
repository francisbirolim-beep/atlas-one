import {randomUUID} from 'node:crypto'
import {NextRequest,NextResponse} from 'next/server'
import {autenticarTenant} from '@/lib/tenantServer'
import {supabaseAdmin} from '@/lib/supabaseAdmin'
import {novaCompetencia,validarCompetencia} from '@/lib/contabilidade/cenarios'
import {periodoMensal} from '@/lib/contabilidade/fontes'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const bucket='atlas-consultoria-dados-privado'
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function acesso(req:NextRequest){
 const u=await autenticarTenant(req)
 if(!u)return {erro:json({erro:'Sessão expirada.'},401)}
 if(u.role!=='master')return {erro:json({erro:'Central contábil reservada ao Master nesta fase.'},403)}
 const b=await supabaseAdmin.storage.getBucket(bucket)
 if(b.error||!b.data||b.data.public)return {erro:json({erro:'Armazenamento privado indisponível.'},503)}
 return {u,pasta:u.empresa_id+'/competencia-contabil-v1'}
}
export async function GET(req:NextRequest){
 try{
  const a=await acesso(req);if(a.erro)return a.erro
  const mes=req.nextUrl.searchParams.get('mes')||''
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes))return json({erro:'Competência inválida.'},400)
  const {inicio,fim}=periodoMensal(mes),storage=supabaseAdmin.storage.from(bucket),pasta=a.pasta+'/'+mes
  const [l,nfs,rhTodos,testes]=await Promise.all([
   storage.list(pasta,{limit:1,sortBy:{column:'name',order:'desc'}}),
   supabaseAdmin.from('compras_nfs').select('valor_total,status,origem_entrada',{count:'exact'}).eq('empresa_id',a.u.empresa_id).gte('data_entrada',inicio+'T00:00:00-03:00').lte('data_entrada',fim+'T23:59:59.999999-03:00').eq('status','confirmada').limit(1000),
   supabaseAdmin.from('rh_holerites').select('total_proventos,total_descontos,valor_liquido,rh_pessoa_id',{count:'exact'}).eq('empresa_id',a.u.empresa_id).eq('competencia',mes).eq('situacao','emitido').limit(1000),
   supabaseAdmin.from('modo_teste_usuarios').select('usuario_id').eq('empresa_id',a.u.empresa_id)
  ])
  const deTeste=testes.data?.length?await supabaseAdmin.from('rh_pessoas').select('id').eq('empresa_id',a.u.empresa_id).in('usuario_id',testes.data.map(x=>x.usuario_id)):{data:[],error:null}
  const folha=(rhTodos.data||[]).filter(x=>!deTeste.data?.some(t=>t.id===x.rh_pessoa_id))
  const rh={data:folha,count:rhTodos.count==null?null:rhTodos.count-((rhTodos.data||[]).length-folha.length),error:rhTodos.error||testes.error||deTeste.error}
  if(l.error)throw l.error
  let registro=novaCompetencia(mes)
  if(l.data?.[0]){
   const d=await storage.download(pasta+'/'+l.data[0].name);if(d.error||!d.data)throw Error('Revisão indisponível.')
   const raw=JSON.parse(await d.data.text()),v=validarCompetencia(raw)
   if(!v)throw Error('Registro inválido.')
   registro={...v,autor:raw.autor,criadoEm:raw.criadoEm}
  }
  const somar=(linhas:any[],k:string)=>linhas.every(x=>x[k]!=null&&Number.isFinite(Number(x[k])))?Math.round(linhas.reduce((t,x)=>t+Math.round(Number(x[k])*100),0))/100:null
  const nfOk=!nfs.error&&nfs.count!=null&&nfs.count===(nfs.data||[]).length
  const rhOk=!rh.error&&rh.count!=null&&rh.count===(rh.data||[]).length
  const automaticos={notas:nfOk?{quantidade:nfs.count,valor:somar(nfs.data||[],'valor_total')}:null,folha:rhOk?{quantidade:rh.count,proventos:somar(rh.data||[],'total_proventos'),descontos:somar(rh.data||[],'total_descontos'),liquido:somar(rh.data||[],'valor_liquido')}:null}
  return json({registro,automaticos})
 }catch{return json({erro:'Não foi possível consultar a competência com segurança.'},503)}
}
export async function POST(req:NextRequest){
 try{
  const a=await acesso(req);if(a.erro)return a.erro
  if(process.env.VERCEL_ENV==='preview'&&process.env.ATLAS_CONSULTORIA_PREVIEW_WRITE!=='true')return json({erro:'Homologação sem gravação.'},423)
  const raw=await req.text();if(raw.length>45000)return json({erro:'Registro muito extenso.'},413)
  const v=validarCompetencia(JSON.parse(raw));if(!v)return json({erro:'Confira a competência e os valores informados.'},400)
  const registro={...v,autor:a.u.nome,criadoEm:new Date().toISOString()}
  const {error}=await supabaseAdmin.storage.from(bucket).upload(a.pasta+'/'+v.mes+'/'+Date.now()+'-'+randomUUID()+'.json',Buffer.from(JSON.stringify(registro)),{contentType:'application/json',upsert:false})
  if(error)throw error
  return json({registro},201)
 }catch{return json({erro:'Não foi possível salvar a competência.'},503)}
}
