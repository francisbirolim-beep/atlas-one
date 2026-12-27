// Vendedor no orçamento: regras do banco (migration 20261226160000) num PostgreSQL em memória, com as tabelas mínimas.
const assert = require('node:assert/strict'), fs = require('node:fs'), { PGlite } = require('@electric-sql/pglite')
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
;(async () => {
  const db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create schema private;
    create table empresas(id uuid primary key); create table usuarios(id uuid primary key, empresa_id uuid, nome text, role text);
    create table obras(id uuid primary key, empresa_id uuid);
    create table orcamentos(id uuid primary key, empresa_id uuid, vendedor_id uuid, revisao_origem_id uuid, observacoes text);
    create table vendas_obras(id uuid primary key default gen_random_uuid(), empresa_id uuid, orcamento_id uuid, obra_id uuid, confirmado_em timestamptz default now(), confirmado_por_id uuid, excluida_em timestamptz);
    create table obra_responsavel_comercial(obra_id uuid primary key, empresa_id uuid, vendedor_id uuid, vendedor_nome text, origem text, registrado_por uuid, registrado_em timestamptz default now(), constraint obra_responsavel_comercial_origem_check check (origem in ('prospeccao','confirmacao_manual')));
    create table comercial_beneficiarios(id uuid primary key, empresa_id uuid, tipo text, categoria text, ativo boolean);
    create table comercial_regras_comissao(empresa_id uuid, beneficiario_id uuid, percentual_bps int, criado_por uuid, dia_referencia int, meta_economica_centavos bigint, premio_centavos bigint);
    create function public.validar_comercial_regra_v1() returns trigger language plpgsql as 'begin return new; end';
    create trigger comercial_regra_validar before insert on comercial_regras_comissao for each row execute function validar_comercial_regra_v1();`)
  const sql = fs.readFileSync('supabase/migrations/20261226160000_orcamento_vendedor_v1.sql', 'utf8')
  await db.exec(sql); await db.exec(sql) // pode rodar de novo sem quebrar
  await db.exec(`insert into usuarios values('${id(1)}','${id(100)}','ANA','master'),('${id(2)}','${id(100)}','BIA','funcionario'),('${id(3)}','${id(200)}','OUTRA','master');
    insert into orcamentos(id,empresa_id,vendedor_id) values('${id(10)}','${id(100)}','${id(1)}'),('${id(11)}','${id(100)}','${id(2)}'),('${id(12)}','${id(100)}',null),('${id(13)}','${id(100)}','${id(2)}');`)
  const negado = p => assert.rejects(p, e => e.code === '23514')
  await negado(db.query(`update orcamentos set vendedor_id='${id(3)}' where id='${id(10)}'`))
  await negado(db.query(`insert into orcamentos(id,empresa_id,vendedor_id) values('${id(20)}','${id(100)}','${id(3)}')`))
  await db.query(`insert into orcamentos(id,empresa_id,vendedor_id,revisao_origem_id) values('${id(21)}','${id(100)}','${id(99)}','${id(10)}')`)
  assert.equal((await db.query(`select vendedor_id v from orcamentos where id='${id(21)}'`)).rows[0].v, null, 'revisão com usuário apagado segue sem vendedor')
  const vender = (o, obra) => db.query(`insert into vendas_obras(empresa_id,orcamento_id,obra_id,confirmado_por_id) values('${id(100)}','${id(o)}',${obra ? `'${id(obra)}'` : 'null'},'${id(1)}')`)
  const dono = async o => (await db.query(`select vendedor_nome n, origem, registrado_em <= now() ok from obra_responsavel_comercial where obra_id='${id(o)}'`)).rows[0]
  await vender(10, 50); assert.deepEqual(await dono(50), { n: 'ANA', origem: 'orcamento', ok: true })
  await vender(11, 50); assert.equal((await dono(50)).n, 'ANA', 'não troca o responsável que já existe')
  await vender(12, 51); assert.equal(await dono(51), undefined, 'sem vendedor não inventa')
  await vender(13, null); await db.query(`update vendas_obras set obra_id='${id(52)}' where orcamento_id='${id(13)}'`); assert.equal((await dono(52)).n, 'BIA', 'obra ligada depois da venda')
  await negado(db.query(`update orcamentos set vendedor_id='${id(2)}' where id='${id(10)}'`))
  await db.query(`update orcamentos set observacoes='x' where id='${id(10)}'`)
  await db.exec(`insert into comercial_beneficiarios values('${id(70)}','${id(100)}','parceiro','arquiteto',true)`)
  await db.query(`insert into comercial_regras_comissao(empresa_id,beneficiario_id,percentual_bps,criado_por) values('${id(100)}','${id(70)}',500,'${id(1)}')`)
  await negado(db.query(`insert into comercial_regras_comissao(empresa_id,beneficiario_id,percentual_bps,criado_por) values('${id(100)}','${id(70)}',500,'${id(2)}')`))
  console.log('OK vendedor no orçamento')
})().catch(e => { console.error(e); process.exit(1) })
