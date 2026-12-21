import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { ACOES_FINANCEIRO_TELAS, podeFinanceiroTela } from '@/lib/financeiroTelasPermissao'

export const runtime='nodejs'
export const dynamic='force-dynamic'

type Canal='obra'|'balcao'|'outros'
type Movimento={canal?:Canal;centro?:string;id:string;tipo:'entrada'|'saida';situacao:'realizado'|'previsto';data:string;descricao:string;origem:string;valor:number;categoria:string;grupo:string}
const data=/^\d{4}-\d{2}-\d{2}$/
const moeda=(v:unknown)=>Math.round((Number(v)||0)*100)/100
const erro=(mensagem:string,status=400)=>NextResponse.json({error:mensagem},{status,headers:{'Cache-Control':'private, no-store'}})

// Cada busca é paginada. Não apresentar totais parciais como se fossem completos.
async function buscarTodos(fazer:(inicio:number,fim:number)=>PromiseLike<{data:any[]|null;error:any}>,max=10000):Promise<any[]>{
 const todos:any[]=[]
 while(true){
  const {data:pagina,error}=await fazer(todos.length,todos.length+499)
  if(error)throw error
  const itens=pagina||[]
  todos.push(...itens)
  if(itens.length<500)return todos
  if(todos.length>=max)throw Error('Volume financeiro acima do limite de conferência. Reduza o período.')
 }
}
export async function GET(req:NextRequest){
 const u=await autenticarCompras(req)
 if(!u)return erro('Sessão inválida.',401)
 // Primeira versão de homologação: só o Master pode visualizar.
 if(!(await podeFinanceiroTela(u,ACOES_FINANCEIRO_TELAS.consultaFluxo)))return NextResponse.json({error:'Sem permissão para consultar o fluxo de caixa.'},{status:403,headers:{'Cache-Control':'private, no-store'}})
 const inicio=req.nextUrl.searchParams.get('inicio')||''
 const fim=req.nextUrl.searchParams.get('fim')||''
 if(!data.test(inicio)||!data.test(fim)||inicio>fim)return erro('Informe um período válido.')
 try{
  const empresa=u.empresa_id
  const [pagar,receber,recebimentos,plano,manuais]=await Promise.all([
   buscarTodos((a,b)=>supabaseAdmin.from('financeiro_contas_pagar')
    .select('id,descricao,fornecedor_nome,status,valor,valor_pago,valor_desconto,valor_juros,valor_multa,valor_troco,vencimento,data_pagamento')
    .eq('empresa_id',empresa)
    .or('and(vencimento.gte.'+inicio+',vencimento.lte.'+fim+'),and(data_pagamento.gte.'+inicio+',data_pagamento.lte.'+fim+')')
    .order('id').range(a,b)),
   buscarTodos((a,b)=>supabaseAdmin.from('financeiro_contas_receber')
    .select('id,cliente_nome,documento,valor,valor_pago,valor_desconto,status,vencimento,data_pagamento,venda_balcao_id,venda_obra_id,orcamento_id,obra_id')
    .eq('empresa_id',empresa)
    .or('and(vencimento.gte.'+inicio+',vencimento.lte.'+fim+'),and(data_pagamento.gte.'+inicio+',data_pagamento.lte.'+fim+')')
    .order('id').range(a,b)),
   buscarTodos((a,b)=>supabaseAdmin.from('financeiro_recebimentos')
    .select('id,cliente_nome,referencia,valor,valor_desconto,status,data_recebimento,venda_obra_id,obra_id')
    .eq('empresa_id',empresa).neq('status','cancelado')
    .gte('data_recebimento',inicio).lte('data_recebimento',fim).order('id').range(a,b)),
   buscarTodos((a,b)=>supabaseAdmin.from('financeiro_plano_contas')
    .select('id,nome,grupo,codigo').eq('empresa_id',empresa).order('id').range(a,b),3000),
   // Lançamentos manuais de conta (tarifas, aportes). Transferências não são entrada nem saída do fluxo.
   buscarTodos((a,b)=>supabaseAdmin.from('financeiro_movimentos_conta')
    .select('id,tipo,data,descricao,valor,plano_conta_id').eq('empresa_id',empresa).is('estornado_em',null).neq('tipo','transferencia')
    .gte('data',inicio).lte('data',fim).order('id').range(a,b))
  ])
  const classificacoes:any[]=[]
  for(let i=0;i<pagar.length;i+=80){
   const ids=pagar.slice(i,i+80).map(x=>x.id)
   if(!ids.length)break
   const {data:itens,error}=await supabaseAdmin.from('financeiro_conta_classificacoes')
    .select('conta_pagar_id,plano_conta_id').eq('empresa_id',empresa).in('conta_pagar_id',ids)
   if(error)throw error
   classificacoes.push(...(itens||[]))
  }
  const classRec=new Map<string,string>()
  const idsRec=recebimentos.map((x:any)=>x.id)
  for(let i=0;i<idsRec.length;i+=80){
   const {data:itens,error}=await supabaseAdmin.from('financeiro_receita_classificacoes')
    .select('recebimento_id,plano_conta_id').eq('empresa_id',empresa).in('recebimento_id',idsRec.slice(i,i+80))
   if(error)throw error
   for(const x of itens||[])classRec.set(x.recebimento_id,x.plano_conta_id)
  }
  // Cheques e boletos a compensar: previstos na data de depósito/vencimento. Quando
  // compensam, viram um recebimento normal (já lido acima). O valor reservado sai do
  // previsto da parcela, para não contar duas vezes.
  const recebiveis=await buscarTodos((a,b)=>supabaseAdmin.from('financeiro_recebiveis')
   .select('id,tipo,cliente_nome,banco,numero,valor,status,data_bom_para,alocacoes')
   .eq('empresa_id',empresa).in('status',['em_aberto','depositado']).order('id').range(a,b))
  const reservadoConta=new Map<string,number>()
  for(const r of recebiveis)for(const a of (Array.isArray(r.alocacoes)?r.alocacoes:[]) as any[])
   reservadoConta.set(a.conta_receber_id,moeda((reservadoConta.get(a.conta_receber_id)||0)+moeda(a.valor)))
  const centros=new Map<string,string>()
  const vinculosCentro=await buscarTodos((a,b)=>supabaseAdmin.from('financeiro_centro_custo_vinculos').select('origem,origem_id,centro_id').eq('empresa_id',empresa).order('id').range(a,b))
  const nomesCentro=new Map((await buscarTodos((a,b)=>supabaseAdmin.from('financeiro_centros_custo').select('id,nome').eq('empresa_id',empresa).order('id').range(a,b),2000)).map((c:any)=>[c.id,c.nome]))
  for(const v of vinculosCentro)centros.set(v.origem+':'+v.origem_id,nomesCentro.get(v.centro_id)||'')
  const categorias=new Map(plano.map((x:any)=>[x.id,x]))
  const classificadas=new Map(classificacoes.map((x:any)=>[x.conta_pagar_id,x.plano_conta_id]))
  const movimentos:Movimento[]=[]
  for(const x of pagar){
   if(x.status==='cancelado')continue
   const c:any=categorias.get(classificadas.get(x.id))
   const categoria=c?.nome||'A classificar'
   const grupo=c?.grupo||'nao_classificado'
   if(x.status==='pago'&&x.data_pagamento&&x.data_pagamento>=inicio&&x.data_pagamento<=fim){
    movimentos.push({id:'pagar-'+x.id,tipo:'saida',situacao:'realizado',data:x.data_pagamento,
     descricao:x.descricao||x.fornecedor_nome||'Pagamento',origem:'Contas a Pagar',valor:moeda(x.valor_pago??x.valor),categoria,grupo})
   }else if(['aberto','pendente_vencimento'].includes(x.status)&&x.vencimento&&x.vencimento>=inicio&&x.vencimento<=fim){
    movimentos.push({id:'prevp-'+x.id,tipo:'saida',situacao:'previsto',data:x.vencimento,
     descricao:x.descricao||x.fornecedor_nome||'Pagamento previsto',origem:'Contas a Pagar',
     valor:Math.max(0,moeda(x.valor)),categoria,grupo})
   }
  }
  // Recebimentos reais são lidos UMA VEZ da tabela de recebimentos. Não somar
  // novamente valor_pago das parcelas, para não duplicar entradas no fluxo.
  for(const x of recebimentos){
   movimentos.push({id:'rec-'+x.id,tipo:'entrada',situacao:'realizado',data:x.data_recebimento,
    descricao:x.referencia||x.cliente_nome||'Recebimento',origem:'Recebimentos',valor:moeda(x.valor),canal:(x.venda_obra_id||x.obra_id)?'obra':'outros',
    categoria:(categorias.get(classRec.get(x.id)||'') as any)?.nome||'Receita a classificar',
    grupo:(categorias.get(classRec.get(x.id)||'') as any)?.grupo||'nao_classificado'})
  }
  for(const x of receber){
   if(x.status==='cancelado')continue
   const saldo=Math.max(0,moeda(x.valor)-moeda(x.valor_pago)-moeda(x.valor_desconto)-(reservadoConta.get(x.id)||0))
   if(saldo>0.005&&x.vencimento&&x.vencimento>=inicio&&x.vencimento<=fim){
    movimentos.push({id:'prevr-'+x.id,tipo:'entrada',situacao:'previsto',data:x.vencimento,
     descricao:x.documento||x.cliente_nome||'Recebimento previsto',origem:'Contas a Receber',canal:x.venda_balcao_id?'balcao':(x.venda_obra_id||x.orcamento_id||x.obra_id)?'obra':'outros',
     valor:moeda(saldo),categoria:'Receita a classificar',grupo:'nao_classificado'})
   }
  }
  for(const r of recebiveis){
   if(!r.data_bom_para||r.data_bom_para<inicio||r.data_bom_para>fim)continue
   const nome=r.tipo==='cheque'?'Cheque nº '+(r.numero||'')+' · '+(r.banco||''):'Boleto'+(r.numero?' nº '+r.numero:'')
   movimentos.push({id:'rcb-'+r.id,tipo:'entrada',situacao:'previsto',data:r.data_bom_para,
    descricao:nome+' · '+(r.cliente_nome||'Cliente')+(r.status==='depositado'?' (depositado)':''),origem:r.tipo==='cheque'?'Cheques':'Boletos',
    valor:moeda(r.valor),categoria:'Receita a classificar',grupo:'nao_classificado'})
  }
  // Venda balcão: o que foi pago na hora (dinheiro, pix, cartão, outros) entra como realizado no dia da venda.
  // Boleto e a prazo não entram aqui: a venda já gera conta a receber (venda_balcao_id), lida acima.
  const iniBal=new Date(inicio+'T03:00:00Z').toISOString()
  const fimBal=new Date(new Date(fim+'T03:00:00Z').getTime()+86400000).toISOString()
  const pagBalcao=await buscarTodos((a,b)=>supabaseAdmin.from('balcao_pagamentos')
   .select('id,venda_id,forma,valor,created_at').eq('empresa_id',empresa)
   .gte('created_at',iniBal).lt('created_at',fimBal).order('id').range(a,b))
  const idsVendaBal=[...new Set(pagBalcao.map((x:any)=>x.venda_id).filter(Boolean))]
  const vendasBal=new Map<string,any>()
  for(let i=0;i<idsVendaBal.length;i+=80){
   const {data:vs,error}=await supabaseAdmin.from('balcao_vendas').select('id,numero,status,cliente_nome')
    .eq('empresa_id',empresa).in('id',idsVendaBal.slice(i,i+80))
   if(error)throw error
   for(const v of vs||[])vendasBal.set(v.id,v)
  }
  for(const x of pagBalcao){
   const v=vendasBal.get(x.venda_id)
   if(!v||v.status==='cancelada'||['boleto','a_prazo'].includes(String(x.forma||'')))continue
   const dia=new Date(new Date(x.created_at).getTime()-3*3600000).toISOString().slice(0,10)
   movimentos.push({id:'bal-'+x.id,tipo:'entrada',situacao:'realizado',data:dia,canal:'balcao',
    descricao:'Venda balcão nº '+(v.numero??'')+' · '+(v.cliente_nome||'Consumidor'),origem:'Venda balcão',
    valor:moeda(x.valor),categoria:'Receita a classificar',grupo:'nao_classificado'})
  }
  for(const x of manuais){
   const c:any=categorias.get(x.plano_conta_id)
   movimentos.push({id:'man-'+x.id,tipo:x.tipo,situacao:'realizado',data:x.data,descricao:x.descricao,origem:'Lançamento manual',
    valor:moeda(x.valor),categoria:c?.nome||(x.tipo==='entrada'?'Receita a classificar':'A classificar'),grupo:c?.grupo||'nao_classificado'})
  }
  for(const m of movimentos){
   const k=m.id.startsWith('pagar-')?'pagar:'+m.id.slice(6):m.id.startsWith('rec-')?'recebimento:'+m.id.slice(4):m.id.startsWith('man-')?'movimento:'+m.id.slice(4):''
   if(k&&centros.get(k))m.centro=centros.get(k)
  }
  movimentos.sort((a,b)=>b.data.localeCompare(a.data)||a.id.localeCompare(b.id))
  const total=(tipo:'entrada'|'saida',situacao:'realizado'|'previsto')=>moeda(movimentos.filter(x=>x.tipo===tipo&&x.situacao===situacao).reduce((s,x)=>s+x.valor,0))
  // Resultado do caixa por grupo gerencial (realizado). Transferências, estoque e imobilizado não entram como resultado.
  const naoResultado=['estoque','investimento','transferencia']
  const dre:Record<string,number>={}
  for(const m of movimentos){
   if(m.situacao!=='realizado'||m.grupo==='nao_classificado'||naoResultado.includes(m.grupo))continue
   dre[m.grupo]=moeda((dre[m.grupo]||0)+(m.tipo==='entrada'?m.valor:-m.valor))
  }
  const porCentro:Record<string,number>={}
  for(const m of movimentos){
   if(m.situacao!=='realizado'||!m.centro)continue
   porCentro[m.centro]=moeda((porCentro[m.centro]||0)+(m.tipo==='entrada'?m.valor:-m.valor))
  }
  const semClassificar=movimentos.filter(m=>m.situacao==='realizado'&&m.grupo==='nao_classificado').length
  return NextResponse.json({ok:true,inicio,fim,movimentos,dre,porCentro,semClassificar,planos:plano.filter((x:any)=>x.grupo).map((x:any)=>({id:x.id,nome:x.nome,grupo:x.grupo})),resumo:{
   entradasRealizadas:total('entrada','realizado'),saidasRealizadas:total('saida','realizado'),
   entradasPrevistas:total('entrada','previsto'),saidasPrevistas:total('saida','previsto')
  },avisos:[
   'Visão do caixa por lançamentos registrados. Os saldos das contas bancárias ainda não estão conciliados.',
   'O resultado por grupo é pelo regime de caixa (realizados), com base na classificação; NÃO é uma DRE por competência.',
   'Pagamentos realizados são deduzidos uma vez; recebimentos parciais vêm dos recibos efetivos e não das parcelas.',
   'Lançamentos manuais são identificados como tal; transferências entre contas não entram nas entradas e saídas.',
   'Cheques e boletos a compensar entram como previstos na data de depósito/vencimento e só viram realizados quando o financeiro confirma que compensaram.',
   'Movimentos sem banco identificado não são atribuídos automaticamente a nenhuma conta.',
   'Venda balcão: o pago na hora entra como realizado no dia da venda; boleto e a prazo entram pela conta a receber.'
  ]},{headers:{'Cache-Control':'private, no-store'}})
 }catch(e){
  console.error('fluxo de caixa: falha de leitura',e)
  return erro(e instanceof Error&&e.message.includes('limite')?e.message:'Falha ao consultar as movimentações.',500)
 }
}
