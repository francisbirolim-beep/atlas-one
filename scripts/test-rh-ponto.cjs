// Atlas Ponto: regras da folha, privacidade e proteção das rotas (banco simulado).
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const compilar = a => ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
require.extensions['.ts'] = (m, a) => m._compile(compilar(a), a)
const J = require('../lib/rhJornada.ts'), P = require('../lib/rhPonto.ts')

const DIA = '2027-01-04', DEPOIS = '2027-01-05', jornada = { dias: J.semanaPadrao('07:30', '17:30', 96), tolerancia_min: 5 }
let n = 0
const m = (h, extra = {}) => ({ id: 'm' + (++n), nsr: n, rh_pessoa_id: 'p', marcado_em: new Date(`${DIA}T${h}:30-03:00`).toISOString(), data_local: DIA, local_situacao: 'na_empresa', local_nome: 'Fábrica', distancia_m: 10, tem_foto: true, ...extra })
const dia = (l, d = [], hoje = DEPOIS, j = jornada) => P.apurarDia(DIA, l, d, j, hoje)
const dec = (x, decisao, considerado_min, id = 1) => ({ id, marcacao_id: x.id, decisao, motivo: 'motivo escrito', considerado_min, decidido_por_nome: 'Aprovador', created_at: '' })
const st = d => d.itens.map(i => i.status).join()

let r = dia([m('07:30'), m('12:00'), m('13:36'), m('17:30')])
assert.equal(r.situacao, 'ok'); assert.equal(r.trabalhado, 504); assert.equal(r.saldo, 0); assert.deepEqual(r.itens.map(i => i.tipo), ['Entrada', 'Saída para o almoço', 'Volta do almoço', 'Saída'])
// Até 5 minutos, para mais ou para menos, conta o horário previsto.
for (const h of ['07:25', '07:35']) { r = dia([m(h), m('12:00'), m('13:36'), m('17:30')]); assert.equal(r.situacao, 'ok'); assert.equal(r.saldo, 0) }
for (const h of ['07:24', '07:36']) { r = dia([m(h), m('12:00'), m('13:36'), m('17:30')]); assert.equal(r.situacao, 'pendente'); assert.equal(r.saldo, null); assert.equal(st(r), 'pendente,normal,normal,normal') }
// Três variações de 4 minutos somam 12: passa do limite diário de 10.
r = dia([m('07:26'), m('12:00'), m('13:32'), m('17:34')]); assert.equal(r.situacao, 'pendente'); assert.equal(r.itens.filter(i => i.status === 'pendente').length, 3)
r = dia([m('07:25'), m('12:00'), m('13:36'), m('17:35')]); assert.equal(r.situacao, 'ok', 'Exatos 10 minutos cabem')
// 18h: aprovada conta meia hora; recusada volta para 17h30; a original aparece sempre.
let l = [m('07:30'), m('12:00'), m('13:36'), m('18:00')]
r = dia(l); assert.equal(r.itens[3].considerado, 1080)
r = dia(l, [dec(l[3], 'aprovada', 1080)]); assert.equal(r.situacao, 'ok'); assert.equal(r.saldo, 30)
r = dia(l, [dec(l[3], 'recusada', 1050)]); assert.equal(r.saldo, 0); assert.equal(r.itens[3].real, 1080); assert.equal(r.itens[3].considerado, 1050); assert.equal(r.itens[3].motivo, 'motivo escrito')
r = dia(l, [dec(l[3], 'recusada', 1050, 1), dec(l[3], 'aprovada', 1080, 2)]); assert.equal(r.saldo, 30, 'Vale a decisão mais recente')
// Local e foto deixam pendente sem mudar a conta do horário.
for (const e of [{ local_situacao: 'fora', distancia_m: 1500 }, { local_situacao: 'sem_gps' }, { local_situacao: 'impreciso' }, { local_situacao: 'sem_regra' }, { tem_foto: false }]) {
  l = [m('07:32', e), m('12:00'), m('13:36'), m('17:30')]; r = dia(l)
  assert.equal(r.situacao, 'pendente'); assert.equal(r.itens[0].considerado, 450); assert.equal(r.itens[0].alertas.length, 1)
  assert.equal(dia(l, [dec(l[0], 'aprovada', 450)]).saldo, 0)
}
assert.equal(P.textoLocal({ local_situacao: 'fora', local_nome: 'Fábrica', distancia_m: 1500 }), 'Fora do local, a 1,5 km de Fábrica')
r = dia([m('07:30', { local_situacao: 'externo' }), m('12:00'), m('13:36'), m('17:30')]); assert.equal(r.situacao, 'ok')
// Volta contada a partir da saída real para o almoço.
r = dia([m('07:30'), m('12:20'), m('13:56'), m('17:30')]); assert.equal(r.situacao, 'ok'); assert.equal(r.trabalhado, 504)
// Dias que o sistema não pode fechar sozinho.
assert.equal(dia([m('07:30'), m('12:00')]).situacao, 'incompleto'); assert.equal(dia([m('07:30')], [], DIA).situacao, 'andamento')
assert.equal(dia([]).situacao, 'sem_marcacao'); assert.equal(dia([m('07:30')], [], DEPOIS, null).situacao, 'sem_horario')
l = [m('07:30'), m('12:00'), m('13:36'), m('17:30'), m('19:00'), m('20:00')]; r = dia(l); assert.equal(st(r), 'normal,normal,normal,normal,pendente,pendente'); assert.equal(r.itens[4].tipo, 'Batida a mais')
r = dia(l, [dec(l[4], 'recusada', null), dec(l[5], 'recusada', null)]); assert.equal(r.trabalhado, 504)
r = P.apurarDia('2027-01-09', [m('08:00'), m('12:00')], [], jornada, '2027-01-10'); assert.equal(r.situacao, 'pendente'); assert.equal(r.trabalhado, 240)
assert.equal(P.apurarDia('2027-01-09', [], [], jornada, '2027-01-10').situacao, 'folga')
assert.equal(dia([m('22:00')], [], DEPOIS, { dias: J.semanaPadrao('22:00', '05:00', 60), tolerancia_min: 5 }).situacao, 'nao_calculado')
assert.equal(P.minutoLocal('2027-01-05T02:30:00Z'), 23 * 60 + 30)
const mes = P.apurarMes('2027-01', '2027-01-04', null, [m('07:30'), m('12:00'), m('13:36'), m('17:30')], [], [{ ...jornada, vigente_desde: '2026-12-01' }], '2027-01-06')
assert.deepEqual(mes.dias.map(d => d.data), ['2027-01-04', '2027-01-05', '2027-01-06']); assert.deepEqual([mes.resumo.trabalhado, mes.resumo.fechados, mes.resumo.conferir], [504, 1, 1])
assert.equal(P.limitesMes('2028-02').fim, '2028-02-29')

