// Comissão definida no RH e fechamento do mês: código real sobre a cópia vazia do banco em memória.
require('./testador/gerarPacote.cjs')
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, a)
const P = require('../lib/comissaoPagamento.ts')
assert.equal(P.vencimentoSugerido('2026-12', 13, '2027-01-02'), '2027-01-13'); assert.equal(P.vencimentoSugerido('2026-12', 13, '2027-01-20'), '2027-01-20')
assert.equal(P.vencimentoSugerido('2026-12', null, '2027-01-02'), ''); assert.equal(P.lerDiaComissao('29'), null); assert.equal(P.lerDiaComissao('13'), 13); assert.equal(P.somarMes('2027-01', -1), '2026-12')
const { criarBancoPostgres } = require('../lib/testador/bancoPostgres.ts'), { criarAtlas } = require('../lib/testador/atlas.gerado.js'), nextServer = require('next/server')
;(async () => {
  const banco = await criarBancoPostgres(), adm = banco.cliente(null), id = banco.novoId, E = id(), OUTRA = id()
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
  const vender = async (data, valor) => {
    const g = id(), [o] = await por('obras', { empresa_id: E, cliente_id: cli.id, nome: 'OBRA' }), [q] = await por('orcamentos', { id: g, revisao_grupo_id: g, empresa_id: E, cliente_id: cli.id, cliente_nome: 'C', tipo_esquadria: 'outro', obra_id: o.id, vendedor_id: v1, data_venda: data, valor_estimado: valor })
    await por('vendas_obras', { empresa_id: E, orcamento_id: q.id, cliente_id: cli.id, obra_id: o.id, valor_venda: valor, confirmado_em: data + 'T15:00:00Z', confirmado_por_id: eu.id })
  }
  await banco.sql('set session_replication_role = origin')
  const atlas = criarAtlas({ trocas: {
    'lib/supabase.ts': { supabase: adm }, 'lib/supabaseAdmin.ts': { supabaseAdmin: adm }, 'lib/auth.ts': {}, 'lib/tenantServer.ts': { autenticarTenant: async () => eu }, 'lib/comprasServer.ts': { autenticarCompras: async () => eu },
    'lib/acessoUsuarioServer.ts': { usuarioPodeAcaoServer: async () => true, usuarioTemDelegacaoExplicitaServer: async () => true }, 'lib/nfEntradaAcessoServer.ts': {}, 'lib/financeiroTelasPermissao.ts': {}, 'lib/comprasPermissoesServer.ts': {}, 'lib/upload.ts': {}, 'lib/ai/aprendizadoAtlas.ts': {},
  }, externos: { 'next/server': nextServer } })
  const rota = atlas('app/api/rh/comissao/route.ts'), { fecharComissoesDoMes: fechar } = atlas('lib/comissaoFechamento.ts')
  const salvar = async c => { const r = await rota.POST(new nextServer.NextRequest('http://t/api', { method: 'POST', body: JSON.stringify(c) })); return { status: r.status, ...(await r.json()) } }
  const unica = bps => [{ deCentavos: 0, ateCentavos: null, bps }], regra = (pessoa, mes, faixas, mais = {}) => salvar({ rh_pessoa_id: pessoa.id, mes, modo: 'faixa_total', faixas, diaPagamento: 13, ...mais })
  assert.equal((await regra(bia, '2027-01', unica(50))).status, 409, 'sem login ligado não vira vendedor')
  eu = { ...master, role: 'acesso_total' }; assert.equal((await regra(ana, '2027-01', unica(50))).status, 403); eu = master
  assert.equal((await regra(ana, '2027-13', unica(50))).status, 400); assert.equal((await regra(ana, '2027-01', unica(50), { diaPagamento: 31 })).status, 400)
  assert.equal((await regra(ana, '2027-01', unica(60))).status, 200); assert.equal((await regra(ana, '2027-01', unica(50))).status, 200, 'corrige antes de fechar o mês')
  assert.equal((await ler('comercial_politicas_comissao')).length, 1); assert.equal((await ler('comercial_beneficiarios')).length, 1)
  // Muda em fevereiro ANTES de janeiro ser calculado: janeiro continua com 0,5%.
  const escada = [{ deCentavos: 0, ateCentavos: 3000000, bps: 0 }, { deCentavos: 3000000, ateCentavos: 8000000, bps: 100 }, { deCentavos: 8000000, ateCentavos: null, bps: 150 }]
  assert.equal((await regra(ana, '2027-02', escada)).status, 200)
  await vender('2027-01-10', 40000); await vender('2027-01-31', 20000); await vender('2027-02-05', 100000)
  assert.deepEqual((await fechar(E, '2027-01')).criadas, [{ nome: 'ANA', centavos: 30000 }]); assert.deepEqual((await fechar(E, '2027-01')).criadas, [], 'repetir não duplica')
  assert.deepEqual((await fechar(OUTRA, '2027-01')).criadas, []); assert.deepEqual((await fechar(E, '2026-12')).criadas, [], 'antes da regra não calcula')
  assert.equal((await regra(ana, '2027-01', unica(90))).status, 409, 'mês já registrado não muda')
  assert.equal((await regra(ana, '2027-02', escada, { modo: 'marginal' })).status, 200); assert.equal((await fechar(E, '2027-02')).criadas[0].centavos, 80000, 'só o que passou: 50 mil a 1% + 20 mil a 1,5%')
  const fev = (await ler('comercial_apuracoes_comissao', { competencia: '2027-02' }))[0]; assert.equal(fev.estado, 'calculada'); assert.equal((await ler('financeiro_contas_pagar')).length, 0, 'nada vai para pagar sem aprovação')
  await adm.from('comercial_apuracoes_comissao').update({ estado: 'cancelada' }).eq('id', fev.id); assert.deepEqual((await fechar(E, '2027-02')).criadas, [], 'cancelada não volta sozinha')
  assert.equal((await salvar({ rh_pessoa_id: ana.id, mes: '2027-04', acao: 'parar' })).status, 200); await vender('2027-03-05', 100000); await vender('2027-04-05', 100000)
  assert.equal((await fechar(E, '2027-03')).criadas.length, 1); assert.deepEqual((await fechar(E, '2027-04')).criadas, [], 'parou')
  assert.equal((await regra(ana, '2027-05', unica(100))).status, 200, 'pode voltar')
  console.log('OK comissão no RH e fechamento do mês'); process.exit(0)
})().catch(e => { console.error(e); process.exit(1) })
