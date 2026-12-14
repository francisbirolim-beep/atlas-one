// Teste do motor tributário (lib/tributario/motor.ts). Uso: npx tsx scripts/test-tributario-motor.cjs
const assert = require('assert')
const m = require('../lib/tributario/motor.ts')
const p = { ...m.PREMISSAS_PADRAO, ano: 2026, rbt12: 1200000, folhaMes: 20000, proLaboreMes: 5000 }
const d = { receita: 100000, cmv: 40000, despesasOp: 20000, despesasFin: 0, tributosPagos: 0 }
// Anexo II, RBT12 1,2M: (1.200.000*11,2% - 22.500)/1.200.000 = 9,325%
assert.strictEqual(m.simplesNacional(p, d).total, 9325)
assert.ok(m.simplesNacional(p, d).encargosFolha === 0)
const lp = m.lucroPresumido(p, d)
assert.strictEqual(lp.detalhe.irpj, 8000 * 0.15 + 0) // base 8.000 (sem adicional)
assert.strictEqual(lp.encargosFolha, 25000 * 0.2 + 20000 * 0.03 + 20000 * 0.058)
const lr = m.lucroReal({ ...p, ano: 2027 }, d)
assert.ok(lr.detalhe.cbs > 0 && lr.total > 0)
assert.strictEqual(m.anexoEfetivo({ ...p, atividade: 'servico', folha12: 400000 }), 'III')
assert.strictEqual(m.anexoEfetivo({ ...p, atividade: 'servico', folha12: 100000 }), 'V')
console.log('tributario motor OK')
const c = m.custoColaborador({ ...p }, 3000)
assert.ok(c.totalRegular > c.totalSimples && c.diferenca === +(c.totalRegular - c.totalSimples).toFixed(2))
