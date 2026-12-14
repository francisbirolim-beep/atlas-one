import { supabaseAdmin } from '@/lib/supabaseAdmin'

const cent=(v:unknown)=>Math.round((Number(v)||0)*100)

async function todos(f:(a:number,b:number)=>PromiseLike<{data:any[]|null;error:any}>){
 const out:any[]=[]
 while(true){
  const {data,error}=await f(out.length,out.length+499)
  if(error)throw error
  out.push(...(data||[]))
  if((data||[]).length<500)return out
  if(out.length>=20000)throw Error('limite')
 }
}

// Calculo da DRE por competencia (extraido da rota /api/financeiro/dre sem mudar a regra). Lanca erro em falha.
export async function calcularDre(e:string,inicio:string,fim:string){
 const comp=(t:any)=>t.data_emissao||t.vencimento||''
 void comp
  const [receber,pagar,planos,manuais]=await Promise.all([
   todos((a,b)=>supabaseAdmin.from('financeiro_contas_receber').select('id,valor,valor_desconto,data_emissao,vencimento,status').eq('empresa_id',e).neq('status','cancelado')
    .or('and(data_emissao.gte.'+inicio+',data_emissao.lte.'+fim+'),and(data_emissao.is.null,vencimento.gte.'+inicio+',vencimento.lte.'+fim+')').order('id').range(a,b)),
   todos((a,b)=>supabaseAdmin.from('financeiro_contas_pagar').select('id,valor,data_emissao,vencimento,status').eq('empresa_id',e).neq('status','cancelado')
    .or('and(data_emissao.gte.'+inicio+',data_emissao.lte.'+fim+'),and(data_emissao.is.null,vencimento.gte.'+inicio+',vencimento.lte.'+fim+')').order('id').range(a,b)),
   todos((a,b)=>supabaseAdmin.from('financeiro_plano_contas').select('id,grupo').eq('empresa_id',e).order('id').range(a,b)),
   todos((a,b)=>supabaseAdmin.from('financeiro_movimentos_conta').select('id,tipo,valor,data,plano_conta_id').eq('empresa_id',e).is('estornado_em',null).neq('tipo','transferencia').gte('data',inicio).lte('data',fim).order('id').range(a,b))
  ])
  const grupoPlano=new Map(planos.map((p:any)=>[p.id,p.grupo]))
  const classif=new Map<string,string>()
  for(let i=0;i<pagar.length;i+=80){
   const {data,error}=await supabaseAdmin.from('financeiro_conta_classificacoes').select('conta_pagar_id,plano_conta_id').eq('empresa_id',e).in('conta_pagar_id',pagar.slice(i,i+80).map((x:any)=>x.id))
   if(error)throw error
   for(const c of data||[])classif.set(c.conta_pagar_id,c.plano_conta_id)
  }
  const g:Record<string,number>={receita:0,cmv:0,tributo:0,despesa_operacional:0,despesa_financeira:0,estoque:0,investimento:0,transferencia:0,nao_classificado:0}
  let receitaBruta=0,descontos=0
  for(const t of receber){
   receitaBruta+=cent(t.valor);descontos+=cent(t.valor_desconto)
  }
  g.receita=receitaBruta-descontos
  for(const t of pagar){
   const grupo=(grupoPlano.get(classif.get(t.id)||'') as string)||'nao_classificado'
   if(grupo==='receita')g.receita+=cent(t.valor)*-1 // estorno de receita lançado como pagar reduz a receita
   else g[grupo]=(g[grupo]||0)+cent(t.valor)
  }
  let manualSemClasse=0
  for(const m of manuais){
   const grupo=(grupoPlano.get(m.plano_conta_id||'') as string)||'nao_classificado'
   const v=cent(m.valor)
   if(grupo==='nao_classificado'){manualSemClasse+=v;continue}
   if(m.tipo==='entrada'){if(grupo==='receita')g.receita+=v;else g[grupo]-=v}
   else{if(grupo==='receita')g.receita-=v;else g[grupo]+=v}
  }
  const resultado=g.receita-g.cmv-g.tributo-g.despesa_operacional-g.despesa_financeira
  const r=(v:number)=>v/100
  return ({ok:true,inicio,fim,criterio:'competencia',
   linhas:{receita_bruta:r(receitaBruta),descontos:r(descontos),receita_liquida:r(g.receita),cmv:r(g.cmv),tributos:r(g.tributo),despesas_operacionais:r(g.despesa_operacional),despesas_financeiras:r(g.despesa_financeira),resultado:r(resultado)},
   fora_do_resultado:{estoque:r(g.estoque),investimento:r(g.investimento),transferencia:r(g.transferencia)},
   pendencias:{pagar_sem_classificacao:r(g.nao_classificado),manuais_sem_classificacao:r(manualSemClasse)},
   avisos:['Competência pela data de emissão do título (ou vencimento, se faltar).','Receita considera todos os títulos a receber não cancelados como receita de vendas, menos descontos.','Despesas sem categoria do plano de contas ficam fora do resultado até serem classificadas.']})
}
