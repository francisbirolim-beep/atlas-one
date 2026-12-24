const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const m = { exports: {} }
new Function('module', 'exports', ts.transpileModule(fs.readFileSync('lib/inatividade.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(m, m.exports)
const { decidir, lerConfigSessao, minutosValidos, haVersaoNova, CONFIG_SESSAO_PADRAO: P } = m.exports
const min = 60_000, base = { agora: 1e12, config: P, celular: false, online: true, versaoNova: false, digitou: false }
const d = (parado, x = {}) => decidir({ ...base, ultimaAtividade: 1e12 - parado * min, ...x })
assert.equal(d(0), 'nada'); assert.equal(d(57), 'nada'); assert.equal(d(58), 'avisar'); assert.equal(d(60), 'sair'); assert.equal(d(900), 'sair')
assert.equal(d(900, { online: false }), 'nada', 'sem internet não sai')
assert.equal(d(900, { config: { minutos: 0, incluirCelular: true } }), 'nada', 'desligado')
assert.equal(d(900, { celular: true }), 'nada'); assert.equal(d(58, { celular: true }), 'nada')
assert.equal(d(60, { celular: true, versaoNova: true }), 'atualizar')
assert.equal(d(60, { celular: true, versaoNova: true, digitou: true }), 'nada', 'não perde o que foi digitado')
assert.equal(d(60, { celular: true, config: { minutos: 60, incluirCelular: true } }), 'sair')
assert.deepEqual(lerConfigSessao(null), P); assert.deepEqual(lerConfigSessao('lixo'), P); assert.deepEqual(lerConfigSessao('{"minutos":1}'), P)
assert.deepEqual(lerConfigSessao('{"minutos":30,"incluirCelular":true}'), { minutos: 30, incluirCelular: true })
assert.ok(minutosValidos(0) && minutosValidos(720) && !minutosValidos(4) && !minutosValidos(721) && !minutosValidos('60'))
assert.ok(haVersaoNova('a', 'b') && !haVersaoNova('a', 'a') && !haVersaoNova('', 'b') && !haVersaoNova('a', ''))
for (const r of ['cep', 'municipios', 'reversa']) assert.match(fs.readFileSync(`app/api/geocodificacao/${r}/route.ts`, 'utf8'), /GET\([^)]*\) ?\{\n  if \(!\(await autenticarTenant\(/, r + ' exige login')
console.log('Inatividade e rotas de CEP: ok')
