// Prêmio por linha e comissão de parceiro: código real sobre a cópia vazia do banco em memória.
require('./testador/gerarPacote.cjs')
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, a)
const P = require('../lib/comissaoPagamento.ts')
assert.equal(P.proximoDiaSemana('2026-12-23', 5), '2026-12-25'); assert.equal(P.proximoDiaSemana('2026-12-25', 5), '2027-01-01', 'recebeu na sexta, paga na outra'); assert.equal(P.proximoDiaSemana('2026-12-26', 5), '2027-01-01')
const L = new Set(['a']); assert.equal(P.valorDasLinhas([{ linha_id: 'a', preco_total: 600 }, { linha_id: 'b', preco_total: 400 }], 900, L), 54000, 'desconto repartido'); assert.equal(P.valorDasLinhas(null, 900, L), 0)
assert.equal(P.valorPremio(4999999, 5000000, 20000, true), 0); assert.equal(P.valorPremio(12000000, 5000000, 20000, false), 20000); assert.equal(P.valorPremio(12000000, 5000000, 20000, true), 40000)
const { criarBancoPostgres } = require('../lib/testador/bancoPostgres.ts'), { criarAtlas } = require('../lib/testador/atlas.gerado.js'), nextServer = require('next/server')
// Depois de publicada, a tabela já vem na cópia do banco.
const jaTem = require('node:zlib').gunzipSync(Buffer.from(require('../lib/testador/esquema.json').gz, 'base64')).toString().includes('comercial_extras_apurados')
;(async () => {
  const banco = await criarBancoPostgres(jaTem ? [] : [fs.readFileSync(__dirname + '/../supabase/migrations/20261226170000_premios_e_rt_parceiros_v1.sql', 'utf8')]), adm = banco.cliente(null), id = banco.novoId, E = id(), OUTRA = id()
  let eu = { id: id(), nome: 'MASTER', role: 'master', empresa_id: E }
  const v1 = id(), v2 = id(), master = eu
  const por = async (t, d) => { const r = await adm.from(t).insert(d).select('*'); if (r.error) throw Error(t + ': ' + r.error.message); return r.data }
  const ler = async (t, f = {}) => { let q = adm.from(t).select('*'); for (const k in f) q = q.eq(k, f[k]); const r = await q; if (r.error) throw Error(r.error.message); return r.data }
  await banco.sql('set session_replication_role = replica')
  await por('empresas', [{ id: E, nome: 'E', slug: 'e' }, { id: OUTRA, nome: 'O', slug: 'o' }])
  await banco.sql(`insert into auth.users(id) values ('${eu.id}'),('${v1}'),('${v2}')`)
  await por('usuarios', [{ ...eu, email: 'a@t.invalid' }, { id: v1, nome: 'ANA', role: 'funcionario', empresa_id: E, email: 'b@t.invalid' }, { id: v2, nome: 'BIA', role: 'funcionario', empresa_id: E, email: 'c@t.invalid' }])
  const [ana] = await por('rh_pessoas', { empresa_id: E, nome: 'ANA', tipo: 'funcionario', ativo: true, usuario_id: v1 }), [bia] = await por('rh_pessoas', { empresa_id: E, nome: 'BIA', tipo: 'funcionario', ativo: true })
  const [cli] = await por('clientes', { empresa_id: E, nome: 'C' })
  const [l1] = await por('linhas', { nome: 'ECONOMICA' }), [l2] = await por('linhas', { nome: 'ALTA' })
  const [benAna] = await por('comercial_beneficiarios', { empresa_id: E, tipo: 'vendedor', categoria: 'funcionario', nome: 'ANA', usuario_id: v1, rh_pessoa_id: ana.id, criado_por: eu.id })
  const [arq] = await por('comercial_beneficiarios', { empresa_id: E, tipo: 'parceiro', categoria: 'arquiteto', nome: 'João Arquiteto', criado_por: eu.id }), [eng] = await por('comercial_beneficiarios', { empresa_id: E, tipo: 'parceiro', categoria: 'engenheiro', nome: 'Rui', criado_por: eu.id })
  const vender = async (data, valor, itens, parceiros) => {
    const g = id(), [o] = await por('obras', { empresa_id: E, cliente_id: cli.id, nome: 'OBRA' }), [q] = await por('orcamentos', { id: g, revisao_grupo_id: g, empresa_id: E, cliente_id: cli.id, cliente_nome: 'C', tipo_esquadria: 'outro', obra_id: o.id, vendedor_id: v1, data_venda: data, valor_estimado: valor, parceiros_obra: parceiros })
    const [v] = await por('vendas_obras', { empresa_id: E, orcamento_id: q.id, cliente_id: cli.id, obra_id: o.id, valor_venda: valor, confirmado_em: data + 'T15:00:00Z', confirmado_por_id: eu.id, itens_snapshot: itens || [], parceiros_obra_snapshot: parceiros || null })
    const [c] = await por('financeiro_contas_receber', { empresa_id: E, cliente_id: cli.id, venda_obra_id: v.id, orcamento_id: q.id, obra_id: o.id, valor, data_emissao: data }); return { v, c }
  }
  const receber = async (c, data, valor) => { const [r] = await por('financeiro_recebimentos', { empresa_id: E, cliente_id: cli.id, cliente_nome: 'C', data_recebimento: data, valor, status: 'confirmado' }); await por('financeiro_recebimento_alocacoes', { empresa_id: E, recebimento_id: r.id, conta_receber_id: c.id, tipo: 'conta', valor }); return r }
  const atlas = criarAtlas({ trocas: {
    'lib/supabase.ts': { supabase: adm }, 'lib/supabaseAdmin.ts': { supabaseAdmin: adm }, 'lib/auth.ts': {}, 'lib/tenantServer.ts': { autenticarTenant: async () => eu }, 'lib/comprasServer.ts': { autenticarCompras: async () => eu },
    'lib/acessoUsuarioServer.ts': { usuarioPodeAcaoServer: async () => true, usuarioTemDelegacaoExplicitaServer: async () => true }, 'lib/nfEntradaAcessoServer.ts': {}, 'lib/financeiroTelasPermissao.ts': {}, 'lib/comprasPermissoesServer.ts': {}, 'lib/upload.ts': {}, 'lib/ai/aprendizadoAtlas.ts': {},
  }, externos: { 'next/server': nextServer } })
  const rota = atlas('app/api/comercial/premios-parceiros/route.ts'), X = atlas('lib/comissaoExtras.ts')
  const enviar = async c => { const r = await rota.POST(new nextServer.NextRequest('http://t/api', { method: 'POST', body: JSON.stringify(c) })); return { status: r.status, ...(await r.json()) } }, ver = async () => (await rota.GET(new nextServer.NextRequest('http://t/api'))).json()
  // Parceiro
  const rt = (b, inicio, bps, mais = {}) => enviar({ acao: 'rt', beneficiarioId: b.id, inicio, bps, diaSemana: 5, ...mais })
  eu = { ...master, role: 'acesso_total' }; assert.equal((await rt(arq, '2027-01-01', 500)).status, 403); assert.equal((await rota.GET(new nextServer.NextRequest('http://t/api'))).status, 403); eu = master
  assert.equal((await rt(benAna, '2027-01-01', 500)).status, 404, 'vendedor não é parceiro'); assert.equal((await rt(arq, '2027-01-01', 500, { diaSemana: 6 })).status, 422)
  assert.equal((await rt(arq, '2027-01-01', 500)).status, 200); assert.equal((await rt(arq, '2027-02-01', 300)).status, 200); assert.equal((await rt(eng, '2027-01-01', 200)).status, 200)
  const par = (b, livre) => ({ id: 'p' + b.id, nome: b.nome, atividade: 'Outro', beneficiarioId: livre ? null : b.id })
  const A = await vender('2027-01-10', 10000, null, [par(arq), par(eng, true), { id: 'z', nome: 'Sem Cadastro', atividade: 'Outro' }]), antiga = await vender('2026-12-10', 10000, null, [par(arq)]), B = await vender('2027-02-10', 1000, null, [par(arq)])
  assert.equal((await X.apurarParceiros(E)).criadas.length, 0, 'cliente não pagou, parceiro não recebe')
  await receber(A.c, '2027-01-13', 5000); await receber(antiga.c, '2027-01-13', 5000); const rb = await receber(B.c, '2027-02-12', 1000)
  const p1 = await X.apurarParceiros(E); assert.deepEqual(p1.criadas.map(c => c.nome + c.centavos).sort(), ['João Arquiteto25000', 'João Arquiteto3000', 'Rui10000'], 'metade paga, metade da comissão; venda antes da regra fica fora'); assert.equal(p1.semCadastro.length, 1)
  assert.equal((await X.apurarParceiros(E)).criadas.length, 0, 'repetir não duplica'); assert.equal((await X.apurarParceiros(OUTRA)).criadas.length, 0)
  const r2 = await receber(A.c, '2027-01-20', 5000); assert.equal((await X.apurarParceiros(E)).criadas.length, 2)
  const ext = await ler('comercial_extras_apurados'); assert.equal(ext.find(e => e.valor_centavos == 3000).vencimento, '2027-02-19'); assert.equal((await ler('financeiro_contas_pagar')).length, 0)
  const alvo = ext.find(e => e.recebimento_id === rb.id), outro = ext.find(e => e.recebimento_id === r2.id)
  assert.equal((await enviar({ acao: 'aprovar', id: alvo.id, confirmo: true })).status, 422, 'sem data não aprova')
  eu = { ...master, empresa_id: OUTRA }; assert.equal((await enviar({ acao: 'aprovar', id: alvo.id, confirmo: true, vencimento: '2027-02-19' })).status, 409, 'outra empresa não alcança'); eu = master
  assert.equal((await enviar({ acao: 'aprovar', id: alvo.id, confirmo: true, vencimento: '2027-02-19' })).status, 200); assert.equal((await enviar({ acao: 'aprovar', id: alvo.id, confirmo: true, vencimento: '2027-02-19' })).status, 409)
  const cp = await ler('financeiro_contas_pagar'); assert.equal(cp.length, 1); assert.equal(Number(cp[0].valor), 30); assert.equal(cp[0].fornecedor_nome, 'João Arquiteto')
  await adm.from('financeiro_recebimentos').update({ status: 'cancelado' }).eq('id', r2.id); await adm.from('financeiro_recebimentos').update({ status: 'cancelado' }).eq('id', rb.id)
  assert.equal((await enviar({ acao: 'aprovar', id: outro.id, confirmo: true, vencimento: '2027-02-19' })).status, 409, 'recebimento cancelado não aprova'); await X.retirarRecebimentosCancelados(E)
  assert.equal((await ler('comercial_extras_apurados', { recebimento_id: r2.id })).every(e => e.estado === 'cancelada'), true); assert.match((await ver()).extras.find(e => e.id === alvo.id).alerta, /cancelado/)
  // Prêmio
  const premio = (m = {}) => enviar({ acao: 'premio', nome: 'Econômica', linhas: [l1.id], meta: 5000000, premio: 20000, inicio: '2027-03', ...m })
  assert.equal((await premio({ linhas: [] })).status, 422); assert.equal((await premio({ linhas: [id()] })).status, 422); assert.equal((await premio({ beneficiarioId: arq.id })).status, 404); assert.equal((await premio()).status, 200)
  await vender('2027-03-05', 60000, [{ linha_id: l1.id, preco_total: 40000 }, { linha_id: l2.id, preco_total: 20000 }]); assert.deepEqual(await X.apurarPremios(E, '2027-03'), [], 'só 40 mil da linha')
  await vender('2027-03-31', 10000, [{ linha_id: l1.id, preco_total: 10000 }]); assert.deepEqual(await X.apurarPremios(E, '2027-03'), [{ nome: 'ANA', centavos: 20000 }]); assert.deepEqual(await X.apurarPremios(E, '2027-03'), []); assert.deepEqual(await X.apurarPremios(E, '2027-02'), [], 'antes do início')
  const v = await ver(); assert.equal(v.extras.filter(e => e.origem === 'premio').length, 1); assert.equal((await enviar({ acao: 'encerrar_premio', id: v.premios[0].id, fim: '2027-02' })).status, 422); assert.equal((await enviar({ acao: 'encerrar_premio', id: v.premios[0].id, fim: '2027-03' })).status, 200)
  await vender('2027-04-05', 90000, [{ linha_id: l1.id, preco_total: 90000 }]); assert.deepEqual(await X.apurarPremios(E, '2027-04'), [], 'encerrado')
  console.log('OK prêmio por linha e comissão de parceiro'); process.exit(0)
})().catch(e => { console.error(e); process.exit(1) })
