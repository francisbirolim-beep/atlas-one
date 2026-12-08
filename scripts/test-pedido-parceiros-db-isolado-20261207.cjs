const fs=require('node:fs'),assert=require('node:assert/strict');
const {PGlite}=require(process.env.ATLAS_PGLITE_MODULE||'@electric-sql/pglite');
async function main(){
 const db=new PGlite();try{
 await db.exec(`create role authenticated;create table orcamentos(id uuid primary key,empresa_id uuid not null, revisao_grupo_id uuid not null,cliente_nome text not null);alter table orcamentos enable row level security;grant select,insert,update on orcamentos to authenticated;create policy empresa on orcamentos to authenticated using (empresa_id=current_setting('app.empresa')::uuid) with check (empresa_id=current_setting('app.empresa')::uuid);`);
 await db.exec(`create table vendas_obras(id uuid primary key, empresa_id uuid not null, orcamento_id uuid not null, valor numeric not null);alter table vendas_obras enable row level security;grant select,insert,update on vendas_obras to authenticated;create policy empresa_venda on vendas_obras to authenticated using (empresa_id=current_setting('app.empresa')::uuid) with check (empresa_id=current_setting('app.empresa')::uuid);`);
 const a='00000000-0000-0000-0000-000000000001',b='00000000-0000-0000-0000-000000000002',id='00000000-0000-0000-0000-000000000003',rev='00000000-0000-0000-0000-000000000004',legacy='00000000-0000-0000-0000-000000000005';
 await db.query('insert into orcamentos values($1,$2,$1,$3)',[legacy,a,'Legado QA']);
 await db.exec(fs.readFileSync('docs/migracoes-propostas/pedido-parceiros-v1.sql','utf8'));
 assert.equal((await db.query('select parceiros_obra from orcamentos where id=$1',[legacy])).rows[0].parceiros_obra,null);
 const lista=[{id:'p1',nome:'Joao QA',atividade:'Pedreiro'},{id:'p2',nome:'Ana QA',atividade:'Arquiteto'},{id:'p3',nome:'Carlos QA',atividade:'Engenheiro'}];
 await db.exec('set role authenticated');await db.query("select set_config('app.empresa',$1,false)",[a]);
 await db.query('insert into orcamentos(id,empresa_id,revisao_grupo_id,cliente_nome,parceiros_obra) values($1,$2,$1,$3,$4)',[id,a,'Cliente QA',JSON.stringify(lista)]);
 await db.query("insert into orcamentos select (jsonb_populate_record(null::orcamentos,to_jsonb(o)||jsonb_build_object('id',$1::uuid))).* from orcamentos o where id=$2",[rev,id]);
 assert.deepEqual((await db.query('select parceiros_obra from orcamentos where id=$1',[rev])).rows[0].parceiros_obra,lista);
 await assert.rejects(db.query("update orcamentos set parceiros_obra='{}'::jsonb where id=$1",[id]),e=>e.code==='23514');
 const venda='00000000-0000-0000-0000-000000000006',vendaLegada='00000000-0000-0000-0000-000000000007';
 await db.query('insert into vendas_obras(id,empresa_id,orcamento_id,valor) values($1,$2,$3,100)',[venda,a,id]);
 assert.deepEqual((await db.query('select parceiros_obra_snapshot from vendas_obras where id=$1',[venda])).rows[0].parceiros_obra_snapshot,lista);
 await db.query("update orcamentos set parceiros_obra='[]'::jsonb where id=$1",[id]);
 assert.deepEqual((await db.query('select parceiros_obra_snapshot from vendas_obras where id=$1',[venda])).rows[0].parceiros_obra_snapshot,lista);
 await assert.rejects(db.query("update vendas_obras set parceiros_obra_snapshot='[]'::jsonb where id=$1",[venda]),e=>e.code==='23514');
 await db.query('update vendas_obras set valor=200 where id=$1',[venda]);
 await db.query('insert into vendas_obras(id,empresa_id,orcamento_id,valor) values($1,$2,$3,100)',[vendaLegada,a,legacy]);
 assert.equal((await db.query('select parceiros_obra_snapshot from vendas_obras where id=$1',[vendaLegada])).rows[0].parceiros_obra_snapshot,null);

 await db.query("select set_config('app.empresa',$1,false)",[b]);assert.equal((await db.query('select * from orcamentos')).rows.length,0);
 const update=await db.query('update orcamentos set parceiros_obra=null where id=$1',[id]);assert.equal(update.affectedRows,0);
 console.log('PASS: migracao local aditiva, legado preservado, tres parceiros, copia de revisao, validacao JSON, snapshot imutavel da venda, venda sem parceiros e isolamento RLS simulado');
 }finally{await db.close()}}
main().catch(e=>{console.error(e);process.exitCode=1});
