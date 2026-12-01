import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { nivelAcaoUsuarioServer } from '@/lib/acessoUsuarioServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const bucket = 'atlas-consultoria-dados-privado'
const areas = ['Tributária','Contábil','RH','Financeira','Gestão','Outras']
const situacoes = ['Pendente','Em análise','Validado']
const json = (data: unknown, status = 200) => NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function acesso(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return {erro:json({erro:'Sessão expirada.'},401)}
  const nivel = await nivelAcaoUsuarioServer({usuarioId:u.id,role:u.role,empresaId:u.empresa_id,setorId:'consultoria',acaoId:'consultoria.acompanhamentos'})
  if (nivel === 'oculto') return {erro:json({erro:'Acesso à consultoria não autorizado.'},403)}
  const info = await supabaseAdmin.storage.getBucket(bucket)
  if (info.error || !info.data || info.data.public) return {erro:json({erro:'Armazenamento privado indisponível.'},503)}
  return {u,nivel,pasta:u.empresa_id+'/central-v1'}
}
export async function GET(req: NextRequest) {
  try {
    const a = await acesso(req)
    if (a.erro) return a.erro
    const offset = Number(req.nextUrl.searchParams.get('offset') || 0)
    if (!Number.isSafeInteger(offset) || offset < 0) return json({erro:'Página inválida.'},400)
    const storage = supabaseAdmin.storage.from(bucket)
    const {data,error} = await storage.list(a.pasta,{limit:20,offset,sortBy:{column:'name',order:'desc'}})
    if(error) throw error
    const registros = await Promise.all((data||[]).filter(x=>/^\d{13}-[a-f0-9-]+\.json$/.test(x.name)).map(async x=>{
      const item=await storage.download(a.pasta+'/'+x.name)
      if(item.error||!item.data) throw Error('Registro indisponível.')
      return JSON.parse(await item.data.text())
    }))
    return json({registros,editar:a.nivel==='edicao',mais:(data||[]).length===20})
  } catch {return json({erro:'Não foi possível consultar os registros com segurança.'},503)}
}
export async function POST(req: NextRequest) {
  if(process.env.VERCEL_ENV==='preview'&&process.env.ATLAS_CONSULTORIA_PREVIEW_WRITE!=='true')return json({erro:'Homologação sem gravação.'},423)
  try {
    const a=await acesso(req)
    if(a.erro)return a.erro
    if(a.nivel!=='edicao')return json({erro:'Sem autorização para registrar.'},403)
    if(Number(req.headers.get('content-length')||0)>16000)return json({erro:'Registro muito extenso.'},413)
    const raw=await req.text()
    if(raw.length>16000)return json({erro:'Registro muito extenso.'},413)
    const b=JSON.parse(raw)
    const texto=(v:unknown,max:number)=>typeof v==='string'?v.trim().slice(0,max):''
    const data=texto(b.data,10), competencia=texto(b.competencia,7), area=texto(b.area,40), situacao=texto(b.situacao,40)
    const assunto=texto(b.assunto,160), informacao=texto(b.informacao,4000), fonte=texto(b.fonte,500), acao=texto(b.acao,1500)
    if(!/^\d{4}-\d{2}-\d{2}$/.test(data)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia)||!areas.includes(area)||!situacoes.includes(situacao)||!assunto||!informacao||!fonte)return json({erro:'Preencha data, competência, área, situação, assunto, informação e fonte.'},400)
    if(situacao==='Validado' && !fonte)return json({erro:'Informe a evidência da validação.'},400)
    const id=Date.now()+'-'+randomUUID()
    const registro={id,data,competencia,area,situacao,assunto,informacao,fonte,acao,origem:'Manual',autor:a.u.nome,criadoEm:new Date().toISOString()}
    const {error}=await supabaseAdmin.storage.from(bucket).upload(a.pasta+'/'+id+'.json',Buffer.from(JSON.stringify(registro)),{contentType:'application/json',upsert:false})
    if(error)throw error
    return json({registro},201)
  }catch{return json({erro:'Não foi possível salvar. Confira o histórico antes de tentar novamente.'},503)}
}