// Fora do horário: avisa e nunca impede.
const A = require('../lib/pontoAviso.ts'), D = { ...jornada.dias[1], intervalo_inicio: '12:00' }, t = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3)), fh = (h, b = [], o = {}) => A.foraDoHorario(o.d === undefined ? D : o.d, !!o.parado, b.map(t), t(h), 5)
assert.equal(fh('07:35'), null); assert.equal(fh('07:36'), 'Entrada era às 07:30.'); assert.equal(fh('07:10'), 'Entrada é às 07:30.'); assert.equal(fh('12:03', ['07:30']), null); assert.equal(fh('13:50', ['07:30', '12:10']), null, 'volta conta da saída real'); assert.match(fh('18:00', ['07:30', '12:00', '13:36']), /Saída era às 17:30/)
assert.match(fh('19:00', ['07:30', '12:00', '13:36', '17:30']), /já bateu todos/); assert.match(fh('08:00', [], { d: jornada.dias[0] }), /não é seu dia/); assert.match(fh('08:00', [], { parado: true }), /dia parado/); assert.equal(fh('08:00', [], { d: null }), null); assert.equal(fh('23:00', [], { d: { ...D, entrada: '22:00', saida: '05:00' } }), null)
assert.equal(A.juntarJustificativa('Hora extra', ' obra do cliente '), 'Hora extra: obra do cliente'); assert.equal(A.juntarJustificativa('', ''), '')
// Batida sem internet: chega depois, entra na ordem da hora em que foi feita e pede conferência.
{ const a = m('07:30'), c = m('13:36'), d = m('17:30'), b = m('12:00', { origem: 'offline', recebido_em: `${DIA}T21:00:00Z`, justificativa: 'Sem sinal' }); const y = dia([a, c, d, b]); assert.deepEqual(y.itens.map(i => i.id), [a.id, b.id, c.id, d.id]); assert.equal(st(y), 'normal,pendente,normal,normal'); assert.deepEqual(y.itens[1].alertas, ['Batida sem internet']); assert.equal(y.itens[1].justificativa, 'Sem sinal'); assert.equal(y.itens[1].enviada_em, `${DIA}T21:00:00Z`)
  assert.ok(dia([m('07:30', { origem: 'offline', relogio_dif_seg: 900 })], [], DIA).itens[0].alertas.includes('Relógio do celular estava diferente')) }

