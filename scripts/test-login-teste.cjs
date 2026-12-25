const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const carregar = (f, req) => { const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText)(m, m.exports, req || require); return m.exports }
const R = carregar('lib/testeLogin.ts'), H = 3600e3, agora = Date.parse('2026-12-24T12:00:00Z')
const t = (h, x = {}) => ({ expira_em: new Date(agora + h * H).toISOString(), apps: ['chat'], encerrado_em: null, convertido_em: null, ...x })
assert.equal(R.lerPrazo(3, 'horas'), 3 * H); assert.equal(R.lerPrazo(7, 'dias'), 168 * H); assert.equal(R.lerPrazo('1', 'dias'), 24 * H)
for (const [q, u] of [[0, 'dias'], [-1, 'dias'], [1.5, 'horas'], [91, 'dias'], ['x', 'dias'], [1, 'meses'], [null, 'horas']]) assert.equal(R.lerPrazo(q, u), null, `${q} ${u}`)
assert.deepEqual(R.lerApps(['sistema', 'ponto', 'ponto']), ['ponto', 'sistema']); assert.equal(R.lerApps([]), null); assert.equal(R.lerApps(['master']), null); assert.equal(R.lerApps('chat'), null)
assert.equal(R.situacaoTeste(t(1), agora), 'ativo'); assert.equal(R.situacaoTeste(t(0), agora), 'encerrado'); assert.equal(R.situacaoTeste(t(5, { encerrado_em: 'x' }), agora), 'encerrado')
assert.equal(R.situacaoTeste(t(-5, { convertido_em: 'x' }), agora), 'definitivo'); assert.equal(R.situacaoTeste(t(1, { expira_em: 'lixo' }), agora), 'encerrado')
assert.equal(R.testeLibera(t(1), ['sistema'], agora), false); assert.equal(R.testeLibera(t(1), ['chat', 'sistema'], agora), true); assert.equal(R.testeLibera(t(-1), ['chat'], agora), false)
assert.equal(R.novoVencimento(t(2), 3 * H, agora), new Date(agora + 5 * H).toISOString()); assert.equal(R.novoVencimento(t(-9), 3 * H, agora), new Date(agora + 3 * H).toISOString())
assert.equal(R.destinoTeste('/clientes', ['chat']), '/entrada'); assert.equal(R.destinoTeste('/atlas-chat/app', ['chat']), null); assert.equal(R.destinoTeste('/ponto', ['sistema']), '/entrada'); assert.equal(R.destinoTeste('/clientes', ['sistema']), null); assert.equal(R.destinoTeste('/entrada', ['ponto']), null)
assert.equal(R.textoRestante(new Date(agora + 1.5 * H).toISOString(), agora), '1 h 30 min'); assert.equal(R.textoRestante(new Date(agora - 1).toISOString(), agora), 'encerrado')

// Trava central do servidor
;(async () => {
  let consultas = 0, linha = null, erro = null, meta = {}
  const falso = { auth: { getUser: async () => ({ data: { user: { id: 'u', app_metadata: meta } }, error: null }) }, from: tab => { assert.equal(tab, 'usuarios_teste'); consultas++; const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: linha, error: erro }) }; return q } }
  const A = carregar('lib/supabaseAdmin.ts', n => n === '@supabase/supabase-js' ? { createClient: () => falso, AuthError: class extends Error {} } : n === './testeLogin' ? R : require(n))
  const entra = async f => Boolean((await f).data.user)
  const daqui = (h, x) => ({ ...t(0, x), expira_em: new Date(Date.now() + h * H).toISOString() })
  assert.ok(await entra(A.supabaseAdmin.auth.getUser('t'))); assert.equal(consultas, 0, 'usuário comum não gera consulta a mais')
  meta = { atlas_teste: true }
  linha = daqui(1, { apps: ['sistema'] }); assert.ok(await entra(A.supabaseAdmin.auth.getUser('t')))
  linha = daqui(-1, { apps: ['sistema'] }); assert.ok(!await entra(A.supabaseAdmin.auth.getUser('t')), 'vencido não entra')
  linha = daqui(1, { apps: ['ponto'] }); assert.ok(!await entra(A.supabaseAdmin.auth.getUser('t')), 'só ponto não abre o Atlas'); assert.ok(await entra(A.usuarioDoTokenPara('t', ['ponto'])))
  linha = null; assert.ok(!await entra(A.supabaseAdmin.auth.getUser('t')), 'sem registro não entra')
  linha = daqui(1, { apps: ['sistema'] }); erro = { message: 'x' }; assert.ok(!await entra(A.supabaseAdmin.auth.getUser('t')), 'erro na consulta não libera')
  assert.ok(await entra(A.usuarioDoTokenSemPrazo('t')))
  // A trava só vale se nenhuma rota conferir o login por outro caminho.
  const ler = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? ler(d + '/' + f.name) : [d + '/' + f.name])
  for (const f of [...ler('app/api'), ...ler('lib')].filter(f => /\.tsx?$/.test(f) && f !== 'lib/supabaseAdmin.ts')) {
    const s = fs.readFileSync(f, 'utf8')
    if (/auth\.getUser\(|getClaims\(/.test(s)) assert.doesNotMatch(s, /(?<!supabaseAdmin\.)auth\.getUser\(|getClaims\(/, f)
    if (/usuarioDoTokenSemPrazo/.test(s)) assert.equal(f, 'app/api/teste/situacao/route.ts')
  }
  console.log('Login de teste com prazo: ok')
})().catch(e => { console.error(e); process.exitCode = 1 })
