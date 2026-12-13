import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { ACOES_FINANCEIRO_TELAS, podeFinanceiroTela } from '@/lib/financeiroTelasPermissao'

export const runtime='nodejs'
export const dynamic='force-dynamic'

const H={'Cache-Control':'private, no-store'}
const erro=(m:string,s=400)=>NextResponse.json({error:m},{status:s,headers:H})
const data=/^\d{4}-\d{2}-\d{2}$/
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Somente Master. empresa_id sempre vem do token. Idempotente por chave: reenvio nao duplica.
export async function POST(req:NextRequest){
 const u=await autenticarCompras(req)
 if(!u)return erro('Sessão inválida.',401)
 if(!(await podeFinanceiroTela(u,ACOES_FINANCEIRO_TELAS.editarLancamento)))return NextResponse.json({error:'Sem permissão para lançar no financeiro.'},{status:403,headers:{'Cache-Control':'private, no-store'}})
 const b:any=await req.json().catch(()=>null)
 if(!b)return erro('Dados inválidos.')
 const e=u.empresa_id
 const auditar=(acao:string,conta_id:string|null,detalhes:object)=>
  supabaseAdmin.from('financeiro_contas_bancarias_auditoria').insert({empresa_id:e,acao,conta_id,detalhes,usuario_id:u.id,usuario_nome:u.nome})
 try{
  if(b.acao==='criar'){
   const tipo=b.tipo
   const valor=Math.round(Number(b.valor)*100)/100
   const descricao=String(b.descricao||'').trim()
   const chave=String(b.chave||'')
   if(!['entrada','saida','transferencia'].includes(tipo))return erro('Tipo inválido.')
   if(!Number.isFinite(valor)||valor<=0||valor>1e11)return erro('Informe um valor maior que zero.')
   if(descricao.length<2||descricao.length>200)return erro('Informe a descrição.')
   if(!data.test(String(b.data||'')))return erro('Data inválida.')
   if(chave.length<8||chave.length>80)return erro('Chave de idempotência inválida.')
   if(!uuid.test(String(b.conta_id)))return erro('Escolha a conta.')
   if(tipo==='transferencia'&&(!uuid.test(String(b.conta_destino_id))||b.conta_destino_id===b.conta_id))return erro('Escolha uma conta de destino diferente.')
   const ids=[b.conta_id,...(tipo==='transferencia'?[b.conta_destino_id]:[])]
   const {data:contas,error:ec}=await supabaseAdmin.from('financeiro_contas_bancarias').select('id,ativa,data_saldo_inicial').eq('empresa_id',e).in('id',ids)
   if(ec)throw ec
   if(!contas||contas.length!==ids.length||contas.some(c=>!c.ativa))return erro('Conta não encontrada ou inativa.',404)
   if(contas.some(c=>String(b.data)<c.data_saldo_inicial))return erro('A data não pode ser anterior à data de corte do saldo inicial da conta.')
   let plano:string|null=null
   if(b.plano_conta_id&&tipo!=='transferencia'){
    if(!uuid.test(String(b.plano_conta_id)))return erro('Categoria inválida.')
    const {data:p}=await supabaseAdmin.from('financeiro_plano_contas').select('id').eq('empresa_id',e).eq('id',b.plano_conta_id).eq('ativo',true).maybeSingle()
    if(!p)return erro('Categoria não encontrada.',404)
    plano=p.id
   }
   const {data:m,error}=await supabaseAdmin.from('financeiro_movimentos_conta').insert({empresa_id:e,tipo,data:b.data,descricao,valor,conta_id:b.conta_id,
    conta_destino_id:tipo==='transferencia'?b.conta_destino_id:null,plano_conta_id:plano,chave_idempotencia:chave,criado_por_id:u.id,criado_por_nome:u.nome}).select('id').single()
   if(error){
    if(error.code==='23505'){
     const {data:ja}=await supabaseAdmin.from('financeiro_movimentos_conta').select('id').eq('empresa_id',e).eq('chave_idempotencia',chave).maybeSingle()
     return NextResponse.json({ok:true,id:ja?.id,repetido:true},{headers:H})
    }
    return erro('Não foi possível salvar o lançamento.',500)
   }
   await auditar('criar_movimento',b.conta_id,{id:m.id,tipo,valor,data:b.data,descricao})
   return NextResponse.json({ok:true,id:m.id},{headers:H})
  }
  if(b.acao==='estornar'){
   const motivo=String(b.motivo||'').trim()
   if(!uuid.test(String(b.id)))return erro('Lançamento inválido.')
   if(motivo.length<3||motivo.length>200)return erro('Informe o motivo do estorno.')
   const {data:m,error}=await supabaseAdmin.from('financeiro_movimentos_conta').update({estornado_em:new Date().toISOString(),estornado_por_nome:u.nome,estorno_motivo:motivo})
    .eq('empresa_id',e).eq('id',b.id).is('estornado_em',null).select('id,conta_id,tipo,valor').maybeSingle()
   if(error)throw error
   if(!m)return erro('Lançamento não encontrado ou já estornado.',404)
   await auditar('estornar_movimento',m.conta_id,{id:m.id,tipo:m.tipo,valor:m.valor,motivo})
   return NextResponse.json({ok:true},{headers:H})
  }
  return erro('Ação desconhecida.')
 }catch(err){
  console.error('movimentos conta: falha',err)
  return erro('Falha ao salvar.',500)
 }
}
