// Horários do RH: contas da semana, avisos, vigência e proteção das rotas (banco simulado).
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const compilar = a => ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
require.extensions['.ts'] = (m, a) => m._compile(compilar(a), a)
const J = require('../lib/rhJornada.ts')
const semana = (e, s, i) => J.semanaPadrao(e, s, i)
for (const [e, s] of [['07:30', '17:30'], ['08:00', '18:00']]) {
  const d = semana(e, s, 96)
  assert.equal(J.minutosDia(d[1]), 504); assert.equal(J.minutosSemana(d), 42 * 60)
  assert.deepEqual(J.avisosJornada(d, 5, '2027-01-04'), [])
  assert.ok(J.avisosJornada(d, 5, '2027-12-16')[0].includes('40 horas'))
}
assert.equal(J.minutosSemana(semana('07:30', '17:30', 90)), 2550)
assert.equal(J.avisosJornada(semana('07:30', '17:30', 90), 5, '2027-01-04').length, 1)
assert.equal(J.avisosJornada(semana('07:30', '17:30', 90), 5, '2026-12-15').length, 0)
assert.ok(J.avisosJornada(semana('07:30', '17:30', 96), 10, '2027-01-04').some(a => a.includes('10 por dia')))
assert.equal(J.minutosDia({ trabalha: true, entrada: '22:00', saida: '05:00', intervalo_min: 60, intervalo_inicio: '' }), 360)
assert.ok(J.lerDias(semana('07:30', '17:30', 96)).dias); assert.ok(J.lerDias(semana()).erro); assert.ok(J.lerDias([]).erro); assert.ok(J.lerDias(semana('07:30', '08:00', 60)).erro)
const fora = semana('07:30', '17:30', 96); fora[1].intervalo_inicio = '17:00'; assert.ok(J.lerDias(fora).erro)
const seis = semana('07:30', '14:30', 60); seis[6] = { ...seis[1] }; assert.ok(J.avisosJornada(seis, 5, '2027-01-04').some(a => a.includes('duas folgas')))
const lista = [{ vigente_desde: '2027-01-04', n: 2 }, { vigente_desde: '2025-01-01', n: 1 }]
assert.equal(J.jornadaNaData(lista, '2027-01-03').n, 1); assert.equal(J.jornadaNaData(lista, '2027-01-04').n, 2); assert.equal(J.jornadaNaData(lista, '2024-12-31'), null)
assert.equal(J.lerTolerancia(''), null); assert.equal(J.lerTolerancia(16), null); assert.equal(J.lerTolerancia('5'), 5); assert.equal(J.dataValida('2027-02-30'), false)

const P = require('../lib/permissoesBlocos.ts')
assert.equal(P.fallbackAcaoPermissao('rh.ponto.aprovar', 'edicao'), 'oculto', 'Aprovar ponto precisa de liberação do Master')

