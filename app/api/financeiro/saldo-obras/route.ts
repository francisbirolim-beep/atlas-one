import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { usuarioPodeAcaoServer } from '@/lib/acessoUsuarioServer'
import { temAcessoTotal } from '@/lib/perfilAcesso'

export const runtime='nodejs'
export const dynamic='force-dynamic'

const H={'Cache-Control':'private, no-store'}
const cent=(v:unknown)=>Math.round((Number(v)||0)*100)

// Saldo a receber das obras (lista de Obras e painel inicial). Só devolve valores a quem pode consultar
// Contas a Receber (Financeiro ou Balcão), a gerência e o Master. Os demais recebem permitido:false SEM números.
export async function GET(req:NextRequest){
 const u=await autenticarCompras(req)
 if(!u)return NextResponse.json({error:'Sessão inválida.'},{status:401,headers:H})
 let permitido=temAcessoTotal(u.role)
 if(!permitido){
  try{
   const base={usuarioId:u.id,role:u.role,empresaId:u.empresa_id,acaoId:'financeiro.contas_receber.consultar'}
   const [fin,caixa]=await Promise.all([usuarioPodeAcaoServer({...base,setorId:'financeiro'}),usuarioPodeAcaoServer({...base,setorId:'caixa-balcao'})])
   permitido=fin||caixa
  }catch{permitido=false} // falha ao conferir nunca concede
 }
 if(!permitido)return NextResponse.json({ok:true,permitido:false},{headers:H})
 try{
  const titulos:any[]=[]
  while(true){
   const {data,error}=await supabaseAdmin.from('financeiro_contas_receber').select('obra_id,valor,valor_pago,valor_desconto,status,vencimento')
    .eq('empresa_id',u.empresa_id).order('id').range(titulos.length,titulos.length+499)
   if(error)throw error
   titulos.push(...(data||[]))
   if((data||[]).length<500)break
   if(titulos.length>=30000)throw Error('limite')
  }
  const hoje=new Date(Date.now()-3*3600*1000).toISOString().slice(0,10)
  const porObra:Record<string,number>={}
  let receber=0,vencido=0,abertas=0
  for(const t of titulos){
   if(['cancelado','pago'].includes(t.status||''))continue
   const saldo=Math.max(0,cent(t.valor)-cent(t.valor_pago)-cent(t.valor_desconto))
   abertas++;receber+=saldo
   if(t.status==='vencido'||(t.vencimento&&t.vencimento<hoje))vencido+=saldo
   if(t.obra_id)porObra[t.obra_id]=(porObra[t.obra_id]||0)+saldo
  }
  return NextResponse.json({ok:true,permitido:true,receber:receber/100,vencido:vencido/100,abertas,porObra:Object.fromEntries(Object.entries(porObra).map(([k,v])=>[k,v/100]))},{headers:H})
 }catch(e){
  console.error('saldo-obras: falha',e)
  return NextResponse.json({error:'Falha ao consultar os saldos.'},{status:500,headers:H})
 }
}
