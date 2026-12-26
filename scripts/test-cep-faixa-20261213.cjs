const { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert')
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cep-'))
execFileSync(process.execPath, [(() => { try { return require.resolve('typescript/bin/tsc') } catch { return '/opt/node-tools/node_modules/typescript/bin/tsc' } })(), 'lib/geocodificacaoCep.ts', '--outDir', out, '--module', 'commonjs', '--target', 'es2020', '--strict', '--skipLibCheck'], { stdio: 'inherit', cwd: path.join(__dirname, '..') })
const m = require(path.join(out, 'geocodificacaoCep.js'))
// Rua José Marcelo, São José do Rio Preto/SP (dados ViaCEP reais)
const resp = [
  { cep: '15050-470', logradouro: 'Rua José Marcelo', complemento: 'até 798/799', bairro: 'Jardim Caparroz', localidade: 'São José do Rio Preto', uf: 'SP' },
  { cep: '15051-023', logradouro: 'Rua José Marcelo', complemento: 'de 800/801 ao fim', bairro: 'Parque das Flores II', localidade: 'São José do Rio Preto', uf: 'SP' },
  { cep: '15043-550', logradouro: 'Rua José Marcelo Pinhegas', complemento: '', bairro: 'Solo Sagrado', localidade: 'São José do Rio Preto', uf: 'SP' },
]
const sem = m.selecionarComplementoViaCep(resp, 'Rua José Marcelo', 'Jardim Santa Rosa 1', 'São José do Rio Preto', 'SP')
assert.strictEqual(sem.cep, ''); assert.strictEqual(sem.ambiguo, true); assert.strictEqual(sem.opcoes.length, 2)
assert.strictEqual(m.selecionarComplementoViaCep(resp, 'Rua José Marcelo', '', 'São José do Rio Preto', 'SP', '120').cep, '15050-470')
assert.strictEqual(m.selecionarComplementoViaCep(resp, 'Rua José Marcelo', '', 'São José do Rio Preto', 'SP', '900').cep, '15051-023')
assert.strictEqual(m.escolherCepPorFaixa(sem.opcoes, ''), '')
const lados = [{ cep: '1', bairro: '', complemento: 'de 1 a 99 - lado ímpar' }, { cep: '2', bairro: '', complemento: 'de 2 a 100 - lado par' }]
assert.strictEqual(m.escolherCepPorFaixa(lados, '51'), '1'); assert.strictEqual(m.escolherCepPorFaixa(lados, '50'), '2'); assert.strictEqual(m.escolherCepPorFaixa(lados, '500'), '')
const unico = m.selecionarComplementoViaCep([resp[0]], 'Rua José Marcelo', '', 'São José do Rio Preto', 'SP')
assert.strictEqual(unico.cep, '15050-470'); assert.strictEqual(unico.ambiguo, false)
console.log('cep por faixa ok')
// Mesmo nome escrito diferente no mapa e nos Correios (caso real de José Bonifácio/SP, 26/12/2026)
const jb = (cep, logradouro, bairro) => ({ cep, logradouro, bairro, complemento: '', localidade: 'José Bonifácio', uf: 'SP' })
const correios = [jb('15200-820', 'Rua Olivia Croco Magron', 'Loteamento Bernardo Luiz'), jb('15204-701', 'Rua Olívia Maria da Silva', 'Machados'), jb('15200-200', 'Rua Acre', 'São José')]
const par = (rua, l = correios, cidade = 'José Bonifácio') => m.ruasParecidas(l, rua, cidade, 'SP')
assert.deepStrictEqual(par('Rua Olívia Groco Magion'), [{ cep: '15200-820', bairro: 'Loteamento Bernardo Luiz', complemento: '', rua: 'Rua Olivia Croco Magron' }])
assert.deepStrictEqual(m.palavrasDaRua('Rua Olívia Groco Magion'), ['olivia', 'groco', 'magion'])
assert.strictEqual(m.selecionarComplementoViaCep(correios, 'Rua Olívia Groco Magion', '', 'José Bonifácio', 'SP').cep, '')
assert.strictEqual(par('Rua Acra').length, 0)
assert.strictEqual(par('Rua Olívia Groco Magion', correios, 'Mirassol').length, 0)
assert.strictEqual(par('Rua João Silva', [jb('1'.repeat(8), 'Rua José Silva', 'x')]).length, 0)
assert.strictEqual(par('Rua Projetada 12', [jb('1'.repeat(8), 'Rua Projetada 13', 'x')]).length, 0)
console.log('rua com nome parecido ok')
