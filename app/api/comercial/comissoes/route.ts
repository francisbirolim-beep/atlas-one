import {NextRequest,NextResponse} from 'next/server'
import {autenticarTenant} from '@/lib/tenantServer'
import {supabaseAdmin as db} from '@/lib/supabaseAdmin'
import {apurarCompetencia,selecionarPolitica,ajusteSobreApurado,validarFaixas,type Faixa} from '@/lib/comissaoMotor'
import {acessoComissao,politicaDoBanco,vendasDaCompetencia,itensPorBeneficiario,recebidoDaCompetencia,combinacaoSuportada} from '@/lib/comissaoServer'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const resp=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v)
const dia=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&new Date(s).toISOString().slice(0,10)===s
const comp=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(s)
const auditar=(empresa:string,entidade:string,id:string,acao:string,dados:unknown,usuario:string)=>db.from('comercial_comissao_auditoria').insert({empresa_id:empresa,entidade,entidade_id:id,acao,dados:dados??null,usuario_id:usuario})
const SEM_SUPORTE='Esta política usa base ou momento que o cálculo automático ainda não suporta (hoje: valor da venda na venda, ou valor recebido no recebimento). Nada foi calculado.'

async function calcular(empresaId:string,benefId:string,competencia:string){
 const [bn,po]=await Promise.all([
  db.from('comercial_beneficiarios').select('id,nome,usuario_id,rh_pessoa_id,tipo,ativo').eq('empresa_id',empresaId).eq('tipo','vendedor'),
  db.from('comercial_politicas_comissao').select('*').eq('empresa_id',empresaId)
 ])
 if(bn.error||po.error)throw Error('Cadastros indisponíveis')
 const b=(bn.data||[]).find(x=>x.id===benefId&&x.ativo)
 if(!b)throw Error('Vendedor inválido ou inativo.')
 const porUsuario=new Map((bn.data||[]).filter(x=>x.usuario_id).map(x=>[x.usuario_id as string,x.id as string]))
 const politicas=(po.data||[]).map(politicaDoBanco)
 const sel=selecionarPolitica(politicas,empresaId,benefId,competencia+'-01').politica
 const usaRecebido=sel?.base==='valor_recebido'&&sel.gatilho==='recebimento'
 const {itens,semVinculo}=usaRecebido?await recebidoDaCompetencia(empresaId,competencia,porUsuario):itensPorBeneficiario(await vendasDaCompetencia(empresaId,competencia),porUsuario)
 const r=apurarCompetencia(politicas,empresaId,benefId,competencia,itens)
 const pol=politicas.find(p=>p.id===r.politicaId)||null
 const suportada=!pol||combinacaoSuportada(pol.base,pol.gatilho)
 return {benef:b,calc:suportada?r:{...r,estado:'base_nao_suportada' as const,comissaoCentavos:null},politica:pol,semVinculo,suportada}
}

