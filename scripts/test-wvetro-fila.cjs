// Lista de orçamentos do W.Vetro para vincular: regras, rota e tabela (Postgres em memória). Dados fictícios.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript')
const raiz = path.join(__dirname, '..')
const cache = {}
function carregar(rel, deps) {
  const chave = rel
  if (!deps && cache[chave]) return cache[chave]
  const m = { exports: {} }
  const js = ts.transpileModule(fs.readFileSync(path.join(raiz, rel), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText
  vm.runInThisContext(`(function(require,module,exports){${js}\n})`, { filename: rel })(n => {
    if (deps && n in deps) return deps[n]
    if (n === './wvetroClienteIdentidade') return carregar('lib/wvetroClienteIdentidade.ts')
    if (n === '@/lib/wvetroFila') return carregar('lib/wvetroFila.ts')
    if (n.startsWith('@/') || n.startsWith('.')) throw Error('Import inesperado: ' + n)
    return require(n)
  }, m, m.exports)
  if (!deps) cache[chave] = m.exports
  return m.exports
}
const F = carregar('lib/wvetroFila.ts')
const E = '11111111-1111-4111-8111-111111111111', A = '22222222-2222-4222-8222-222222222222', B = '33333333-3333-4333-8333-333333333333', M = '44444444-4444-4444-8444-444444444444', CARD = '55555555-5555-4555-8555-555555555555', NOVO = '66666666-6666-4666-8666-666666666666'
const c = (id, nome, x = {}) => ({ id, numero: 1, cliente_nome: nome, cliente_whatsapp: null, cidade: null, valor_estimado: null, coluna: null, created_at: '2026-12-01T10:00:00Z', criado_por_nome: null, ...x })

// Regras
assert.deepEqual(F.lerConfigFila(null), { criar_sozinho: false, responsaveis: [], aviso_min: 30 })
assert.equal(F.lerConfigFila('{"aviso_min":3}').aviso_min, 30)
assert.equal(F.cardSemCliente('A identificar'), true); assert.equal(F.cardSemCliente('Maria Teste'), false)
const s = F.sugerirCards({ cliente_nome: 'MARIA TESTE', cliente_telefone: '(17) 99999-0000' }, [c('solto', 'A identificar'), c('outro', 'João Exemplo'), c('fone', 'Loja Exemplo', { cliente_whatsapp: '5517999990000' }), c('nome', 'Maria Teste'), c('prim', 'Maria Exemplo')])
assert.deepEqual(s.map(x => x.id), ['nome', 'fone', 'prim', 'solto'])

async function run() {
  require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, a)
  const mig = fs.readFileSync(path.join(raiz, 'supabase/migrations/20261229130000_wvetro_fila_vinculo_v1.sql'), 'utf8')
  const banco = await require('../lib/testador/bancoPostgres.ts').criarBancoPostgres([mig, mig])
  await banco.sql('set session_replication_role=replica')
  const sql = async t => { const r = await banco.sql(t); return Array.isArray(r) ? r : r.rows }
  await sql(`insert into public.wvetro_orcamentos_fila(empresa_id,numero,cliente_nome,data_referencia) select '${E}',n,'Maria Teste','2026-12-20' from unnest(array['901','902','903']) n`)
  await assert.rejects(async () => { await sql(`insert into public.wvetro_orcamentos_fila(empresa_id,numero) values('${E}','901')`) }, 'número não repete')
  await assert.rejects(async () => { await sql(`update public.wvetro_orcamentos_fila set estado='x'`) })
  await assert.rejects(async () => { await sql(`insert into public.wvetro_orcamentos_fila(empresa_id,numero) values(null,'1')`) })
  const g = await sql(`select has_table_privilege('authenticated','public.wvetro_orcamentos_fila','select') a, has_table_privilege('service_role','public.wvetro_orcamentos_fila','update') s, has_table_privilege('service_role','public.wvetro_orcamentos_fila','delete') d`)
  assert.deepEqual([g[0].a, g[0].s, g[0].d], [false, true, false], 'só o servidor lê e grava, e ninguém apaga')

  // Rota sobre a tabela real
  const lit = v => v === null || v === undefined ? 'null' : typeof v === 'object' ? `'${JSON.stringify(v).replace(/'/g, "''")}'` : `'${String(v).replace(/'/g, "''")}'`
  const outros = { configuracoes_gerais: [], notificacoes: [], usuarios: [{ id: A }], orcamentos: [{ id: CARD, cliente_nome: 'Maria Teste' }] }
  function from(t) {
    const w = []; let op = 'select', dados, um = false
    const q = {}; for (const m of ['select', 'order', 'limit', 'gte', 'neq', 'ilike', 'not']) q[m] = () => q
    q.eq = (k, v) => { if (!k.includes('->')) w.push(`${k}=${lit(v)}`); return q }; q.is = (k, v) => { w.push(`${k} is ${v}`); return q }
    q.in = (k, l) => { w.push(l.length ? `${k} in (${l.map(lit)})` : 'false'); return q }
    q.or = x => { w.push('(' + x.split(',').map(p => { const [k, o, v] = p.split('.'); return o === 'is' ? `${k} is ${v}` : `${k}=${lit(v)}` }).join(' or ') + ')'); return q }
    q.update = d => { op = 'update'; dados = d; return q }; q.insert = q.upsert = d => { op = 'insert'; dados = [].concat(d); return q }
    q.maybeSingle = () => { um = true; return q }
    q.then = (a, b) => (async () => {
      let r
      if (t !== 'wvetro_orcamentos_fila') { if (op === 'insert') outros[t].push(...dados); r = outros[t] || [] }
      else if (op === 'select') r = await sql(`select *,data_referencia::text data_referencia from public.${t} where ${w.join(' and ') || 'true'}`)
      else if (op === 'update') r = await sql(`update public.${t} set ${Object.entries(dados).map(([k, v]) => `${k}=${lit(v)}`)} where ${w.join(' and ')} returning *`)
      else for (const d of dados) r = await sql(`insert into public.${t}(${Object.keys(d)}) values(${Object.values(d).map(lit)}) returning *`)
      return { data: um ? r[0] || null : r, error: null, count: r.length }
    })().then(a, b)
    return q
  }
  const admin = { supabaseAdmin: { from } }
  let eu = { id: A, nome: 'Ana', role: 'funcionario', empresa_id: E }, permitido = true, sync = []
  class NextRequest { constructor(u, o = {}) { this.nextUrl = new URL(u); this.b = o.body } async json() { return JSON.parse(this.b) } }
  const NextResponse = { json: (d, o = {}) => ({ ok: (o.status || 200) < 400, status: o.status || 200, json: async () => d }) }
  const servidor = carregar('lib/wvetroFilaServer.ts', { '@/lib/supabaseAdmin': admin })
  const rota = carregar('app/api/integracoes/wvetro/fila/route.ts', {
    'next/server': { NextRequest, NextResponse }, '@/lib/supabaseAdmin': admin, '@/lib/acessoUsuarioServer': { usuarioPodeAcaoServer: async () => permitido },
    '@/lib/wvetroAcessoServer': { autenticarUsuarioWVetro: async () => eu }, '@/lib/wvetroFilaServer': servidor,
    '../orcamentos/sincronizar/route': { sincronizar: async r => { const b = await r.json(); sync.push(b); return NextResponse.json({ resultados: [{ id: NOVO, numeroWvetro: b.numerosWvetro[0], acao: 'criado' }] }) } },
  })
  const post = async b => { const r = await rota.POST(new NextRequest('https://atlas.example/x', { body: JSON.stringify(b) })); return [r.status, await r.json()] }
  const linha = async n => (await sql(`select * from public.wvetro_orcamentos_fila where numero='${n}'`))[0]
  permitido = false; assert.equal((await post({ acao: 'assumir', numero: '901' }))[0], 403, 'sem permissão não pega'); permitido = true
  assert.equal((await post({ acao: 'assumir', numero: '901' }))[0], 200)
  eu = { ...eu, id: B, nome: 'Bia' }
  const [st, j] = await post({ acao: 'dispensar', numero: '901', motivo: 'Repetido ou teste' })
  assert.equal(st, 409); assert.match(j.error, /Ana/, 'quem pegou primeiro fica')
  assert.equal((await post({ acao: 'dispensar', numero: '902', motivo: '' }))[0], 400, 'motivo obrigatório')
  assert.equal((await post({ acao: 'dispensar', numero: '902', motivo: 'Já foi puxado antes' }))[0], 200)
  let l = await linha('902'); assert.deepEqual([l.estado, l.motivo, l.resolvido_por_nome, l.historico.length], ['dispensado', 'Já foi puxado antes', 'Bia', 1])
  assert.equal((await post({ acao: 'criar', numero: '902' }))[0], 409, 'resolvido não cria card')
  assert.equal((await post({ acao: 'reabrir', numero: '902' }))[0], 200); assert.equal((await linha('902')).assumido_por_id, null)
  assert.equal((await post({ acao: 'criar', numero: '903' }))[0], 200)
  assert.deepEqual([sync[0].numerosWvetro, sync[0].inicio, sync[0].fim], [['903'], '2026-12-20', '2026-12-20'], 'cria só este número, do dia dele')
  l = await linha('903'); assert.deepEqual([l.estado, l.orcamento_id], ['vinculado', NOVO])
  assert.equal((await post({ acao: 'config', config: {} }))[0], 403, 'só o Master configura')
  assert.equal((await post({ acao: 'liberar', numero: '901' }))[0], 409)
  eu = { ...eu, id: M, nome: 'Master', role: 'master' }
  assert.equal((await post({ acao: 'liberar', numero: '901' }))[0], 200)
  assert.equal((await post({ acao: 'manter', numero: '904', cardId: CARD }))[0], 200); assert.equal((await linha('904')).estado, 'vinculado', 'card antigo conferido fica anotado')

  // Outro orçamento do mesmo card: fica como histórico, sem mexer no card
  await sql(`insert into public.wvetro_orcamentos_fila(empresa_id,numero,cliente_nome,valor,itens) values('${E}','905','Maria Teste',1500,2)`)
  assert.equal((await post({ acao: 'guardar', numero: '905', cardId: 'x' }))[0], 409, 'card inválido não guarda')
  outros.historico = []; outros.orcamentos[0].wvetro = '800'
  const antesDoCard = JSON.stringify(outros.orcamentos)
  assert.equal((await post({ acao: 'guardar', numero: '905', cardId: CARD }))[0], 200)
  l = await linha('905'); assert.deepEqual([l.estado, l.orcamento_id, l.motivo], ['vinculado', CARD, 'Outro orçamento do mesmo card']); assert.equal(JSON.stringify(outros.orcamentos), antesDoCard, 'o card não muda'); assert.match(outros.historico[0].detalhes, /#905.*continua o #800/)
  const rg = await rota.GET(new NextRequest('https://atlas.example/x?card=' + CARD)), jg = await rg.json(); assert.deepEqual(jg.outros.map(x => x.numero), ['905'])

  // Aviso: uma vez por orçamento novo, só para os responsáveis
  const cfg = F.lerConfigFila({ responsaveis: [A] })
  await servidor.avisarResponsaveis(E, cfg); await servidor.avisarResponsaveis(E, cfg)
  assert.equal(outros.notificacoes.length, 1); assert.equal(outros.notificacoes[0].titulo, '2 orçamentos do W.Vetro para vincular')
  await servidor.avisarResponsaveis(E, F.lerConfigFila(null)); assert.equal(outros.notificacoes.length, 1)

  // A varredura não cria card; pedido com número continua criando
  const src = fs.readFileSync(path.join(raiz, 'app/api/integracoes/wvetro/orcamentos/sincronizar/route.ts'), 'utf8')
  assert.match(src, /varredura = numerosSolicitados\.size === 0 && !clienteAlvo/)
  assert.ok(src.indexOf("acao: 'aguardando_vinculo'") < src.indexOf('await garantirCliente(p, ctx'), 'nem cliente é criado antes do vínculo')
  await banco.fechar()
  console.log('PASS: fila W.Vetro — sugestões, pegar/soltar, dispensar, reabrir, criar card, permissões, aviso e tabela')
}
run().catch(e => { console.error(e); process.exitCode = 1 })
