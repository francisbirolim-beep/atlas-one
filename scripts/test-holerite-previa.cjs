// Prévia do holerite: a conta (INSS, imposto de renda, descanso) e o caminho da comissão até a emissão, sobre a cópia vazia do banco.
require('./testador/gerarPacote.cjs')
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, a)
const H = require('../lib/holeriteCalculo.ts'), T = H.TABELAS[0]
// Dezembro/2026: 4 domingos + Natal. Abril/2026: 4 domingos + Sexta-feira Santa (dia 3) + Tiradentes. Novembro: 5 domingos (15 e 1 inclusos) + 2 e 20.
assert.deepEqual(H.diasDoMes('2026-12'), { descansos: 5, uteis: 26 }); assert.deepEqual(H.diasDoMes('2026-04'), { descansos: 6, uteis: 24 }); assert.deepEqual(H.diasDoMes('2026-11'), { descansos: 7, uteis: 23 }); assert.deepEqual(H.diasDoMes('2027-01'), { descansos: 6, uteis: 25 })
assert.deepEqual(H.diasDoMes('2026-12', 1, 1), { descansos: 6, uteis: 25 }, 'feriado da cidade')
assert.equal(H.inss(162100, T), 12158); assert.equal(H.inss(259615, T), 20934); assert.equal(H.inss(847555, T), H.inss(2000000, T), 'teto'); assert.equal(H.inss(847555, T), 98809)
// Imposto de renda: até R$ 5.000 zera; entre 5.000 e 7.350 reduz; acima, tabela cheia.
assert.equal(H.irrf(500000, H.inss(500000, T), 0, T).valor, 0); assert.equal(H.irrf(735000, H.inss(735000, T), 0, T).valor, Math.round((735000 - H.inss(735000, T)) * 0.275 - 90873))
const seis = H.irrf(600000, H.inss(600000, T), 0, T), baseSeis = 600000 - H.inss(600000, T); assert.equal(seis.base, baseSeis); assert.equal(seis.valor, Math.round(baseSeis * 0.275 - 90873 - (97862 - 0.133145 * 600000)))
assert.ok(H.irrf(600000, H.inss(600000, T), 2, T).valor < seis.valor, 'dependente diminui')
const exemplo = H.calcularHolerite({ competencia: '2026-12', salario: 200000, admissao: '2026-12-01', dependentes: 0, feriadosLocais: 0, comissao: 50000 })
assert.deepEqual(exemplo.itens.map(i => i.valor), [2000, 500, 96.15, 209.34, 0]); assert.equal(exemplo.liquido, 2386.81); assert.equal(exemplo.valores.fgts, 207.69); assert.deepEqual(exemplo.avisos, [])
assert.equal(H.calcularHolerite({ competencia: '2026-12', salario: 300000, admissao: '2026-12-16', dependentes: 0, feriadosLocais: 0, comissao: 0 }).itens[0].valor, 1500, 'entrou no dia 16: 15 dias')
assert.match(H.calcularHolerite({ competencia: '2027-01', salario: 200000, dependentes: 0, feriadosLocais: 0, comissao: 0 }).avisos[0], /tabela.*2026/); assert.throws(() => H.calcularHolerite({ competencia: '2025-12', salario: 1, dependentes: 0, feriadosLocais: 0, comissao: 0 }))
// Cópia do WhatsApp na central: fica a do Atlas, com o número da confirmação; mensagem igual mandada de propósito continua.
const { manterMensagemDoAtlas: eco } = require('../lib/atlasChatEco.ts')
assert.deepEqual(eco([{ id: 'a', direcao: 'saida', texto: 'Oi', whatsapp_message_id: null }, { id: 'b', direcao: 'saida', texto: 'Ana diz:\nOi', whatsapp_message_id: 'W1' }, { id: 'c', direcao: 'saida', texto: 'Oi', whatsapp_message_id: 'W2' }, { id: 'd', direcao: 'entrada', texto: 'Oi', whatsapp_message_id: 'W3' }], [{ dados: { mensagem_id: 'a', whatsapp_message_id: 'W1' } }]).map(m => m.id + ':' + m.whatsapp_message_id), ['a:W1', 'c:W2', 'd:W3'])

