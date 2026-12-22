// Regras das perguntas da PC4 Suprema (pedido do Francis, 21/12/2026).
// Lê as regras direto da migration (mesmo texto que vai para o banco) e confere o comportamento.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const path = require('node:path')
require.extensions['.ts'] = function(module, filename) {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText, filename)
}
const { avaliarRegrasTipologia, aplicarRegrasNasRespostas, opcaoNaoValidada, opcaoPermitida } = require('../lib/engenhariaRegrasTipologia.ts')

const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261222000000_pc4_regras_perguntas_vidros_linha_v1.sql'), 'utf8')
const lista = txt => [...txt.matchAll(/'([^']*)'/g)].map(m => m[1])
const regras = []
const re = /^\s*\('(\w+)',\s*'(\{[^']*\})',\s*'(\w+)',\s*array\[([^\]]*)\](?:::text\[\])?,\s*(null|'[^']*'),\s*(null|'[^']*'),\s*(\d+)\)/gm
for (const m of sql.matchAll(re)) {
  regras.push({
    tipo: m[1], quando: JSON.parse(m[2]), variavel_chave: m[3], opcoes: lista(m[4]),
    valor_padrao: m[5] === 'null' ? null : m[5].slice(1, -1),
    mensagem: m[6] === 'null' ? null : m[6].slice(1, -1), ordem: Number(m[7]),
  })
}
assert.ok(regras.length >= 30, 'regras lidas da migration: ' + regras.length)

const opcoes = {
  perfil_contramarco: ['sem_contramarco', 'cm200', 'cm060', 'cm174'],
  montagem_contramarco: ['conexao_cunha', 'conector_plastico', 'corte_90_90'],
  arremate: ['face_interna', 'sem', 'arremate_face_interna_reto'],
  fechadura: ['sim', 'nao'],
  reforco_aba: ['sim', 'nao'],
  montante_lateral_movel: ['comum_sem_reforco', 'comum_reforco_aba', 'comum_reforco_tubular', 'largo_sem_reforco', 'largo_reforco_aba', 'largo_reforco_tubular'],
  montante_mao_amigo: ['comum_sem_reforco', 'comum_reforco_interno', 'comum_reforco_externo', 'comum_reforco_interno_externo', 'largo_sem_reforco', 'largo_reforco_interno', 'largo_reforco_externo', 'largo_reforco_interno_externo'],
  trilho: ['embutir', 'convencional'],
  arremate_piso: ['nao', 'sim'],
  montagem: ['todas_moveis', 'fixa_movel', 'abertura_central', 'sequencial', 'canto'],
  largura_inferior_folha: ['perfil_su225', 'perfil_su246'],
}

// 1) Com contramarco: arremate obrigatório, face interna, sem "sem arremate".
let r = aplicarRegrasNasRespostas(regras, { _contramarco: 'com' }, opcoes)
assert.equal(r.respostas.perfil_contramarco, 'cm200')
assert.equal(r.respostas.arremate, 'face_interna')
assert.equal(opcaoPermitida(r.estados.arremate, 'sem'), false)
assert.ok(r.estados.arremate.mensagens.some(m => m.includes('arremate é obrigatório')))
assert.equal(r.respostas.montagem_contramarco, 'conector_plastico')
// Mesmo se já estava "sem", vira face interna.
r = aplicarRegrasNasRespostas(regras, { _contramarco: 'com', arremate: 'sem' }, opcoes)
assert.equal(r.respostas.arremate, 'face_interna')

