// Portas de correr Suprema e Gold (2 a 8 folhas): o padrão do Atlas tem que bater com os orçamentos do W.Vetro guardados como referência.
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs')
const { raiz, calcularReceita, compararComWvetro } = require('./portas-correr/comparar.cjs')
const { PADROES_TIPOLOGIA } = require(path.join(raiz, 'lib/padroesTipologia/index.ts'))
const { ajustarRespostas, estadosDasPerguntas } = require(path.join(raiz, 'lib/orcamentoVariaveisPadrao.ts'))
const { croquiCorrer } = require(path.join(raiz, 'lib/croquiCorrer.ts'))
assert.equal(PADROES_TIPOLOGIA.length, 14)
let iguais = 0
for (const p of PADROES_TIPOLOGIA) {
  for (const r of p.fila.referencias) {
    const dif = compararComWvetro(p.receita, r, p.fila.folhas).filter(l => !l.igual)
    assert.deepEqual(dif, [], `${p.label}: orçamento ${r.orcamento}`)
    iguais++
  }
  if (!p.receita) { assert.equal(p.fila.situacao, 'falta_dado'); assert.equal(p.fila.folhas, 7); continue }
  assert.ok(p.fila.referencias.length > 0, `${p.label} sem referência`)
  // Toda combinação que a tela deixa escolher calcula sem erro e com folha positiva.
  const chaves = Object.fromEntries(p.perguntas.variaveis.map(v => [v.chave, []]))
  const permitidas = c => (estadosDasPerguntas(p.perguntas.regras, 'sem', {})[c]?.permitidas) || ['comum_sem_reforco', 'comum_reforco_interno', 'comum_reforco_externo', 'comum_reforco_interno_externo', 'largo_sem_reforco', 'largo_reforco_interno', 'largo_reforco_externo', 'largo_reforco_interno_externo']
  for (const montagem of p.receita.variaveis[0].opcoes) for (const mao of permitidas('montante_mao_amigo')) for (const lateral of permitidas('montante_lateral_movel')) for (const cm of ['sem_contramarco', 'cm200', 'cm060']) {
    const n = p.fila.folhas, o = { montagem, montante_mao_amigo: mao, montante_lateral_movel: lateral, perfil_contramarco: cm, montagem_contramarco: 'conector_plastico', arremate: 'face_interna', fechadura: 'sim', roldana: '100kg' }
    const r = calcularReceita(p.receita, n * 1000, 2400, o, n), semValor = r.acessorios.filter(a => !(a.quantidade > 0))
    assert.deepEqual(semValor, [], `${p.label} ${montagem} ${mao}`)
    assert.ok(r.perfis.every(x => x.medida > 0) && r.vidro.largura > 700 && r.vidro.largura < 1000, `${p.label} ${montagem}: vidro ${r.vidro.largura}`)
    const folhas = r.perfis.filter(x => ['SU053', 'LG006'].includes(x.codigo)).reduce((s, x) => s + x.quantidade, 0)
    assert.equal(folhas, n)
    // Com contramarco a folha diminui 24 mm no total.
    if (cm !== 'sem_contramarco') { const s = calcularReceita(p.receita, n * 1000 - 24, 2388, { ...o, perfil_contramarco: 'sem_contramarco' }, n); assert.deepEqual([r.vidro.largura, r.vidro.altura], [s.vidro.largura, s.vidro.altura]) }
  }
  assert.throws(() => calcularReceita(p.receita, 5000, 2400, { montagem: 'canto_lateral' }, p.fila.folhas), /Montagem/)
  const r = ajustarRespostas(p.perguntas.regras, { ...chaves, montagem: ['todas_moveis', 'abertura_central_lateral', 'abertura_central_fixas', 'canto_fixas'], montante_lateral_movel: ['comum_sem_reforco', 'largo_sem_reforco', 'largo_reforco_aba', 'largo_reforco_aba_dupla'], fechadura: ['sim', 'nao'], reforco_aba: ['sim', 'nao'], perfil_contramarco: ['sem_contramarco', 'cm200'], arremate: ['face_interna', 'sem'] }, 'sem', {})
  assert.equal(r.montante_lateral_movel, 'largo_reforco_aba'); assert.equal(r.montagem, p.fila.folhas === 8 ? 'abertura_central_lateral' : 'todas_moveis'); assert.equal(r.arremate, undefined)
}
// A porta de 4 folhas Suprema continua igual aos testes feitos com o Francis em 21/12/2026.
const pc4 = PADROES_TIPOLOGIA.find(p => p.chaveTipologia === 'l_suprema_porta_de_correr_04_folhas')
const { amostras } = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/pc4-suprema-wvetro-20261221.json'), 'utf8'))
for (const [nome, a] of Object.entries(amostras)) {
  const r = calcularReceita(pc4.receita, a.largura, a.altura, { montagem: 'todas_moveis', perfil_contramarco: a.contramarco ? 'cm200' : 'sem_contramarco', montagem_contramarco: 'conector_plastico', arremate: a.contramarco ? 'face_interna' : 'sem', largura_inferior_folha: 'perfil_su246', montante_mao_amigo: 'comum_reforco_externo', montante_lateral_movel: 'largo_reforco_aba', fechadura: 'sim', roldana: '100kg' }, 4)
  const soma = l => [...l.reduce((m, [k, q]) => m.set(k, (m.get(k) || 0) + q), new Map())].sort()
  assert.deepEqual(soma(r.perfis.map(p => [`${p.codigo}|${p.eixo}|${p.medida}`, p.quantidade])), soma(a.perfis.map(p => [`${p.codigo}|${p.pos}|${p.tamanho}`, p.qtde])), nome)
  assert.deepEqual([r.vidro.largura, r.vidro.altura], [a.vidro.largura, a.vidro.altura], nome)
}
// Croqui: abertura central com laterais fixas em 4, 6 e 8 folhas; canto com paredes diferentes.
for (const n of [4, 6, 8]) { const m = croquiCorrer(n, n * 1000, 2400, 'abertura_central_fixas').folhas.map(f => f.movimento); assert.equal(m[0], 'fixa'); assert.equal(m[n - 1], 'fixa'); assert.equal(m.filter(x => x === 'fixa').length, 2); assert.equal(m[n / 2 - 1], 'esquerda'); assert.equal(m[n / 2], 'direita') }
const canto = croquiCorrer(5, 6000, 2400, 'canto_lateral', undefined, undefined, '3', ['4000', '2000']); assert.equal(canto.folhas.length, 5); assert.ok(canto.canto - canto.x > canto.x + canto.largura - canto.canto)
console.log(`OK: 12 portas com cálculo, ${iguais} orçamentos do W.Vetro iguais em perfis, vidros e acessórios; 7 folhas e canto seguem pendentes.`)
