// Lembrete do ponto, desligamento e ligação do login com o RH (banco e envio simulados).
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const compilar = a => ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText
require.extensions['.ts'] = (m, a) => m._compile(compilar(a), a)
const L = require('../lib/pontoLembretes.ts'), J = require('../lib/rhJornada.ts')
const semana = J.mudarTodos(J.semanaPadrao('07:30', '17:30', 96), { intervalo_inicio: '11:30' }), dia = semana[1], c = L.LEMBRETES_PADRAO, em = (h, b = [], d = dia, k = c) => L.lembretesAgora(h, d, b, k).map(x => x.indice + x.etapa).join()
assert.equal(em(447), ''); assert.equal(em(448), '0antes', '7h28'); assert.equal(em(450), '0antes'); assert.equal(em(451), ''); assert.equal(em(455), '0depois', '7h35 sem bater'); assert.equal(em(455, [449]), '', 'já bateu')
assert.equal(em(688, [450]), '1antes', 'almoço 11h30'); assert.equal(em(784, [450, 690]), '2antes', 'volta 13h06'); assert.equal(em(794, [450, 700]), '2antes', 'saiu 11h40, volta 13h16'); assert.equal(em(784, [450, 700]), '')
assert.equal(em(1048, [450, 690, 786]), '3antes'); assert.equal(em(1055, [450, 690, 786, 1050]), '')
assert.equal(em(448, [], semana[6]), '', 'sábado de folga'); assert.equal(em(448, [], dia, { ...c, ativo: false }), ''); assert.equal(em(455, [], dia, { ...c, depois: 0 }), '')
assert.equal(em(688, [450], { ...dia, intervalo_inicio: '' }), '', 'almoço sem hora marcada não tem lembrete de saída'); assert.equal(em(764, [450, 670], { ...dia, intervalo_inicio: '' }), '2antes'); assert.equal(em(1318, [], { ...dia, entrada: '22:00', saida: '05:00' }), '')
assert.deepEqual(L.lerConfigLembretes('lixo'), c); assert.deepEqual(L.lerConfigLembretes('{"ativo":true,"antes":99,"depois":1}'), c); assert.match(L.textoLembrete({ indice: 0, etapa: 'antes', tipo: 'Entrada', hora: 450 }).body, /07:30/)
for (const u of ['https://fcm.googleapis.com/x', 'https://web.push.apple.com/x']) assert.ok(L.endpointValido(u)); for (const u of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.mal.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com:8443/x', 'https://a@fcm.googleapis.com/x', null]) assert.ok(!L.endpointValido(u))

const E = 'empresa-a', id = k => `${k}`.repeat(8) + '-1111-4111-a111-111111111111'
let base, chamadas, envios, rh, eu, banidos, reservados, real = Date
const db = { auth: { admin: { updateUserById: async (u, o) => { banidos.push([u, o]); return { error: null } } } }, from(t) {
  const c = { t, f: {} }; chamadas.push(c); const q = {}
  for (const k of ['select', 'order', 'limit', 'range', 'not', 'lt', 'lte', 'gte']) q[k] = () => q
  q.eq = (a, v) => { c.f[a] = v; return q }; q.is = q.eq; q.match = o => { Object.assign(c.f, o); return q }; q.in = (a, v) => { c.em = [a, v]; return q }
  for (const k of ['insert', 'update', 'upsert']) q[k] = d => { c[k] = d; return q }; q.delete = () => { c.delete = 1; return q }
  const lista = () => { if (t === 'rh_ponto_lembretes' && c.upsert) return c.upsert.filter(x => { const k = JSON.stringify(x); if (reservados.has(k)) return false; reservados.add(k); return true }); return (base[t] || []).filter(x => Object.entries(c.f).every(([k, v]) => !(k in x) || x[k] === v) && (!c.em || c.em[1].includes(x[c.em[0]]))) }
  const um = async () => ({ data: lista()[0] || null, error: base.erro?.[t] || null })
  q.maybeSingle = um; q.single = um; q.then = (a, b) => Promise.resolve({ data: lista(), error: base.erro?.[t] || null }).then(a, b); return q
} }
const fechados = []
const carregar = a => { const m = { exports: {} }; new Function('require', 'module', 'exports', compilar(a))(x => {
  if (x === 'next/server') return { NextResponse: { json: (body, o) => ({ body, status: o?.status || 200 }) } }
  if (x.endsWith('supabaseAdmin')) return { supabaseAdmin: db }
  if (x.endsWith('pontoAvisosServer')) return { chaveAviso: async () => ({ publica: 'P', privada: 'S' }), enviarAviso: async (ap, texto) => { envios.push([ap.map(z => z.id), texto.title]); return ap.length } }
  if (x.endsWith('perfilAcesso')) return { ehMaster: r => r === 'master' }
  if (x.endsWith('rhPontoServer')) return { autenticarPonto: async () => ({ u: eu }) }
  if (x.endsWith('rhRotaServer')) { const j = (o, s = 200) => ({ status: s, body: o }), uuid = v => typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v); return { autorizarRH: async () => rh ? { u: eu } : { negado: { status: 403 } }, erroRH: (e, s = 400) => j({ error: e }, s), okRH: (o, s) => j({ ok: true, ...o }, s), uuidRH: uuid, textoRH: (v, n) => String(v ?? '').trim().slice(0, n), pessoaDaEmpresa: async (p, e) => (base.rh_pessoas || []).find(z => z.id === p && z.empresa_id === e) } }
  if (x.endsWith('rhFechamentoServer')) return { fecharMesDeTodos: async m => { fechados.push(m) } }
  if (x.startsWith('@/lib/')) return require('../' + x.slice(2) + '.ts')
  return require(x)
}, m, m.exports); return m.exports }
const req = (b, h = {}) => ({ json: async () => b, headers: { get: k => h[k] || null }, nextUrl: { searchParams: new URLSearchParams() } })
const zerar = (o = {}) => { chamadas = []; envios = []; banidos = []; reservados = new Set(); rh = true; eu = { id: id(9), nome: 'RH', role: 'gerente', empresa_id: E }; base = o }
const agora = iso => { global.Date = class extends real { constructor(...a) { super(...(a.length ? a : [real.parse(iso)])) } static now() { return real.parse(iso) } } }
;(async () => {
  const C = carregar('app/api/ponto/lembretes/route.ts'), D = carregar('app/api/rh/desligamento/route.ts'), G = carregar('app/api/rh/logins/route.ts'), V = carregar('app/api/ponto/avisos/route.ts')
  process.env.CRON_SECRET = 'x'; const cron = () => C.GET(req(null, { authorization: 'Bearer x' }))
  const cena = () => ({ rh_ponto_aparelhos: [1, 2, 3].map(k => ({ id: 'ap' + k, empresa_id: E, usuario_id: id(k), ativo: true })), rh_ponto_participantes: [1, 2, 3].map(k => ({ empresa_id: E, rh_pessoa_id: id(k + 3), usuario_id: id(k), ativo: true })), rh_jornadas: [4, 5, 6].map(k => ({ rh_pessoa_id: id(k), vigente_desde: '2027-01-06', dias: semana, cancelada_em: null })), rh_afastamentos: [{ rh_pessoa_id: id(5) }], rh_ponto_marcacoes: [{ rh_pessoa_id: id(6), marcado_em: '2027-01-07T10:27:00Z' }] })
  zerar(cena()); assert.equal((await C.GET(req(null))).status, 401); assert.equal(chamadas.length, 0)
  agora('2027-01-07T10:28:20Z'); zerar(cena()); let r = await cron(); assert.equal(r.body.enviados, 1); assert.deepEqual(envios, [[['ap1'], 'Hora de bater o ponto']], 'de férias e quem já bateu não recebem')
  r = await cron(); assert.equal(r.body.enviados, 0, 'não repete')
  agora('2027-01-07T10:35:00Z'); envios = []; await cron(); assert.deepEqual(envios, [[['ap1'], 'Você ainda não bateu o ponto']])
  zerar({ ...cena(), configuracoes_gerais: [{ chave: L.chaveLembretes(E), empresa_id: E, valor: '{"ativo":false,"antes":2,"depois":5}' }] }); assert.equal((await cron()).body.enviados, 0)
  agora('2027-01-05T10:28:00Z'); zerar(cena()); assert.equal((await cron()).body.enviados, 0, 'antes do horário começar a valer')

  // Avisos: cada um só no próprio aparelho; só o Master configura.
  // Dia 1º, 1h da manhã: fecha o mês anterior. Fora dessa hora ou em outro dia, nada.
  for (const d of ['2027-01-07T04:00:00Z', '2027-02-01T03:30:00Z', '2027-02-01T04:01:00Z']) { agora(d); zerar(cena()); await cron() } assert.deepEqual(fechados, ['2027-01'])
  agora('2027-01-07T15:00:00Z'); const as = { endpoint: 'https://fcm.googleapis.com/a', keys: { p256dh: 'p', auth: 'a' } }
  zerar(); assert.equal((await V.POST(req({ acao: 'assinar', assinatura: as, usuario_id: id(1) }))).status, 201); assert.equal(chamadas.at(-1).upsert.usuario_id, id(9))
  zerar(); assert.equal((await V.POST(req({ acao: 'assinar', assinatura: { ...as, endpoint: 'https://interno/x' } }))).status, 400); assert.equal(chamadas.length, 0)
  zerar(); assert.equal((await V.POST(req({ acao: 'config', config: c }))).status, 403); eu.role = 'master'; assert.equal((await V.POST(req({ acao: 'config', config: c }))).status, 200); assert.ok(chamadas[0].upsert.chave.endsWith(E))
  assert.ok(!JSON.stringify((await V.GET(req(null))).body).includes('"S"'), 'a chave privada não sai do servidor')

  // Desligamento
  const p = { id: id(4), empresa_id: E, ativo: true, data_admissao: '2026-01-01', usuario_id: id(1) }, d = { rh_pessoa_id: id(4), data: '2027-01-04', motivo: 'Pediu' }
  const saida = () => zerar({ rh_pessoas: [p], atlas_ponto_logins: [{ usuario_id: id(7), rh_pessoa_id: id(4), empresa_id: E, ativo: true }], usuarios: [{ id: id(1), nome: 'GABRIEL', empresa_id: E }] })
  saida(); r = await D.POST(req(d)); assert.deepEqual([r.status, r.body.ponto, r.body.loginAtlas], [200, true, 'GABRIEL']); const up = chamadas.find(x => x.t === 'rh_pessoas' && x.update); assert.equal(up.update.ativo, false); assert.equal(up.update.data_desligamento, '2027-01-04'); assert.equal(up.f.empresa_id, E); assert.equal(banidos[0][0], id(7)); assert.equal(chamadas.find(x => x.t === 'rh_ponto_participantes').update.encerrado_em, '2027-01-05T02:59:59.000Z')
  for (const x of [{ data: '2027-01-08' }, { data: '2025-01-01' }, { data: 'x' }]) { saida(); assert.equal((await D.POST(req({ ...d, ...x }))).status, 400); assert.ok(!chamadas.some(y => y.update)) }
  saida(); rh = false; assert.equal((await D.POST(req(d))).status, 403); saida(); eu.id = id(1); assert.equal((await D.POST(req(d))).status, 403); saida(); base.rh_pessoas = []; assert.equal((await D.POST(req(d))).status, 404)
  saida(); base.erro = { atlas_ponto_logins: { code: 'x' } }; r = await D.POST(req(d)); assert.equal(r.status, 200); assert.equal(r.body.ponto, false, 'falha no corte do ponto é avisada')

  // Logins
  const us = [{ id: id(1), nome: 'DAIANE', cargo: null, email: 'd@atlasone.local', empresa_id: E }, { id: id(2), nome: 'keila', cargo: 'X', email: 'k@k.com', empresa_id: E }, { id: id(3), nome: 'Dono', empresa_id: E }]
  zerar({ usuarios: us, rh_pessoas: [{ usuario_id: id(2) }], rh_logins_ignorados: [{ usuario_id: id(3) }] }); r = await G.GET(req(null)); assert.deepEqual(r.body.logins.map(x => [x.nome, x.email]), [['DAIANE', null]])
  zerar({ usuarios: us, rh_pessoas: [{ id: id(4), empresa_id: E }] }); assert.equal((await G.POST(req({ usuario_id: id(1), rh_pessoa_id: id(4) }))).status, 200); assert.equal((await G.POST(req({ usuario_id: id(8), rh_pessoa_id: id(4) }))).status, 404); assert.equal((await G.POST(req({ usuario_id: id(1), rh_pessoa_id: id(5) }))).status, 404); rh = false; assert.equal((await G.GET(req(null))).status, 403)
  global.Date = real
  console.log('PASS: lembrete na hora certa e uma vez só, aparelho próprio, desligamento, logins e isolamento por empresa.')
})().catch(e => { console.error(e); process.exitCode = 1 })
