// Hora extra e banco de horas: contas, rota e regras do banco na cópia vazia (PGlite). Dados fictícios; nada chega à produção.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const compilar = a => ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText
require.extensions['.ts'] = (m, a) => m._compile(compilar(a), a)
const H = require('../lib/rhBancoHoras.ts'), J = require('../lib/rhJornada.ts')
const u = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), E = u(1), E2 = u(2), RH = u(10), UA = u(11), UB = u(12), A = u(21), B = u(22)

// Contas
const d = (data, situacao, saldo, x = {}) => ({ data, situacao, previsto: 480, trabalhado: 480 + (saldo || 0), saldo, esperadas: [], itens: [], ...x })
assert.deepEqual(H.somarDias([d('a', 'ok', 60), d('b', 'falta', -480), d('c', 'pendente', null, { trabalhado: 510 }), d('d', 'ok', 20, { a_validar: true }), d('e', 'sem_marcacao', null), d('f', 'andamento', null)]), { confirmado: -420, a_validar: 50, dias_a_validar: 2, dias_a_resolver: 1 })
const mes = (m, c) => ({ mes: m, fechada: false, confirmado: c, a_validar: 0, dias_a_validar: 0, dias_a_resolver: 0 }), L = (tipo, e, b, competencia = '2026-11', x = {}) => ({ id: tipo, tipo, extra_min: e, banco_min: b, competencia, data_folga: null, estorno_de: null, ...x })
let s = H.saldoBanco([mes('2026-11', 300)], [L('para_banco', -200, 200), L('folga', 0, -50), L('para_extra', 30, -30), L('pagamento', -100, 0)])
assert.deepEqual([s.extra, s.banco, s.pago, s.folga], [30, 120, 100, 50]); assert.equal(s.extra + s.banco + s.pago + s.folga, 300, 'nenhum minuto some')
s = H.saldoBanco([mes('2026-11', 300)], [L('pagamento', -100, 0), L('estorno', 100, 0)]); assert.deepEqual([s.extra, s.pago], [300, 0])
s = H.bancoDoMes([mes('2026-11', 60), mes('2026-12', 40)], [L('pagamento', -60, 0), L('pagamento', -40, 0, '2026-12')], '2026-11'); assert.deepEqual([s.ate_o_mes, s.pago, s.extra, s.lancamentos.length], [60, 60, 0, 1], 'a folha de novembro não muda com o pagamento de dezembro')
assert.deepEqual(H.mesesEntre('2026-11', '2027-02'), ['2026-11', '2026-12', '2027-01', '2027-02'])
s = H.resumoPeriodo([d('2026-11-02', 'ok', 30), d('2026-11-03', 'ok', -10), d('2026-11-04', 'falta', -480, { trabalhado: 0 }), d('2026-12-01', 'ok', 99)], '2026-11-01', '2026-11-30'); assert.deepEqual([s.a_mais, s.a_menos, s.saldo, s.faltas], [30, 490, -460, 1])

