import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { ACOES_FINANCEIRO_TELAS, podeFinanceiroTela } from '@/lib/financeiroTelasPermissao'

export const runtime='nodejs'
export const dynamic='force-dynamic'

const H={'Cache-Control':'private, no-store'}
const erro=(m:string,s=400)=>NextResponse.json({error:m},{status:s,headers:H})
const cent=(v:unknown)=>Math.round((Number(v)||0)*100)
const data=/^\d{4}-\d{2}-\d{2}$/
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function todos(f:(a:number,b:number)=>PromiseLike<{data:any[]|null;error:any}>){
 const out:any[]=[]
 while(true){
  const {data:p,error}=await f(out.length,out.length+499)
  if(error)throw error
  out.push(...(p||[]))
  if((p||[]).length<500||out.length>=20000)return out
 }
}
async function auditar(u:{id:string;nome:string;empresa_id:string},acao:string,conta_id:string|null,detalhes:object){
 await supabaseAdmin.from('financeiro_contas_bancarias_auditoria').insert({empresa_id:u.empresa_id,acao,conta_id,detalhes,usuario_id:u.id,usuario_nome:u.nome})
}
// Somente Master (mesma regra do Fluxo de Caixa em homologacao). Sempre escopo empresa_id do token.
export async function GET(req:NextRequest){
 const u=await autenticarCompras(req)
 if(!u)return erro('Sessão inválida.',401)
 if(!(await podeFinanceiroTela(u,ACOES_FINANCEIRO_TELAS.consultaFluxo)))return NextResponse.json({error:'Sem permissão para consultar o financeiro.'},{status:403,headers:{'Cache-Control':'private, no-store'}})
 try{
  const e=u.empresa_id
  const [contas,vinc,movs]=await Promise.all([
   todos((a,b)=>supabaseAdmin.from('financeiro_contas_bancarias').select('*').eq('empresa_id',e).order('nome').range(a,b)),
   todos((a,b)=>supabaseAdmin.from('financeiro_baixa_conta_bancaria').select('origem,origem_id,conta_id').eq('empresa_id',e).order('id').range(a,b)),
   todos((a,b)=>supabaseAdmin.from('financeiro_movimentos_conta').select('tipo,data,valor,conta_id,conta_destino_id').eq('empresa_id',e).is('estornado_em',null).order('id').range(a,b))
  ])
  const rec=vinc.filter(v=>v.origem==='recebimento').map(v=>v.origem_id)
  const pag=vinc.filter(v=>v.origem==='pagar').map(v=>v.origem_id)
  const valores=new Map<string,{cent:number;data:string}>()
  for(let i=0;i<rec.length;i+=80){
   const {data:r,error}=await supabaseAdmin.from('financeiro_recebimentos').select('id,valor,data_recebimento,status').eq('empresa_id',e).in('id',rec.slice(i,i+80))
   if(error)throw error
   for(const x of r||[])if(x.status!=='cancelado')valores.set('recebimento:'+x.id,{cent:cent(x.valor),data:x.data_recebimento})
  }
  for(let i=0;i<pag.length;i+=80){
   const {data:r,error}=await supabaseAdmin.from('financeiro_contas_pagar').select('id,valor,valor_pago,data_pagamento,status').eq('empresa_id',e).in('id',pag.slice(i,i+80))
   if(error)throw error
   for(const x of r||[])if(x.status==='pago'&&x.data_pagamento)valores.set('pagar:'+x.id,{cent:cent(x.valor_pago??x.valor),data:x.data_pagamento})
  }
  const resultado=contas.map(c=>{
   let ent=0,sai=0
   for(const v of vinc){
    if(v.conta_id!==c.id)continue
    const m=valores.get(v.origem+':'+v.origem_id)
    if(!m||m.data<c.data_saldo_inicial)continue
    if(v.origem==='recebimento')ent+=m.cent;else sai+=m.cent
   }
   for(const m of movs){
    if(m.data<c.data_saldo_inicial)continue
    if(m.conta_id===c.id){if(m.tipo==='entrada')ent+=cent(m.valor);else sai+=cent(m.valor)}
    else if(m.conta_destino_id===c.id&&m.tipo==='transferencia')ent+=cent(m.valor)
   }
   const saldo=(cent(c.saldo_inicial)+ent-sai)/100
   return {...c,entradas:ent/100,saidas:sai/100,saldo_atual:saldo}
  })
  return NextResponse.json({ok:true,contas:resultado,vinculos:vinc},{headers:H})
 }catch(err){
  console.error('contas bancarias: falha de leitura',err)
  return erro('Falha ao consultar as contas.',500)
 }
}
export async function POST(req:NextRequest){
 const u=await autenticarCompras(req)
 if(!u)return erro('Sessão inválida.',401)
 if(!(await podeFinanceiroTela(u,ACOES_FINANCEIRO_TELAS.editarLancamento)))return NextResponse.json({error:'Sem permissão para editar o financeiro.'},{status:403,headers:{'Cache-Control':'private, no-store'}})
 const b:any=await req.json().catch(()=>null)
 if(!b)return erro('Dados inválidos.')
 const e=u.empresa_id
 try{
  if(b.acao==='criar'){
   const nome=String(b.nome||'').trim()
   const tipo=['banco','caixa','cartao','outro'].includes(b.tipo)?b.tipo:'banco'
   const saldo=Number(b.saldo_inicial)
   if(nome.length<2||nome.length>80)return erro('Informe o nome da conta (2 a 80 caracteres).')
   if(!Number.isFinite(saldo)||Math.abs(saldo)>1e11)return erro('Saldo inicial inválido.')
   if(!data.test(String(b.data_saldo_inicial||'')))return erro('Informe a data de corte do saldo inicial.')
   const {data:c,error}=await supabaseAdmin.from('financeiro_contas_bancarias').insert({empresa_id:e,nome,tipo,banco:String(b.banco||'').trim().slice(0,80)||null,
    saldo_inicial:cent(saldo)/100,data_saldo_inicial:b.data_saldo_inicial,criado_por_id:u.id,criado_por_nome:u.nome}).select('id').single()
   if(error)return erro(error.code==='23505'?'Já existe uma conta com esse nome.':'Não foi possível salvar a conta.',error.code==='23505'?409:500)
   await auditar(u,'criar_conta',c.id,{nome,tipo,saldo_inicial:saldo,data_saldo_inicial:b.data_saldo_inicial})
   return NextResponse.json({ok:true,id:c.id},{headers:H})
  }
  if(b.acao==='vincular'){
   if(!['recebimento','pagar'].includes(b.origem)||!uuid.test(String(b.origem_id))||!uuid.test(String(b.conta_id)))return erro('Dados do vínculo inválidos.')
   const tabela=b.origem==='recebimento'?'financeiro_recebimentos':'financeiro_contas_pagar'
   const [{data:orig},{data:conta}]=await Promise.all([
    supabaseAdmin.from(tabela).select('id').eq('id',b.origem_id).eq('empresa_id',e).maybeSingle(),
    supabaseAdmin.from('financeiro_contas_bancarias').select('id,ativa').eq('id',b.conta_id).eq('empresa_id',e).maybeSingle()])
   if(!orig)return erro('Baixa não encontrada.',404)
   if(!conta||!conta.ativa)return erro('Conta não encontrada ou inativa.',404)
   // Vinculo existente nao e sobrescrito em silencio: evita mudar saldo ja conferido.
   const {error}=await supabaseAdmin.from('financeiro_baixa_conta_bancaria').insert({empresa_id:e,origem:b.origem,origem_id:b.origem_id,conta_id:b.conta_id,vinculado_por_id:u.id,vinculado_por_nome:u.nome})
   if(error)return erro(error.code==='23505'?'Esta baixa já está vinculada a uma conta.':'Não foi possível vincular.',error.code==='23505'?409:500)
   await auditar(u,'vincular_baixa',b.conta_id,{origem:b.origem,origem_id:b.origem_id})
   return NextResponse.json({ok:true},{headers:H})
  }
  return erro('Ação desconhecida.')
 }catch(err){
  console.error('contas bancarias: falha de escrita',err)
  return erro('Falha ao salvar.',500)
 }
}