// 1b) Contramarco: só CM200 e CM060 nesta tipologia (CM174 fica fora); CM060 ainda não validado.
assert.deepEqual(r.estados.perfil_contramarco.permitidas, ['cm200', 'cm060'])
assert.equal(opcaoPermitida(r.estados.perfil_contramarco, 'cm174'), false)
assert.equal(opcaoNaoValidada(r.estados.perfil_contramarco, 'cm060'), true)
assert.equal(opcaoPermitida(avaliarRegrasTipologia(regras, {}).perfil_contramarco, 'cm174'), false, 'sem resposta de contramarco o CM174 também não aparece')
// 2) Sem contramarco: perfil sem contramarco, montagem do contramarco some, pergunta "quer manter o arremate?".
r = aplicarRegrasNasRespostas(regras, { _contramarco: 'sem', montagem_contramarco: 'conector_plastico' }, opcoes)
assert.equal(r.respostas.perfil_contramarco, 'sem_contramarco')
assert.equal(r.estados.montagem_contramarco.oculta, true)
assert.equal(r.respostas.montagem_contramarco, undefined)
assert.match(r.estados.arremate.rotulo, /quer manter o arremate/i)
assert.equal(opcaoPermitida(r.estados.arremate, 'sem'), true)
assert.equal(opcaoPermitida(r.estados.arremate, 'face_interna'), true)

// 3) Fechadura sim: só perfil largo. Fechadura não + sem reforço de aba: largo ou comum.
r = aplicarRegrasNasRespostas(regras, { _contramarco: 'com', fechadura: 'sim', reforco_aba: 'nao' }, opcoes)
assert.ok(r.estados.montante_lateral_movel.permitidas.every(o => o.startsWith('largo_')))
assert.equal(opcaoPermitida(r.estados.montante_lateral_movel, 'largo_reforco_aba'), false, 'sem reforço de aba não oferece *_reforco_aba')
r = aplicarRegrasNasRespostas(regras, { _contramarco: 'com', fechadura: 'nao', reforco_aba: 'nao' }, opcoes)
assert.ok(r.estados.montante_lateral_movel.permitidas.includes('comum_sem_reforco'))
assert.ok(r.estados.montante_lateral_movel.permitidas.includes('largo_sem_reforco'))

// 4) Reforço de aba sim: só perfil largo com reforço de aba.
r = aplicarRegrasNasRespostas(regras, { _contramarco: 'com', fechadura: 'nao', reforco_aba: 'sim', montante_lateral_movel: 'comum_sem_reforco' }, opcoes)
assert.deepEqual(r.estados.montante_lateral_movel.permitidas, ['largo_reforco_aba'])
assert.equal(r.respostas.montante_lateral_movel, 'largo_reforco_aba')

// 5) Padrão = configuração validada com o W.Vetro, sem aviso.
r = aplicarRegrasNasRespostas(regras, { _contramarco: 'com' }, opcoes)
assert.equal(r.respostas.fechadura, 'sim')
assert.equal(r.respostas.reforco_aba, 'sim')
assert.equal(r.respostas.montante_lateral_movel, 'largo_reforco_aba')
assert.equal(r.respostas.montante_mao_amigo, 'comum_reforco_externo')
assert.equal(r.respostas.trilho, 'embutir')
assert.equal(r.respostas.montagem, 'todas_moveis')
for (const [k, v] of Object.entries(r.respostas)) if (!k.startsWith('_')) assert.equal(opcaoNaoValidada(r.estados[k], v), false, `${k}=${v} validado`)

// 6) Montagem só todas móveis ou com folha fixa; com folha fixa ainda não validado.
assert.deepEqual(r.estados.montagem.permitidas, ['todas_moveis', 'fixa_movel'])
assert.equal(opcaoNaoValidada(r.estados.montagem, 'fixa_movel'), true)
// 7) Itens que a receita ainda não calcula aparecem como não validados.
const est = avaliarRegrasTipologia(regras, { _contramarco: 'com' })
for (const [k, v] of [['trilho', 'convencional'], ['arremate_piso', 'sim'], ['usa_travessa', 'sim'], ['puxador', 'sim'], ['roldana', '200kg'], ['montante_mao_amigo', 'comum_reforco_interno'], ['perfil_contramarco', 'cm060']])
  assert.equal(opcaoNaoValidada(est[k], v), true, `${k}=${v} deve ser "não validado"`)
// Resposta permitida nunca é trocada.
r = aplicarRegrasNasRespostas(regras, { _contramarco: 'com', trilho: 'convencional' }, opcoes)
assert.equal(r.respostas.trilho, 'convencional')

console.log(`OK: ${regras.length} regras da PC4 Suprema conferidas (contramarco/arremate, fechadura, reforço de aba, padrões e "não validado").`)
