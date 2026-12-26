// Férias, folga, feriado, atestado e falta: contas, folha do ponto e proteção da rota (banco simulado).
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const compilar = a => ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
require.extensions['.ts'] = (m, a) => m._compile(compilar(a), a)
const A = require('../lib/rhAfastamento.ts'), J = require('../lib/rhJornada.ts'), P = require('../lib/rhPonto.ts')

assert.equal(A.contarDias('2026-12-28', '2027-01-11'), 15, 'os dois extremos contam'); assert.equal(A.contarDias('2027-01-02', '2027-01-01'), 0); assert.equal(A.somarDias('2026-12-28', 14), '2027-01-11')
assert.ok(A.erroPeriodo('2027-02-30', '2027-03-01')); assert.ok(A.erroPeriodo('2027-01-02', '2027-01-01')); assert.equal(A.erroPeriodo('2027-01-01', '2027-01-01'), '')
assert.deepEqual(A.avisosFerias('ferias', '2026-12-28', '2027-01-11'), []); assert.equal(A.avisosFerias('ferias', '2027-01-08', '2027-01-10').length, 2); assert.deepEqual(A.avisosFerias('folga', '2027-01-08', '2027-01-08'), [])
assert.equal(A.atualOuProximo([{ inicio: '2027-02-01', fim: '2027-02-02' }, { inicio: '2026-12-28', fim: '2027-01-11' }], '2027-01-05').fim, '2027-01-11'); assert.equal(A.ehTipoAfastamento('toString'), false)

const jornada = { dias: J.semanaPadrao('07:30', '17:30', 96), tolerancia_min: 5, vigente_desde: '2026-12-01' }; let n = 0
const m = (d, h) => ({ id: 'm' + (++n), nsr: n, rh_pessoa_id: 'p', marcado_em: new Date(`${d}T${h}:00-03:00`).toISOString(), data_local: d, local_situacao: 'na_empresa', local_nome: 'F', distancia_m: 1, tem_foto: true })
const D = '2027-01-04', dia = (l, tipo, j = jornada, d = D) => P.apurarDia(d, l, [], j, '2027-01-20', tipo)
for (const t of ['ferias', 'folga', 'feriado', 'atestado']) { const r = dia([], t); assert.equal(r.situacao, 'afastado'); assert.equal(r.saldo, null); assert.equal(r.previsto, 0); assert.equal(P.textoSituacao(r), A.TIPOS_AFASTAMENTO[t]) }
assert.equal(dia([], 'ferias', null).situacao, 'afastado', 'férias valem mesmo antes do primeiro horário'); assert.equal(dia([], null).situacao, 'sem_marcacao')
let r = dia([], 'falta'); assert.equal(r.situacao, 'falta'); assert.equal(r.saldo, -504); assert.equal(dia([], 'falta', jornada, '2027-01-09').situacao, 'folga', 'falta no sábado de folga não desconta')
r = dia([m(D, '07:30'), m(D, '11:30'), m(D, '13:06'), m(D, '17:30')], 'falta'); assert.equal(r.situacao, 'ok'); assert.equal(r.saldo, 0, 'se bateu, vale a batida')
r = dia([m(D, '08:00'), m(D, '12:00')], 'ferias'); assert.equal(r.situacao, 'pendente', 'bater nas férias grava e espera o RH'); assert.equal(r.itens[0].tipo, 'Batida em dia de férias'); assert.equal(dia([m(D, '08:00'), m(D, '12:00')], 'ferias', null).situacao, 'pendente')
const mes = P.apurarMes('2027-01', '2027-01-04', null, [], [], [jornada], '2027-01-14', [{ tipo: 'ferias', inicio: '2026-12-28', fim: '2027-01-11' }, { tipo: 'falta', inicio: '2027-01-12', fim: '2027-01-12' }])
assert.equal(mes.dias.filter(d => d.situacao === 'afastado').length, 8); assert.equal(mes.resumo.saldo, -504); assert.equal(mes.resumo.conferir, 1, 'só o dia 13 ficou sem explicação')

