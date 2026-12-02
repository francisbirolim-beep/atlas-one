import {createHash,timingSafeEqual} from 'node:crypto'
import {NextRequest,NextResponse} from 'next/server'
import {autenticarTenant} from '@/lib/tenantServer'
import {supabaseAdmin} from '@/lib/supabaseAdmin'
import {fontesOficiais,consultarFonteHttp,type ResultadoFonte,type RodadaMonitoramento} from '@/lib/contabilidade/monitoramento'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=90
const bucket='atlas-consultoria-dados-privado',pasta='monitoramento-publico-v1'
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
const dataLocal=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const autorizadoCron=(req:NextRequest)=>{
 const segredo=process.env.CRON_SECRET||'',recebido=req.headers.get('authorization')||''
 const esperado='Bearer '+segredo
 return !!segredo&&Buffer.byteLength(esperado)===Buffer.byteLength(recebido)&&timingSafeEqual(Buffer.from(esperado),Buffer.from(recebido))
}
async function armazenamento(){
 const b=await supabaseAdmin.storage.getBucket(bucket)
 if(b.error||!b.data||b.data.public)throw Error('Armazenamento privado indisponível.')
 return supabaseAdmin.storage.from(bucket)
}
async function rodadas(storage:Awaited<ReturnType<typeof armazenamento>>,limite=15){
 const l=await storage.list(pasta,{limit:limite,sortBy:{column:'name',order:'desc'}})
 if(l.error)throw l.error
 return Promise.all((l.data||[]).filter(x=>/^\d{4}-\d{2}-\d{2}\.json$/.test(x.name)).map(async x=>{
  const d=await storage.download(pasta+'/'+x.name)
  if(d.error||!d.data)throw Error('Histórico indisponível.')
  return JSON.parse(await d.data.text()) as RodadaMonitoramento
 }))
}
async function consultar(f:typeof fontesOficiais[number],data:string,anterior?:string):Promise<ResultadoFonte>{
 const base={id:f.id,nome:f.nome,area:f.area,url:f.url,data}
 try{
  const res=await consultarFonteHttp(f.url)
  if(!res.ok||!res.body||!res.headers.get('content-type')?.includes('text/html'))throw Error('Resposta HTTP '+res.status)
  const reader=res.body.getReader(),decoder=new TextDecoder();let html='',n=0
  while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>3_000_000){await reader.cancel();throw Error('Limite de leitura excedido')}html+=decoder.decode(value,{stream:true})}
  html+=decoder.decode()
  const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]||html
  const texto=main.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<!--[\s\S]*?-->/g,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()
  if(texto.length<200)throw Error('Conteúdo insuficiente.')
  const hash=createHash('sha256').update(texto).digest('hex')
  return {...base,hash,anterior,situacao:!anterior?'Base inicial':hash===anterior?'Sem alteração detectada':'Revisão necessária'}
 }catch(e){return {...base,situacao:'Consulta indisponível',detalhe:e instanceof Error?e.message.slice(0,150):'Falha de consulta'}}
}
export async function GET(req:NextRequest){
 try{
  if(autorizadoCron(req)){
   if(process.env.VERCEL_ENV==='preview'||process.env.ATLAS_CONSULTORIA_MONITOR_ENABLED!=='true')return json({ok:true,estado:'desativado'})
   const storage=await armazenamento(),data=dataLocal(),historico=await rodadas(storage)
   if(historico.some(r=>r.data===data))return json({ok:true,estado:'já executado',data})
   const resultados:ResultadoFonte[]=[]
   for(let i=0;i<fontesOficiais.length;i+=3){
    const lote=fontesOficiais.slice(i,i+3)
    resultados.push(...await Promise.all(lote.map(f=>consultar(f,data,historico.flatMap(r=>r.resultados).find(x=>x.id===f.id&&x.hash)?.hash))))
   }
   const rodada:RodadaMonitoramento={data,consultadoEm:new Date().toISOString(),resultados}
   const {error}=await storage.upload(pasta+'/'+data+'.json',Buffer.from(JSON.stringify(rodada)),{contentType:'application/json',upsert:false})
   if(error)throw error
   return json({ok:true,data,consultadas:resultados.length,indisponiveis:resultados.filter(r=>r.situacao==='Consulta indisponível').length})
  }
  const u=await autenticarTenant(req)
  if(!u)return json({erro:'Sessão expirada.'},401)
  if(u.role!=='master')return json({erro:'Acesso reservado ao Master nesta fase.'},403)
  return json({ativado:process.env.ATLAS_CONSULTORIA_MONITOR_ENABLED==='true',rodadas:await rodadas(await armazenamento())})
 }catch{return json({erro:'Não foi possível concluir a consulta de monitoramento.'},503)}
}
