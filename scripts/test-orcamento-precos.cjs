// Preço provisório, definitivo, vencido e regra do mais caro: função pura e banco em memória com a estrutura real.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript'), Module = require('node:module'), resolver = Module._resolveFilename
Module._resolveFilename = function (id, ...r) { return resolver.call(this, id.startsWith('@/') ? path.join(__dirname, '..', id.slice(2)) : id, ...r) }
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, f)
const L = require('../lib/orcamentoPrecoAcessorio.ts')

const linha = (x = {}) => ({ id: '1', categoria: 'acessorio', item_ref: 'a', produto_id: 'p', codigo: 'RPCS100', descricao: 'Roldana', quantidade: 8, custo_unitario: 25, custo_pendente: false, origem_custo: 'produto', referencia_custo_dados: {}, ...x })
const prod = (x = {}) => ({ id: 'p', custo: 25, custo_wvetro_ultimo: 25, custo_wvetro_atualizado_em: '2026-10-01T00:00:00Z', ...x })
const sit = (l, p, v) => L.situacaoPreco(l, L.precoDaTabela(l, p, v))
const prov = { preco_provisorio: true, preco_provisorio_em: '2026-12-20T00:00:00Z' }
assert.equal(sit(linha(), prod()), 'a_validar'); assert.equal(sit(linha(), prod({ custo_validado_em: '2026-12-28' })), 'validado')
assert.equal(sit(linha({ custo_unitario: 0 }), prod()), 'sem_preco'); assert.equal(sit(linha({ origem_custo: 'manual', referencia_custo_dados: prov }), prod()), 'provisorio')
assert.equal(sit(linha({ referencia_custo_dados: { fonte: 'orcamento_wvetro' } }), prod()), 'validado', 'orçamento importado não trava')
assert.equal(sit(linha({ categoria: 'perfil', origem_custo: 'calculado' }), prod()), 'validado')
const vidro = x => linha({ categoria: 'vidro', produto_id: null, codigo: 'VIDRO', origem_custo: 'calculado', custo_unitario: 120, referencia_custo_dados: { vidro: 'INCOLOR 06MM - TEMPERADO', custo_referencia_m2: 120 }, ...x })
const tab = [{ chave: 'incolor 06mm temperado', custo_unitario: 130, updated_at: '2026-12-28T00:00:00Z' }]
assert.equal(sit(vidro(), null), 'a_validar'); assert.equal(L.precoDaTabela(vidro(), null, tab).custo, 130); assert.equal(L.precoDaTabela(vidro(), null).sugerido, 120)
// Data e vencimento
assert.equal(L.precoDaTabela(linha(), prod()).atualizadoEm, '2026-10-01T00:00:00Z'); assert.equal(L.precoDaTabela(linha(), prod({ custo: 30 })).atualizadoEm, null, 'custo diferente do W.Vetro sem data conhecida')
assert.equal(L.idadeEmDias('2026-10-01T00:00:00Z', new Date('2026-12-30T00:00:00Z')), 90); assert.equal(L.idadeEmDias(null), null)
// Recalcular não perde o digitado; tabela validada depois substitui o provisório
const lp = linha({ origem_custo: 'manual', custo_unitario: 40, referencia_custo_dados: prov }), t = p => L.precoDaTabela(lp, p)
assert.equal(L.mantemPrecoDigitado(lp, t(prod())), true); assert.equal(L.mantemPrecoDigitado(lp, t(prod({ custo_validado_em: '2026-12-28' }))), false); assert.equal(L.mantemPrecoDigitado(lp, t(prod({ custo_validado_em: '2026-12-01' }))), true)
const desat = (l, p, v) => L.linhasDesatualizadas([l], x => L.precoDaTabela(x, p, v)).map(x => x.custo)
assert.deepEqual(desat(linha(), prod({ custo: 30 })), [30]); assert.deepEqual(desat(linha(), prod()), []); assert.deepEqual(desat(vidro(), null, tab), [130]); assert.deepEqual(desat(lp, prod({ custo: 30, custo_validado_em: '2026-12-28' })), [30])
assert.deepEqual(desat(linha({ origem_custo: 'manual', custo_unitario: 40 }), prod({ custo: 30 })), [], 'valor só deste orçamento não é trocado')
assert.notEqual(L.chaveDaLinha(vidro()), L.chaveDaLinha(vidro({ referencia_custo_dados: { vidro: 'INCOLOR 04MM - COMUM' } })))

