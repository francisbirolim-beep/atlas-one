// PC4 Suprema receita v5: mão-de-amigo COMUM com reforço interno e externo (SU047 interno + SU049 externo, NYL357 = 12).
// Confere a amostra do W.Vetro 2000x2200 (orçamento 1455, 22/12/2026) e que as amostras da v3 e da v4 continuam iguais.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const Module = require('node:module')
const path = require('node:path')
const originalResolve = Module._resolveFilename
Module._resolveFilename = function(request, ...args) {
  return originalResolve.call(this, request.startsWith('@/') ? path.join(process.cwd(), request.slice(2)) : request, ...args)
}
require.extensions['.ts'] = function(module, filename) {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText, filename)
}
const { calcularFormulasCorte, calcularFormulaCorteIsolada, resolverFormulaCondicional } = require('../lib/formulasCorteEngine.ts')
const { calcularAcessoriosTecnicos } = require('../lib/formulasAcessoriosEngine.ts')
const ler = f => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8'))
const { receita } = ler('pc4-suprema-receita-v5-reforco-ie.json')
const { amostras } = ler('pc4-suprema-wvetro-20261221.json')
const { amostras: largos } = ler('pc4-suprema-largo-wvetro-20261221.json')
const { amostras: reforcoIE } = ler('pc4-suprema-reforco-ie-wvetro-20261222.json')
const folgas = { largura_mm: 4, altura_mm: 4 }
const soma = lista => [...lista.reduce((m, [k, q]) => m.set(k, (m.get(k) || 0) + q), new Map())].sort()


function conferir(nome, a, op, ignorar = []) {
  const perfis = calcularFormulasCorte({ tipologia_id: 'pc4', variaveis: [], pecas: receita.pecas, folgas }, a.largura, a.altura, op)
  assert.deepEqual(soma(perfis.map(p => [`${p.codigo}|${p.tamanho}`, p.quantidade || 1])), soma(a.perfis.map(p => [`${p.codigo}|${p.tamanho}`, p.qtde])), `${nome}: perfis`)
  const ac = calcularAcessoriosTecnicos(receita.acessorios, a.largura, a.altura, 4, perfis, op, folgas)
  const atlasAc = new Map(receita.acessorios.flatMap((x, i) => ac[i].ativo === false ? [] : [[x.codigo, Math.round(ac[i].valor * 100000) / 100000]]))
  const wv = soma(a.acessorios.filter(x => !ignorar.includes(x.codigo)).map(x => [x.codigo, x.qtde]))
  assert.equal(atlasAc.size, wv.length, `${nome}: quantidade de acessórios`)
  for (const [c, q] of wv) assert.ok(Math.abs(atlasAc.get(c) - q) < 0.0006, `${nome}: ${c} W.Vetro ${q} Atlas ${atlasAc.get(c)}`)
  const vl = calcularFormulaCorteIsolada(resolverFormulaCondicional(receita.vidro.formula_largura, receita.vidro.condicoes_largura, op), a.largura, a.altura)
  const vh = calcularFormulaCorteIsolada(resolverFormulaCondicional(receita.vidro.formula_altura, receita.vidro.condicoes_altura, op), a.largura, a.altura)
  assert.deepEqual([vl, vh, receita.vidro.quantidade], [a.vidro.largura, a.vidro.altura, a.vidro.qtde], `${nome}: vidro`)
}

// 1) As 6 amostras da v3 (mão-de-amigo comum com reforço externo) não mudam.
for (const [nome, a] of Object.entries(amostras)) {
  conferir(nome, a, a.contramarco
    ? { perfil_contramarco: 'cm200', montagem_contramarco: 'conector_plastico', arremate: 'face_interna', largura_inferior_folha: 'perfil_su246', montante_mao_amigo: 'comum_reforco_externo' }
    : { perfil_contramarco: 'sem_contramarco', arremate: 'sem', largura_inferior_folha: 'perfil_su246', montante_mao_amigo: 'comum_reforco_externo' })
}
// 2) As 4 amostras da v4 (largo com reforço externo) não mudam.
for (const [nome, a] of Object.entries(largos)) conferir(nome, a, a.opcoes, a.contramarco ? ['NYL190'] : [])
// 3) Reforço interno e externo bate com o W.Vetro: comum SU047+SU049, largo SU289+SU290, mesmas medidas, NYL357 = 12.
for (const [nome, a] of Object.entries(reforcoIE)) conferir(nome, a, a.opcoes)
// 4) Comum só com reforço interno (regra do Francis): SU047 dentro, SU041 fora, mesmas medidas da amostra comum.
{
  const a = reforcoIE.comum_ie_2000x2200_sem
  const op = { ...a.opcoes, montante_mao_amigo: 'comum_reforco_interno' }
  const perfis = calcularFormulasCorte({ tipologia_id: 'pc4', variaveis: [], pecas: receita.pecas, folgas }, a.largura, a.altura, op)
  const ma = perfis.filter(p => ['SU040', 'SU041', 'SU047', 'SU049'].includes(p.codigo)).map(p => `${p.codigo}|${p.tamanho}|${p.quantidade}`).sort()
  assert.deepEqual(ma, ['SU041|2166|3', 'SU047|2166|3'])
  const ac = calcularAcessoriosTecnicos(receita.acessorios, a.largura, a.altura, 4, perfis, op, folgas)
  assert.equal(ac[receita.acessorios.findIndex(x => x.codigo === 'NYL357')].valor, 6)
}
// 5) Largo só com reforço interno e largo sem reforço continuam sem código (falta o externo largo sem reforço).
assert.throws(() => calcularFormulasCorte({ tipologia_id: 'pc4', variaveis: [], pecas: receita.pecas, folgas }, 2000, 2200, { montante_mao_amigo: 'largo_reforco_interno' }), /codigo de perfil/)
console.log(`OK: receita v5 da PC4 Suprema bate com o W.Vetro no reforço interno e externo (comum e largo) e mantém as ${Object.keys(amostras).length + Object.keys(largos).length} amostras anteriores.`)
