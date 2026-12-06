const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const m={exports:{}};new Function('exports','module',ts.transpileModule(fs.readFileSync('lib/simulacaoComissoes.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(m.exports,m)
const {simularComissoes:s,percentualPontosBase:p}=m.exports
const v=(id,vendedorId,valorVenda,dataComercial='2026-12-01')=>({id,numero:1,vendedorId,vendedorNome:'QA',valorVenda,dataComercial})
const vendas=[v('a','A',12000),v('b','B',8000),v('c',null,3000)]
const regras={A:{percentual:'3',vencimento:'2027-01-10'},B:{percentual:'2,5',vencimento:'2027-01-10'}}
const r=s(vendas,regras)
assert.equal(r.totalCentavos,56000);assert.equal(r.simuladas,2);assert.equal(r.pendentes,1);assert.equal(r.linhas[2].estado,'vendedor_pendente')
assert.equal(s(vendas,{}).totalCentavos,0);assert.equal(s(vendas,{}).pendentes,3)
assert.equal(s([v('x','A',0.10)],{A:{percentual:'5',vencimento:'2027-01-10'}}).totalCentavos,1)
assert.equal(s([v('x','A',100)],{A:{percentual:'0',vencimento:'2027-01-10'}}).simuladas,1)
for(const x of ['-1','101','1e2','2,555','NaN','', 'Infinity'])assert.equal(p(x),null)
assert.equal(p('100'),10000);assert.equal(p('2,50'),250)
assert.equal(s([v('x','A',100)],{A:{percentual:'2',vencimento:'2026-11-30'}}).linhas[0].estado,'data_invalida')
assert.equal(s([v('x','A',100)],{A:{percentual:'2',vencimento:'2027-02-30'}}).linhas[0].estado,'data_invalida')
assert.equal(s([v('x','A',-100)],regras).linhas[0].estado,'valor_invalido')
assert.equal(s([v('x','A',NaN)],regras).linhas[0].estado,'valor_invalido')
assert.throws(()=>s([vendas[0],vendas[0]],regras),/duplicada/)
console.log('PASS: percentuais explícitos, R$560 em prévia, pendências excluídas, arredondamento em centavos, datas inválidas, valores inválidos, duplicidade e ausência de regra.')