// Saída no meio do dia: a saída e a volta não se confundem com o almoço, e o tempo fora sai da conta.
for (const [hs, fora, k] of [[['07:30', '09:00', '10:00', '12:00', '13:36', '17:30'], 60, 1], [['07:30', '12:00', '13:36', '15:00', '15:30', '17:30'], 30, 3]]) { const l = hs.map(h => m(h)), y = P.apurarDia(DIA, l, [], { ...jornada, dias: jornada.dias.map(d => ({ ...d, intervalo_inicio: d.trabalha ? '12:00' : '' })) }, DEPOIS)
  assert.equal(y.itens[k].tipo, P.SAIDA_MEIO); assert.equal(y.itens[k + 1].tipo, P.VOLTA_MEIO); assert.equal(y.itens.filter(i => i.status === 'pendente').length, 2); assert.equal(y.trabalhado, 504 - fora)
  const ok = P.apurarDia(DIA, l, [dec(l[k], 'aprovada', t(hs[k])), dec(l[k + 1], 'aprovada', t(hs[k + 1]), 2)], jornada, DEPOIS, null, 0); assert.equal(ok.situacao, 'ok'); assert.equal(ok.saldo, -fora); assert.equal(P.apurarDia(DIA, l, [dec(l[k], 'aprovada', t(hs[k])), dec(l[k + 1], 'aprovada', t(hs[k + 1]), 2)], jornada, DEPOIS, null, fora).saldo, 0, 'emergência justificada e aceita') }
// Justificativa: esperando validação marca o dia; aceita em parte do dia cobre só o que faltou.
{ const mes = js => P.apurarMes('2027-01', '2027-01-11', null, [m('09:30'), m('12:00'), m('13:36'), m('17:30')], [], [{ ...jornada, vigente_desde: '2026-12-26' }], DIA, [], js), base = { inicio: DIA, fim: DIA, hora_de: '07:30:00', hora_ate: '09:30:00' }
  const j = mes([{ ...base, situacao: 'pendente' }]).dias; assert.equal(j.find(d => d.data === DIA).a_validar, true)
  const J = { ...jornada }, b4 = ['09:30', '12:00', '13:36', '17:30'].map(h => m(h)), dec = b4.map((x, i) => ({ id: i + 1, marcacao_id: x.id, decisao: 'aprovada', motivo: null, considerado_min: t(['09:30', '12:00', '13:36', '17:30'][i]), decidido_por_nome: 'RH', created_at: '' })), d0 = P.apurarDia(DIA, b4, dec, J, DIA), d1 = P.apurarDia(DIA, b4, dec, J, DIA, null, 120), d2 = P.apurarDia(DIA, b4, dec, J, DIA, null, 600)
  assert.equal(d0.situacao, 'ok'); assert.ok(d0.saldo < 0); assert.equal(d1.saldo, Math.min(0, d0.saldo + 120)); assert.equal(d2.saldo, 0, 'justificar nunca gera hora a mais'); assert.equal(d2.abonado, -d0.saldo) }
{ const X = require('../lib/rhJustificativa.ts'), ok = { motivo: 'atestado', inicio: '2027-01-11', fim: '2027-01-12', hora_de: '', hora_ate: '', detalhe: '', temArquivo: true }, e = o => X.erroJustificativa({ ...ok, ...o }, '2027-01-12')
  assert.equal(e({}), ''); assert.match(e({ temArquivo: false }), /documento/); assert.equal(e({ temArquivo: false, detalhe: 'Carro quebrou' }), ''); assert.match(e({ motivo: 'x' }), /motivo/); assert.match(e({ fim: '2027-01-10' }), /dia/); assert.match(e({ hora_de: '08:00', hora_ate: '09:00' }), /um dia só/); assert.match(e({ fim: '2027-01-11', hora_de: '09:00', hora_ate: '08:00' }), /horas/); assert.match(e({ inicio: '2026-08-01' }), /90 dias/) }

{ const G = require('../lib/enderecoGps.ts'); assert.equal(G.textoEndereco({ road: 'Rua das Flores', house_number: '10', suburb: 'Centro', city: 'Cidade' }), 'Rua das Flores, 10 · Centro · Cidade'); assert.equal(G.textoEndereco({}), null) }

// Batida esquecida, pedida e aceita: completa o dia, aparece como incluída e respeita a tolerância.
{ const aj = (h) => m(h, { nsr: 0, origem: 'ajuste', tem_foto: false, local_situacao: 'sem_regra', ajuste: { motivo: 'Esqueci', por: 'RH', em: null } }), y = dia([m('07:30'), m('12:00'), m('13:36'), aj('17:32')]); assert.equal(y.situacao, 'ok'); assert.equal(y.saldo, 0); assert.equal(y.itens[3].incluida, true); assert.equal(y.itens[3].motivo, 'Esqueci'); assert.deepEqual(y.itens[3].alertas, [])
  const z = dia([aj('09:00'), m('12:00'), m('13:36'), m('17:30')]); assert.equal(z.situacao, 'ok'); assert.equal(z.saldo, -90)
  // Fechamento: diz o que falta e o código só muda se o resultado mudar.
  const F = require('../lib/rhFechamento.ts'), fm = (l, a = []) => P.apurarMes('2027-01', DIA, DIA, l, [], [{ ...jornada, vigente_desde: '2026-12-26' }], DEPOIS, a)
  assert.equal(F.mesAnterior('2027-01-01'), '2026-12'); assert.equal(F.mesAnterior('2027-03-01'), '2027-02')
  const cheio = [m('07:30'), m('12:00'), m('13:36'), m('17:30')], ok = fm(cheio); assert.deepEqual(F.faltaParaFechar(ok), []); assert.equal(F.codigoDaFolha(ok), F.codigoDaFolha(fm(cheio.map(x => ({ ...x, endereco: 'Rua' }))))); assert.notEqual(F.codigoDaFolha(ok), F.codigoDaFolha(fm(cheio.slice(0, 2))))
  assert.match(F.faltaParaFechar(fm([])).join(), /Dia sem batida: 04\/01/); assert.match(F.faltaParaFechar(fm(cheio.slice(0, 3))).join(), /Faltam batidas/); assert.match(F.faltaParaFechar(fm([m('09:00'), ...cheio.slice(1)])).join(), /Batida a conferir/) }

