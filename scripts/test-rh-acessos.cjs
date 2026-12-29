// Acessos pelo RH: regras puras e a rota com um banco falso (quem pode, o que grava e o que desfaz).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript')
require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, a)
const raiz = path.join(__dirname, '..')
const { impedeLoginAtlas, lerNomeLogin, senhaLoginValida } = require('../lib/rhAcessos.ts')
assert.equal(impedeLoginAtlas({ tipo: 'funcionario', ativo: true, usuario_id: null }), null)
for (const p of [{ tipo: 'terceiro', ativo: true, usuario_id: null }, { tipo: 'funcionario', ativo: false, usuario_id: null }, { tipo: 'funcionario', ativo: true, usuario_id: 'x' }]) assert.ok(impedeLoginAtlas(p))
assert.equal(lerNomeLogin('  Ana   Souza '), 'Ana Souza'); assert.equal(lerNomeLogin('a@b.com'), null); assert.equal(lerNomeLogin('ab'), null)
assert.ok(senhaLoginValida('12345678')); assert.ok(!senhaLoginValida('1234567'))

const E = '22222222-2222-4222-a222-222222222222', P = '33333333-3333-4333-a333-333333333333', NOVO = '44444444-4444-4444-a444-444444444444'
let role, pessoa, existentes, falha, log
const resp = (tabela, op, dados) => {
  if (op !== 'select') log.push([op, tabela, dados])
  if (falha === op + ':' + tabela) return { data: null, error: { code: 'X' } }
  if (tabela === 'rh_pessoas') return { data: op === 'select' ? pessoa : { id: P }, error: null }
  if (tabela === 'usuarios' && op === 'select') return { data: existentes, error: null }
  return { data: tabela === 'atlas_ponto_logins' ? [] : null, error: null, count: 0 }
}
const from = t => { let op = 'select', d; const q = new Proxy({}, { get: (_, k) => k === 'then' ? (ok, no) => Promise.resolve(resp(t, op, d)).then(ok, no) : (...a) => { if (['insert', 'update', 'upsert'].includes(k)) { op = k; d = a[0] } return q } }); return q }
const supabaseAdmin = { from, auth: { admin: { createUser: async x => { log.push(['createUser', x]); return { data: { user: { id: NOVO } }, error: null } }, deleteUser: async id => { log.push(['deleteUser', id]); return { error: null } } } } }
const json = (b, status = 200) => ({ status, b })
const falsos = {
  '@/lib/supabaseAdmin': { supabaseAdmin },
  '@/lib/rhRotaServer': { autorizarRH: async () => ({ u: { id: 'm', nome: 'M', role, empresa_id: E }, podeEditar: true }), erroRH: (m, s = 400) => json({ error: m }, s), okRH: (d, s = 200) => json(d, s), uuidRH: v => typeof v === 'string' && v.length === 36 },
  'next/server': {},
}
const original = Module._load
Module._load = (id, ...r) => falsos[id] || original(id.startsWith('@/') ? path.join(raiz, id.slice(2) + '.ts') : id, ...r)
const { GET, POST } = require('../app/api/rh/acessos/route.ts')
const rodar = async (corpo, o = {}) => { role = o.role || 'master'; pessoa = { id: P, nome: 'Ana', tipo: 'funcionario', ativo: true, usuario_id: null, ...o.pessoa }; existentes = o.existentes || []; falha = o.falha; log = []; return POST({ json: async () => ({ rh_pessoa_id: P, ...corpo }) }) }
const criar = { acao: 'criar_login', nome: 'Ana Souza', senha: 'segredo123' }
console.error = () => {}
;(async () => {
  for (const r of ['acesso_total', 'funcionario']) { assert.equal((await rodar(criar, { role: r })).status, 403); assert.equal(log.length, 0) }
  role = 'funcionario'; assert.equal((await GET({ nextUrl: { searchParams: new URLSearchParams({ pessoa: P }) } })).status, 403)
  assert.equal((await rodar(criar)).status, 201)
  const u = log.find(x => x[0] === 'insert' && x[1] === 'usuarios')[2]
  assert.equal(u.role, 'funcionario'); assert.equal(u.empresa_id, E)
  assert.equal((await rodar({ ...criar, role: 'master' })).status, 201); assert.equal(log.find(x => x[1] === 'usuarios')[2].role, 'funcionario', 'perfil não vem do pedido')
  assert.equal((await rodar(criar, { pessoa: { tipo: 'terceiro' } })).status, 409); assert.equal(log.length, 0, 'sem vínculo não cria nada')
  assert.equal((await rodar(criar, { existentes: [{ id: 'x' }] })).status, 409); assert.equal(log.length, 0, 'nome repetido não cria nada')
  for (const f of ['insert:usuarios', 'update:rh_pessoas']) { assert.equal((await rodar(criar, { falha: f })).status, 500); assert.deepEqual(log.at(-1), ['deleteUser', NOVO], 'desfaz: ' + f) }
  assert.equal((await rodar({ acao: 'liberar_ponto' })).status, 400); assert.equal(log.length, 0)
  assert.equal((await rodar({ acao: 'liberar_ponto' }, { pessoa: { usuario_id: 'u', tipo: 'terceiro' } })).status, 409); assert.equal(log.length, 0)
  assert.equal((await rodar({ acao: 'liberar_ponto' }, { pessoa: { usuario_id: 'u' } })).status, 201); assert.equal(log[0][2].usuario_id, 'u')
  assert.equal((await rodar({ acao: 'chat', liberado: false }, { pessoa: { usuario_id: 'u' } })).status, 200)
  assert.deepEqual([log[0][2].chat_interno, 'whatsapp_externo' in log[0][2]], [false, false], 'não mexe no WhatsApp')
  console.log('PASS: acessos pelo RH')
})().catch(e => { console.log(e); process.exit(1) })
