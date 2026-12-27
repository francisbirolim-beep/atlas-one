// Modo teste: roda a migration de verdade sobre a cópia vazia do banco e confere se tudo volta ao que era.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
require.extensions['.ts'] = (m, arq) => m._compile(ts.transpileModule(fs.readFileSync(arq, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, arq)
const M = 'supabase/migrations/20261227110000_modo_teste_reversao_v1.sql'
const E = '00000000-0000-4000-8000-0000000000e1', TESTE = '00000000-0000-4000-8000-0000000000a1', MASTER = '00000000-0000-4000-8000-0000000000a2'
;(async () => {
  const b = await require('../lib/testador/bancoPostgres.ts').criarBancoPostgres([
    `create schema if not exists storage; create table if not exists storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text, created_at timestamptz default now());`, fs.readFileSync(M, 'utf8')])
  const sql = b.sql, um = async s => Object.values((await sql(s))[0] || {})[0]
  // Grava como o servidor faria em nome da pessoa: o começo do pedido passa por atlas_conferir_acesso.
  const como = async (quem, comando) => {
    await sql(`select set_config('request.jwt.claims','{"role":"service_role"}',false), set_config('request.headers','${JSON.stringify({ 'x-atlas-usuario': quem })}',false), set_config('atlas.modo_teste','',false), set_config('atlas.modo_teste_sessao','',false)`)
    // PGlite roda cada comando em sua transação; o bloco junta a conferência e a gravação na mesma, como na API.
    await sql(`do $x$ begin perform public.atlas_conferir_acesso(); ${comando}; end $x$`)
  }
  const sessao = () => um(`select id from modo_teste_sessoes where revertida_em is null`)
  const reverter = async (outros = false) => (await sql(`select modo_teste_reverter('${await sessao()}','${E}','${MASTER}',${outros}) r`))[0].r
  const falha = async (f, re) => { let e; try { await f() } catch (x) { e = x } assert.match(String(e?.message), re) }

  await sql(`insert into empresas(id,nome,slug) values('${E}','Empresa','e')`)
  for (const [i, n] of [[TESTE, 'Teste'], [MASTER, 'Master']]) { await sql(`insert into auth.users(id) values('${i}')`); await sql(`insert into usuarios(id,nome,email,role,empresa_id) values('${i}','${n}','${n}@x.invalid','${n === 'Master' ? 'master' : 'funcionario'}','${E}') on conflict(id) do update set nome=excluded.nome,empresa_id=excluded.empresa_id`) }
  await sql(`insert into modo_teste_usuarios(usuario_id,empresa_id) values('${TESTE}','${E}')`)

  assert.equal(await um(`select modo_teste_cobrir_tabelas()`), 0, 'a migration já cobriu todas as tabelas')
  assert.equal(await um(`select count(*)::int from pg_trigger t join pg_class c on c.oid=t.tgrelid where t.tgname < '00_modo_teste' and not tgisinternal and exists(select 1 from pg_trigger x where x.tgrelid=c.oid and x.tgname='00_modo_teste') and (t.tgtype&2)=0 and (t.tgtype&1)=1`), 0, 'a anotação é o primeiro gatilho')

  // Quem não é de teste não gera anotação.
  await como(MASTER, `insert into clientes(id,nome,telefone,empresa_id) values('00000000-0000-4000-8000-0000000000c1','CLIENTE REAL','1','${E}')`)
  assert.equal(await um('select count(*)::int from modo_teste_alteracoes'), 0)
  const real = () => sql(`select to_jsonb(c) j from clientes c where nome like 'CLIENTE REAL%'`)
  const antes = JSON.stringify(await real())

  // Criar, alterar o que é real, excluir o que é real.
  await como(MASTER, `insert into clientes(id,nome,empresa_id) values('00000000-0000-4000-8000-0000000000c3','CLIENTE REAL EXCLUIDO','${E}')`)
  const antes3 = JSON.stringify(await sql(`select to_jsonb(c) j from clientes c order by id`))
  await como(TESTE, `insert into clientes(id,nome,empresa_id) values('00000000-0000-4000-8000-0000000000c2','CLIENTE DO TESTE','${E}'); insert into obras(id,cliente_id,nome,empresa_id) values('00000000-0000-4000-8000-0000000000b1','00000000-0000-4000-8000-0000000000c2','OBRA','${E}')`)
  await como(TESTE, `update clientes set telefone='2' where id='00000000-0000-4000-8000-0000000000c1'`)
  await como(TESTE, `update clientes set telefone='3',cidade='X' where id='00000000-0000-4000-8000-0000000000c1'`)
  await como(TESTE, `delete from clientes where id='00000000-0000-4000-8000-0000000000c3'`)
  const p = (await sql(`select modo_teste_previa('${await sessao()}','${E}') r`))[0].r
  assert.deepEqual(p.tabelas.find(t => t.tabela === 'clientes'), { tabela: 'clientes', criados: 1, alterados: 1, excluidos: 1 }); assert.deepEqual(p.outros, [])
  let r = await reverter()
  assert.deepEqual(r.conflitos, []); assert.equal(JSON.stringify(await sql(`select to_jsonb(c) j from clientes c order by id`)), antes3)
  assert.equal(await um('select count(*)::int from obras'), 0); assert.ok(antes)
  assert.equal(await um(`show session_replication_role`), 'origin')
  assert.ok(await um(`select count(*)::int from atlas_auditoria where tabela='clientes'`) > 0, 'o histórico de alterações continua')

  // Outra pessoa grava em cima do teste: avisa, e só apaga se o Master mandar.
  await como(TESTE, `insert into clientes(id,nome,empresa_id) values('00000000-0000-4000-8000-0000000000c2','CLIENTE DO TESTE','${E}')`)
  await como(MASTER, `insert into obras(cliente_id,nome,empresa_id) values('00000000-0000-4000-8000-0000000000c2','OBRA DO MASTER','${E}')`)
  await falha(() => reverter(), /MODO_TESTE_OUTROS/); assert.equal(await um(`select count(*)::int from obras`), 1)
  r = await reverter(true); assert.equal(r.outros, 1); assert.equal(await um(`select count(*)::int from obras`), 0); assert.equal(await um(`select count(*)::int from clientes`), 2)

  // Mudança real no meio do teste não é perdida.
  await como(TESTE, `update clientes set telefone='9',cidade='Y' where id='00000000-0000-4000-8000-0000000000c1'`)
  await como(MASTER, `update clientes set telefone='777' where id='00000000-0000-4000-8000-0000000000c1'`)
  r = await reverter(); assert.equal(r.conflitos.length, 1); assert.equal(r.conflitos[0].campo, 'telefone')
  assert.deepEqual(await sql(`select telefone,cidade from clientes where id='00000000-0000-4000-8000-0000000000c1'`), [{ telefone: '777', cidade: null }])

  // Estoque: o teste tira 3, alguém de verdade tira 2; no fim só os 3 voltam.
  await sql(`set session_replication_role=replica`)
  await sql(`insert into estoque_saldos(id,produto_id,local_id,quantidade,valor_estoque,empresa_id) values('00000000-0000-4000-8000-0000000000d1','${E}','${E}',10,100,'${E}')`)
  await sql(`set session_replication_role=origin`)
  // Sem os gatilhos próprios do estoque, que pedem produto e local reais; o do modo teste continua ligado.
  for (const { n } of await sql(`select tgname n from pg_trigger where tgrelid='estoque_saldos'::regclass and not tgisinternal and tgname<>'00_modo_teste'`)) await sql(`alter table estoque_saldos disable trigger "${n}"`)
  await como(TESTE, `update estoque_saldos set quantidade=7,valor_estoque=70`); await como(MASTER, `update estoque_saldos set quantidade=5,valor_estoque=50`)
  await reverter(); assert.deepEqual((await sql(`select quantidade::float q,valor_estoque::float v from estoque_saldos`))[0], { q: 8, v: 80 })

  // Ponto: a batida de verdade continua travada; a do teste sai na reversão, com a decisão de quem aprovou.
  await sql(`insert into rh_pessoas(id,empresa_id,nome,tipo,usuario_id) values('00000000-0000-4000-8000-0000000000f1','${E}','TESTE',(select (regexp_match(pg_get_constraintdef(oid),'''([a-z_]+)'''))[1] from pg_constraint where conrelid='rh_pessoas'::regclass and contype='c' and pg_get_constraintdef(oid) like '%tipo%' limit 1),'${TESTE}')`)
  const batida = (n, i) => `insert into rh_ponto_marcacoes(id,empresa_id,nsr,rh_pessoa_id,usuario_id,marcado_em,data_local,chave,local_situacao) values('${i}','${E}',${n},'00000000-0000-4000-8000-0000000000f1','${TESTE}',now(),current_date,gen_random_uuid(),(select (regexp_match(pg_get_constraintdef(oid),'''([a-z_]+)'''))[1] from pg_constraint where conrelid='rh_ponto_marcacoes'::regclass and contype='c' and pg_get_constraintdef(oid) like '%local_situacao%' limit 1))`
  const P1 = '00000000-0000-4000-8000-000000000011', P2 = '00000000-0000-4000-8000-000000000012'
  await como(MASTER, batida(1, P1)); await falha(() => como(MASTER, `delete from rh_ponto_marcacoes`), /./); await falha(() => como(TESTE, `delete from rh_ponto_marcacoes`), /./)
  await como(TESTE, batida(2, P2)); await sql(`insert into rh_ponto_evidencias(marcacao_id,empresa_id,foto_path) values('${P2}','${E}','selfie/teste.jpg')`); await sql(`insert into storage.objects(bucket_id,name) values('rh-ponto','selfie/teste.jpg'),('rh-ponto','selfie/outra.jpg')`)
  r = await reverter(true); assert.deepEqual(r.arquivos, [{ bucket: 'rh-ponto', nome: 'selfie/teste.jpg' }])
  assert.deepEqual(await sql(`select nsr::int from rh_ponto_marcacoes`), [{ nsr: 1 }]); await falha(() => como(MASTER, `delete from rh_ponto_marcacoes`), /./)

  // Aviso do teste não toca no celular de ninguém.
  await como(TESTE, `insert into notificacoes(empresa_id,usuario_id,categoria,tipo,titulo,mensagem) values('${E}','${MASTER}','operacao','x','t','m')`)
  assert.equal(await um(`select push_status from notificacoes`), 'ignorado'); await reverter(); assert.equal(await um(`select count(*)::int from notificacoes`), 0)
  // WhatsApp do teste entra na fila já parado; o de verdade segue pendente. Sem as ligações com canal e conversa, que não importam aqui.
  for (const t of ['whatsapp_envios', 'atendimento_fila_saida']) {
    for (const { n } of await sql(`select conname n from pg_constraint where contype='f' and conrelid='${t}'::regclass`)) await sql(`alter table ${t} drop constraint "${n}"`)
    for (const { n } of await sql(`select tgname n from pg_trigger where tgrelid='${t}'::regclass and not tgisinternal and tgname not like '%modo_teste%'`)) await sql(`alter table ${t} disable trigger "${n}"`)
  }
  const envio = `insert into whatsapp_envios(empresa_id,canal_principal_id,origem,telefone,texto) values('${E}',gen_random_uuid(),'aviso','5517999999999','oi'); insert into atendimento_fila_saida(empresa_id,conversa_id,telefone,texto) values('${E}',gen_random_uuid(),'5517999999999','oi')`
  const filas = () => sql(`select (select string_agg(status,',') from whatsapp_envios) a,(select string_agg(status,',') from atendimento_fila_saida) b`)
  await como(TESTE, envio); assert.deepEqual(await filas(), [{ a: 'erro', b: 'erro' }])
  await reverter(); await como(MASTER, envio); assert.deepEqual(await filas(), [{ a: 'pendente', b: 'pendente' }])

  await falha(async () => sql(`select modo_teste_reverter('${E}','${E}','${MASTER}',false)`), /SESSAO_INVALIDA/)
  await b.fechar()

  // Fluxo inteiro (orçamento → venda → comissão → compra → estoque → produção → instalação → recebimento) em modo teste: o banco tem de voltar idêntico.
  const foto = async x => {
    const tabelas = (await x.sql(`select relname n from pg_class where relnamespace='public'::regnamespace and relkind='r' and relname not like 'modo\\_teste\\_%' and relname<>'atlas_auditoria' order by 1`)).map(t => t.n), r = {}
    for (const t of tabelas) r[t] = (await x.sql(`select coalesce(string_agg(md5(to_jsonb(t)::text),',' order by md5(to_jsonb(t)::text)),'') h from "${t}" t`))[0].h
    return r
  }
  let inicio, meio, dono
  const f = await require('../lib/testador/fluxoCompleto.ts').testarFluxoCompleto(JSON.parse(fs.readFileSync('scripts/testador/configFluxo.json', 'utf8')), {}, {
    migrations: ['create schema if not exists storage; create table if not exists storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text, created_at timestamptz default now());', fs.readFileSync(M, 'utf8')],
    antes: async (x, eu) => { dono = eu; inicio = await foto(x); await x.sql(`insert into modo_teste_usuarios(usuario_id,empresa_id) values('${eu.id}','${eu.empresa_id}')`); await x.sql(`select set_config('atlas.modo_teste','${eu.id}',false)`) },
    depois: async x => {
      meio = await foto(x); await x.sql(`select set_config('atlas.modo_teste','',false)`)
      const [{ id }] = await x.sql('select id from modo_teste_sessoes'), n = (await x.sql('select count(*)::int n from modo_teste_alteracoes'))[0].n
      const t0 = Date.now(), r = (await x.sql(`select modo_teste_reverter('${id}','${dono.empresa_id}','${dono.id}',false) r`))[0].r
      const fim = await foto(x)
      assert.deepEqual(Object.keys(inicio).filter(t => inicio[t] !== fim[t]), [], 'tabelas que não voltaram ao começo'); assert.deepEqual(r.conflitos, [])
      const mexidas = Object.keys(inicio).filter(t => inicio[t] !== meio[t])
      for (const t of ['orcamentos', 'vendas_obras', 'financeiro_contas_receber', 'financeiro_contas_pagar', 'estoque_saldos']) assert.ok(mexidas.includes(t), t + ' deveria ter sido mexida pelo fluxo')
      console.log(`Fluxo inteiro revertido: ${n} anotações, ${mexidas.length} tabelas, ${Date.now() - t0} ms`)
    },
  })
  assert.ok(f.passos.some(p => p.titulo === 'Finalizar a obra' && p.ok), 'o fluxo não chegou ao fim em modo teste')
  console.log('Modo teste e reversão: ok')
})().catch(e => { console.error(e); process.exitCode = 1 })
