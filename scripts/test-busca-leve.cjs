// A busca não pode voltar a baixar orçamentos inteiros nem consultar o banco a cada letra.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript')
let pedidos = [], falhar = false
const linhas = { clientes: 2300, orcamentos: 740, medicoes_finais: 3 }
const from = t => { const q = { select: c => { q.c = c; return q }, order: () => q, eq: () => q, range: (a, b) => { q.a = a; q.b = b; return q }, then: (ok, no) => { pedidos.push({ t, c: q.c }); return Promise.resolve(falhar && t === 'orcamentos' ? { data: null, error: Error('x') } : { data: Array.from({ length: Math.max(0, Math.min(linhas[t], q.b + 1) - q.a) }, (_, i) => ({ id: q.a + i })), error: null }).then(ok, no) } }; return q }
const m = { exports: {} }
vm.runInThisContext('(function(require,module,exports){' + ts.transpileModule(fs.readFileSync('lib/listaBusca.ts', 'utf8'), { compilerOptions: { module: 1, target: 9 } }).outputText + '\n})')(() => ({ supabase: { from } }), m, m.exports)
const { listaDaBusca, esquecerListaDaBusca } = m.exports
;(async () => {
  const [a, b] = await Promise.all([listaDaBusca(), listaDaBusca()])
  assert.equal(a, b); assert.equal(pedidos.length, 5, 'duas letras juntas fazem uma carga só')
  assert.equal(a.clientes.length, 2300, 'traz também os antigos')
  assert(pedidos.every(p => !/\*|itens|anexos|wvetro|ia_/.test(p.c)), 'só colunas leves')
  await listaDaBusca(); assert.equal(pedidos.length, 5, 'próxima letra não consulta o banco')
  esquecerListaDaBusca(); falhar = true; const c = await listaDaBusca(); assert.deepEqual([c.falhas, c.clientes.length], [1, 2300])
  falhar = false; assert.equal((await listaDaBusca()).falhas, 0, 'lista incompleta não fica guardada')
  console.log('PASS: busca leve')
})().catch(e => { console.error(e); process.exitCode = 1 })
