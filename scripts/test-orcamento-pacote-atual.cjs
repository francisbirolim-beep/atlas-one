const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: 1, target: 7 } }).outputText, a)
const { podeCalcularSozinho: p, materiaisDesatualizados: d } = require('../lib/orcamentoPacoteAtual.ts')
const i = { id: 'a', item_tipo: 'sob_medida', tipologia_id: 't', largura_mm: 3500, altura_mm: 2200, quantidade: 1, variaveis: { x: '1', y: '2' } }
assert.equal(p({ status: 'rascunho', itens: [i] }), true); assert.equal(p({ status: 'enviado', itens: [i] }), false); assert.equal(p({ status: 'rascunho', itens: [i, { id: 'b' }] }), false); assert.equal(p({ status: 'rascunho', itens: [] }), false); assert.equal(p({ status: 'rascunho', itens: [{ item_tipo: 'produto' }] }), false)
assert.equal(d([i], [{ ...i, variaveis: { y: '2', x: '1', z: '' }, largura_mm: '3500' }]), false, 'ordem e vazio não contam'); assert.equal(d([{ ...i, largura_mm: 3600 }], [i]), true); assert.equal(d([{ ...i, variaveis: { x: '3', y: '2' } }], [i]), true); assert.equal(d([i, { ...i, id: 'b' }], [i]), true); assert.equal(d([i], null), false)
console.log('test-orcamento-pacote-atual: ok')
