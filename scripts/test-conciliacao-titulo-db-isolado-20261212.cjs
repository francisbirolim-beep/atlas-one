// Teste da migration 20261119084000 em PostgreSQL isolado (PGlite, esquema mínimo sintético).
// Não toca Supabase. Uso: ATLAS_PGLITE_MODULE=/caminho/@electric-sql/pglite node scripts/test-conciliacao-titulo-db-isolado-20261212.cjs
const fs=require('node:fs'),assert=require('node:assert/strict');
const {PGlite}=require(process.env.ATLAS_PGLITE_MODULE||'@electric-sql/pglite');
const u=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [E1,E2,U1,U2,U3]=[1,2,3,4,5].map(u);
async function main(){
 const db=new PGlite();
 try{
  await db.exec(`
   create role anon;create role authenticated;
   create schema auth;
   create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
   create table public.usuarios(id uuid primary key,empresa_id uuid not null,pode boolean not null default true);
   create function public.fn_pode_conferir_financeiro_v1(p_empresa uuid) returns boolean language sql stable security definer set search_path='' as $$
     select exists(select 1 from public.usuarios where id=auth.uid() and empresa_id=p_empresa and pode) $$;
   create table public.vendas_obras(id uuid primary key,empresa_id uuid not null,valor_venda numeric not null,status text not null default 'confirmada',excluida_em timestamptz);
   create table public.venda_obra_revisoes(id uuid primary key default gen_random_uuid(),empresa_id uuid not null,venda_obra_id uuid not null,tipo text not null default 'ajuste',impacto_valor numeric);
   create table public.financeiro_contas_receber(id uuid primary key,empresa_id uuid not null,venda_obra_id uuid,valor numeric not null,valor_pago numeric default 0,valor_desconto numeric default 0,status text not null default 'aberto',data_pagamento date,updated_at timestamptz);
   create table public.financeiro_recebimento_alocacoes(id uuid primary key default gen_random_uuid(),empresa_id uuid not null,conta_receber_id uuid not null);
  `);
  await db.exec(fs.readFileSync('supabase/migrations/20261119084000_financeiro_conciliar_titulo_venda_auditavel.sql','utf8'));
  // reaplicar não pode falhar nem duplicar (idempotência da migration)
  await db.exec(fs.readFileSync('supabase/migrations/20261119084000_financeiro_conciliar_titulo_venda_auditavel.sql','utf8'));
  await db.query('insert into public.usuarios values($1,$2,true),($3,$4,true),($5,$2,false)',[U1,E1,U2,E2,U3]);
  let n=100;
  const venda=async(emp,valor,{revisao=true,titulos=[[1000,{}]],status='confirmada'}={})=>{
   const v=u(n++);await db.query('insert into public.vendas_obras(id,empresa_id,valor_venda,status) values($1,$2,$3,$4)',[v,emp,valor,status]);
   if(revisao)await db.query('insert into public.venda_obra_revisoes(empresa_id,venda_obra_id,impacto_valor) values($1,$2,$3)',[emp,v,valor-1000]);
   const ids=[];for(const [val,x] of titulos){const c=u(n++);ids.push(c);
    await db.query('insert into public.financeiro_contas_receber(id,empresa_id,venda_obra_id,valor,valor_pago,valor_desconto,status) values($1,$2,$3,$4,$5,$6,$7)',[c,emp,v,val,x.pago||0,x.desc||0,x.status||'aberto']);}
   return {v,ids};
  };
  const como=async uid=>{await db.query("select set_config('app.uid',$1,false)",[uid||'']);};
  const chamar=(v,vv,vt)=>db.query('select public.fn_conciliar_titulo_venda_ajustada_v1($1,$2,$3) r',[v,vv,vt]);
  const valorTitulo=async c=>Number((await db.query('select valor from public.financeiro_contas_receber where id=$1',[c])).rows[0].valor);
  const auditorias=async()=>Number((await db.query('select count(*) c from public.financeiro_venda_conciliacoes_titulo')).rows[0].c);

  // 1) caminho feliz
  const a=await venda(E1,1200);await como(U1);
  const r=(await chamar(a.v,1200,1000)).rows[0].r;
  assert.equal(r.ok,true);assert.equal(await valorTitulo(a.ids[0]),1200);assert.equal(await auditorias(),1);
  const aud=(await db.query('select * from public.financeiro_venda_conciliacoes_titulo')).rows[0];
  assert.equal(Number(aud.valor_titulo_anterior),1000);assert.equal(Number(aud.valor_titulo_novo),1200);assert.equal(aud.executado_por_id,U1);assert.equal(aud.empresa_id,E1);
  // 2) repetir não altera nem duplica auditoria
  const r2=(await chamar(a.v,1200,1200)).rows[0].r;assert.equal(r2.sem_alteracao,true);assert.equal(await auditorias(),1);
  // 3) valores esperados desatualizados (concorrência)
  const b=await venda(E1,1300);
  await assert.rejects(chamar(b.v,1250,1000),/valor da venda mudou/);
  await assert.rejects(chamar(b.v,1300,900),/valor do título mudou/);
  assert.equal(await valorTitulo(b.ids[0]),1000);
  // 4) sem revisão auditada
  const c=await venda(E1,1400,{revisao:false});
  await assert.rejects(chamar(c.v,1400,1000),/correção de valor auditada/);
  // 5) parcelado
  const d=await venda(E1,1500,{titulos:[[500,{}],[500,{}]]});
  await assert.rejects(chamar(d.v,1500,500),/único título/);
  // 6) com pagamento, desconto, status pago ou alocação
  for(const [x,rotulo] of [[{pago:100},'pago'],[{desc:50},'desconto'],[{status:'pago'},'status']]){
   const e=await venda(E1,1600,{titulos:[[1000,x]]});
   await assert.rejects(chamar(e.v,1600,1000),/pagamentos, descontos ou baixa/,rotulo);
   assert.equal(await valorTitulo(e.ids[0]),1000);
  }
  const f=await venda(E1,1700);await db.query('insert into public.financeiro_recebimento_alocacoes(empresa_id,conta_receber_id) values($1,$2)',[E1,f.ids[0]]);
  await assert.rejects(chamar(f.v,1700,1000),/pagamentos, descontos ou baixa/);
  // 7) venda cancelada
  const g=await venda(E1,1800,{status:'cancelada'});await assert.rejects(chamar(g.v,1800,1000),/indisponível/);
  // 8) isolamento por empresa: usuário da empresa 2 não enxerga venda da empresa 1
  await como(U2);await assert.rejects(chamar(b.v,1300,1000),/indisponível|Sem permissão/);
  await como(U1);
  // 9) sem permissão financeira e sem sessão
  await como(U3);await assert.rejects(chamar(b.v,1300,1000),/Sem permissão/);
  await como('');await assert.rejects(chamar(b.v,1300,1000),/Sessão inválida/);
  assert.equal(await valorTitulo(b.ids[0]),1000);
  // 10) privilégios: anon não executa; authenticated executa; tabela de auditoria sem acesso direto
  const priv=async(role,sql)=>{await db.exec('set role '+role);try{await db.exec(sql);return true}catch(e){return e.code}finally{await db.exec('reset role')}};
  assert.equal(await priv('anon',`select public.fn_conciliar_titulo_venda_ajustada_v1('${a.v}',1,1)`),'42501');
  assert.equal(await priv('authenticated','select * from public.financeiro_venda_conciliacoes_titulo'),'42501');
  assert.equal(await priv('authenticated',"insert into public.financeiro_venda_conciliacoes_titulo(empresa_id,venda_obra_id,conta_receber_id,valor_venda,valor_titulo_anterior,valor_titulo_novo,justificativa,executado_por_id) values(gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),1,1,1,'x',gen_random_uuid())"),'42501');
  assert.equal(await auditorias(),1);
  console.log('PASS: migration aplicada duas vezes sem erro; conciliação com auditoria; repetição sem duplicar; concorrência, parcelamento, pagamento/desconto/alocação, venda cancelada, outra empresa, sem permissão/sessão e privilégios anon/authenticated');
 }finally{await db.close()}
}
main().catch(e=>{console.error(e);process.exit(1)});
