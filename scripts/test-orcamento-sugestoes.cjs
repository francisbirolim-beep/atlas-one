// Sugestão de tipologia pelo pedido e pelo que a empresa já orçou.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: 1, target: 7 } }).outputText, a)
const { sugerirTipologias: s, folhasDoTexto } = require('../lib/orcamentoSugestoes.ts')
const t = (id, label, chave = id) => ({ id, label, chave, foto: null }), h = (tipologia, largura, altura, vezes, folhas = null) => ({ tipologia, folhas, largura, altura, vezes })
const cat = [t('g3', 'Porta De Correr 03 Folhas (L. Gold)'), t('g2', 'Porta De Correr 02 Folhas (L. Gold)'), t('seq', 'Porta de Correr Sequencial (L. Suprema)', 'porta_correr_sequencial_suprema'), t('gen', 'Porta de Correr'), t('j3', 'Janela De Correr 03 Folhas (L. Suprema)'), t('v3', 'Porta De Correr 03 Folhas (Aluprime | Venko)'), t('mx', 'Maxim-Ar (L. 25)')]
// A tipologia de 3 folhas da Suprema saiu do catálogo; o histórico dela conta para a sequencial, da mesma linha.
const hist = [h('Porta De Correr 03 Folhas (L. Suprema)', 3500, 2200, 9, '03'), h('Porta De Correr 03 Folhas (L. Suprema)', 2000, 2100, 40, '3 '), h('Porta De Correr 03 Folhas (L. Gold)', 3400, 2400, 2, '03'), h('Porta De Correr 02 Folhas (L. Gold)', 3500, 2200, 99, '02')]
const r = s({ texto: 'Porta de correr 3 folhas ÁREA GOURMET', largura: 3500, altura: 2200 }, cat, hist)
assert.deepEqual(r.map(x => x.id), ['seq', 'g3', 'v3', 'gen']); assert.equal(r[0].parecidos, 9); assert.equal(r[0].vezes, 49); assert.equal(r[0].folhas, '3'); assert.match(r[0].motivo, /9 esquadrias parecidas/); assert.match(r[2].motivo, /ainda não foi usada/)
const c4 = [...cat, t('p4', 'Porta De Correr 04 Folhas (L. Suprema)')]
assert.ok(!s({ texto: 'porta de correr 4 folhas', largura: 3500, altura: 2200 }, c4, hist).some(x => x.id === 'seq'), 'a linha já tem a de 4 folhas'); assert.ok(s({ texto: 'porta de correr sequencial 4 folhas', largura: 3500, altura: 2200 }, c4, hist).some(x => x.id === 'seq'))
assert.ok(!s({ texto: 'porta de correr 8 folhas', largura: 9000, altura: 2500 }, cat, hist).some(x => x.id === 'seq'))
assert.deepEqual(s({ texto: 'maxim ar banheiro', largura: null, altura: null }, cat, []).map(x => x.id), ['mx'])
assert.deepEqual(s({ texto: 'conforme conversado', largura: 1, altura: 1 }, cat, hist), []); assert.deepEqual(s({ texto: '', largura: null, altura: null }, cat, hist), [])
assert.equal(folhasDoTexto('Janela 04 Folhas'), '4'); assert.equal(folhasDoTexto('porta 3500 x 2200'), '')
console.log('test-orcamento-sugestoes: ok')
