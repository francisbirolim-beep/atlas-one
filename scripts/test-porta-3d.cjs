// Link do 3D não leva dado do cliente nem preço, e cada montagem abre do jeito certo.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, f)
const P = require('../lib/porta3d.ts'), item = { id: 'x', tipo_outro_texto: 'porta de correr 4 folhas', folhas: '4', largura_mm: 3500, altura_mm: 2200, ambiente: 'SALA', observacao_cliente: 'segredo', variaveis: { montagem: 'todas_moveis', wvetro_cor_aluminio: 'preto', vidro: 'INCOLOR 06MM - TEMPERADO' } }
const l = P.linkDa3D(item, 0, { numero: 737, cliente_nome: 'Fulano', valor_estimado: 5633 }, 'https://a.com'); assert.equal(l, 'https://a.com/ver-3d?f=4&l=3500&a=2200&m=todas_moveis&c=preto&v=incolor')
assert.equal(P.linkDa3D({ ...item, tipo_outro_texto: 'porta pivotante' }, 0, {}, ''), null); assert.equal(P.linkDa3D({ ...item, variaveis: { montagem: 'canto_lateral' } }, 0, {}, ''), null); assert.equal(P.linkDa3D({ ...item, largura_mm: 0 }, 0, {}, ''), null)
const p = P.lerPeca(new URL(l).searchParams); assert.deepEqual([p.folhas, p.largura, p.altura, p.cor], [4, 3500, 2200, 'preto']); assert.equal(P.lerPeca(new URLSearchParams('f=99&l=1&a=1')), null); assert.equal(P.lerPeca(new URLSearchParams('f=2&l=2000&a=2000&m=<script>')).montagem, 'script')
const d = (folhas, montagem, lado) => P.destinosAbertos({ folhas, montagem }, lado).join('')
assert.equal(d(4, 'todas_moveis', 'esquerda'), '0000'); assert.equal(d(4, 'todas_moveis', 'direita'), '3333'); assert.equal(d(4, 'abertura_central', 'direita'), '0033'); assert.equal(d(4, 'abertura_central_fixas', 'esquerda'), '0033'); assert.equal(d(6, 'abertura_central_fixas', 'direita'), '000555'); assert.equal(d(2, 'fixa_movel_esquerda', 'direita'), '00'); assert.equal(d(4, 'fixa_movel_esquerda', 'direita'), '0222')
assert.equal(P.abreDosDoisLados({ folhas: 4, montagem: 'todas_moveis' }), true); assert.equal(P.abreDosDoisLados({ folhas: 4, montagem: 'abertura_central' }), false)
console.log('PASS: porta em 3D')
