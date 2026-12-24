import {NextRequest,NextResponse} from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import bairrosSP from '@/lib/dados/bairros-ibge-sp-2022.json'
const UFS='AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SE SP TO'.split(' ')
const BASE='https://servicodados.ibge.gov.br/api'
export async function GET(req:NextRequest){
  if (!(await autenticarTenant(req))) return NextResponse.json({ error: 'Entre no Atlas para usar esta consulta.' }, { status: 401 })
 const uf=req.nextUrl.searchParams.get('uf')||''
 const id=req.nextUrl.searchParams.get('id')||''
 const bairros=req.nextUrl.searchParams.get('bairros')||''
 if(bairros){
  if(!/^\d{7}$/.test(bairros))return NextResponse.json({error:'Município inválido.'},{status:400})
  const lista=(bairrosSP.municipios as Record<string,{id:string;nome:string}[]>)[bairros]||[]
  return NextResponse.json({referencia:bairrosSP.referencia,bairros:lista,cobertura:lista.length>0})
 }
 if(id?!/^\d{7}$/.test(id):!UFS.includes(uf))return NextResponse.json({error:'Localidade inválida.'},{status:400})
 try{
  const url=id?BASE+'/v3/malhas/municipios/'+id+'?formato=application/vnd.geo+json&qualidade=intermediaria':BASE+'/v1/localidades/estados/'+uf+'/municipios'
  const r=await fetch(url,{signal:AbortSignal.timeout(8000),next:{revalidate:86400}})
  if(!r.ok)throw Error('IBGE indisponível')
  const data=await r.json()
  if(id){
   if(data.type!=='FeatureCollection'||!Array.isArray(data.features)||!data.features.length||!data.features.every((f:any)=>['Polygon','MultiPolygon'].includes(f.geometry?.type)&&String(f.properties?.codarea)===id))throw Error('Malha inválida')
   return NextResponse.json(data)
  }
  if(!Array.isArray(data))throw Error('Lista inválida')
  return NextResponse.json(data.map((m:any)=>({id:String(m.id),nome:String(m.nome)})).filter(m=>/^\d{7}$/.test(m.id)&&m.nome))
 }catch{return NextResponse.json({error:'Não foi possível consultar o IBGE. O mapa de obras continua disponível.'},{status:503})}
}
