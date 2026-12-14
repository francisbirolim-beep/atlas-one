import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { calcularDre } from '@/lib/financeiroDre'
import { ACOES_FINANCEIRO_TELAS, podeFinanceiroTela } from '@/lib/financeiroTelasPermissao'

export const runtime='nodejs'
export const dynamic='force-dynamic'

const H={'Cache-Control':'private, no-store'}
const iso=/^\d{4}-\d{2}-\d{2}$/
const erro=(m:string,s=400)=>NextResponse.json({error:m},{status:s,headers:H})

// DRE por COMPETÊNCIA: título entra no período da data de emissão (se faltar, do vencimento), não do pagamento.
// Receita = títulos a receber não cancelados (valor − desconto), sem classificação própria: tratada como receita de vendas.
// Despesas = títulos a pagar pelo grupo do plano de contas; sem classificação ficam FORA do resultado e aparecem como pendência.
export async function GET(req:NextRequest){
 const u=await autenticarCompras(req)
 if(!u)return erro('Sessão inválida.',401)
 if(!(await podeFinanceiroTela(u,ACOES_FINANCEIRO_TELAS.relatorio)))return NextResponse.json({error:'Sem permissão para consultar relatórios financeiros.'},{status:403,headers:{'Cache-Control':'private, no-store'}})
 const inicio=req.nextUrl.searchParams.get('inicio')||'',fim=req.nextUrl.searchParams.get('fim')||''
 if(!iso.test(inicio)||!iso.test(fim)||inicio>fim)return erro('Informe um período válido.')
 const e=u.empresa_id
 try{
  return NextResponse.json(await calcularDre(e,inicio,fim),{headers:H})
 }catch(err){
  console.error('dre: falha',err)
  return erro('Falha ao calcular a DRE.',500)
 }
}
