// PC4 Suprema receita v4: mão-de-amigo LARGO com reforço externo (SU243 interno + SU290 externo).
// Confere a amostra do W.Vetro 2500x2500 (orçamento 1455, 21/12/2026) e que as 6 amostras da v3 continuam iguais.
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
const { receita } = ler('pc4-suprema-receita-v4-largo.json')
const { amostras } = ler('pc4-suprema-wvetro-20261221.json')
const { amostras: largos } = ler('pc4-suprema-largo-wvetro-20261221.json')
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

// 1) As 6 amostras validadas na v3 (mão-de-amigo comum) não mudam.
for (const [nome, a] of Object.entries(amostras)) {
  conferir(nome, a, a.contramarco
    ? { perfil_contramarco: 'cm200', montagem_contramarco: 'conector_plastico', arremate: 'face_interna', largura_inferior_folha: 'perfil_su246', montante_mao_amigo: 'comum_reforco_externo' }
    : { perfil_contramarco: 'sem_contramarco', arremate: 'sem', largura_inferior_folha: 'perfil_su246', montante_mao_amigo: 'comum_reforco_externo' })
}
// 2) Mão-de-amigo largo com reforço externo bate com o W.Vetro, sem e com contramarco CM200.
// Com contramarco os testes do W.Vetro saíram sem arremate mas listaram NYL190 (botões do arremate). No Atlas, com
// contramarco o arremate é obrigatório e os botões entram junto (confirmado pelo Francis em 21/12), então o NYL190 não é comparado aqui.
for (const [nome, a] of Object.entries(largos)) conferir(nome, a, a.opcoes, a.contramarco ? ['NYL190'] : [])
// 3) Sem respostas continua igual à receita antiga.
const padrao = calcularFormulasCorte({ tipologia_id: 'pc4', variaveis: [], pecas: receita.pecas, folgas }, 2500, 2500, {})
assert.ok(padrao.some(p => p.codigo === 'SU225') && padrao.some(p => p.codigo === 'SU041') && padrao.some(p => p.codigo === 'SU040'))
// 4) Largo sem reforço / reforço interno ainda não validados: a receita avisa em vez de inventar o perfil.
assert.throws(() => calcularFormulasCorte({ tipologia_id: 'pc4', variaveis: [], pecas: receita.pecas, folgas }, 2500, 2500, { montante_mao_amigo: 'largo_sem_reforco' }), /codigo de perfil/)
console.log(`OK: receita v4 da PC4 Suprema bate com o W.Vetro no mão-de-amigo largo (${Object.keys(largos).length} amostras: 2000x2200 e 2500x2500, sem e com contramarco) e mantém as 6 amostras da v3.`)
