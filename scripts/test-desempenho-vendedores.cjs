const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const mod={exports:{}}
const js=ts.transpileModule(fs.readFileSync('lib/desempenhoVendedores.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
new Function('exports','module',js)(mod.exports,mod)
const {consolidarDesempenhoVendedores}=mod.exports
const d='2026-12-03T12:00:00Z',old='2026-11-01T12:00:00Z'
const obras=[{id:'a',cliente_id:'c'},{id:'b',cliente_id:'c'}]
const vinculos=[{obra_id:'a',vendedor_id:'v1',vendedor_nome:'Vendedor 1',registrado_em:'2026-12-01T00:00:00Z'},{obra_id:'b',vendedor_id:'v2',vendedor_nome:'Vendedor 2',registrado_em:old}]
const propostas=[{id:'p1',obra_id:'a',cliente_id:'c',created_at:d},{id:'p2',obra_id:'b',cliente_id:'c',created_at:d},{id:'p3',obra_id:'a',cliente_id:'c',created_at:old}]
const vendas=[{id:'s1',numero:1,obra_id:'a',cliente_id:'c',orcamento_id:'p1',confirmado_em:d,valor_venda:1000},{id:'s2',numero:2,obra_id:'b',cliente_id:'c',orcamento_id:'p2',confirmado_em:d,valor_venda:'2000'},{id:'s3',numero:3,obra_id:'a',cliente_id:'c',orcamento_id:'p3',confirmado_em:old,valor_venda:3000},{id:'s4',numero:4,obra_id:'b',cliente_id:'outro',orcamento_id:'p4',confirmado_em:d,valor_venda:4000}]
const resultado=consolidarDesempenhoVendedores([{id:'p',responsavel_id:'v1',responsavel_nome:'Vendedor 1'}],propostas,vendas,obras,vinculos)
assert.deepEqual(resultado.linhas.map(x=>[x.id,x.prospeccoes,x.orcamentos,x.vendas,x.valorVendas]),[['v1',1,1,1,1000],['v2',0,1,1,2000],[null,0,1,2,7000]])
assert.equal(resultado.fila[0].vendedorId,'v1')
assert.equal(resultado.fila[1].vendedorId,'v2')
assert.equal(resultado.fila[2].vendedorId,null)
assert.equal(resultado.fila[3].vendedorId,null)
assert.match(resultado.fila[2].motivo,/após o evento/)
const rota=fs.readFileSync('app/api/comercial/vendedor-obra/route.ts','utf8')
assert.ok(rota.includes("u.role!=='master'")&&rota.includes(".eq('cliente_id',clienteId).eq('empresa_id',empresaId)")&&rota.includes("r.error?.code==='23505'"))
console.log('PASS: vendedores separados por obra, histórico sem atribuição retroativa, cliente divergente rejeitado, fila de conferência sem comissão calculada.')