export async function GET(req:NextRequest){
 const u=await autenticarTenant(req)
 if(!u)return resp({error:'Sessão inválida.'},401)
 try{
  const ac=await acessoComissao(u)
  if(!ac.consultar)return resp({error:'Sem autorização para comissões.'},403)
  const modo=req.nextUrl.searchParams.get('modo')||'painel'
  // Quem só consulta (sem configurar/aprovar) vê apenas as próprias comissões; gerência (configurar/aprovar) e Master veem todas.
  let proprios:string[]|null=null
  if(!ac.master&&!ac.configurar&&!ac.aprovar){
   const me=await db.from('comercial_beneficiarios').select('id').eq('empresa_id',u.empresa_id).eq('tipo','vendedor').eq('usuario_id',u.id)
   if(me.error)throw Error('x')
   proprios=(me.data||[]).map(x=>x.id as string)
  }
  const meu=(id:unknown)=>proprios===null||proprios.includes(String(id))
  if(modo==='painel'){
   const [bn,po,us,acs]=await Promise.all([
    db.from('comercial_beneficiarios').select('id,nome,usuario_id,ativo').eq('empresa_id',u.empresa_id).eq('tipo','vendedor').order('nome'),
    db.from('comercial_politicas_comissao').select('*').eq('empresa_id',u.empresa_id).order('inicio',{ascending:false}).limit(500),
    ac.master?db.from('usuarios').select('id,nome').eq('empresa_id',u.empresa_id).order('nome').limit(500):Promise.resolve({data:[],error:null}),
    ac.master?db.from('comercial_comissao_acessos').select('usuario_id,consultar,configurar,aprovar').eq('empresa_id',u.empresa_id):Promise.resolve({data:[],error:null})
   ])
   if(bn.error||po.error||us.error||acs.error)throw Error('x')
   return resp({acesso:ac,vendedores:(bn.data||[]).filter(b=>meu(b.id)),politicas:(po.data||[]).filter(p=>meu(p.beneficiario_id)),usuarios:us.data,acessos:acs.data})
  }
  if(modo==='apuracao'){
   const c=req.nextUrl.searchParams.get('competencia')
   if(!comp(c))return resp({error:'Competência inválida.'},400)
   const bn=await db.from('comercial_beneficiarios').select('id').eq('empresa_id',u.empresa_id).eq('tipo','vendedor').eq('ativo',true)
   if(bn.error)throw Error('x')
   const linhas=[]
   for(const b of (bn.data||[]).filter(b=>meu(b.id))){
    const x=await calcular(u.empresa_id,b.id,c)
    const reg=await db.from('comercial_apuracoes_comissao').select('id,tipo,valor_centavos,estado,seq').eq('empresa_id',u.empresa_id).eq('beneficiario_id',b.id).eq('competencia',c).neq('estado','cancelada').order('seq')
    if(reg.error)throw Error('x')
    const ja=(reg.data||[]).reduce((s,r)=>s+Number(r.valor_centavos),0)
    linhas.push({beneficiarioId:b.id,nome:x.benef.nome,...x.calc,politicaBase:x.politica?.base??null,semVinculo:x.semVinculo,registradoCentavos:ja,registros:reg.data,ajuste:x.calc.comissaoCentavos===null?null:ajusteSobreApurado(ja,x.calc.comissaoCentavos)})
   }
   return resp({competencia:c,linhas})
  }
  if(modo==='historico'){
   const r=await db.from('comercial_apuracoes_comissao').select('id,beneficiario_id,competencia,seq,tipo,valor_centavos,base_total_centavos,estado,conta_pagar_id,criado_em,aprovado_em').eq('empresa_id',u.empresa_id).order('competencia',{ascending:false}).order('seq').limit(500)
   if(r.error)throw Error('x')
   const ids=(r.data||[]).filter(x=>x.conta_pagar_id&&x.estado==='aprovada').map(x=>x.conta_pagar_id as string)
   if(ids.length){
    const cp=await db.from('financeiro_contas_pagar').select('id,status').eq('empresa_id',u.empresa_id).in('id',ids)
    for(const c of cp.data||[])if(c.status==='pago'){
     await db.from('comercial_apuracoes_comissao').update({estado:'paga'}).eq('id',c.id).eq('empresa_id',u.empresa_id).eq('estado','aprovada')
     const l=(r.data||[]).find(x=>x.id===c.id);if(l)l.estado='paga'
    }
   }
   return resp({historico:(r.data||[]).filter(x=>meu(x.beneficiario_id))})
  }
  if(modo==='obras'){
   if(!ac.configurar)return resp({error:'Sem autorização para configurar.'},403)
   const [o,v]=await Promise.all([
    db.from('obras').select('id,numero,nome,cliente_id,created_at').eq('empresa_id',u.empresa_id).order('created_at',{ascending:false}).limit(1000),
    db.from('obra_responsavel_comercial').select('obra_id,vendedor_nome,retroativo').eq('empresa_id',u.empresa_id).limit(5000)
   ])
   if(o.error||v.error)throw Error('x')
   const mapa=new Map((v.data||[]).map(x=>[x.obra_id,x]))
   return resp({obras:(o.data||[]).map(x=>({...x,vendedor:mapa.get(x.id)?.vendedor_nome??null,retroativo:mapa.get(x.id)?.retroativo??false})),truncado:(o.data||[]).length>=1000})
  }
  return resp({error:'Modo inválido.'},400)
 }catch{return resp({error:'Não foi possível consultar. Nenhuma alteração realizada.'},503)}
}

