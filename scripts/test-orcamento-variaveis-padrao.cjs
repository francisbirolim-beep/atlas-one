// Preenchimento inicial das variáveis no orçamento e geometria do croqui de correr.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const path = require('node:path')
require.extensions['.ts'] = function(module, filename) {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText, filename)
}
const { respostasIniciais, ajustarRespostas, estadosDasPerguntas, semRespostas } = require('../lib/orcamentoVariaveisPadrao.ts')
const { croquiCorrer } = require('../lib/croquiCorrer.ts')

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

// Regra de 28/12/2026: com contramarco, só arremate face interna.
assert.match(fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261228193500_pc4_arremate_com_contramarco_v1.sql'), 'utf8'), /set opcoes = array\['face_interna'\]/)
const arremate = regras.filter(r => r.variavel_chave === 'arremate' && r.tipo === 'permitir' && r.quando._contramarco?.[0] === 'com'); assert.equal(arremate.length, 1); arremate[0].opcoes = ['face_interna']
const padroes = { perfil_contramarco: 'cm060', montagem_contramarco: 'conexao_cunha', montante_mao_amigo: 'comum_sem_reforco', roldana: '100kg' }
const base = { regras, opcoes, padroes, referencia: {}, atuais: {} }
let v = respostasIniciais({ ...base, contramarco: 'sem' })
assert.equal(v.perfil_contramarco, 'sem_contramarco', 'pedido sem contramarco não recebe CM060')
assert.ok(!('montagem_contramarco' in v), 'pergunta oculta não fica respondida')
assert.equal(estadosDasPerguntas(regras, 'sem', v).montagem_contramarco.oculta, true)
assert.deepEqual([v.fechadura, v.reforco_aba, v.montante_lateral_movel, v.roldana], ['sim', 'sim', 'largo_reforco_aba', '100kg'])
assert.ok(!('_contramarco' in v), 'o contexto do pedido não é gravado como variável')
v = respostasIniciais({ ...base, contramarco: 'com' }); assert.equal(v.perfil_contramarco, 'cm200')
assert.equal(respostasIniciais({ ...base, contramarco: 'com', atuais: { perfil_contramarco: 'cm060' } }).perfil_contramarco, 'cm060', 'resposta permitida do usuário é mantida')
for (const perfil of ['cm200', 'cm060']) assert.equal(respostasIniciais({ ...base, contramarco: 'com', atuais: { perfil_contramarco: perfil } }).montagem_contramarco, 'conector_plastico', 'conector plástico é o padrão no ' + perfil)
for (const a of ['sem', 'arremate_face_interna_reto', '']) assert.equal(respostasIniciais({ ...base, contramarco: 'com', atuais: { arremate: a } }).arremate, 'face_interna', 'com contramarco o arremate é sempre face interna')
assert.equal(respostasIniciais({ ...base, contramarco: 'sem', atuais: { arremate: 'sem' } }).arremate, 'sem', 'sem contramarco continua dando para escolher')
for (const reforco of ['sim', 'nao']) for (const lateral of opcoes.montante_lateral_movel) {
  const x = ajustarRespostas(regras, opcoes, 'com', { ...v, fechadura: 'sim', reforco_aba: reforco, montante_lateral_movel: lateral })
  assert.ok(!String(x.montante_lateral_movel || '').startsWith('comum'), 'com fechadura o montante lateral nunca é estreito')
  assert.ok(estadosDasPerguntas(regras, 'com', x).montante_lateral_movel.permitidas.every(o => o.startsWith('largo')), 'e o estreito nem aparece na lista')
}
assert.ok(estadosDasPerguntas(regras, 'com', { fechadura: 'nao', reforco_aba: 'nao' }).montante_lateral_movel.permitidas.includes('comum_sem_reforco'))
assert.equal(ajustarRespostas(regras, opcoes, 'com', { ...v, montagem_contramarco: 'conexao_cunha' }).montagem_contramarco, 'conexao_cunha', 'a outra montagem continua disponível')
assert.equal(ajustarRespostas(regras, opcoes, 'com', { ...v, reforco_aba: 'nao' }).montante_lateral_movel !== 'largo_reforco_aba', true)
assert.deepEqual(respostasIniciais({ ...base, regras: [], referencia: { roldana: '200kg' }, atuais: { trilho: 'embutir' } }), { ...padroes, roldana: '200kg', trilho: 'embutir' }, 'sem regras vale a ordem antiga')
assert.ok(semRespostas({ folhas: '4', numero_folhas: '4' }) && semRespostas(undefined) && !semRespostas({ trilho: 'embutir' }))

let c = croquiCorrer(4, '3500', '2200', 'todas_moveis')
assert.ok(Math.abs(c.largura / c.altura - 3500 / 2200) < 0.001); assert.equal(c.folhas.length, 4); assert.ok(c.folhas.every(f => f.movimento === 'dois')); assert.deepEqual(c.cotas, { largura: '3.500', altura: '2.200' })
assert.deepEqual(croquiCorrer(4, 1, 1, 'fixa_movel').folhas.map(f => f.movimento), ['fixa', 'esquerda', 'direita', 'fixa'])
assert.ok(croquiCorrer(3, 1, 1, 'fixa_movel').folhas.every(f => f.movimento === null), 'não inventa qual folha é fixa')
c = croquiCorrer(2, '', 'abc'); assert.equal(c.cotas, null)
for (const [l, a] of [[100, 9000], [9000, 100], [3500, 2200], [800, 2200]]) { const x = croquiCorrer(8, l, a); assert.ok(x.x >= 36 && x.x + x.largura <= 220.01 && x.y >= 10 && x.y + x.altura <= 144.01, 'cabe no desenho') }
console.log('PASS: variáveis iniciais e croqui de correr')