const { criarBancoPostgres } = require('../lib/testador/bancoPostgres.ts'), { criarAtlas } = require('../lib/testador/atlas.gerado.js'), nextServer = require('next/server')
;(async () => {
  const banco = await criarBancoPostgres(), adm = banco.cliente(null), id = banco.novoId, E = id()
  let eu = { id: id(), nome: 'MASTER', role: 'master', empresa_id: E }
  const v1 = id()
  const por = async (t, d) => { const r = await adm.from(t).insert(d).select('*'); if (r.error) throw Error(t + ': ' + r.error.message); return r.data }
  const ler = async (t, f = {}) => { let q = adm.from(t).select('*'); for (const k in f) q = q.eq(k, f[k]); const r = await q; if (r.error) throw Error(r.error.message); return r.data }
  await banco.sql('set session_replication_role = replica')
  await por('empresas', [{ id: E, nome: 'E', slug: 'e' }])
  await banco.sql(`insert into auth.users(id) values ('${eu.id}'),('${v1}')`)
  await por('usuarios', [{ ...eu, email: 'a@t.invalid' }, { id: v1, nome: 'ANA', role: 'funcionario', empresa_id: E, email: 'b@t.invalid' }])
  const [ana] = await por('rh_pessoas', { empresa_id: E, nome: 'ANA', tipo: 'funcionario', ativo: true, usuario_id: v1, salario_base: 2000, data_admissao: '2026-01-05' })
  const [cli] = await por('clientes', { empresa_id: E, nome: 'C' })
  const vender = async (data, valor) => {
    const g = id(), [o] = await por('obras', { empresa_id: E, cliente_id: cli.id, nome: 'OBRA' }), [q] = await por('orcamentos', { id: g, revisao_grupo_id: g, empresa_id: E, cliente_id: cli.id, cliente_nome: 'C', tipo_esquadria: 'outro', obra_id: o.id, vendedor_id: v1, data_venda: data, valor_estimado: valor })
    await por('vendas_obras', { empresa_id: E, orcamento_id: q.id, cliente_id: cli.id, obra_id: o.id, valor_venda: valor, confirmado_em: data + 'T15:00:00Z', confirmado_por_id: eu.id })
  }
  await banco.sql('set session_replication_role = origin')
  const atlas = criarAtlas({ trocas: {
    'lib/supabase.ts': { supabase: adm }, 'lib/supabaseAdmin.ts': { supabaseAdmin: adm }, 'lib/auth.ts': {}, 'lib/tenantServer.ts': { autenticarTenant: async () => eu }, 'lib/comprasServer.ts': { autenticarCompras: async () => eu },
    'lib/acessoUsuarioServer.ts': { usuarioPodeAcaoServer: async () => true, usuarioTemDelegacaoExplicitaServer: async () => true }, 'lib/nfEntradaAcessoServer.ts': {}, 'lib/financeiroTelasPermissao.ts': {}, 'lib/comprasPermissoesServer.ts': {}, 'lib/upload.ts': {}, 'lib/ai/aprendizadoAtlas.ts': {},
  }, externos: { 'next/server': nextServer } })
  const chama = async (arq, metodo, c, q = '') => { const r = await atlas(`app/api/${arq}/route.ts`)[metodo](new nextServer.NextRequest('http://t/api' + q, metodo === 'GET' ? {} : { method: metodo, body: JSON.stringify(c) })); return { status: r.status, ...(await r.json()) } }
  const previa = (mais = {}) => chama('rh/holerites/previa', 'POST', { rh_pessoa_id: ana.id, competencia: '2026-12', dependentes: 0, feriadosLocais: 0, comissaoSimulada: null, ...mais })
  const { fecharComissoesDoMes: fechar } = atlas('lib/comissaoFechamento.ts')
  let p = await previa(); assert.equal(p.status, 200, p.error); assert.equal(p.itens.length, 3, 'sem comissão: salário, INSS e IR')
  assert.equal((await chama('rh/comissao', 'POST', { rh_pessoa_id: ana.id, acao: 'forma', noHolerite: true })).status, 409, 'sem comissão definida')
  assert.equal((await chama('rh/comissao', 'POST', { rh_pessoa_id: ana.id, mes: '2026-12', modo: 'faixa_total', faixas: [{ deCentavos: 0, ateCentavos: null, bps: 50 }], diaPagamento: 13 })).status, 200)
  await vender('2026-12-10', 100000)
  p = await previa(); assert.equal(p.itens.length, 3); assert.match(p.avisos[0], /paga separada/)
  assert.equal((await chama('rh/comissao', 'POST', { rh_pessoa_id: ana.id, acao: 'forma', noHolerite: true })).status, 200)
  p = await previa(); assert.equal(p.calculo.comissao, 'pendente'); assert.deepEqual(p.itens.map(i => i.valor), [2000, 500, 96.15, 209.34, 0], 'venda do mês já aparece na prévia'); assert.match(p.avisos[0], /não foi aprovada/)
  assert.equal((await ler('rh_holerites')).length, 0, 'prévia não grava')
  const holerite = (q, situacao, mais = {}) => ({ rh_pessoa_id: ana.id, competencia: '2026-12', empresa_nome: 'E', salario_base: 2000, itens: q.itens, calculo: q.calculo, situacao, conferido: true, ...mais })
  assert.match((await chama('rh/holerites', 'POST', holerite(p, 'emitido'))).error, /Aprove a comissão/)
  const s = await previa({ comissaoSimulada: 1000 }); assert.equal(s.calculo.comissao, 'simulada'); assert.equal((await chama('rh/holerites', 'POST', holerite(s, 'emitido'))).status, 400); assert.equal((await chama('rh/holerites', 'POST', holerite(s, 'rascunho'))).status, 201)
  // Aprovar não gera conta a pagar.
  await fechar(E, '2026-12'); const [ap] = await ler('comercial_apuracoes_comissao'), ok = await chama('comercial/comissoes', 'POST', { acao: 'aprovar_apuracao', id: ap.id, confirmo: true })
  assert.equal(ok.status, 200, ok.error); assert.equal(ok.contaGerada, false); assert.equal((await ler('financeiro_contas_pagar')).length, 0)
  p = await previa(); assert.equal(p.calculo.comissao, 'aprovada'); assert.deepEqual(p.calculo.apuracaoIds, [ap.id])
  const ras = await chama('rh/holerites', 'POST', holerite(p, 'rascunho')); assert.equal((await ler('comercial_apuracoes_comissao'))[0].holerite_id, null, 'rascunho não reserva')
  const em = await chama('rh/holerites', 'PATCH', holerite(p, 'emitido', { id: ras.id })); assert.equal(em.status, 200, em.error); assert.equal((await ler('comercial_apuracoes_comissao'))[0].holerite_id, ras.id)
  const dup = await chama('rh/holerites', 'POST', holerite(p, 'emitido')); assert.equal(dup.status, 409, 'a mesma comissão não sai em dois holerites'); assert.equal((await ler('rh_holerites', { situacao: 'emitido' })).length, 1); assert.equal((await ler('comercial_apuracoes_comissao'))[0].holerite_id, ras.id, 'a reserva certa continua')
  p = await previa(); assert.equal(p.itens.length, 3, 'comissão já paga não volta'); p = await previa({ competencia: '2027-01' }); assert.equal(p.itens.length, 3)
  // Direto para emitido também reserva; quem volta para "separada" gera conta.
  await vender('2027-01-10', 200000); await fechar(E, '2027-01'); const jan = (await ler('comercial_apuracoes_comissao', { competencia: '2027-01' }))[0]
  await chama('comercial/comissoes', 'POST', { acao: 'aprovar_apuracao', id: jan.id, confirmo: true }); p = await previa({ competencia: '2027-01' }); assert.equal(p.itens[1].valor, 1000)
  assert.equal((await chama('rh/holerites', 'POST', holerite(p, 'emitido', { competencia: '2027-01' }))).status, 201); assert.equal((await ler('rh_holerites', { situacao: 'emitido' })).length, 2)
  await chama('rh/comissao', 'POST', { rh_pessoa_id: ana.id, acao: 'forma', noHolerite: false }); await vender('2027-02-10', 100000); await fechar(E, '2027-02'); const fev = (await ler('comercial_apuracoes_comissao', { competencia: '2027-02' }))[0]
  assert.equal((await chama('comercial/comissoes', 'POST', { acao: 'aprovar_apuracao', id: fev.id, confirmo: true })).status, 422, 'separada pede vencimento'); assert.equal((await chama('comercial/comissoes', 'POST', { acao: 'aprovar_apuracao', id: fev.id, confirmo: true, vencimento: '2027-03-13' })).contaGerada, true); assert.equal((await ler('financeiro_contas_pagar')).length, 1)
  assert.equal((await previa({ dependentes: 99 })).status, 400); assert.equal((await previa({ rh_pessoa_id: id() })).status, 404)
  console.log('OK prévia do holerite e comissão no holerite'); process.exit(0)
})().catch(e => { console.error(e); process.exit(1) })
