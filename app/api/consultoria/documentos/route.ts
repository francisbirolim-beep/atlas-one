import {NextRequest,NextResponse} from 'next/server'
import {autenticarTenant} from '@/lib/tenantServer'
import {supabaseAdmin} from '@/lib/supabaseAdmin'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
function dataValida(s:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false
 const d=new Date(s+'T12:00:00Z')
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s
}
export async function GET(req:NextRequest){
 try{
  const u=await autenticarTenant(req)
  if(!u)return json({erro:'Sessão expirada.'},401)
  if(u.role!=='master')return json({erro:'Acesso reservado ao Master nesta fase.'},403)
  const q=req.nextUrl.searchParams,inicio=q.get('inicio')||'',fim=q.get('fim')||'',pagina=Number(q.get('pagina')||'0'),direcao=q.get('direcao')||'entrada'
  if(!dataValida(inicio)||!dataValida(fim)||inicio>fim||(Date.parse(fim)-Date.parse(inicio))/86400000>366||!Number.isSafeInteger(pagina)||pagina<0||pagina>10000||!['entrada','saida'].includes(direcao))return json({erro:'Confira o período (até 12 meses), direção e página.'},400)
  if(direcao==='saida')return json({notas:[],total:null,fonte:'indisponivel',mensagem:'Notas emitidas: integração com emissor/arquivo fiscal pendente. Não significa ausência de notas.'})
  const {data,error,count}=await supabaseAdmin.from('compras_nfs').select('id,numero,serie,chave_acesso,data_emissao,data_entrada,fornecedor_nome,fornecedor_cnpj,valor_total,status,origem_entrada',{count:'exact'}).eq('empresa_id',u.empresa_id).gte('data_emissao',inicio+'T00:00:00-03:00').lte('data_emissao',fim+'T23:59:59.999999-03:00').order('data_emissao',{ascending:false}).order('id',{ascending:false}).range(pagina*50,pagina*50+49)
  if(error||count==null)return json({erro:'Consulta ao cadastro de compras indisponível.'},503)
  const semData=await supabaseAdmin.from('compras_nfs').select('id',{head:true,count:'exact'}).eq('empresa_id',u.empresa_id).is('data_emissao',null)
  return json({notas:data||[],total:count,semData:semData.error?null:semData.count,fonte:'atlas_compras',mensagem:'Somente notas já cadastradas no Atlas, por data de emissão. Não comprova cobertura integral do CNPJ.'})
 }catch{return json({erro:'Não foi possível consultar os documentos.'},503)}
}
