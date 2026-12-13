import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { ACOES_FINANCEIRO_TELAS, podeFinanceiroTela } from '@/lib/financeiroTelasPermissao'

export const runtime='nodejs'
export const dynamic='force-dynamic'

const H={'Cache-Control':'private, no-store'}
const erro=(m:string,s=400)=>NextResponse.json({error:m},{status:s,headers:H})
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const tabelaOrigem:Record<string,string>={pagar:'financeiro_contas_pagar',recebimento:'financeiro_recebimentos',movimento:'financeiro_movimentos_conta'}

// Somente Master; empresa sempre do token. Vinculo é único por lançamento; trocar de centro fica na auditoria.
export async function GET(req:NextRequest){
 const u=await autenticarCompras(req)
 if(!u)return erro('Sessão inválida.',401)
 if(!(await podeFinanceiroTela(u,ACOES_FINANCEIRO_TELAS.consultaFluxo)))return NextResponse.json({error:'Sem permissão para consultar o financeiro.'},{status:403,headers:{'Cache-Control':'private, no-store'}})
 const {data,error}=await supabaseAdmin.from('financeiro_centros_custo').select('id,nome,ativo').eq('empresa_id',u.empresa_id).eq('ativo',true).order('nome').limit(200)
 if(error)return erro('Falha ao consultar.',500)
 return NextResponse.json({ok:true,centros:data||[]},{headers:H})
}
export async function POST(req:NextRequest){
 const u=await autenticarCompras(req)
 if(!u)return erro('Sessão inválida.',401)
 if(!(await podeFinanceiroTela(u,ACOES_FINANCEIRO_TELAS.editarLancamento)))return NextResponse.json({error:'Sem permissão para editar o financeiro.'},{status:403,headers:{'Cache-Control':'private, no-store'}})
 const b:any=await req.json().catch(()=>null)
 if(!b)return erro('Dados inválidos.')
 const e=u.empresa_id
 const auditar=(acao:string,detalhes:object)=>supabaseAdmin.from('financeiro_contas_bancarias_auditoria').insert({empresa_id:e,acao,conta_id:null,detalhes,usuario_id:u.id,usuario_nome:u.nome})
 try{
  if(b.acao==='criar'){
   const nome=String(b.nome||'').trim()
   if(nome.length<2||nome.length>80)return erro('Informe o nome do centro de custo.')
   const {data,error}=await supabaseAdmin.from('financeiro_centros_custo').insert({empresa_id:e,nome,criado_por_nome:u.nome}).select('id').single()
   if(error)return erro(error.code==='23505'?'Já existe um centro com esse nome.':'Não foi possível salvar.',error.code==='23505'?409:500)
   await auditar('criar_centro_custo',{id:data.id,nome})
   return NextResponse.json({ok:true,id:data.id},{headers:H})
  }
  if(b.acao==='vincular'){
   const tabela=tabelaOrigem[String(b.origem)]
   if(!tabela||!uuid.test(String(b.origem_id))||!uuid.test(String(b.centro_id)))return erro('Dados do vínculo inválidos.')
   const [o,c]=await Promise.all([
    supabaseAdmin.from(tabela).select('id').eq('empresa_id',e).eq('id',b.origem_id).maybeSingle(),
    supabaseAdmin.from('financeiro_centros_custo').select('id').eq('empresa_id',e).eq('id',b.centro_id).eq('ativo',true).maybeSingle()])
   if(!o.data)return erro('Lançamento não encontrado.',404)
   if(!c.data)return erro('Centro de custo não encontrado.',404)
   const {error}=await supabaseAdmin.from('financeiro_centro_custo_vinculos').upsert({empresa_id:e,origem:b.origem,origem_id:b.origem_id,centro_id:b.centro_id,vinculado_por_nome:u.nome,vinculado_em:new Date().toISOString()},{onConflict:'empresa_id,origem,origem_id'})
   if(error)throw error
   await auditar('vincular_centro_custo',{origem:b.origem,origem_id:b.origem_id,centro_id:b.centro_id})
   return NextResponse.json({ok:true},{headers:H})
  }
  return erro('Ação desconhecida.')
 }catch(err){
  console.error('centros de custo: falha',err)
  return erro('Falha ao salvar.',500)
 }
}