const E = 'empresa-a', id = k => `${k}`.repeat(8) + '-1111-4111-a111-111111111111', U = id(9)
let rh, aprova, papel, chamadas, base
const db = { from(tabela) {
  const c = { tabela, f: {} }; chamadas.push(c); const q = {}
  for (const k of ['select', 'order', 'limit']) q[k] = () => q
  for (const k of ['eq', 'is', 'lte', 'gte']) q[k] = (a, v) => { c.f[a + (k === 'lte' ? '<=' : k === 'gte' ? '>=' : '')] = v; return q }
  q.in = (_, v) => { c.em = v; return q }; q.insert = d => { c.insert = d; return q }; q.update = d => { c.update = d; return q }
  const r = () => c.insert ? { error: base.erro || null } : { error: null, data: (base[tabela] || []).filter(x => !c.em || c.em.includes(x.id || x.rh_pessoa_id)).filter(x => tabela !== 'rh_afastamentos' || !c.f['inicio<='] || x.inicio <= c.f['inicio<='] && x.fim >= c.f['fim>=']) }
  q.then = (a, b) => Promise.resolve(r()).then(a, b); return q
} }
const mod = { exports: {} }
const nega = s => ({ negado: { status: s, body: {} } })
new Function('require', 'module', 'exports', compilar('app/api/rh/afastamentos/route.ts'))(x => {
  if (x.endsWith('supabaseAdmin')) return { supabaseAdmin: db }
  if (x.endsWith('perfilAcesso')) return { ehMaster: r => r === 'master' }
  if (x.endsWith('rhPontoServer')) return { autorizarAprovador: async () => aprova ? { u: { id: U, nome: 'Aprova', role: papel, empresa_id: E } } : nega(403) }
  if (x.endsWith('rhRotaServer')) { const j = (o, s = 200) => ({ status: s, body: o }); return { autorizarRH: async (_r, editar) => rh === 'nada' ? nega(401) : rh === 'editar' || (rh === 'ver' && !editar) ? { u: { id: U, nome: 'RH', role: papel, empresa_id: E } } : nega(403), erroRH: (e, s = 400) => j({ error: e }, s), okRH: (o, s) => j({ ok: true, ...o }, s), uuidRH: v => typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v), textoRH: (v, n) => String(v ?? '').trim().slice(0, n) } }
  if (x.startsWith('@/lib/')) return require('../' + x.slice(2) + '.ts')
  return require(x)
}, mod, mod.exports)
const R = mod.exports, req = (b, q = '') => ({ json: async () => b, nextUrl: { searchParams: new URLSearchParams(q) } })
const zerar = (o = {}) => { rh = 'editar'; aprova = false; papel = 'gerente'; chamadas = []; base = { rh_pessoas: [1, 2, 3].map(k => ({ id: id(k), nome: 'P' + k })), rh_afastamentos: [], ...o } }
const ferias = { tipo: 'ferias', inicio: '2026-12-28', fim: '2027-01-11', pessoas: [id(1), id(2), id(2)] }, ins = () => chamadas.find(c => c.insert)?.insert
;(async () => {
  zerar(); assert.equal((await R.POST(req(ferias))).body.gravados, 2); assert.ok(ins().every(x => x.empresa_id === E && x.lote_id === ins()[0].lote_id)); assert.ok(chamadas.filter(c => !c.insert).every(c => c.f.empresa_id === E))
  const jaFerias = { rh_afastamentos: [{ rh_pessoa_id: id(1), inicio: '2027-01-11', fim: '2027-01-20' }] }
  zerar(jaFerias); let x = await R.POST(req(ferias)); assert.deepEqual([x.body.gravados, x.body.jaTem, x.body.livres], [0, ['P1'], 1]); assert.equal(ins(), undefined, 'conflito não grava nada sem confirmar')
  zerar(jaFerias); x = await R.POST(req({ ...ferias, pular: true })); assert.equal(x.body.gravados, 1); assert.deepEqual(ins().map(i => i.rh_pessoa_id), [id(2)])
  zerar({ rh_pessoas: [{ id: id(1), nome: 'P1' }] }); assert.equal((await R.POST(req(ferias))).status, 404); assert.equal(ins(), undefined, 'pessoa de outra empresa barra tudo')
  for (const e of [{ tipo: 'x' }, { pessoas: [] }, { pessoas: ['x'] }, { fim: '2026-12-01' }, { tipo: 'falta', inicio: '2099-01-01', fim: '2099-01-01' }]) { zerar(); assert.equal((await R.POST(req({ ...ferias, ...e }))).status, 400); assert.equal(ins(), undefined) }
  zerar(); base.erro = { code: '23505' }; assert.equal((await R.POST(req(ferias))).status, 409)
  // Permissões
  zerar(); rh = 'nada'; aprova = true; assert.equal((await R.POST(req(ferias))).status, 401)
  zerar(); rh = 'ver'; assert.equal((await R.POST(req(ferias))).status, 403); assert.equal((await R.DELETE(req(null, 'id=' + id(1)))).status, 403); assert.equal((await R.GET(req(null))).status, 200)
  zerar(); rh = 'nao'; aprova = true; assert.equal((await R.POST(req(ferias))).status, 201, 'quem aprova o ponto resolve o dia'); assert.equal((await R.GET(req(null))).status, 403)
  zerar({ rh_ponto_participantes: [{ rh_pessoa_id: id(1) }] }); rh = 'nao'; aprova = true; assert.equal((await R.POST(req(ferias))).status, 403, 'mas não o próprio dia'); assert.equal(ins(), undefined)
  zerar({ rh_afastamentos: [{ id: id(5), rh_pessoa_id: id(1) }] }); x = await R.DELETE(req(null, 'lote=' + id(7))); assert.equal(x.status, 200); const up = chamadas.find(c => c.update); assert.equal(up.f.empresa_id, E); assert.equal(up.f.lote_id, id(7)); assert.ok(up.update.cancelado_em)
  zerar(); assert.equal((await R.DELETE(req(null, 'id=x'))).status, 400)
  console.log('PASS: férias, folga, feriado, atestado e falta; folha, lote, conflito, permissões e isolamento por empresa.')
})().catch(e => { console.error(e); process.exitCode = 1 })