// Rotas
const empresa = 'empresa-a', pessoa = '11111111-1111-4111-a111-111111111111', id = '22222222-2222-4222-a222-222222222222'
let acl, usuario, chamadas, existe, resposta, arquivos
const db = { from(tabela) {
  const c = { tabela, filtros: {} }; chamadas.push(c)
  const q = {}; for (const m of ['select', 'order', 'limit']) q[m] = () => q
  q.eq = (k, v) => { c.filtros[k] = v; return q }; q.is = q.eq
  q.insert = d => { c.insert = d; return q }; q.update = d => { c.update = d; return q }
  const fim = () => Promise.resolve(c.insert ? resposta : tabela === 'rh_pessoas' ? { data: existe ? { id: pessoa } : null, error: null } : { data: { id, nome: 'Turno', arquivo_path: 'x' }, error: null })
  q.maybeSingle = fim; q.single = fim; q.then = (a, b) => fim().then(a, b); return q
}, storage: { from: () => ({ createSignedUploadUrl: async path => ({ data: { path, token: 't' }, error: null }), list: async () => ({ data: arquivos, error: null }), createSignedUrl: async (p, s) => ({ data: { signedUrl: 'url' + s }, error: null }) }) } }
function carregar(a) {
  const m = { exports: {} }
  new Function('require', 'module', 'exports', compilar(a))(n => {
    if (n === 'next/server') return { NextResponse: { json: (body, o) => ({ body, status: o?.status || 200 }) } }
    if (n.endsWith('comprasServer')) return { autenticarCompras: async () => usuario }
    if (n.endsWith('rhAcessoServer')) return { acessoRHServer: async () => acl }
    if (n.endsWith('supabaseAdmin')) return { supabaseAdmin: db }
    if (n.endsWith('rhRotaServer')) return carregar('lib/rhRotaServer.ts')
    if (n.endsWith('rhJornada')) return J
    return require(n)
  }, m, m.exports); return m.exports
}
const T = carregar('app/api/rh/turnos/route.ts'), H = carregar('app/api/rh/jornadas/route.ts'), D = carregar('app/api/rh/documentos/route.ts')
const req = (b, q = '') => ({ json: async () => b, nextUrl: { searchParams: new URLSearchParams(q) } })
const zerar = () => { delete process.env.VERCEL_ENV; acl = { consultar: true, editar: true }; usuario = { id: 'u', nome: 'Teste', role: 'master', empresa_id: empresa }; chamadas = []; existe = true; resposta = { data: { id }, error: null }; arquivos = [] }
const dias = semana('07:30', '17:30', 96), corpo = { rh_pessoa_id: pessoa, vigente_desde: '2027-01-04', dias, tolerancia_min: 5 }
;(async () => {
  zerar(); assert.equal((await H.POST(req(corpo))).status, 201)
  const ins = chamadas.find(c => c.insert).insert; assert.equal(ins.empresa_id, empresa); assert.equal(ins.vigente_desde, '2027-01-04')
  assert.ok(chamadas.filter(c => !c.insert).every(c => c.filtros.empresa_id === empresa))
  zerar(); existe = false; assert.equal((await H.POST(req(corpo))).status, 404); assert.ok(!chamadas.some(c => c.insert))
  zerar(); resposta = { data: null, error: { code: '23505' } }; assert.equal((await H.POST(req(corpo))).status, 409)
  zerar(); assert.equal((await H.DELETE(req(null, 'id=' + id))).status, 200); assert.ok(chamadas[0].update.cancelada_em); assert.equal(chamadas[0].filtros.empresa_id, empresa)
  for (const [f, r] of [[T.POST, req({ nome: 'Turno', dias })], [H.POST, req(corpo)], [H.DELETE, req(null, 'id=' + id)], [D.POST, req({ acao: 'preparar', rh_pessoa_id: pessoa, mime: 'application/pdf' })], [D.DELETE, req(null, 'id=' + id)]]) {
    zerar(); acl.editar = false; assert.equal((await f(r)).status, 403); assert.equal(chamadas.length, 0)
    zerar(); usuario = null; assert.equal((await f(r)).status, 401)
    zerar(); process.env.VERCEL_ENV = 'preview'; assert.equal((await f(r)).status, 423)
  }
  for (const f of [T.GET, H.GET, D.GET]) { zerar(); acl = { consultar: false, editar: false }; assert.equal((await f(req(null, 'pessoa=' + pessoa))).status, 403); assert.equal(chamadas.length, 0) }
  zerar(); const p = await D.POST(req({ acao: 'preparar', rh_pessoa_id: pessoa, mime: 'application/pdf' })); assert.ok(p.body.path.startsWith(`${empresa}/${pessoa}/`))
  zerar(); assert.equal((await D.POST(req({ acao: 'preparar', rh_pessoa_id: pessoa, mime: 'text/html' }))).status, 400)
  const doc = { acao: 'registrar', rh_pessoa_id: pessoa, tipo: 'contrato', titulo: 'Contrato', path: p.body.path }
  zerar(); assert.equal((await D.POST(req(doc))).status, 409)
  zerar(); arquivos = [{ name: p.body.path.split('/').pop() }]; assert.equal((await D.POST(req(doc))).status, 201)
  for (const path of ['outra/' + pessoa + '/' + id + '.pdf', `${empresa}/${pessoa}/../x.pdf`]) { zerar(); assert.equal((await D.POST(req({ ...doc, path }))).status, 400) }
  zerar(); assert.equal((await D.GET(req(null, 'abrir=' + id))).body.url, 'url300'); assert.equal(chamadas[0].filtros.empresa_id, empresa)
  delete process.env.VERCEL_ENV
  console.log('PASS: 42 horas nas duas turmas, avisos, vigência, permissões, isolamento por empresa e documentos.')
})().catch(e => { console.error(e); process.exitCode = 1 })
