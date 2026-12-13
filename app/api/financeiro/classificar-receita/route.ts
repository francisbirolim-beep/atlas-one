import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { ACOES_FINANCEIRO_TELAS, podeFinanceiroTela } from '@/lib/financeiroTelasPermissao'

export const runtime='nodejs'
export const dynamic='force-dynamic'

const H={'Cache-Control':'private, no-store'}
const erro=(m:string,s=400)=>NextResponse.json({error:m},{status:s,headers:H})
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Classifica um recebimento (receita) em uma categoria do plano de contas. Somente Master; empresa do token.
export async function POST(req:NextRequest){
 const u=await autenticarCompras(req)
 if(!u)return erro('Sessão inválida.',401)
 if(!(await podeFinanceiroTela(u,ACOES_FINANCEIRO_TELAS.editarReceita)))return NextResponse.json({error:'Sem permissão para classificar receitas.'},{status:403,headers:{'Cache-Control':'private, no-store'}})
 const b:any=await req.json().catch(()=>null)
 if(!b||!uuid.test(String(b.recebimento_id))||!uuid.test(String(b.plano_conta_id)))return erro('Recebimento ou categoria inválida.')
 const e=u.empresa_id
 try{
  const [r,p]=await Promise.all([
   supabaseAdmin.from('financeiro_recebimentos').select('id').eq('empresa_id',e).eq('id',b.recebimento_id).maybeSingle(),
   supabaseAdmin.from('financeiro_plano_contas').select('id,grupo,nome').eq('empresa_id',e).eq('id',b.plano_conta_id).eq('ativo',true).maybeSingle()])
  if(r.error||p.error)throw r.error||p.error
  if(!r.data||!p.data)return erro('Recebimento ou categoria fora do escopo da empresa.',404)
  const {error}=await supabaseAdmin.from('financeiro_receita_classificacoes').upsert({empresa_id:e,recebimento_id:b.recebimento_id,plano_conta_id:b.plano_conta_id,
   classificado_por_id:u.id,classificado_por_nome:u.nome,classificado_em:new Date().toISOString()},{onConflict:'empresa_id,recebimento_id'})
  if(error)throw error
  await supabaseAdmin.from('financeiro_contas_bancarias_auditoria').insert({empresa_id:e,acao:'classificar_receita',conta_id:null,detalhes:{recebimento_id:b.recebimento_id,plano_conta_id:b.plano_conta_id,categoria:p.data.nome},usuario_id:u.id,usuario_nome:u.nome})
  return NextResponse.json({ok:true},{headers:H})
 }catch(err){
  console.error('classificar receita: falha',err)
  return erro('Falha ao classificar.',500)
 }
}
