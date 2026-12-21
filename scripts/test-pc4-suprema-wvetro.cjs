// Porta de correr 04 folhas Suprema: a receita do Atlas deve bater com o W.Vetro
// nas 6 amostras do teste do Francis (21/12/2026): 3 medidas, com e sem contramarco CM200.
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
const { receita, amostras } = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/pc4-suprema-wvetro-20261221.json'), 'utf8'))
const folgas = { largura_mm: 4, altura_mm: 4 }
for (const [nome, a] of Object.entries(amostras)) {
  const op = a.contramarco
    ? { perfil_contramarco: 'cm200', montagem_contramarco: 'conector_plastico', arremate: 'face_interna', largura_inferior_folha: 'perfil_su246', montante_mao_amigo: 'comum_reforco_externo' }
    : { perfil_contramarco: 'sem_contramarco', arremate: 'sem', largura_inferior_folha: 'perfil_su246', montante_mao_amigo: 'comum_reforco_externo' }
  const perfis = calcularFormulasCorte({ tipologia_id: 'pc4', variaveis: [], pecas: receita.pecas, folgas }, a.largura, a.altura, op)
  const soma = lista => lista.reduce((m, [k, q]) => m.set(k, (m.get(k) || 0) + q), new Map())
  const atlas = soma(perfis.map(p => [`${p.codigo}|${p.eixo}|${p.tamanho}`, p.quantidade || 1]))
  const wv = soma(a.perfis.map(p => [`${p.codigo}|${p.pos}|${p.tamanho}`, p.qtde]))
  assert.deepEqual([...atlas].sort(), [...wv].sort(), `${nome}: perfis`)
  const ac = calcularAcessoriosTecnicos(receita.acessorios, a.largura, a.altura, 4, perfis, op, folgas)
  const atlasAc = new Map(receita.acessorios.flatMap((x, i) => ac[i].ativo === false ? [] : [[x.codigo, Math.round(ac[i].valor * 100000) / 100000]]))
  assert.equal(atlasAc.size, a.acessorios.length, `${nome}: quantidade de acessórios`)
  for (const x of a.acessorios) assert.ok(Math.abs(atlasAc.get(x.codigo) - x.qtde) < 0.0006, `${nome}: ${x.codigo} W.Vetro ${x.qtde} Atlas ${atlasAc.get(x.codigo)}`)
  const vl = calcularFormulaCorteIsolada(resolverFormulaCondicional(receita.vidro.formula_largura, receita.vidro.condicoes_largura, op), a.largura, a.altura)
  const vh = calcularFormulaCorteIsolada(resolverFormulaCondicional(receita.vidro.formula_altura, receita.vidro.condicoes_altura, op), a.largura, a.altura)
  assert.deepEqual([vl, vh, receita.vidro.quantidade], [a.vidro.largura, a.vidro.altura, a.vidro.qtde], `${nome}: vidro`)
}
// Sem respostas: receita antiga (SU225, SU041, sem contramarco e sem arremate) e sem erro.
const padrao = calcularFormulasCorte({ tipologia_id: 'pc4', variaveis: [], pecas: receita.pecas, folgas }, 2500, 2500, {})
assert.ok(padrao.some(p => p.codigo === 'SU225') && padrao.some(p => p.codigo === 'SU041'))
assert.ok(!padrao.some(p => p.codigo === 'CM200' || p.codigo === 'MP347'))
// Peça sem o campo novo mantém a regra antiga (travessa sobe para o mm inteiro).
const legado = calcularFormulasCorte({ tipologia_id: 'x', variaveis: [], pecas: [{ codigo: 'SU053', formula: '(LF - 198.8) / 4', quantidade: 4 }] }, 2000, 2200, {})
assert.equal(legado[0].tamanho, 450)
console.log('OK: PC4 Suprema bate com o W.Vetro em 6 amostras (perfis, acessórios e vidro), padrão e legado preservados.')