;(async () => {
  const { PGlite } = await import('@electric-sql/pglite'), db = new PGlite()
  const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261228210000_orcamento_precos_v1.sql'), 'utf8')
  const parte = sql.slice(sql.indexOf('-- 1) Data'), sql.indexOf('-- 4) Porta'))
  const E = '00000000-0000-0000-0000-0000000000e1', M = '00000000-0000-0000-0000-0000000000a1', F = '00000000-0000-0000-0000-0000000000a2', A = '00000000-0000-0000-0000-0000000000b1', PF = '00000000-0000-0000-0000-0000000000b2', O = '00000000-0000-0000-0000-0000000000c1'
  await db.exec(`create schema auth;create schema private;create role anon;create role authenticated;
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
    create table usuarios(id uuid primary key,nome text,role text,empresa_id uuid);create table usuario_cadastros_360_permissoes(usuario_id uuid,empresa_id uuid,config jsonb);
    create table produtos(id uuid primary key,empresa_id uuid,categoria text,custo numeric,updated_at timestamptz);
    create table catalogo_custos_tecnicos(id uuid default gen_random_uuid(),empresa_id uuid,categoria text,chave text,descricao text,unidade text,custo_unitario numeric,ativo bool default true,atualizado_por_id uuid,atualizado_por_nome text,updated_at timestamptz default now());
    create unique index catalogo_custos_tecnicos_chave_uq on catalogo_custos_tecnicos(categoria,lower(chave)) where chave is not null and ativo;
    create table orcamento_precificacao_componentes(orcamento_id uuid,excluido bool,referencia_custo_dados jsonb);create table vendas_obras(orcamento_id uuid);
    create table estoque_movimentos(empresa_id uuid,produto_id uuid,tipo text,origem_tipo text,custo_unitario numeric);
    insert into usuarios values('${M}','Mestre','master','${E}'),('${F}','Func','funcionario','${E}');
    insert into produtos values('${A}','${E}','acessorio',30,null),('${PF}','${E}','perfil',200,null);`)
  await db.exec(parte); await db.exec(parte)
  const como = id => db.exec(`select set_config('t.uid','${id}',false)`), p = async id => (await db.query('select custo::float c, custo_validado_em v, custo_atualizado_por_nome q, ultima_compra_custo::float u from produtos where id=$1', [id])).rows[0]
  const validar = itens => db.query('select validar_precos_v1($1::jsonb) n', [JSON.stringify(itens)])
  await como(F); await assert.rejects(validar([{ produto_id: A, custo: 50 }]), /autorização/); await assert.rejects(db.exec(`insert into catalogo_custos_tecnicos(empresa_id,categoria,chave,descricao,custo_unitario) values('${E}','vidro','x','x',1)`), /autorização/)
  await db.exec(`update produtos set custo=31 where id='${A}'`); assert.equal((await p(A)).v, null, 'quem não valida deixa a validar')
  await db.exec(`insert into usuario_cadastros_360_permissoes values('${F}','${E}','{"acoes":{"precificacao":["ver","validar_preco"]}}')`); await validar([{ produto_id: A, custo: 30 }]); assert.ok((await p(A)).v, 'liberação nominal funciona')
  await como(M); await validar([{ vidro_chave: 'incolor 06mm temperado', vidro_nome: 'INCOLOR', custo: 120 }]); await validar([{ vidro_chave: 'incolor 06mm temperado', vidro_nome: 'INCOLOR', custo: 130 }])
  assert.deepEqual((await db.query('select custo_unitario::float c, unidade u from catalogo_custos_tecnicos')).rows, [{ c: 130, u: 'M2' }]); await assert.rejects(validar([{ produto_id: A, custo: 0 }]), /maior que zero/)
  // Compra: o recebimento real grava o custo médio depois do movimento.
  const compra = async (id, valor, medio, origem = 'recebimento_nf') => { await como(''); await db.exec(`begin;insert into estoque_movimentos values('${E}','${id}','entrada','${origem}',${valor});update produtos set custo=${medio} where id='${id}';commit;`); return p(id) }
  let r = await compra(A, 25, 27.5); assert.deepEqual([r.c, r.u, !!r.v], [30, 25, true], 'mais barata mantém 30')
  r = await compra(A, 35, 32); assert.deepEqual([r.c, r.u, r.q], [35, 35, 'Entrada de nota'], 'mais cara sobe para 35')
  await como(M); await db.exec(`update produtos set custo=28 where id='${A}'`); r = await p(A); assert.deepEqual([r.c, r.q], [28, 'Mestre'], 'alteração na mão vale')
  await como(''); await db.exec(`insert into estoque_movimentos values('${E}','${A}','entrada','entrada_manual_romaneio',26)`); assert.equal((await p(A)).c, 28)
  r = await compra(PF, 220, 210); assert.deepEqual([r.c, r.u], [200, 220], 'perfil não muda sozinho')
  // Venda
  await db.exec(`insert into orcamento_precificacao_componentes values('${O}',false,'{"preco_provisorio":true}')`); await assert.rejects(db.exec(`insert into vendas_obras values('${O}')`), /provisório/)
  await db.exec(`update orcamento_precificacao_componentes set referencia_custo_dados='{}'`); await db.exec(`insert into vendas_obras values('${O}')`)
  console.log('PASS: preço provisório, definitivo, vencimento, mais caro na compra e trava da venda')
})().catch(e => { console.error(e); process.exit(1) })
