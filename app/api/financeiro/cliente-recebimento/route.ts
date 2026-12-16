import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarCompras } from '@/lib/comprasServer'
import { usuarioPodeAcaoServer } from '@/lib/acessoUsuarioServer'
import { aCompensar, dividirAlocacoes, normalizarFormasServidor } from '@/lib/financeiroCheques'

export const dynamic='force-dynamic'
export const runtime='nodejs'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const txt=(s:unknown,max=240)=>String(s??'').trim().slice(0,max)
const bad=(message:string,status=400)=>NextResponse.json({error:message},{status})
const valido=(s:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00Z');return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===s}
const centavos=(n:unknown)=>Math.round(Number(n)*100)

// Valor (centavos) de cada parcela já reservado para cheques/boletos ainda não compensados.
async function pendentesPorConta(empresa:string,contaIds:string[]){
 const mapa=new Map<string,number>()
 if(!contaIds.length)return mapa
 const alvo=new Set(contaIds)
 const {data,error}=await supabaseAdmin.from('financeiro_recebiveis').select('alocacoes').eq('empresa_id',empresa).in('status',['em_aberto','depositado']).limit(5000)
 if(error)throw error
 for(const r of data||[])for(const a of (Array.isArray(r.alocacoes)?r.alocacoes:[]) as any[]){
  if(alvo.has(a?.conta_receber_id))mapa.set(a.conta_receber_id,(mapa.get(a.conta_receber_id)||0)+centavos(a.valor))
 }
 return mapa
}

export async function GET(req:NextRequest){
 const u=await autenticarCompras(req)
 if(!u)return bad('Sessão expirada ou inválida.',401)
 const [pCaixa,pFinanceiro,pVendas]=await Promise.all([
   usuarioPodeAcaoServer({usuarioId:u.id,role:u.role,empresaId:u.empresa_id,setorId:'caixa-balcao',acaoId:'financeiro.contas_receber.consultar'}),
   usuarioPodeAcaoServer({usuarioId:u.id,role:u.role,empresaId:u.empresa_id,setorId:'financeiro',acaoId:'financeiro.contas_receber.consultar'}),
   usuarioPodeAcaoServer({usuarioId:u.id,role:u.role,empresaId:u.empresa_id,setorId:'recebimento-vendas',acaoId:'financeiro.recebimento_vendas.registrar'})
 ])
 if(!pCaixa&&!pFinanceiro&&!pVendas)return bad('Sem permissão para consultar contas a receber.',403)
 const clienteId=txt(req.nextUrl.searchParams.get('clienteId'),40)
 const origemCaixa=req.nextUrl.searchParams.get('origem')==='caixa'
 if(!uuid.test(clienteId))return bad('Cliente inválido.')
 try{
  const {data:cliente,error:cErro}=await supabaseAdmin.from('clientes').select('id,nome,cpf_cnpj').eq('empresa_id',u.empresa_id).eq('id',clienteId).maybeSingle()
  if(cErro)throw cErro
  if(!cliente)return bad('Cliente não encontrado nesta empresa.',404)
  const [c,o]=await Promise.all([
   supabaseAdmin.from('financeiro_contas_receber').select('id,cliente_id,cliente_nome,obra_id,documento,parcela,total_parcelas,vencimento,valor,valor_pago,valor_desconto,status,forma,data_pagamento').eq('empresa_id',u.empresa_id).eq('cliente_id',clienteId).order('vencimento',{ascending:true,nullsFirst:false}).limit(2000),
   supabaseAdmin.from('obras').select('id,cliente_id,nome,numero').eq('empresa_id',u.empresa_id).eq('cliente_id',clienteId).order('created_at',{ascending:false}).limit(1000)
  ])
  if(c.error||o.error)throw c.error||o.error
  let caixaAberto=true
  if(origemCaixa){
   const {data:caixa,error:caixaErro}=await supabaseAdmin.from('balcao_caixas').select('id').eq('empresa_id',u.empresa_id).eq('operador_id',u.id).eq('status','aberto').order('aberto_em',{ascending:false}).limit(1).maybeSingle()
   if(caixaErro)throw caixaErro
   caixaAberto=!!caixa
  }
  const pendentes=Object.fromEntries([...(await pendentesPorConta(u.empresa_id,(c.data||[]).map(x=>x.id)))].map(([k,v])=>[k,v/100]))
  return NextResponse.json({ok:true,cliente,contas:c.data||[],obras:o.data||[],pendentes,caixaAberto,modoPrevia:process.env.VERCEL_ENV==='preview'},{headers:{'Cache-Control':'private, no-store'}})
 }catch(e){console.error('recebimento dados cliente',e);return bad('Não foi possível consultar o financeiro deste cliente.',500)}
}
export async function POST(req:NextRequest){
 const u=await autenticarCompras(req)
 if(!u)return bad('Sessão expirada ou inválida.',401)
 const [pCaixa,pFinanceiro,pVendas]=await Promise.all([
   usuarioPodeAcaoServer({usuarioId:u.id,role:u.role,empresaId:u.empresa_id,setorId:'caixa-balcao',acaoId:'financeiro.contas_receber.receber',minimo:'edicao'}),
   usuarioPodeAcaoServer({usuarioId:u.id,role:u.role,empresaId:u.empresa_id,setorId:'financeiro',acaoId:'financeiro.contas_receber.receber',minimo:'edicao'}),
   usuarioPodeAcaoServer({usuarioId:u.id,role:u.role,empresaId:u.empresa_id,setorId:'recebimento-vendas',acaoId:'financeiro.recebimento_vendas.registrar',minimo:'edicao'})
 ])
 if(!pCaixa&&!pFinanceiro&&!pVendas)return bad('Sem permissão para registrar recebimentos.',403)
 try{
  const b=await req.json()
  const clienteId=txt(b.clienteId,40),data=txt(b.dataRecebimento,10)
  const origemCaixa=b.origem==='caixa'
  if(!uuid.test(clienteId)||!valido(data))return bad('Cliente ou data inválidos.')
  // Várias formas (ex.: dinheiro + cheques) seguem pela RPC composta; uma forma só
  // continua exatamente no caminho já homologado.
  const composto=Array.isArray(b.formas)?normalizarFormasServidor(b.formas):null
  if(composto?.erro)return bad(composto.erro)
  const usarComposto=!!composto&&(composto.formas.length>1||composto.formas.some(f=>aCompensar(f.forma)))
  const forma=usarComposto?'multiplo':composto?.formas.length===1?composto.formas[0].forma:txt(b.forma,40)
  if(!usarComposto&&!['pix','dinheiro','boleto','cartao','cartao_debito','cartao_credito','transferencia','cheque','outro','outros'].includes(forma))return bad('Forma de pagamento inválida.')
  const aloc=Array.isArray(b.alocacoes)?b.alocacoes:[]
  if(aloc.length<1||aloc.length>100)return bad('Selecione de 1 a 100 parcelas.')
  const mapa=new Map<string,number>()
  for(const a of aloc){
   const id=txt(a?.conta_receber_id,40),valor=centavos(a?.valor)
   if(!uuid.test(id)||!Number.isInteger(valor)||valor<1||mapa.has(id))return bad('Parcela duplicada ou valor de recebimento inválido.')
   mapa.set(id,valor)
  }
  const total=[...mapa.values()].reduce((s,v)=>s+v,0)
  if(total<=0||total>100_000_000_00)return bad('Valor recebido fora do limite permitido.')
  if(usarComposto&&composto!.formas.reduce((s,f)=>s+centavos(f.valor),0)!==total)return bad('A soma das formas de pagamento precisa ser igual ao total recebido nas parcelas.')
  if(usarComposto&&composto!.formas.some(f=>f.recebivel&&[f.recebivel.foto_frente_path,f.recebivel.foto_verso_path].some((p:string)=>p&&!p.startsWith(u.empresa_id+'/'))))return bad('Foto do cheque/boleto inválida.')
  const {data:cliente,error:erroCliente}=await supabaseAdmin.from('clientes').select('id,nome').eq('empresa_id',u.empresa_id).eq('id',clienteId).maybeSingle()
  if(erroCliente)throw erroCliente
  if(!cliente)return bad('Cliente não encontrado nesta empresa.',404)
  const {data:contas,error:erroContas}=await supabaseAdmin.from('financeiro_contas_receber').select('id,valor,valor_pago,valor_desconto,status,obra_id').eq('empresa_id',u.empresa_id).eq('cliente_id',clienteId).in('id',[...mapa.keys()])
  if(erroContas)throw erroContas
  if(contas?.length!==mapa.size)return bad('Uma ou mais parcelas não pertencem a este cliente.',422)
  const reservado=await pendentesPorConta(u.empresa_id,[...mapa.keys()])
  for(const conta of contas){
   const saldo=Math.round((Number(conta.valor||0)-Number(conta.valor_pago||0)-Number(conta.valor_desconto||0))*100)-(reservado.get(conta.id)||0)
   if(conta.status==='cancelado'||conta.status==='pago'||saldo<1||(mapa.get(conta.id)||0)>saldo)return bad('O saldo mudou ou o valor informado excede o disponível. Atualize antes de confirmar.',409)
  }
  let caixaId:string|null=null
  if(origemCaixa && process.env.VERCEL_ENV!=='preview'){
   const caixa=await supabaseAdmin.from('balcao_caixas').select('id')
    .eq('empresa_id',u.empresa_id).eq('operador_id',u.id)
    .eq('status','aberto').order('aberto_em',{ascending:false})
    .limit(1).maybeSingle()
   if(caixa.error)throw caixa.error
   if(!caixa.data)return bad('Abra o Caixa para registrar este recebimento.',409)
   caixaId=caixa.data.id
  }
  // Em qualquer deploy de prévia não gravamos na base operacional.
  if(process.env.VERCEL_ENV==='preview')return NextResponse.json({ok:true,simulado:true,valor:total/100,parcelas:contas.length,recebimentoId:null,recebiveis:usarComposto?composto!.formas.filter(f=>aCompensar(f.forma)).length:0})
  if(usarComposto){
   // Parte paga na hora cobre as primeiras parcelas; cada cheque/boleto cobre o restante.
   const formas=composto!.formas
   const divisao=dividirAlocacoes([...mapa.entries()].map(([conta_receber_id,valor])=>({conta_receber_id,valor})),
    formas.map(f=>({forma:f.forma,centavos:centavos(f.valor),data:f.recebivel?.data_bom_para})))
   const p_formas=formas.map((f,i)=>aCompensar(f.forma)?{...f,alocacoes:(divisao.porForma.get(i)||[]).map(a=>({conta_receber_id:a.conta_receber_id,valor:(a.valor/100).toFixed(2)}))}:f)
   const {data:resultado,error}=await supabaseAdmin.rpc('registrar_recebimento_cliente_composto_v1',{
    p_cliente_id:clienteId,p_cliente_nome:cliente.nome,p_data_recebimento:data,p_formas,
    p_referencia:txt(b.referencia,140)||null,p_observacoes:txt(b.observacoes,800)||null,
    p_alocacoes:divisao.imediatas.map(a=>({conta_receber_id:a.conta_receber_id,valor:a.valor/100})),
    p_usuario_id:u.id,p_usuario_nome:u.nome,p_caixa_id:caixaId
   })
   if(error){
    console.error('registrar recebimento composto',error)
    const msg=String(error.message||'')
    if(/saldo da parcela|Caixa fechado|Cheque sem|Informe a data/.test(msg))return bad(msg,409)
    return bad('Falha no registro. Confira o histórico antes de tentar novamente.',500)
   }
   return NextResponse.json({ok:true,simulado:false,recebimentoId:resultado?.recebimento_id||null,valor:Number(resultado?.valor||0),parcelas:Number(resultado?.parcelas||0),recebiveis:Number(resultado?.recebiveis||0)})
  }
  const argumentos={
   p_cliente_id:clienteId,p_cliente_nome:cliente.nome,p_data_recebimento:data,
   p_forma:forma,p_referencia:txt(b.referencia,140)||null,p_observacoes:txt(b.observacoes,800)||null,
   p_alocacoes:[...mapa.entries()].map(([conta_receber_id,valor])=>({conta_receber_id,valor:valor/100})),
   p_usuario_id:u.id,p_usuario_nome:u.nome
  }
  // No Caixa, a RPC registra o recebimento e o movimento em UMA transação.
  // Pelo Cliente, mantém a mesma RPC de parcelas que já foi homologada.
  const {data:resultado,error}=origemCaixa
   ?await supabaseAdmin.rpc('registrar_recebimento_cliente_caixa_v1',{...argumentos,p_caixa_id:caixaId})
   :await supabaseAdmin.rpc('registrar_recebimento_cliente_servidor_v1',argumentos)
  if(error){console.error('registrar recebimento servidor',error);return bad('Falha na baixa financeira. Confira o histórico antes de tentar novamente.',500)}
  return NextResponse.json({ok:true,simulado:false,recebimentoId:resultado?.recebimento_id||null,valor:Number(resultado?.valor||total/100),parcelas:Number(resultado?.parcelas||contas.length)})
 }catch(e){console.error('recebimento cliente post',e);return bad('Não foi possível processar o recebimento.',500)}
}
