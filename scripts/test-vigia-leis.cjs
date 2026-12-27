// Vigia de leis: leitura das páginas, classificação, respostas pela base e conta da empresa completa.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, a)
const F = require('../lib/vigia/fontes.ts'), B = require('../lib/vigia/base.ts'), T = require('../lib/tributario/motor.ts')
const c = (t, a = 'tributario') => F.classificar(t, a)
// Títulos reais publicados em novembro e dezembro de 2026.
for (const [t, a, n] of [
  ['Receita Federal e Comitê Gestor ampliam prazo para pagar CBS e IBS de janeiro a outubro de 2027', 'tributario', 'urgente'],
  ['Prazo para cancelamento das opções pelo Simples Nacional e pelo regime regular do IBS e da CBS termina em 20 de dezembro', 'tributario', 'urgente'],
  ['Comitê Gestor do IBS, Ministério da Fazenda e AGU preparam acordo para adiamento da Reforma Tributária', 'tributario', 'urgente'],
  ['Fim da escala 6x1: empregadores devem informar as mudanças nas jornadas de trabalho no eSocial até 15 de janeiro', 'rh', 'urgente'],
  ['Receita Federal divulga documentação da nova API do PGDAS-D.', 'tributario', 'info'],
]) { const r = c(t, a); assert.ok(r, t); assert.equal(r.nivel, n, t); assert.ok(r.areas.includes(a), t) }
for (const t of ['Receita Federal retém 31 quilos de cocaína em Santa Catarina', 'Receita Federal abre consulta ao lote residual de restituição do IRPF 2026 nesta terça-feira (22)', 'Fim da escala 6x1: empregador doméstico precisa atualizar o contrato de todos os empregados no eSocial',
  'Programa Conheça Nossa Aduana recebe estudantes da Faculdade Asces de Caruaru no Porto de Suape', 'Comitê Gestor do IBS publica portaria e instala Comissão de Ética formada por Conselheiros e Servidores', 'Parada do eSocial em 31/07/2026, 19h: manutenção programada para implantação do CNPJ alfanumérico']) assert.equal(c(t), null, t)