// Rotas
global.fetch = async () => ({ ok: true, json: async () => ({ address: { road: 'Rua das Flores', city: 'Cidade' } }) }) // nunca consulta o mapa de verdade
const E = 'empresa-a', U = '11111111-1111-4111-a111-111111111111', M = '22222222-2222-4222-a222-222222222222', O = '33333333-3333-4333-a333-333333333333'
let usuario, aprova, chamadas, dados, rpc, enviados, assinados
const db = {
  auth: { getUser: async t => t === 'ok' ? { data: { user: { id: U } }, error: null } : { data: null, error: {} } },
  rpc: async (nome, a) => { chamadas.push({ rpc: nome, a }); return rpc },
  storage: { from: b => ({ upload: async (p, _b, o) => { enviados.push([b, p, o]); return { error: null } }, createSignedUrl: async (p, s) => { assinados.push(s); return { data: { signedUrl: 'url' }, error: null } } }) },
  from(tabela) {
    const c = { tabela, f: {} }; chamadas.push(c); const q = {}
    for (const k of ['select', 'order', 'limit', 'gte', 'lte', 'in', 'ilike', 'or', 'neq']) q[k] = () => q
    q.eq = (k, v) => { c.f[k] = v; return q }; q.is = q.eq
    q.insert = d => { c.insert = d; return q }; q.update = d => { c.update = d; return q }; q.upsert = d => { c.insert = d; return q }
    const um = async () => tabela === 'usuarios' ? { data: c.f.empresa_id && Array.isArray(dados.usuarios) ? null : usuario, error: null } : { data: Array.isArray(dados[tabela]) ? dados[tabela][0] : dados[tabela] ?? null, error: null }
    q.maybeSingle = um; q.single = um; q.then = (a, b) => Promise.resolve({ data: [].concat(dados[tabela] ?? []), error: null }).then(a, b); return q
  },
}
const cache = {}
function carregar(a) {
  if (cache[a]) return cache[a].exports
  const mod = cache[a] = { exports: {} }
  new Function('require', 'module', 'exports', compilar(a))(x => {
    if (x === 'next/server') return { NextResponse: { json: (body, o) => ({ body, status: o?.status || 200 }) } }
    if (x.endsWith('acessoUsuarioServer')) return { usuarioPodeAcaoServer: async p => { assert.equal(p.acaoId, 'rh.ponto.aprovar'); assert.equal(p.minimo, 'edicao'); return aprova } }
    if (x.endsWith('supabaseAdmin')) return { supabaseAdmin: db, usuarioDoTokenPara: t => db.auth.getUser(t) }
    if (x.endsWith('comprasServer')) return { autenticarCompras: async () => usuario }
    if (x.endsWith('rhAcessoServer')) return { acessoRHServer: async () => ({ consultar: aprova, editar: aprova }) }
    if (x.startsWith('@/lib/')) return carregar(x.slice(2) + '.ts')
    if (x.startsWith('./')) return carregar('lib/' + x.slice(2) + '.ts')
    return require(x)
  }, mod, mod.exports); return mod.exports
}
const rota = x => carregar(`app/api/${x}/route.ts`)
const req = (corpo, q = '', token = 'ok') => ({ headers: { get: k => k === 'authorization' ? 'Bearer ' + token : null }, nextUrl: { searchParams: new URLSearchParams(q) }, json: async () => corpo, formData: async () => { const f = new FormData(); for (const [k, v] of Object.entries(corpo || {})) f.set(k, v); return f } })
const parte = { id: O, rh_pessoa_id: O, usuario_id: U, desde: '2027-01-01', ativo: true, encerrado_em: null }
const zerar = () => { delete process.env.VERCEL_ENV; usuario = { id: U, nome: 'Teste', role: 'funcionario', empresa_id: E }; aprova = false; chamadas = []; enviados = []; assinados = []; dados = { rh_ponto_participantes: [parte] }; rpc = { data: { id: M, nsr: 7, rh_pessoa_id: O, marcado_em: '2027-01-04T10:30:00Z', local_situacao: 'fora', local_nome: 'Fábrica', distancia_m: 900 }, error: null } }
const jpg = new Blob([Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(3000)])], { type: 'image/jpeg' })
;(async () => {
  zerar(); let x = await rota('ponto').POST(req({ chave: M, lat: '-21.05', lng: '-49.68', precisao: '12.4', foto: jpg, marcado_em: '2020-01-01T00:00:00Z' }))
  assert.equal(x.status, 201, 'Fora do local também grava'); assert.equal(x.body.marcacao.foto, true)
  assert.deepEqual(Object.keys(chamadas.find(c => c.rpc).a).sort(), ['p_chave', 'p_empresa_id', 'p_justificativa', 'p_lat', 'p_lng', 'p_precisao', 'p_usuario_id'], 'Horário do celular nunca é repassado')
  assert.deepEqual(enviados[0].slice(0, 2), ['rh-ponto-fotos', `${E}/${O}/${M}.jpg`]); assert.equal(enviados[0][2].upsert, false)
  assert.equal(x.body.marcacao.endereco, 'Rua das Flores · Cidade'); assert.ok(chamadas.some(c => c.tabela === 'rh_ponto_evidencias' && c.update?.endereco))
  // Sem internet: vai só o tempo guardado e a diferença do relógio; quem calcula a hora é o banco.
  zerar(); x = await rota('ponto').POST(req({ chave: M, offline: '1', feita_em: '1000000', enviada_em: '4600000', justificativa: '  Esqueci de bater ' })); assert.equal(x.status, 201); let g = chamadas.find(c => c.rpc); assert.equal(g.rpc, 'rh_ponto_registrar'); assert.equal(g.a.p_guardada_seg, 3600); assert.equal(g.a.p_justificativa, 'Esqueci de bater'); assert.ok(g.a.p_relogio_dif_seg < -1e6)
  zerar(); assert.equal((await rota('ponto').POST(req({ chave: M, offline: '1', feita_em: '4600000', enviada_em: '1000000' }))).status, 422, 'relógio voltou'); assert.ok(!chamadas.some(c => c.rpc)); zerar(); assert.equal((await rota('ponto').POST(req({ chave: M, offline: '1' }))).status, 422)
  zerar(); rpc = { data: null, error: { message: 'PONTO_PRAZO' } }; assert.equal((await rota('ponto').POST(req({ chave: M, offline: '1', feita_em: '1', enviada_em: '2' }))).status, 422)
  // Teste: outra função, foto própria e nada na folha.
  zerar(); x = await rota('ponto').POST(req({ chave: M, teste: '1', foto: jpg, justificativa: 'x' })); assert.equal(x.status, 201); assert.equal(x.body.marcacao, undefined); assert.equal(x.body.teste.foto, true); assert.deepEqual(chamadas.filter(c => c.rpc).map(c => c.rpc), ['rh_ponto_testar']); assert.equal(chamadas.find(c => c.rpc).a.p_justificativa, undefined); assert.equal(enviados[0][1], `${E}/${O}/teste.jpg`)
  { const R = rota('ponto/justificativas'), corpo = { id: M, acao: 'enviar', motivo: 'atestado', inicio: J.hojeBrasil(), fim: J.hojeBrasil(), detalhe: 'Consulta médica' }
    zerar(); dados.rh_ponto_participantes = null; assert.equal((await R.POST(req(corpo))).status, 403)
    zerar(); dados.rh_ponto_participantes = { rh_pessoa_id: O }; assert.equal((await R.POST(req(corpo))).status, 201); let g = chamadas.find(c => c.insert).insert; assert.equal(g.usuario_id, U); assert.equal(g.rh_pessoa_id, O); assert.equal(g.situacao, undefined)
    zerar(); dados.rh_ponto_participantes = { rh_pessoa_id: O }; assert.equal((await R.POST(req({ ...corpo, path: `${E}/${M}/${M}.pdf` }))).status, 400, 'arquivo da pasta de outra pessoa')
    zerar(); dados.rh_justificativas = { id: M, usuario_id: O, arquivo_path: 'x' }; aprova = false; assert.equal((await R.GET(req(null, 'arquivo=' + M))).status, 404, 'atestado de outra pessoa'); assert.equal((await R.PATCH(req({ id: M, decisao: 'aceita' }))).status, 403)
    aprova = true; rpc = { data: {}, error: null }; assert.equal((await R.GET(req(null, 'arquivo=' + M))).status, 200); assert.equal((await R.PATCH(req({ id: M, decisao: 'recusada' }))).status, 400); assert.equal((await R.PATCH(req({ id: M, decisao: 'aceita' }))).status, 200)
    rpc = { data: null, error: { message: 'JUSTIFICATIVA_CONFLITO' } }; assert.equal((await R.PATCH(req({ id: M, decisao: 'aceita' }))).status, 409)
    dados.rh_justificativas = { id: M, usuario_id: U }; usuario = { ...usuario, role: 'funcionario' }; assert.equal((await R.PATCH(req({ id: M, decisao: 'aceita' }))).status, 403, 'a própria') }
  { const R = rota('ponto/ajustes'), c = { id: M, acao: 'pedir', data: '2026-12-28', hora: '07:30', motivo: 'Esqueci' }, ontem = new Date(Date.now() - 864e5).toISOString().slice(0, 10); c.data = ontem
    zerar(); dados.rh_ponto_participantes = { rh_pessoa_id: O }; assert.equal((await R.POST(req(c))).status, 201); let g = chamadas.find(x => x.insert).insert; assert.equal(g.situacao, undefined, 'pedido nunca nasce aceito'); assert.equal(g.rh_pessoa_id, O)
    zerar(); dados.rh_ponto_participantes = { rh_pessoa_id: O }; assert.equal((await R.POST(req({ ...c, data: '2099-01-01' }))).status, 400); assert.equal((await R.POST(req({ ...c, motivo: '' }))).status, 400)
    zerar(); dados.rh_ponto_participantes = { rh_pessoa_id: O }; dados.rh_ponto_folhas = { id: 'f' }; assert.equal((await R.POST(req(c))).status, 409, 'mês fechado')
    zerar(); aprova = false; dados.rh_ponto_participantes = { usuario_id: O }; assert.equal((await R.POST(req({ ...c, acao: 'incluir', pessoa: O }))).status, 403)
    aprova = true; g = await R.POST(req({ ...c, acao: 'incluir', pessoa: O })); assert.equal(g.status, 201); assert.equal(chamadas.find(x => x.insert).insert.situacao, 'aceita')
    const antes = usuario; usuario = { ...usuario, role: 'funcionario' }; dados.rh_ponto_participantes = { usuario_id: U }; assert.equal((await R.POST(req({ ...c, acao: 'incluir', pessoa: O }))).status, 403, 'o próprio ponto'); dados.rh_ponto_ajustes = { id: M, rh_pessoa_id: O, data: ontem }; assert.equal((await R.PATCH(req({ id: M, decisao: 'aceita' }))).status, 403); usuario = antes }
  { const R = rota('ponto/fechamento'), f = { id: M, usuario_id: O, rh_pessoa_id: O, mes: '2026-11', situacao: 'fechada', conteudo: { trabalhador: { cpf: '12345678900' } } }
    zerar(); aprova = false; dados.rh_ponto_folhas = f; assert.equal((await R.GET(req(null, 'folha=' + M))).status, 404, 'folha de outra pessoa'); assert.equal((await R.POST(req({ acao: 'conferir', id: M }))).status, 404); assert.equal((await R.POST(req({ acao: 'reabrir', id: M, motivo: 'corrigir' }))).status, 403)
    dados.rh_ponto_folhas = { ...f, usuario_id: U }; let r = await R.GET(req(null, 'folha=' + M)); assert.equal(r.status, 200); assert.equal(r.body.fechada.conteudo, undefined); assert.equal((await R.POST(req({ acao: 'conferir', id: M }))).status, 200); assert.equal((await R.POST(req({ acao: 'contestar', id: M, texto: 'x' }))).status, 400); assert.equal((await R.POST(req({ acao: 'contestar', id: M, texto: 'Dia 12 saiu errado' }))).status, 200)
    dados.rh_ponto_folhas = { ...f, usuario_id: U, assinada_em: 'x' }; assert.equal((await R.POST(req({ acao: 'conferir', id: M }))).status, 409)
    aprova = true; dados.rh_ponto_folhas = f; assert.equal((await R.POST(req({ acao: 'reabrir', id: M, motivo: '' }))).status, 400); assert.equal((await R.POST(req({ acao: 'assinada', id: M, path: `${E}/${M}/${M}.pdf` }))).status, 400, 'arquivo da pasta de outra pessoa'); assert.equal((await R.POST(req({ acao: 'fechar', mes: J.hojeBrasil().slice(0, 7) }))).status, 400, 'mês em andamento') }
  zerar(); dados.rh_ponto_testes = { usuario_id: O, foto_path: 'x' }; assert.equal((await rota('ponto/foto').GET(req(null, 'teste=' + O))).status, 404, 'foto do teste de outra pessoa')
zerar(); x = await rota('ponto').POST(req({ chave: M })); assert.equal(x.status, 201, 'Sem foto e sem GPS também grava'); assert.equal(x.body.marcacao.foto, false); assert.equal(chamadas.find(c => c.rpc).a.p_lat, null)
  zerar(); x = await rota('ponto').POST(req({ chave: M, foto: new Blob([Buffer.alloc(3000)]) })); assert.equal(x.body.marcacao.foto, false); assert.equal(enviados.length, 0)
  zerar(); dados.rh_ponto_evidencias = { foto_recebida_em: 'x' }; await rota('ponto').POST(req({ chave: M, foto: jpg })); assert.equal(enviados.length, 0, 'Foto não é trocada')
  zerar(); rpc = { data: null, error: { message: 'PONTO_SEM_PARTICIPANTE' } }; assert.equal((await rota('ponto').POST(req({ chave: M }))).status, 403)
  zerar(); assert.equal((await rota('ponto').GET(req(null, 'mes=2027-01'))).status, 200); assert.equal(chamadas.find(c => c.tabela === 'rh_ponto_participantes').f.usuario_id, U)
  zerar(); assert.equal((await rota('ponto').GET(req(null, 'mes=2027-13'))).status, 400)

  // Quem não aprova não vê equipe, foto nem folha dos outros.
  zerar(); assert.equal((await rota('ponto/equipe').GET(req(null))).status, 403)
  zerar(); assert.equal((await rota('ponto/decisao').POST(req({ marcacao_id: M, decisao: 'aprovada' }))).status, 403); assert.ok(!chamadas.some(c => c.insert))
  zerar(); dados.rh_ponto_marcacoes = { id: M, usuario_id: O }; dados.rh_ponto_evidencias = { foto_path: 'x' }; assert.equal((await rota('ponto/foto').GET(req(null, 'marcacao=' + M))).status, 404); assert.equal(assinados.length, 0)
  aprova = true; assert.equal((await rota('ponto/foto').GET(req(null, 'marcacao=' + M))).status, 200); assert.deepEqual(assinados, [60])
  aprova = false; dados.rh_ponto_marcacoes.usuario_id = U; assert.equal((await rota('ponto/foto').GET(req(null, 'marcacao=' + M))).status, 200)
  zerar(); dados.rh_ponto_participantes = [{ ...parte, usuario_id: O }]; assert.equal((await rota('ponto/espelho').GET(req(null, 'mes=2027-01&pessoa=' + O))).status, 404)
  zerar(); aprova = true; assert.equal((await rota('ponto/participantes').GET(req(null))).status, 403, 'Só o Master escolhe quem participa')

  // Decisão: previsto calculado no servidor, motivo obrigatório, ninguém decide a própria batida.
  const batida = { id: M, nsr: 1, rh_pessoa_id: O, usuario_id: O, data_local: DIA, marcado_em: `${DIA}T11:30:00Z`, local_situacao: 'na_empresa', local_nome: 'F', distancia_m: 1, rh_ponto_evidencias: { foto_recebida_em: 'x' } }
  const preparar = () => { zerar(); aprova = true; dados.rh_ponto_marcacoes = [{ ...batida }]; dados.rh_jornadas = [{ ...jornada, vigente_desde: '2026-12-01' }] }
  const futuro = Date.now; Date.now = () => Date.parse('2027-01-05T15:00:00Z'); const D0 = Date; global.Date = class extends D0 { constructor(...a) { super(...(a.length ? a : [D0.now()])) } }
  preparar(); x = await rota('ponto/decisao').POST(req({ marcacao_id: M, decisao: 'recusada', motivo: 'Não estava trabalhando', considerado_min: 1 })); assert.equal(x.status, 201)
  let ins = chamadas.find(c => c.insert); assert.equal(ins.tabela, 'rh_ponto_decisoes'); assert.equal(ins.insert.considerado_min, 450); assert.equal(ins.insert.empresa_id, E); assert.ok(!chamadas.some(c => c.update), 'A batida original não muda')
  preparar(); await rota('ponto/decisao').POST(req({ marcacao_id: M, decisao: 'aprovada' })); assert.equal(chamadas.find(c => c.insert).insert.considerado_min, 510)
  preparar(); assert.equal((await rota('ponto/decisao').POST(req({ marcacao_id: M, decisao: 'recusada', motivo: ' ' }))).status, 400)
  preparar(); dados.rh_ponto_marcacoes[0].usuario_id = U; assert.equal((await rota('ponto/decisao').POST(req({ marcacao_id: M, decisao: 'aprovada' }))).status, 403)
  preparar(); dados.rh_ponto_marcacoes[0].marcado_em = `${DIA}T10:30:00Z`; assert.equal((await rota('ponto/decisao').POST(req({ marcacao_id: M, decisao: 'aprovada' }))).status, 409)
  global.Date = D0; Date.now = futuro

  // Local do ponto
  zerar(); aprova = true; dados.rh_pessoas = { id: O }; dados.rh_ponto_locais = { id: M }
  assert.equal((await rota('rh/ponto-local').POST(req({ rh_pessoa_id: O, modo: 'empresa', local_id: M }))).status, 200)
  assert.equal((await rota('rh/ponto-local').POST(req({ rh_pessoa_id: O, modo: 'empresa' }))).status, 400)
  assert.equal((await rota('rh/ponto-local').POST(req({ acao: 'local', nome: 'Sede', latitude: '', longitude: '', raio_m: 150 }))).status, 400)
  assert.equal((await rota('rh/ponto-local').POST(req({ acao: 'local', nome: 'Sede', latitude: '-21', longitude: '-49', raio_m: 10 }))).status, 400)

  // Login exclusivo do ponto: papel restrito, desfeito se algo falhar, e nunca aprova.
  const novo = { rh_pessoa_id: O, login: 'jose.silva', senha: 'senha-de-teste' }
  let papel = 'atlas_ponto', apagados = [], pedido
  db.auth.admin = { createUser: async x => { pedido = x; return { data: { user: { id: M, role: papel } }, error: null } }, deleteUser: async i => { apagados.push(i); return { error: null } }, updateUserById: async (i, x) => { pedido = x; return { error: null } } }
  const prep = () => { zerar(); usuario.role = 'master'; dados.rh_ponto_participantes = null; dados.rh_pessoas = { id: O, tipo: 'funcionario' }; dados.usuarios = []; apagados = []; papel = 'atlas_ponto' }
  prep(); assert.equal((await rota('ponto/logins').POST(req(novo))).status, 201); assert.equal(pedido.role, 'atlas_ponto'); assert.ok(!chamadas.some(c => c.tabela === 'usuarios' && c.insert), 'Não vira usuário do Atlas')
  prep(); papel = 'authenticated'; assert.equal((await rota('ponto/logins').POST(req(novo))).status, 500); assert.deepEqual(apagados, [M])
  for (const x of [{ ...novo, senha: 'curta' }, { ...novo, login: 'José' }]) { prep(); assert.equal((await rota('ponto/logins').POST(req(x))).status, 400) }
  prep(); usuario.role = 'acesso_total'; assert.equal((await rota('ponto/logins').POST(req(novo))).status, 403)
  prep(); assert.equal((await rota('ponto/logins').PATCH(req({ acao: 'senha', usuario_id: M, senha: 'outra-senha' }))).status, 404, 'Não alcança usuário comum')
  prep(); dados.atlas_ponto_logins = { usuario_id: M }; assert.equal((await rota('ponto/logins').PATCH(req({ acao: 'desativar', usuario_id: M }))).status, 200); assert.ok(pedido.ban_duration)
  const comum = db.auth.getUser; db.auth.getUser = async () => ({ data: { user: { id: U, role: 'atlas_ponto' } }, error: null })
  const so = () => { zerar(); usuario = null; aprova = true; dados.atlas_ponto_logins = { empresa_id: E, rh_pessoas: { nome: 'José' } } }
  so(); assert.deepEqual((await rota('entrada').GET(req(null))).body, { ok: true, nome: 'José', sistema: false, chat: false, ponto: true })
  so(); assert.equal((await rota('ponto/equipe').GET(req(null))).status, 403); so(); assert.equal((await rota('ponto/participantes').GET(req(null))).status, 403); so(); assert.equal((await rota('ponto').GET(req(null, 'mes=2027-01'))).body.podeAprovar, false)
  so(); dados.atlas_ponto_logins = null; assert.equal((await rota('ponto').GET(req(null))).status, 401, 'Desativado perde o acesso na hora')
  db.auth.getUser = comum
  zerar(); dados.rh_ponto_participantes = null; assert.deepEqual((await rota('entrada').GET(req(null))).body, { ok: true, nome: 'Teste', sistema: true, chat: true, ponto: false }, 'Usuário atual continua com Atlas e Chat')

  // Sessão, homologação e isolamento por empresa em todas as rotas
  const gravam = [['ponto', { chave: M }], ['ponto/ciencia', {}], ['ponto/decisao', { marcacao_id: M, decisao: 'aprovada' }], ['ponto/participantes', { rh_pessoa_id: O, usuario_id: U }]]
  for (const [k, c] of gravam) { zerar(); usuario.role = 'master'; aprova = true; process.env.VERCEL_ENV = 'preview'; assert.equal((await rota(k).POST(req(c))).status, 423, k); zerar(); assert.equal((await rota(k).POST(req(c, '', 'ruim'))).status, 401, k); assert.equal(chamadas.length, 0) }
  for (const k of ['ponto', 'ponto/equipe', 'ponto/espelho', 'ponto/participantes', 'ponto/foto']) {
    zerar(); assert.equal((await rota(k).GET(req(null, '', 'ruim'))).status, 401, k); zerar(); usuario = null; assert.equal((await rota(k).GET(req(null))).status, 401, k)
    zerar(); usuario.role = 'master'; aprova = true; dados.rh_ponto_marcacoes = []; await rota(k).GET(req(null, 'marcacao=' + M))
    for (const c of chamadas.filter(c => c.tabela !== 'usuarios' && c.tabela !== 'empresas')) assert.equal(c.f.empresa_id, E, `${k} ${c.tabela}`)
  }
  delete process.env.VERCEL_ENV
  console.log('PASS: tolerância, limite diário, almoço, aprovação e recusa, local, foto, privacidade e isolamento por empresa.')
})().catch(e => { console.error(e); process.exitCode = 1 })
