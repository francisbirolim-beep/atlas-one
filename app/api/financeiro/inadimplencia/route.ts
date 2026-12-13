import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { ACOES_FINANCEIRO_TELAS, podeFinanceiroTela } from '@/lib/financeiroTelasPermissao'

export const runtime='nodejs'
export const dynamic='force-dynamic'

const H={'Cache-Control':'private, no-store'}
const cent=(v:unknown)=>Math.round((Number(v)||0)*100)
const faixas=[{id:'1-30',min:1,max:30},{id:'31-60',min:31,max:60},{id:'61-90',min:61,max:90},{id:'90+',min:91,max:99999}]
const iso=/^\d{4}-\d{2}-\d{2}$/

// Somente leitura. Atraso = hoje (informado ou do servidor) menos vencimento, só títulos com saldo aberto.
export async function GET(req:NextRequest){
 const u=await autenticarCompras(req)
 if(!u)return NextResponse.json({error:'Sessão inválida.'},{status:401,headers:H})
 if(!(await podeFinanceiroTela(u,ACOES_FINANCEIRO_TELAS.relatorio)))return NextResponse.json({error:'Sem permissão para consultar relatórios financeiros.'},{status:403,headers:{'Cache-Control':'private, no-store'}})
 const ref=req.nextUrl.searchParams.get('hoje')
 const hoje=ref&&iso.test(ref)?ref:new Date(Date.now()-3*3600*1000).toISOString().slice(0,10)
 try{
  const titulos:any[]=[]
  while(true){
   const {data,error}=await supabaseAdmin.from('financeiro_contas_receber')
    .select('id,cliente_id,cliente_nome,documento,valor,valor_pago,valor_desconto,status,vencimento')
    .eq('empresa_id',u.empresa_id).neq('status','cancelado').lt('vencimento',hoje).order('id').range(titulos.length,titulos.length+499)
   if(error)throw error
   titulos.push(...(data||[]))
   if((data||[]).length<500)break
   if(titulos.length>=20000)return NextResponse.json({error:'Volume acima do limite de conferência.'},{status:413,headers:H})
  }
  const dia=(d:string)=>Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10))/86400000
  const clientes=new Map<string,any>()
  const totais:Record<string,number>={'1-30':0,'31-60':0,'61-90':0,'90+':0}
  let total=0
  for(const t of titulos){
   const saldo=cent(t.valor)-cent(t.valor_pago)-cent(t.valor_desconto)
   if(saldo<=0||!t.vencimento)continue
   const atraso=dia(hoje)-dia(t.vencimento)
   const f=faixas.find(x=>atraso>=x.min&&atraso<=x.max)
   if(!f)continue
   const chave=t.cliente_id||t.cliente_nome||'sem-cliente'
   const c=clientes.get(chave)||{cliente:t.cliente_nome||'Sem cliente',cliente_id:t.cliente_id||null,total:0,maior_atraso:0,titulos:[]}
   c.total+=saldo;c.maior_atraso=Math.max(c.maior_atraso,atraso)
   c.titulos.push({id:t.id,documento:t.documento,vencimento:t.vencimento,atraso,faixa:f.id,saldo:saldo/100})
   clientes.set(chave,c)
   totais[f.id]+=saldo;total+=saldo
  }
  const lista=[...clientes.values()].map(c=>({...c,total:c.total/100})).sort((a,b)=>b.total-a.total)
  return NextResponse.json({ok:true,hoje,total:total/100,faixas:Object.fromEntries(Object.entries(totais).map(([k,v])=>[k,v/100])),clientes:lista},{headers:H})
 }catch(e){
  console.error('inadimplencia: falha',e)
  return NextResponse.json({error:'Falha ao consultar a inadimplência.'},{status:500,headers:H})
 }
}