assert.deepEqual(c('Prazo para opção pelo Simples Nacional termina hoje').regimes, ['simples', 'hibrido'])
const receita = F.FONTES_VIGIA[0], u = receita.url + '/2026/dezembro/'
const html = `<nav><a href="${receita.url}">Todas as notícias da Receita Federal</a></nav><li><a href="${u}simples-nacional-prazo"><img></a><h2><a href="${u}simples-nacional-prazo">Simples Nacional 2027: prazo termina em 20 de dezembro</a></h2><span>16/12/2026</span></li><li><h2><a href="/receitafederal/pt-br/assuntos/noticias/2026/dezembro/saldos-pis-cofins">Receita regulamenta saldos de PIS e Cofins com a&nbsp;CBS</a></h2><span>14/12/2026</span></li>`
const p = F.extrairPublicacoes(html, receita)
assert.deepEqual(p.map(x => x.publicado_em), ['2026-12-16', '2026-12-14']); assert.match(p[1].url, /^https:\/\/www\.gov\.br\/.*saldos-pis-cofins$/)
const real = B.responderPelaBase('E se eu tivesse no lucro real, o que mudaria?')
assert.deepEqual(real.regimes, ['real']); assert.ok(real.itens.some(i => i.id === 'folha-fora-simples') && !real.itens.some(i => i.id === 'caixa'))
assert.ok(B.responderPelaBase('O que muda no RH?').itens.every(i => i.area === 'rh'))
assert.equal(B.responderPelaBase('Posso abater o frete da obra?'), null)
for (const i of B.O_QUE_MUDA) assert.ok(/^https:\/\//.test(i.url) && i.fazer && i.regimes.length, i.id)
for (const c of B.CLAUSULAS) assert.ok(/^https:\/\//.test(c.url) && c.cuidado && c.porque, c.id)
// Empresa completa
const pr = { ...T.PREMISSAS_PADRAO, rbt12: 1200000, folhaMes: 12000, proLaboreMes: 3000 }, d = { receita: 100000, cmv: 40000, despesasOp: 15000, despesasFin: 0, tributosPagos: 0 }
const e = T.empresaCompleta(pr, d)
assert.equal(e[0].pessoal, 17400) // 12.000 x 13,3333/12 x 1,08 + 3.000
assert.equal(e[0].lucro, 100000 - 40000 - 15000 - 17400 - 9325)
assert.equal(e[0].encargosExtras, 0); assert.ok(e[2].encargosExtras > 0 && e[2].encargosExtras === e[3].encargosExtras)
for (const x of e) assert.ok(Math.abs(x.receita - x.compras - x.despesas - x.pessoal - x.encargosExtras - x.contador - x.impostos - x.lucro) < 0.03, x.regime)
assert.equal(T.empresaCompleta({ ...pr, folhaNasDespesas: 1 }, d)[0].pessoal, 0)
assert.equal(T.anoRegra('2027-02'), 2026); assert.equal(T.anoRegra('2027-03'), 2027)
console.log('OK: vigia de leis e empresa completa')
// Avisos no WhatsApp: urgente na hora, importante no resumo do dia, simples só na tela.
{
  const A = require('../lib/vigia/avisos.ts'), al = (id, nivel, created_at) => ({ id, nivel, created_at, titulo: 'T' + id, url: 'https://x/' + id, fonte: 'F', areas: ['tributario', 'rh'] })
  const c = A.lerConfigAvisos(JSON.stringify({ ativo: true, usuarioId: 'u', desde: '2027-01-05T12:00:00Z', hora: 18 }))
  const l = [al('velho', 'urgente', '2027-01-05T11:00:00Z'), al('u', 'urgente', '2027-01-05T13:00:00Z'), al('i', 'atencao', '2027-01-05T13:00:00Z'), al('s', 'info', '2027-01-05T13:00:00Z')], ids = x => x.map(a => a.id)
  let r = A.escolherAvisos(c, l, new Date('2027-01-05T16:20:00Z')); assert.deepEqual([ids(r.urgentes), ids(r.resumo)], [['u'], []])
  r = A.escolherAvisos(c, l, new Date('2027-01-05T21:20:00Z')); assert.deepEqual(ids(r.resumo), ['i'])
  assert.deepEqual(A.escolherAvisos({ ...c, ativo: false }, l, new Date()), { urgentes: [], resumo: [] })
  for (const ruim of [null, '', '{', '{"ativo":true}', '{"ativo":true,"usuarioId":"u","desde":"x"}']) assert.equal(A.lerConfigAvisos(ruim).ativo, false)
  assert.match(A.textoUrgente([l[1]]), /urgente[\s\S]*Tu\nImpostos e RH[\s\S]*contador/); assert.match(A.textoResumo(Array.from({ length: 10 }, (_, i) => al(i, 'atencao', ''))), /E mais 2 no Atlas/)
  const ag = new Date('2027-01-20T15:00:00Z')
  assert.deepEqual(A.periodoPergunta('O que mudou este mês?', ag), { nome: 'neste mês', desde: '2027-01-01', area: null })
  assert.deepEqual(A.periodoPergunta('O que mudou esta semana no RH?', ag), { nome: 'nos últimos 7 dias', desde: '2027-01-13', area: 'rh' })
  assert.equal(A.periodoPergunta('O que muda para o Simples?', ag), null); assert.equal(A.periodoPergunta('Se eu estivesse no Lucro Real, o que mudaria?', ag), null)
  const h = F.extrairPublicacoes('<a href="https://www.cgibs.gov.br/adiamento-da-reforma">Comit&ecirc; Gestor emite comunicado sobre adiamento da Reforma Tribut&aacute;ria</a>', F.FONTES_VIGIA[2])
  assert.equal(h[0].titulo, 'Comitê Gestor emite comunicado sobre adiamento da Reforma Tributária')
  console.log('OK: avisos de leis no WhatsApp')
}
