import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarCompras } from '@/lib/comprasServer'

export const runtime='nodejs'
export const dynamic='force-dynamic'

// Ajuste manual de estoque (saldo inicial ou contagem) de um produto.
// GET: saldo atual por local + locais ativos. POST: grava a quantidade que existe agora (RPC ajustar_estoque_produto).
// Permissão: Master/acesso total ou edição no setor Estoque (autenticarCompras pela rota /api/estoque).
export async function GET(req:NextRequest){
 const u=await autenticarCompras(req);if(!u)return NextResponse.json({error:'Sem permissão no Estoque.'},{status:403})
 const produtoId=(req.nextUrl.searchParams.get('produtoId')||'').trim()
 if(!produtoId)return NextResponse.json({error:'Produto não informado.'},{status:400})
 try{
  const {data:produto}=await supabaseAdmin.from('produtos').select('id').eq('id',produtoId).eq('empresa_id',u.empresa_id).maybeSingle()
  if(!produto)return NextResponse.json({error:'Produto não encontrado.'},{status:404})
  const [saldos,locais]=await Promise.all([
   supabaseAdmin.from('estoque_saldos').select('local_id,quantidade,quantidade_reservada,custo_medio,unidade').eq('empresa_id',u.empresa_id).eq('produto_id',produtoId),
   supabaseAdmin.from('estoque_locais').select('id,codigo,nome,unidade:unidades_operacionais(codigo,nome)').eq('empresa_id',u.empresa_id).eq('ativo',true).order('created_at',{ascending:true}),
  ])
  if(saldos.error)throw saldos.error;if(locais.error)throw locais.error
  const porLocal=new Map<string,{quantidade:number;reservado:number;custoMedio:number|null}>()
  for(const s of saldos.data||[]){const a=porLocal.get(s.local_id)||{quantidade:0,reservado:0,custoMedio:null};a.quantidade+=Number(s.quantidade||0);a.reservado+=Number(s.quantidade_reservada||0);if(s.custo_medio!=null)a.custoMedio=Number(s.custo_medio);porLocal.set(s.local_id,a)}
  const lista=(locais.data||[]).map((l:any)=>({id:l.id,codigo:l.codigo,nome:l.nome,unidadeCodigo:l.unidade?.codigo||'',unidadeNome:l.unidade?.nome||'',...(porLocal.get(l.id)||{quantidade:0,reservado:0,custoMedio:null})}))
  lista.sort((a,b)=>(a.unidadeCodigo==='MATRIZ'&&a.codigo==='GERAL'?-1:0)-(b.unidadeCodigo==='MATRIZ'&&b.codigo==='GERAL'?-1:0))
  return NextResponse.json({ok:true,locais:lista})
 }catch(e){console.error(e);return NextResponse.json({error:'Não foi possível carregar o estoque.'},{status:500})}
}

export async function POST(req:NextRequest){
 const u=await autenticarCompras(req);if(!u)return NextResponse.json({error:'Sem permissão para ajustar o Estoque.'},{status:403})
 try{
  const b=await req.json()
  const quantidade=Number(String(b.quantidade??'').replace(',','.'))
  const custoTxt=String(b.custoUnitario??'').trim()
  const custo=custoTxt?Number(custoTxt.replace(',','.')):null
  if(!b.produtoId||!Number.isFinite(quantidade))return NextResponse.json({error:'Informe o produto e a quantidade.'},{status:400})
  if(custo!=null&&(!Number.isFinite(custo)||custo<0))return NextResponse.json({error:'Custo inválido.'},{status:400})
  const {data,error}=await supabaseAdmin.rpc('ajustar_estoque_produto',{p_produto_id:b.produtoId,p_local_id:b.localId||null,p_quantidade_nova:quantidade,p_custo_unitario:custo,p_motivo:String(b.motivo||'').slice(0,300),p_usuario_id:u.id,p_usuario_nome:u.nome})
  if(error)return NextResponse.json({error:error.message||'Não foi possível ajustar o estoque.'},{status:400})
  return NextResponse.json(data)
 }catch(e:any){console.error(e);return NextResponse.json({error:e?.message||'Não foi possível ajustar o estoque.'},{status:500})}
}