;(async () => {
  const mig = fs.readFileSync('supabase/migrations/20261229140000_ponto_banco_horas_v1.sql', 'utf8'), feitas = ['20261229040000_ponto_justificativa_offline_teste_v1', '20261229050000_ponto_justificar_falta_v1', '20261229060000_ponto_fechamento_v1'].map(x => fs.readFileSync(`supabase/migrations/${x}.sql`, 'utf8'))
  const b = await require('../lib/testador/bancoPostgres.ts').criarBancoPostgres([...feitas, mig, mig]), sql = b.sql, um = async x => (await sql(x))[0]
  await sql('set session_replication_role=replica')
  for (const [e, n] of [[E, 'Empresa Um'], [E2, 'Empresa Dois']]) await sql(`insert into empresas(id,nome,slug) values('${e}','${n}','${n.slice(-3)}')`)
  for (const [i, n] of [[RH, 'Rosa'], [UA, 'Ana'], [UB, 'Bia']]) { await sql(`insert into auth.users(id) values('${i}')`); await sql(`insert into usuarios(id,nome,email,role,empresa_id) values('${i}','${n}','${n}@x.invalid','funcionario','${E}')`) }
  let nsr = 0
  for (const [p, n, us] of [[A, 'Ana', UA], [B, 'Bia', UB]]) {
    await sql(`insert into rh_pessoas(id,empresa_id,nome,tipo) values('${p}','${E}','${n}','funcionario')`)
    await sql(`insert into rh_ponto_participantes(empresa_id,rh_pessoa_id,usuario_id,desde) values('${E}','${p}','${us}','2026-11-01')`)
    await sql(`insert into rh_jornadas(empresa_id,rh_pessoa_id,vigente_desde,dias,tolerancia_min,criado_por_nome) values('${E}','${p}','2026-01-01','${JSON.stringify(J.semanaPadrao('07:30', '17:30', 96))}',5,'RH')`)
  }
  const cols = (await sql(`select column_name c from information_schema.columns where table_name='rh_ponto_marcacoes'`)).map(x => x.c)
  // Batida e aprovação: a hora a mais só vira saldo depois de aprovada.
  const bater = async (p, us, data, horas, aprovar) => { for (const h of horas) { const id = u(1000 + ++nsr); await sql(`insert into rh_ponto_marcacoes(id,empresa_id,rh_pessoa_id,usuario_id,nsr,marcado_em,data_local,local_situacao${cols.includes('chave') ? ',chave' : ''}) values('${id}','${E}','${p}','${us}',${nsr},'${data}T${h}:00-03:00','${data}','na_empresa'${cols.includes('chave') ? `,'${id}'` : ''})`); await sql(`insert into rh_ponto_evidencias(empresa_id,marcacao_id,foto_recebida_em) values('${E}','${id}',now())`)
    if (aprovar && h === horas[3]) await sql(`insert into rh_ponto_decisoes(empresa_id,marcacao_id,decisao,considerado_min,decidido_por_id,decidido_por_nome) values('${E}','${id}','aprovada',${Number(h.slice(0, 2)) * 60 + Number(h.slice(3))},'${RH}','Rosa')`) } }
  await bater(A, UA, '2026-11-03', ['07:30', '12:00', '13:36', '19:30'], true) // +2h
  await bater(A, UA, '2026-12-01', ['07:30', '12:00', '13:36', '18:30'], true) // +1h, outro mês
  await bater(A, UA, '2026-12-02', ['07:30', '12:00', '13:36', '18:00'], false) // +30min a validar
  await bater(B, UB, '2026-11-03', ['07:30', '12:00', '13:36', '18:30'], true) // +1h
  await sql('set session_replication_role=origin')

  // Rotas sobre as tabelas de verdade
  let eu = RH, aprova = true, papel = 'funcionario', enviados = []
  const cliente = b.cliente(null), db = { ...cliente, storage: { from: () => ({ createSignedUploadUrl: async p => ({ data: { path: p, token: 't' }, error: null }), list: async (_, o) => ({ data: enviados.includes(o.search) ? [{ name: o.search }] : [], error: null }), createSignedUrl: async p => ({ data: { signedUrl: 'x/' + p }, error: null }) }) } }
  const cache = {}, carregar = a => { if (cache[a]) return cache[a].exports; const m = cache[a] = { exports: {} }
    new Function('require', 'module', 'exports', compilar(a))(x => {
      if (x === 'next/server') return { NextResponse: { json: (body, o) => ({ body, status: o?.status || 200 }) } }
      if (x.endsWith('acessoUsuarioServer')) return { usuarioPodeAcaoServer: async () => aprova }
      if (x.endsWith('supabaseAdmin')) return { supabaseAdmin: db, usuarioDoTokenPara: async t => t ? { data: { user: { id: eu, app_metadata: {} } }, error: null } : { data: null, error: {} } }
      if (x.endsWith('comprasServer') || x.endsWith('rhAcessoServer')) return {}
      if (x.startsWith('@/lib/')) return carregar(x.slice(2) + '.ts'); if (x.startsWith('./')) return carregar('lib/' + x.slice(2) + '.ts'); return require(x)
    }, m, m.exports); return m.exports }
  const R = carregar('app/api/ponto/banco/route.ts'), req = (corpo, q = '', token = 'ok') => ({ headers: { get: k => k === 'authorization' && token ? 'Bearer ' + token : null }, nextUrl: { searchParams: new URLSearchParams(q) }, json: async () => corpo })
  const ver = async p => (await R.GET(req(null, 'pessoa=' + p))).body, saldo = async p => { const x = (await ver(p)).saldo; return [x.extra, x.banco] }
  let k = 5000; const lancar = (acao, itens, x = {}) => R.POST(req({ acao, competencia: '2026-12', holerite: true, pessoas: itens.map(([pessoa, minutos, id]) => ({ id: id || u(++k), pessoa, minutos })), ...x }))
  const hoje = J.hojeBrasil(), extratoA = await ver(A)
  assert.deepEqual([extratoA.saldo.extra, extratoA.saldo.banco, extratoA.saldo.a_validar], [180, 0, 30], 'soma os meses e separa o que falta validar'); assert.deepEqual(extratoA.meses.slice(0, 2).map(m => m.confirmado), [120, 60])

  // Pagamento em lote: cada pessoa inteira ou nada; quem passa do saldo não atrapalha.
  assert.equal((await lancar('pagar', [[A, 10]], { holerite: false })).status, 400, 'sem confirmar o holerite não paga')
  let r = await lancar('pagar', [[A, 60], [B, 61]]); assert.deepEqual(r.body.resultado.map(x => x.ok), [true, false]); assert.match(r.body.resultado[1].erro, /saldo confirmado/); assert.deepEqual([await saldo(A), await saldo(B)], [[120, 0], [60, 0]])
  assert.equal((await lancar('pagar', [[A, 1], [A, 1]])).status, 400); assert.equal((await lancar('pagar', [[A, 1.5]])).body.resultado[0].ok, false); assert.equal((await lancar('pagar', [[A, 1]], { competencia: '2099-01' })).status, 400)
  // Cliques ao mesmo tempo: dois pedidos diferentes de 100 em 120 só deixam passar um; o mesmo pedido repetido grava uma vez.
  r = await Promise.all([lancar('pagar', [[A, 100]]), lancar('pagar', [[A, 100]])]); assert.deepEqual(r.map(x => x.body.resultado[0].ok).sort(), [false, true]); assert.deepEqual(await saldo(A), [20, 0])
  const mesma = u(++k); r = await Promise.all([lancar('pagar', [[A, 5, mesma]]), lancar('pagar', [[A, 5, mesma]])]); assert.ok(r.every(x => x.body.resultado[0].ok)); assert.deepEqual(await saldo(A), [15, 0]); assert.match((await lancar('pagar', [[A, 6, mesma]])).body.resultado[0].erro, /já foi usado/)
  // Transferência ida e volta, sem criar nem perder minuto.
  await lancar('para_banco', [[B, 45]]); assert.deepEqual(await saldo(B), [15, 45]); assert.equal((await lancar('pagar', [[B, 20]])).body.resultado[0].ok, false, 'o que foi para o banco não é pago direto')
  await lancar('para_extra', [[B, 10]]); assert.deepEqual(await saldo(B), [25, 35]); assert.equal((await lancar('para_extra', [[B, 36]])).body.resultado[0].ok, false)
  // Folga: só com o dia lançado como folga, uma vez.
  const folga = { data: '2026-12-10' }; assert.match((await lancar('folga', [[B, 30]], folga)).body.resultado[0].erro, /Lance primeiro a folga/)
  await sql(`insert into rh_afastamentos(empresa_id,rh_pessoa_id,tipo,inicio,fim,lote_id) values('${E}','${B}','folga','2026-12-10','2026-12-10','${u(900)}')`)
  r = await lancar('folga', [[B, 30]], folga); assert.equal(r.body.resultado[0].ok, true); assert.deepEqual(await saldo(B), [25, 5]); assert.match((await lancar('folga', [[B, 5]], folga)).body.resultado[0].erro, /já foi baixada/)
  // Estorno: lançamento contrário, uma vez só, com motivo. O original fica.
  const lf = r.body.resultado[0].id, est = (lancamento, motivo = 'Lançado errado') => R.POST(req({ acao: 'estornar', id: u(++k), lancamento, motivo }))
  assert.equal((await est(lf, 'x')).status, 409); assert.equal((await est(lf)).status, 200); assert.equal((await est(lf)).status, 200); assert.deepEqual(await saldo(B), [25, 35], 'estornar duas vezes não soma duas vezes')
  const tb = (await ver(B)).lancamentos.find(l => l.tipo === 'para_banco'); assert.equal((await est(tb.id)).status, 409, 'transferência já usada'); assert.equal((await ver(B)).lancamentos.length, 4)
  await assert.rejects(sql('update rh_banco_horas_lancamentos set extra_min=-1'), /não pode ser alterado/); await assert.rejects(sql('delete from rh_banco_horas_lancamentos'), /não pode ser alterado/)

  // Quem vê e quem lança
  eu = UA; aprova = false; const meu = (await R.GET(req(null))).body; assert.equal(meu.saldo.extra, 15); assert.ok(meu.lancamentos.every(l => l.criado_por_nome === 'Rosa'))
  for (const q of ['pessoa=' + B, 'equipe=1', 'inicio=2026-11-01&fim=2026-11-30']) assert.equal((await R.GET(req(null, q))).status, 403, q); assert.equal((await lancar('pagar', [[A, 1]])).status, 403)
  const pagoA = meu.lancamentos.find(l => l.tipo === 'pagamento'); r = await R.GET(req(null, 'recibo=' + pagoA.id)); assert.deepEqual([r.status, r.body.lancamento.extra_antes, r.body.trabalhador.nome], [200, 180, 'Ana']); assert.equal((await R.GET(req(null, 'recibo=' + tb.id))).status, 404, 'recibo de outra pessoa')
  aprova = true; assert.match((await lancar('pagar', [[A, 1]])).body.resultado[0].erro, /Outra pessoa precisa lançar/); assert.equal((await est(pagoA.id)).status, 403)
  assert.equal((await R.GET(req(null, '', ''))).status, 401); eu = RH; process.env.VERCEL_ENV = 'preview'; assert.equal((await lancar('pagar', [[A, 1]])).status, 423); delete process.env.VERCEL_ENV

  // Recibo assinado: só da pasta da pessoa e só se o arquivo chegou.
  const arq = u(77) + '.pdf', guardar = path => R.POST(req({ acao: 'assinado', lancamento: pagoA.id, path })); assert.equal((await guardar(`${E}/${B}/${arq}`)).status, 400); assert.equal((await guardar(`${E}/${A}/${arq}`)).status, 409); enviados.push(arq); assert.equal((await guardar(`${E}/${A}/${arq}`)).status, 200)
  assert.equal((await ver(A)).lancamentos.find(l => l.id === pagoA.id).tem_recibo, true); assert.equal((await um('select titulo from rh_documentos')).titulo, 'Recibo de horas assinado 12/2026')

  // Mês fechado vale pela cópia; o relatório lê a mesma cópia.
  const P = carregar('lib/rhPontoServer.ts'), pA = (await P.pessoasDoPonto(E)).find(x => x.rh_pessoa_id === A), nov = await P.folhaDaPessoa(E, pA, '2026-11'); nov.resumo.saldo = 125
  await sql(`insert into rh_ponto_folhas(id,empresa_id,rh_pessoa_id,usuario_id,mes,versao,conteudo,codigo,fechada_por_nome) values('${u(501)}','${E}','${A}','${UA}','2026-11',1,'${JSON.stringify({ folha: nov })}','abc','RH')`)
  assert.deepEqual(await saldo(A), [20, 0]); assert.equal((await ver(A)).meses[0].fechada, true)
  r = (await R.GET(req(null, 'inicio=2026-11-01&fim=2026-11-30'))).body; const la = r.linhas.find(l => l.nome === 'Ana'); assert.deepEqual([r.empresa, r.linhas.length, la.a_mais, la.pago, la.extra], ['Empresa Um', 2, 120, 0, 20]); assert.equal((await R.GET(req(null, 'inicio=2026-11-01&fim=2028-11-30'))).status, 400)
  assert.equal((await R.GET(req(null, `inicio=2026-12-01&fim=${hoje}`))).body.linhas.find(l => l.nome === 'Ana').pago, 165)
  // Hora a menos reduz o que dá para pagar.
  await sql(`insert into rh_afastamentos(empresa_id,rh_pessoa_id,tipo,inicio,fim,lote_id) values('${E}','${B}','falta','2026-11-04','2026-11-04','${u(901)}')`); assert.deepEqual(await saldo(B), [25 - 504, 35]); assert.equal((await lancar('folga', [[B, 1]], folga)).body.resultado[0].ok, false, 'banco não é gasto com o total negativo')
  // Outra empresa não alcança
  await sql(`update usuarios set empresa_id='${E2}' where id='${RH}'`); assert.equal((await R.GET(req(null, 'pessoa=' + A))).status, 404); assert.equal((await est(pagoA.id)).status, 404); assert.equal((await lancar('pagar', [[A, 1]])).body.resultado[0].ok, false)
  await assert.rejects(sql(`select rh_banco_horas_lancar('${E2}','${u(++k)}','${A}','pagamento',1,'2026-12',null,null,999,true,'${RH}','x')`), /BANCO_PESSOA/)
  for (const x of ['anon', 'authenticated']) for (const t of ['rh_banco_horas_lancamentos', 'rh_banco_horas_recibos']) assert.equal((await um(`select has_table_privilege('${x}','public.${t}','select') p`)).p, false)
  assert.equal((await um(`select has_table_privilege('service_role','public.rh_banco_horas_lancamentos','insert') p`)).p, false, 'só a função grava'); assert.equal((await um(`select bool_or(has_function_privilege('authenticated',oid,'execute')) p from pg_proc where proname like 'rh_banco_horas_%'`)).p, false)
  await b.fechar(); console.log('PASS: hora extra e banco de horas — saldo, lote, transferência, folga, estorno, recibo, relatório e isolamento')
})().catch(e => { console.error(e); process.exitCode = 1 })