export async function POST(req:NextRequest){
 const u=await autenticarTenant(req)
 if(!u)return resp({error:'Sessão inválida.'},401)
 if(process.env.VERCEL_ENV==='preview')return resp({error:'Prévia somente leitura.'},403)
 const b=await req.json().catch(()=>null)
 try{
  const ac=await acessoComissao(u)
  switch(b?.acao){
  case 'conceder_acesso':{
   if(!ac.master)return resp({error:'Somente o Master concede acessos.'},403)
   if(!uuid(b.usuarioId))return resp({error:'Usuário inválido.'},422)
   const t=await db.from('usuarios').select('id').eq('empresa_id',u.empresa_id).eq('id',b.usuarioId).maybeSingle()
   if(!t.data)return resp({error:'Usuário não encontrado nesta empresa.'},422)
   const d={consultar:!!b.consultar||!!b.configurar||!!b.aprovar,configurar:!!b.configurar,aprovar:!!b.aprovar}
   const r=await db.from('comercial_comissao_acessos').upsert({empresa_id:u.empresa_id,usuario_id:b.usuarioId,...d,concedido_por:u.id,concedido_em:new Date().toISOString()})
   if(r.error)throw Error('x')
   await auditar(u.empresa_id,'acesso',b.usuarioId,'acesso_definido',d,u.id)
   return resp({ok:true})
  }
  case 'proposta':{
   if(!ac.configurar)return resp({error:'Sem autorização para configurar.'},403)
   if(!uuid(b.beneficiarioId)||!dia(b.inicio)||(b.fim!=null&&!dia(b.fim))||(b.fim&&b.fim<=b.inicio))return resp({error:'Vendedor ou vigência inválidos.'},422)
   if(!['valor_venda','margem','valor_recebido'].includes(b.base)||!['venda','recebimento'].includes(b.gatilho)||!['faixa_total','marginal'].includes(b.modo))return resp({error:'Escolha base, momento e modo de faixa.'},422)
   if(!combinacaoSuportada(b.base,b.gatilho))return resp({error:'Combinações disponíveis: valor da venda devida na venda, ou valor recebido devido no recebimento. Margem chega em atualização seguinte.'},422)
   const err=validarFaixas(b.faixas as Faixa[]);if(err)return resp({error:err},422)
   const p=await db.from('comercial_beneficiarios').select('tipo').eq('empresa_id',u.empresa_id).eq('id',b.beneficiarioId).eq('ativo',true).maybeSingle()
   if(p.error)throw Error('x')
   if(p.data?.tipo!=='vendedor')return resp({error:'Selecione um vendedor ativo.'},422)
   const f=(b.faixas as Faixa[]).map(x=>({deCentavos:x.deCentavos,ateCentavos:x.ateCentavos,bps:x.bps}))
   const r=await db.from('comercial_politicas_comissao').insert({empresa_id:u.empresa_id,beneficiario_id:b.beneficiarioId,inicio:b.inicio,fim:b.fim??null,base:b.base,gatilho:b.gatilho,modo:b.modo,faixas:f,estado:'rascunho',criado_por:u.id}).select('id').single()
   if(r.error?.code==='23505')return resp({error:'Já existe política deste vendedor com este início.'},409)
   if(r.error)throw Error('x')
   await auditar(u.empresa_id,'politica',r.data.id,'proposta',{...b,faixas:f},u.id)
   return resp({ok:true,id:r.data.id})
  }
  case 'aprovar_politica':{
   if(!ac.aprovar)return resp({error:'Sem autorização para aprovar.'},403)
   if(!uuid(b.id)||b.confirmo!==true)return resp({error:'Confirme a aprovação.'},422)
   const pc=await db.from('comercial_politicas_comissao').select('base,gatilho').eq('empresa_id',u.empresa_id).eq('id',b.id).maybeSingle()
   if(pc.data&&!combinacaoSuportada(pc.data.base,pc.data.gatilho))return resp({error:SEM_SUPORTE},422)
   const r=await db.from('comercial_politicas_comissao').update({estado:'aprovada',aprovado_por:u.id,aprovado_em:new Date().toISOString()}).eq('empresa_id',u.empresa_id).eq('id',b.id).eq('estado','rascunho').select('id').maybeSingle()
   if(r.error)throw Error('x')
   if(!r.data)return resp({error:'Política não encontrada em rascunho.'},404)
   await auditar(u.empresa_id,'politica',b.id,'aprovada',null,u.id)
   return resp({ok:true})
  }
  case 'encerrar_politica':{
   if(!ac.aprovar)return resp({error:'Sem autorização.'},403)
   if(!uuid(b.id)||!dia(b.fim))return resp({error:'Dados inválidos.'},422)
   const r=await db.from('comercial_politicas_comissao').update({estado:'encerrada',fim:b.fim}).eq('empresa_id',u.empresa_id).eq('id',b.id).eq('estado','aprovada').lt('inicio',b.fim).select('id').maybeSingle()
   if(!r.data)return resp({error:'Não foi possível encerrar (a data deve ser posterior ao início).'},422)
   await auditar(u.empresa_id,'politica',b.id,'encerrada',{fim:b.fim},u.id)
   return resp({ok:true})
  }
  case 'registrar_apuracao':{
   if(!ac.configurar)return resp({error:'Sem autorização para configurar.'},403)
   if(!uuid(b.beneficiarioId)||!comp(b.competencia))return resp({error:'Dados inválidos.'},422)
   const x=await calcular(u.empresa_id,b.beneficiarioId,b.competencia)
   if(!x.suportada)return resp({error:SEM_SUPORTE},422)
   if(x.calc.estado!=='calculada'||x.calc.comissaoCentavos===null||!x.politica)return resp({error:'Sem política aprovada vigente para esta competência.'},422)
   const reg=await db.from('comercial_apuracoes_comissao').select('valor_centavos,seq,tipo').eq('empresa_id',u.empresa_id).eq('beneficiario_id',b.beneficiarioId).eq('competencia',b.competencia).neq('estado','cancelada')
   if(reg.error)throw Error('x')
   const ja=(reg.data||[]).reduce((s,r)=>s+Number(r.valor_centavos),0)
   const aj=ajusteSobreApurado(ja,x.calc.comissaoCentavos)
   if(!reg.data?.length&&aj.deltaCentavos===0&&x.calc.comissaoCentavos===0)return resp({error:'Comissão zero nesta competência: nada a registrar.'},422)
   if(reg.data?.length&&aj.tipo==='nenhum')return resp({error:'Apuração já registrada e sem diferença.'},409)
   const tipo=reg.data?.length?aj.tipo:'apuracao'
   const maxSeq=Math.max(0,...((await db.from('comercial_apuracoes_comissao').select('seq').eq('empresa_id',u.empresa_id).eq('beneficiario_id',b.beneficiarioId).eq('competencia',b.competencia)).data||[]).map(r=>r.seq))
   const r=await db.from('comercial_apuracoes_comissao').insert({empresa_id:u.empresa_id,beneficiario_id:b.beneficiarioId,competencia:b.competencia,seq:maxSeq+1,tipo,politica_id:x.politica.id,politica_snapshot:x.politica,base_total_centavos:x.calc.baseTotalCentavos,valor_centavos:tipo==='apuracao'?x.calc.comissaoCentavos:aj.deltaCentavos,criado_por:u.id}).select('id').single()
   if(r.error?.code==='23505')return resp({error:'Já registrado por outra operação. Atualize.'},409)
   if(r.error)throw Error('x')
   await auditar(u.empresa_id,'apuracao',r.data.id,'registrada',{tipo,delta:aj},u.id)
   return resp({ok:true,id:r.data.id})
  }
  case 'aprovar_apuracao':{
   if(!ac.aprovar)return resp({error:'Sem autorização para aprovar.'},403)
   if(!uuid(b.id)||b.confirmo!==true)return resp({error:'Confirme a aprovação.'},422)
   const a=await db.from('comercial_apuracoes_comissao').select('*').eq('empresa_id',u.empresa_id).eq('id',b.id).maybeSingle()
   if(a.error)throw Error('x')
   if(!a.data||a.data.estado!=='calculada')return resp({error:'Apuração não está pendente de aprovação.'},422)
   const valor=Number(a.data.valor_centavos)
   if(valor>0){
    if(!dia(b.vencimento))return resp({error:'Informe o vencimento do pagamento.'},422)
    const bn=await db.from('comercial_beneficiarios').select('nome,rh_pessoa_id').eq('empresa_id',u.empresa_id).eq('id',a.data.beneficiario_id).maybeSingle()
    if(!bn.data?.rh_pessoa_id)return resp({error:'Vendedor sem funcionário do RH vinculado.'},422)
    // O id da conta é o id da apuração: reprocessar nunca gera segunda conta.
    const c=await db.from('financeiro_contas_pagar').insert({id:a.data.id,empresa_id:u.empresa_id,fornecedor_nome:bn.data.nome,descricao:`Comissão ${a.data.competencia} (${a.data.tipo})`,parcela:'1/1',vencimento:b.vencimento,valor:valor/100,status:'aberto',origem:'comissao_vendedor',criado_por_id:u.id,criado_por_nome:u.nome,rh_pessoa_id:bn.data.rh_pessoa_id})
    if(c.error&&c.error.code!=='23505')throw Error('x')
   }
   const r=await db.from('comercial_apuracoes_comissao').update({estado:'aprovada',aprovado_por:u.id,aprovado_em:new Date().toISOString(),conta_pagar_id:valor>0?a.data.id:null}).eq('id',b.id).eq('empresa_id',u.empresa_id).eq('estado','calculada').select('id').maybeSingle()
   if(r.error)throw Error('x')
   await auditar(u.empresa_id,'apuracao',b.id,'aprovada',{valor,vencimento:b.vencimento??null},u.id)
   return resp({ok:true,contaGerada:valor>0,aviso:valor<0?'Estorno aprovado: cancele ou abata a conta da apuração original no Financeiro.':undefined})
  }
  case 'cancelar_apuracao':{
   if(!ac.aprovar)return resp({error:'Sem autorização.'},403)
   if(!uuid(b.id)||typeof b.motivo!=='string'||b.motivo.trim().length<3)return resp({error:'Informe o motivo.'},422)
   const r=await db.from('comercial_apuracoes_comissao').update({estado:'cancelada'}).eq('id',b.id).eq('empresa_id',u.empresa_id).eq('estado','calculada').select('id').maybeSingle()
   if(!r.data)return resp({error:'Só apuração pendente pode ser cancelada.'},422)
   await auditar(u.empresa_id,'apuracao',b.id,'cancelada',{motivo:b.motivo.trim().slice(0,300)},u.id)
   return resp({ok:true})
  }
  case 'vincular_vendedor_obra':{
   if(!ac.configurar)return resp({error:'Sem autorização para configurar.'},403)
   if(!uuid(b.obraId)||!uuid(b.beneficiarioId))return resp({error:'Dados inválidos.'},422)
   const [o,v]=await Promise.all([
    db.from('obras').select('id').eq('empresa_id',u.empresa_id).eq('id',b.obraId).maybeSingle(),
    db.from('comercial_beneficiarios').select('nome,usuario_id').eq('empresa_id',u.empresa_id).eq('id',b.beneficiarioId).eq('tipo','vendedor').eq('ativo',true).maybeSingle()
   ])
   if(!o.data||!v.data?.usuario_id)return resp({error:'Obra ou vendedor inválido.'},422)
   const r=await db.from('obra_responsavel_comercial').insert({obra_id:b.obraId,empresa_id:u.empresa_id,vendedor_id:v.data.usuario_id,vendedor_nome:v.data.nome,origem:'confirmacao_manual',registrado_por:u.id,retroativo:b.retroativo===true})
   if(r.error?.code==='23505')return resp({error:'Esta obra já tem vendedor. Alteração não é feita aqui para preservar o histórico.'},409)
   if(r.error)throw Error('x')
   await auditar(u.empresa_id,'obra_vendedor',b.obraId,'vinculado',{beneficiarioId:b.beneficiarioId,retroativo:b.retroativo===true},u.id)
   return resp({ok:true})
  }
  default:return resp({error:'Ação inválida.'},400)
  }
 }catch{return resp({error:'Não foi possível concluir. Nenhuma alteração parcial confirmada.'},503)}
}
