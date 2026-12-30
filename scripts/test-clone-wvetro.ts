// Teste do clone W.Vetro com dados fictícios: aprende fórmulas conhecidas e confere cálculo e comparação.
import assert from 'node:assert/strict'
import { aprender, calcularItem, comparar, linhasWvetro, opcaoMedida, opcoesDoItem, opcaoModulos, opcaoInformada, opcaoFolga, folgaDe, descreverMedida, descreverQuantidade, descreverVariantes, type Amostra } from '../lib/cloneWvetro'

const medidas = [[800, 1000], [1000, 1200], [1200, 1000], [1500, 1100], [1600, 1200], [2000, 1000], [1100, 600], [1300, 1400]]
const amostras: Amostra[] = medidas.map(([L, H], i) => {
  const comContramarco = i % 2 === 0
  return {
    itemId: 'item-' + i, largura: L, altura: H, quantidade: i === 3 ? 2 : 1,
    composicao: {
      perfis: [
        { Codigo: 'SU001', Nome: 'MARCO SUPERIOR', Posicao: 'L', Corte: '90/90', Medida: String((L - 30) / 1000), Qtde: String(1 * (i === 3 ? 2 : 1)), CustoVlr: String(((L - 30) / 1000) * 30 * (i === 3 ? 2 : 1)) },
        { Codigo: 'SU053', Nome: 'TRAVESSA DA FOLHA', Posicao: 'L', Corte: '90/90', Medida: String((L / 2 - 70) / 1000), Qtde: String(4 * (i === 3 ? 2 : 1)), CustoVlr: '10' },
        { Codigo: 'SU039', Nome: 'MONTANTE', Posicao: 'H', Corte: '90/90', Medida: String((H - 54) / 1000), Qtde: String(2 * (i === 3 ? 2 : 1)), CustoVlr: '10' },
        ...(comContramarco ? [{ Codigo: 'CM060', Nome: 'CONTRAMARCO', Posicao: 'L', Corte: '90/90', Medida: String((L - 24) / 1000), Qtde: '2', CustoVlr: '5' }] : []),
      ],
      vidros: [{ Codigo: 'VIDRO', Especificacao: 'INCOLOR 6MM', Posicao: '1', Largura: L / 2 - 76, Altura: H - 138, Qtde: String(2 * (i === 3 ? 2 : 1)), M2: '1', CustoVlr: '100' }],
      acessorios: [
        { Codigo: 'FEC1045', Nome: 'FECHO', Qtde: String(2 * (i === 3 ? 2 : 1)), CustoVlr: '11.6' },
        { Codigo: 'FIT212', Nome: 'FITA', Qtde: String((4 * L / 1000) * (i === 3 ? 2 : 1)), CustoVlr: '1' },
        ...(comContramarco ? [{ Codigo: 'NYL-10005', Nome: 'CONEXAO CONTRAMARCO', Qtde: '4', CustoVlr: '0.84' }] : []),
      ],
    },
  }
})

const r = aprender(amostras)
assert.equal(r.amostras, 8)
const por = (cod: string) => r.componentes.find(c => c.codigo === cod)!
assert.equal(descreverMedida(por('SU001').regra.medida), 'L − 30')
assert.equal(descreverMedida(por('SU053').regra.medida), 'L/2 − 70')
assert.equal(descreverMedida(por('SU039').regra.medida), 'H − 54')
assert.deepEqual(por('SU053').regra.quantidade, { tipo: 'fixo', valor: 4 })
assert.equal(descreverMedida(por('VIDRO').regra.largura), 'L/2 − 76')
assert.equal(descreverMedida(por('VIDRO').regra.altura), 'H − 138')
assert.equal(por('FIT212').regra.quantidade.tipo, 'linear')
// Contramarco e sua conexão aparecem só em metade dos itens: viram a mesma opção.
assert.equal(por('CM060').regra.opcao, por('CM060').chave)
assert.equal(por('NYL-10005').regra.opcao, por('CM060').chave)
assert.equal(r.acerto.perfil, 100)
assert.equal(r.acerto.vidro, 100)
assert.equal(r.acerto.acessorio, 100)
// Preço sugerido por metro do marco: 30 R$/m.
assert.ok(Math.abs((por('SU001').precoSugerido || 0) - 30) < 0.01)

// Medida nova, com e sem contramarco.
const sem = calcularItem(r.componentes, 1400, 1300, new Set())
assert.equal(sem.find(l => l.codigo === 'SU001')?.medida, 1370)
assert.ok(!sem.some(l => l.codigo === 'CM060'))
const com = calcularItem(r.componentes, 1400, 1300, new Set([por('CM060').chave]))
assert.equal(com.find(l => l.codigo === 'CM060')?.medida, 1376)

// Comparação de um item já orçado: tudo igual.
for (const a of amostras) {
  const cmp = comparar(calcularItem(r.componentes, a.largura, a.altura, opcoesDoItem(r.componentes, a.composicao, a.quantidade)), linhasWvetro(a.composicao, a.quantidade))
  assert.ok(cmp.every(l => l.situacao === 'igual'), 'item ' + a.itemId + ' deveria bater: ' + JSON.stringify(cmp.filter(l => l.situacao !== 'igual')))
}
// Diferença de medida aparece.
const alterado = structuredClone(amostras[1])
;(alterado.composicao.perfis![0] as any).Medida = '0.900'
const cmp = comparar(calcularItem(r.componentes, alterado.largura, alterado.altura, new Set()), linhasWvetro(alterado.composicao, 1))
assert.equal(cmp.find(l => l.codigo === 'SU001')?.situacao, 'diferente')

// Tipologia fictícia orçada com 1, 2 ou 3 módulos: folha = L ÷ módulos, fixação em degraus, conexão de medida fixa.
const degrau = (mm: number, passo: number, folga: number) => Math.ceil((mm - folga) / passo)
const fixacao = (L: number, H: number) => 2 * (degrau(L, 400, 200) + degrau(H, 400, 200))
const desvioFolha: Record<number, number> = { 1: -50, 2: -33, 3: -27 }
const modular: Amostra[] = ([
  [600, 600, 1], [700, 500, 1], [800, 1250, 1], [900, 900, 1], [1050, 700, 1], [1300, 1650, 1], [1600, 800, 1],
  [1000, 600, 2], [1200, 1300, 2], [1800, 900, 2], [2100, 500, 2], [2400, 1700, 2],
  [2000, 600, 3], [2700, 1100, 3], [3000, 800, 3],
] as const).map(([L, H, n], i) => ({
  itemId: 'mod-' + i, largura: L, altura: H, quantidade: 1,
  composicao: {
    perfis: [
      { Codigo: 'XX097', Nome: 'TRAVESSA FOLHA', Posicao: 'L', Corte: '45/45', Medida: String((L / n + desvioFolha[n]) / 1000), Qtde: String(2 * n), CustoVlr: '10' },
      { Codigo: 'XX006', Nome: 'CONEXAO', Posicao: '', Corte: '90/90', Medida: '0.022', Qtde: '4', CustoVlr: '1' },
    ],
    vidros: [{ Codigo: 'VIDRO', Posicao: '1', Largura: L / n + desvioFolha[n] - 60, Altura: H - 108, Qtde: String(n), CustoVlr: '50' }],
    acessorios: [
      { Codigo: 'XPAR', Nome: 'PARAFUSO FIXACAO', Qtde: String(fixacao(L, H)), CustoVlr: '1' },
      { Codigo: 'XGUA', Nome: 'GUARNICAO DO VIDRO', Qtde: String((2 * L + 2 * n * H) / 1000), CustoVlr: '1' },
    ],
  },
}))
const m = aprender(modular)
const pm = (cod: string) => m.componentes.find(c => c.codigo === cod)!
assert.deepEqual(m.acerto, { perfil: 100, vidro: 100, acessorio: 100 })
assert.deepEqual(pm('XX097').regra.modulos?.vistos, [1, 2, 3])
assert.equal(pm('XX097').regra.medida?.porModulo, true)
assert.equal(descreverMedida(pm('XX006').regra.medida), '22 fixo')
assert.equal(pm('XPAR').regra.quantidade.tipo, 'degraus')
assert.match(descreverQuantidade(pm('XPAR').regra.quantidade), /^2 un a cada 400 mm da largura e da altura/)
for (const a of modular) {
  const c = comparar(calcularItem(m.componentes, a.largura, a.altura, opcoesDoItem(m.componentes, a.composicao, 1)), linhasWvetro(a.composicao, 1))
  assert.ok(c.every(l => l.situacao === 'igual'), a.itemId + ': ' + JSON.stringify(c.filter(l => l.situacao !== 'igual')))
}
// Medida nova: a mesma largura com 1 ou 2 módulos muda folha, vidro e guarnição, mas não a fixação.
const um = calcularItem(m.componentes, 1500, 1000, new Set([opcaoModulos(1)]))
const dois = calcularItem(m.componentes, 1500, 1000, new Set([opcaoModulos(2)]))
const linha = (ls: typeof um, cod: string) => ls.find(l => l.codigo === cod)!
assert.deepEqual([linha(um, 'XX097').quantidade, linha(um, 'XX097').medida], [2, 1450])
assert.deepEqual([linha(dois, 'XX097').quantidade, linha(dois, 'XX097').medida], [4, 717])
assert.deepEqual([linha(um, 'XGUA').quantidade, linha(dois, 'XGUA').quantidade], [5, 7])
assert.equal(linha(um, 'XPAR').quantidade, linha(dois, 'XPAR').quantidade)
assert.equal(linha(um, 'XPAR').quantidade, fixacao(1500, 1000))
// Sem informar, vale o nº de módulos mais comum.
assert.deepEqual(calcularItem(m.componentes, 1500, 1000), um)
// Regra gravada antes desta versão (sem módulos) continua calculando igual.
assert.equal(r.componentes.some(c => c.regra.modulos), false)
console.log('OK clone W.Vetro: módulos, fixação em degraus, medida fixa, fórmulas, opções, preço sugerido, cálculo e comparação')

// Fixo fictício com 1, 2 ou 4 vidros separados por montante de 30 mm: baguete e vidro = (L − perda − (n − 1) × 30) ÷ n.
// Só 5 itens com perfil (mais um item só de vidro, que não conta): a divisão fecha em todos e vale para 3 vidros, nunca orçado.
const fixoDiv = (L: number, n: number, perda: number) => (L - perda - (n - 1) * 30) / n
const divididos: Amostra[] = ([[1100, 1300, 1], [1900, 2300, 2], [2400, 2600, 2], [2900, 2000, 2], [3800, 2400, 4]] as const).map(([L, H, n], i) => ({
  itemId: 'div-' + i, largura: L, altura: H, quantidade: 1,
  composicao: {
    perfis: [
      { Codigo: 'YM01', Nome: 'MARCO', Posicao: 'L', Corte: '45/45', Medida: String((L - 4) / 1000), Qtde: '2', CustoVlr: '10' },
      { Codigo: 'YB01', Nome: 'BAGUETE', Posicao: 'L', Corte: '90/90', Medida: String(fixoDiv(L, n, 46) / 1000), Qtde: String(2 * n), CustoVlr: '5' },
    ],
    vidros: [{ Codigo: 'VIDRO', Posicao: '1', Largura: fixoDiv(L, n, 50), Altura: H - 50, Qtde: String(n), CustoVlr: '50' }],
    acessorios: [],
  },
}))
const soVidro: Amostra = { itemId: 'div-so-vidro', largura: 1500, altura: 1500, quantidade: 1, composicao: { perfis: [], vidros: [{ Codigo: 'VIDRO', Posicao: '1', Largura: 1450, Altura: 1450, Qtde: '1', CustoVlr: '50' }], acessorios: [] } }
assert.deepEqual(aprender([...divididos, soVidro]).componentes.find(c => c.codigo === 'YB01')!.regra.modulos?.vistos, [1, 2, 4])
const dv = aprender(divididos)
const pd = (cod: string) => dv.componentes.find(c => c.codigo === cod)!
assert.deepEqual(pd('YB01').regra.modulos?.vistos, [1, 2, 4])
assert.deepEqual(pd('YB01').regra.medida?.divisao, { perda: 46, entre: 30 })
assert.equal(descreverMedida(pd('YB01').regra.medida), '(L − 46 − (módulos − 1) × 30) ÷ módulos')
const tres = calcularItem(dv.componentes, 3000, 2000, new Set([opcaoModulos(3)]))
assert.equal(linha(tres, 'YB01').quantidade, 6)
assert.ok(Math.abs(linha(tres, 'YB01').medida! - fixoDiv(3000, 3, 46)) < 0.1)
assert.equal(linha(tres, 'VIDRO').quantidade, 3)
assert.ok(Math.abs(linha(tres, 'VIDRO').largura! - fixoDiv(3000, 3, 50)) < 0.1)
for (const a of divididos) {
  const c = comparar(calcularItem(dv.componentes, a.largura, a.altura, opcoesDoItem(dv.componentes, a.composicao, 1)), linhasWvetro(a.composicao, 1))
  assert.ok(c.every(l => l.situacao === 'igual'), a.itemId + ': ' + JSON.stringify(c.filter(l => l.situacao !== 'igual')))
}
console.log('OK clone W.Vetro: divisão entre módulos (montante), com poucos itens e nº de módulos novo')

// Porta fictícia: sem a travessa inferior, o baguete e o vidro ficam mais altos (fórmula muda com a opção).
// Peça repetida com o mesmo código (largura e altura) mantém a identidade mesmo quando L > H.
const porta: Amostra[] = [[900, 2100], [1000, 2200], [1100, 2150], [2600, 2300], [2500, 2000], [2400, 2250], [1500, 2400], [2700, 2100], [1300, 2500], [3000, 2350]].map(([L, H], i) => {
  const inferior = i % 5 < 3
  return {
    itemId: 'porta-' + i, largura: L, altura: H, quantidade: 1,
    composicao: {
      perfis: [
        { Codigo: 'YYTUB', Nome: 'TUBO', Posicao: 'L', Corte: '90/90', Medida: String((L - 50) / 1000), Qtde: '2' },
        { Codigo: 'YYTUB', Nome: 'TUBO', Posicao: 'L', Corte: '90/90', Medida: String((H - 50) / 1000), Qtde: '2' },
        ...(inferior ? [{ Codigo: 'YYINF', Nome: 'TRAVESSA INFERIOR', Posicao: 'L', Corte: '90/90', Medida: String((L / 2 - 60) / 1000), Qtde: '2' }] : []),
        { Codigo: 'YYBAG', Nome: 'BAGUETE', Posicao: 'H', Corte: '90/90', Medida: String((H - (inferior ? 185 : 150)) / 1000), Qtde: '4' },
      ],
      vidros: [{ Codigo: 'VIDRO', Posicao: '1', Largura: L / 2 - 66, Altura: H - (inferior ? 167 : 132), Qtde: '2' }],
      acessorios: [{ Codigo: 'YYPAR', Nome: 'PARAFUSO', Qtde: inferior ? '12' : '8' }],
    },
  }
})
const pt = aprender(porta)
const pp = (cod: string) => pt.componentes.find(c => c.codigo === cod)!
assert.deepEqual(pt.acerto, { perfil: 100, vidro: 100, acessorio: 100 })
assert.deepEqual(pt.componentes.filter(c => c.codigo === 'YYTUB').map(c => descreverMedida(c.regra.medida)), ['L − 50', 'H − 50'])
assert.equal(pp('YYBAG').regra.variantes?.length, 1)
assert.deepEqual(descreverVariantes(pp('YYPAR').regra), ['sem TRAVESSA INFERIOR: 8 fixo'])
const op = pp('YYINF').chave
const bag = (o?: Set<string>) => calcularItem(pt.componentes, 2000, 2200, o).find(l => l.codigo === 'YYBAG')?.medida
assert.deepEqual([bag(new Set([op])), bag(new Set()), bag()], [2015, 2050, 2015])
for (const a of porta) {
  const c = comparar(calcularItem(pt.componentes, a.largura, a.altura, opcoesDoItem(pt.componentes, a.composicao, 1)), linhasWvetro(a.composicao, 1))
  assert.ok(c.every(l => l.situacao === 'igual'), a.itemId + ': ' + JSON.stringify(c.filter(l => l.situacao !== 'igual')))
}

// Revestimento ripado fictício: fileiras de tubo pela altura × pontos pela largura, e silicone pelos metros de cantoneira.
const ripado: Amostra[] = [[3000, 2200], [1200, 4150], [6550, 1500], [2965, 1152], [17570, 900], [480, 2150], [5270, 3005], [8034, 2960], [1697, 3167], [11300, 2300]].map(([L, H], i) => {
  const tubos = Math.ceil(H / 1000) + 1
  const cant = i % 3 === 0 ? { L: 0, H: 1 } : i % 3 === 1 ? { L: 2, H: 0 } : { L: 1, H: 1 }
  return {
    itemId: 'rip-' + i, largura: L, altura: H, quantidade: 1,
    composicao: {
      perfis: [
        { Codigo: 'ZZTUB', Nome: 'TUBO', Posicao: 'L', Corte: '90/90', Medida: String(L / 1000), Qtde: String(tubos) },
        ...(cant.L ? [{ Codigo: 'ZZCAN', Nome: 'CANTONEIRA', Posicao: 'L', Corte: '90/90', Medida: String(L / 1000), Qtde: String(cant.L) }] : []),
        ...(cant.H ? [{ Codigo: 'ZZCAN', Nome: 'CANTONEIRA', Posicao: 'H', Corte: '90/90', Medida: String(H / 1000), Qtde: String(cant.H) }] : []),
      ],
      acessorios: [
        { Codigo: 'ZZFIX', Nome: 'PARAFUSO DE PAREDE', Qtde: String(tubos * (Math.ceil(L / 1000) + 1)) },
        { Codigo: 'ZZRIP', Nome: 'PARAFUSO DA RIPA', Qtde: String(tubos * Math.ceil(L / 120)) },
        { Codigo: 'ZZSIL', Nome: 'SILICONE', Qtde: String((cant.L * L + cant.H * H) / 12000) },
      ],
    },
  }
})
const rp = aprender(ripado)
const rq = (cod: string) => rp.componentes.find(c => c.codigo === cod)!.regra.quantidade
assert.equal(rp.acerto.acessorio, 100)
assert.deepEqual(rq('ZZFIX'), { tipo: 'grade', pecas: 1, passoL: 1000, fixoL: 1, passoH: 1000, fixoH: 1 })
assert.deepEqual(rq('ZZRIP'), { tipo: 'grade', pecas: 1, passoL: 120, fixoL: 0, passoH: 1000, fixoH: 1 })
assert.equal(rq('ZZSIL').tipo, 'metros')
assert.match(descreverQuantidade(rq('ZZSIL')), /^0,0833 × metros de ZZCAN$/)
console.log('OK clone W.Vetro: fórmula por opção, peça repetida, grade de fixação e consumo por metros')

// Box fictício: até 1900 mm de altura as folhas saem em medida padrão de 50 em 50 mm; acima, sob medida.
const box: Amostra[] = [[1522, 1900], [1744, 1900], [1488, 1900], [1407, 1900], [1293, 1900], [1420, 1900], [1525, 1900], [1160, 1900], [1410, 2300], [1472, 2160], [1750, 2200], [1570, 2100], [1160, 2200], [1790, 2250], [1655, 2400], [1330, 2050]].map(([L, H], i) => ({
  itemId: 'box-' + i, orcamentoId: 'orc-' + i, largura: L, altura: H, quantidade: 1,
  composicao: {
    vidros: [{ Codigo: 'VIDRO', Posicao: '1', Largura: H <= 1900 ? Math.ceil((L / 2 - 10) / 50) * 50 : L / 2, Altura: H - 55, Qtde: '1' }],
    acessorios: [{ Codigo: 'BXSIL', Nome: 'SILICONE', Qtde: String((2 * L + 3 * H) / 10000) }],
  },
}))
const bx = aprender(box)
assert.deepEqual([bx.acerto.vidro, bx.acerto.acessorio], [100, 100])
assert.match(descreverVariantes(bx.componentes[0].regra).join(), /altura até 1900 mm: L\/2 − 10 \(sobe para múltiplo de 50\)/)
const folha = (L: number, H: number) => calcularItem(bx.componentes, L, H).find(l => l.categoria === 'vidro')?.largura
assert.deepEqual([folha(1530, 1900), folha(1530, 2200), folha(1320, 1900)], [800, 765, 650])

// Veneziana fictícia: 1 régua a cada 60 mm da altura, descontados 1140 mm de quadro. O último item é um pedido fora do padrão
// (veneziana na porta inteira) e não pode estragar a regra dos outros.
const venez: Amostra[] = [2040, 2045, 2100, 2105, 2160, 2165, 2220, 2225, 2340, 2345, 2122].map((H, i) => ({
  itemId: 'ven-' + i, orcamentoId: 'v-' + i, largura: 1500 + ((i * 7) % 10) * 90, altura: H, quantidade: 1,
  composicao: { perfis: [{ Codigo: 'VVREG', Nome: 'VENEZIANA', Posicao: 'L', Corte: '90/90', Medida: String((1500 + ((i * 7) % 10) * 90 - 78) / 1000), Qtde: String(Math.ceil((H - 1140) / 60) + (i === 10 ? 16 : 0)) }] },
}))
const vn = aprender(venez)
assert.equal(vn.componentes[0].acertos, 10)
assert.match(descreverQuantidade(vn.componentes[0].regra.quantidade), /^1 un a cada 60 mm da altura \(folga 11[34]0 mm\)$/)

// Claraboia fictícia: a altura da ventilação (10, 100 ou 500 mm) é escolhida e define o nº de réguas.
const clara: Amostra[] = Array.from({ length: 15 }, (_, i) => {
  const L = 1000 + 130 * i, H = 800 + ((i * 4) % 15) * 90, vent = [10, 100, 500][i % 3]
  return {
    itemId: 'cla-' + i, orcamentoId: 'c-' + i, largura: L, altura: H, quantidade: 1,
    composicao: { perfis: [
      { Codigo: 'CCREG', Nome: 'VENEZIANA', Posicao: 'L', Corte: '90/90', Medida: String((L - 50) / 1000), Qtde: String({ 10: 2, 100: 4, 500: 16 }[vent]) },
      { Codigo: 'CCPE', Nome: 'PE', Posicao: 'L', Corte: '90/90', Medida: String(vent / 1000), Qtde: '6' },
    ] },
  }
})
const cl = aprender(clara)
const pe = cl.componentes.find(c => c.codigo === 'CCPE')!
assert.equal(cl.acerto.perfil, 100)
assert.deepEqual(pe.regra.escolhas?.vistos, [10, 100, 500])
const reguas = (v: number) => calcularItem(cl.componentes, 1500, 900, new Set([opcaoMedida(pe.chave, v)])).map(l => [l.codigo, l.quantidade, l.medida])
assert.deepEqual(reguas(100), [['CCREG', 4, 1450], ['CCPE', 6, 100]])
assert.deepEqual(reguas(500), [['CCREG', 16, 1450], ['CCPE', 6, 500]])
for (const [regras, itens] of [[bx, box], [vn, venez.slice(0, 10)], [cl, clara]] as const) for (const a of itens) {
  const c = comparar(calcularItem(regras.componentes, a.largura, a.altura, opcoesDoItem(regras.componentes, a.composicao, 1)), linhasWvetro(a.composicao, 1))
  assert.ok(c.every(l => l.situacao === 'igual'), a.itemId + ': ' + JSON.stringify(c.filter(l => l.situacao !== 'igual')))
}
console.log('OK clone W.Vetro: medida padrão por faixa de altura, réguas, medida escolhida e consumo fino')

// Janela fictícia com grade: o marco comum (MMSUP) sai e entra o marco da grade (MMGRA). O último item é um pedido
// fora do padrão sem marco nenhum, que não pode impedir a troca.
const grade: Amostra[] = Array.from({ length: 80 }, (_, i) => {
  const L = 900 + 37 * i, H = 1000 + ((i * 5) % 12) * 60, comGrade = [1, 5, 9].includes(i), semMarco = i === 79
  return {
    itemId: 'gra-' + i, orcamentoId: 'g-' + i, largura: L, altura: H, quantidade: 1,
    composicao: { perfis: [
      ...(comGrade ? [{ Codigo: 'MMGRA', Nome: 'MARCO DA GRADE', Posicao: 'L', Corte: '90/90', Medida: String((L - 30) / 1000), Qtde: '1' }]
        : semMarco ? [] : [{ Codigo: 'MMSUP', Nome: 'MARCO SUPERIOR', Posicao: 'L', Corte: '90/90', Medida: String((L - 30) / 1000), Qtde: '1' }]),
      { Codigo: 'MMFOL', Nome: 'FOLHA', Posicao: 'H', Corte: '90/90', Medida: String((H - 54) / 1000), Qtde: '2' },
    ] },
  }
})
const gr = aprender(grade)
const marco = gr.componentes.find(c => c.codigo === 'MMSUP')!, marcoGrade = gr.componentes.find(c => c.codigo === 'MMGRA')!
assert.equal(marco.regra.opcao, undefined)
assert.equal(marco.regra.saiCom, marcoGrade.chave)
const marcos = (o?: Set<string>) => calcularItem(gr.componentes, 1500, 1200, o).filter(l => l.codigo !== 'MMFOL').map(l => l.codigo)
assert.deepEqual([marcos(), marcos(new Set()), marcos(new Set([marcoGrade.chave]))], [['MMSUP'], ['MMSUP'], ['MMGRA']])
for (const a of grade.slice(0, 79)) {
  const c = comparar(calcularItem(gr.componentes, a.largura, a.altura, opcoesDoItem(gr.componentes, a.composicao, 1)), linhasWvetro(a.composicao, 1))
  assert.ok(c.every(l => l.situacao === 'igual'), a.itemId + ': ' + JSON.stringify(c.filter(l => l.situacao !== 'igual')))
}

// Maxim-ar fictício com peitoril fixo: a altura da folha é escolhida no orçamento; o fixo completa o vão
// (H − folha − 83) e o vidro da folha acompanha a folha (folha − 43).
const maxim: Amostra[] = [[600, 1500, 450], [800, 1700, 1300], [1000, 1500, 450], [1300, 1471, 1218], [650, 1800, 850], [1200, 1400, 600], [900, 2000, 1500], [700, 1600, 1000]].map(([L, H, F], i) => ({
  itemId: 'max-' + i, orcamentoId: 'm-' + i, largura: L, altura: H, quantidade: 1,
  composicao: {
    perfis: [
      { Codigo: 'MXMAR', Nome: 'MARCO', Posicao: 'L', Corte: '45/45', Medida: String((L - 4) / 1000), Qtde: '2' },
      { Codigo: 'MXFOL', Nome: 'MONTANTE DA FOLHA', Posicao: 'H', Corte: '45/45', Medida: String(F / 1000), Qtde: '2' },
      { Codigo: 'MXFIX', Nome: 'INVERSOR DO FIXO', Posicao: 'H', Corte: '90/90', Medida: String((H - F - 83) / 1000), Qtde: '2' },
    ],
    vidros: [{ Codigo: 'VIDRO', Posicao: '1', Largura: L - 102, Altura: F - 43, Qtde: '1' }],
  },
}))
const mx = aprender(maxim)
const mc = (cod: string) => mx.componentes.find(c => c.codigo === cod)!
assert.equal(mc('MXFOL').regra.informada, true)
assert.equal(descreverMedida(mc('MXFIX').regra.medida), 'H − medida informada − 83')
assert.equal(descreverMedida(mc('VIDRO').regra.altura), 'medida informada − 43')
assert.deepEqual([mx.acerto.perfil, mx.acerto.vidro], [100, 100])
const comFolha = calcularItem(mx.componentes, 1000, 1600, new Set([opcaoInformada(mc('MXFOL').chave, 700)]))
assert.deepEqual(comFolha.map(l => [l.codigo, l.medida ?? l.altura]), [['MXMAR', 996], ['MXFOL', 700], ['MXFIX', 817], ['VIDRO', 657]])
// Sem informar, vale a fórmula aprendida da própria folha e o fixo continua fechando o vão.
const semFolha = calcularItem(mx.componentes, 1000, 1600)
const f0 = semFolha.find(l => l.codigo === 'MXFOL')!.medida!
assert.equal(semFolha.find(l => l.codigo === 'MXFIX')!.medida, 1600 - f0 - 83)
for (const a of maxim) {
  const c = comparar(calcularItem(mx.componentes, a.largura, a.altura, opcoesDoItem(mx.componentes, a.composicao, 1)), linhasWvetro(a.composicao, 1))
  assert.ok(c.every(l => l.situacao === 'igual'), a.itemId + ': ' + JSON.stringify(c.filter(l => l.situacao !== 'igual')))
}
// Peças que só acompanham uma medida sem fórmula (sem completar o vão) não viram medida informada.
assert.ok(!aprender(maxim.map(a => ({ ...a, composicao: { ...a.composicao, perfis: a.composicao.perfis!.filter(p => p.Codigo !== 'MXFIX') } }))).componentes.some(c => c.regra.informada))

// Porta fictícia de 8 folhas: folha = (L − 432) ÷ 8.
const oito: Amostra[] = [9000, 10200, 11240, 10122, 9500, 12500].map((L, i) => ({
  itemId: 'oito-' + i, largura: L, altura: 3000, quantidade: 1,
  composicao: { perfis: [{ Codigo: 'OIFOL', Nome: 'FOLHA', Posicao: 'L', Corte: '90/90', Medida: String(Math.floor((L - 432) / 8) / 1000), Qtde: '8' }] },
}))
assert.equal(descreverMedida(aprender(oito).componentes[0].regra.medida), 'L/8 − 54')
console.log('OK clone W.Vetro: troca de peça por opção, medida informada no orçamento e folha de 8 folhas')

// Janela fictícia com arremate opcional: a borracha GGXX acompanha quase sempre o arremate (ARR), mas na verdade só sai
// quando entra a borracha GGYY. Ela não pode ficar presa ao grupo do arremate: passa a "sempre, menos com GGYY".
const borracha: Amostra[] = Array.from({ length: 40 }, (_, i) => {
  const L = 1000 + 25 * i, H = 900 + ((i * 7) % 10) * 50, comArremate = i % 4 !== 0, trocada = i % 4 === 0 && i <= 20
  return {
    itemId: 'bor-' + i, orcamentoId: 'b-' + i, largura: L, altura: H, quantidade: 1,
    composicao: {
      perfis: [
        { Codigo: 'BBMAR', Nome: 'MARCO', Posicao: 'L', Corte: '90/90', Medida: String((L - 30) / 1000), Qtde: '2' },
        ...(comArremate ? [{ Codigo: 'ARR', Nome: 'ARREMATE', Posicao: 'L', Corte: '45/45', Medida: String((L + 44) / 1000), Qtde: '2' }] : []),
      ],
      acessorios: [trocada ? { Codigo: 'GGYY', Nome: 'BORRACHA LARGA', Qtde: String(L / 1000) } : { Codigo: 'GGXX', Nome: 'BORRACHA', Qtde: String((L + 2 * H) / 1000) }],
    },
  }
})
const bo = aprender(borracha)
const gx = bo.componentes.find(c => c.codigo === 'GGXX')!, gy = bo.componentes.find(c => c.codigo === 'GGYY')!
assert.equal(gx.regra.opcao, undefined)
assert.equal(gx.regra.saiCom, gy.chave)
for (const a of borracha) {
  const c = comparar(calcularItem(bo.componentes, a.largura, a.altura, opcoesDoItem(bo.componentes, a.composicao, 1)), linhasWvetro(a.composicao, 1))
  assert.ok(c.every(l => l.situacao === 'igual'), a.itemId + ': ' + JSON.stringify(c.filter(l => l.situacao !== 'igual')))
}
// Se o grupo erra pouco a mais que a troca (menos de 3 itens), a peça continua no grupo do arremate.
const poucos = borracha.filter((_, i) => !(i % 4 === 0 && i > 20) || i === 24)
assert.equal(aprender(poucos).componentes.find(c => c.codigo === 'GGXX')!.regra.saiCom, undefined)
console.log('OK clone W.Vetro: peça presa ao grupo errado sai por troca')

// Folga do vão: janela fictícia em que 2 orçamentos foram digitados com a medida do vão e o W.Vetro descontou 24 mm
// (12 por lado) na largura e na altura. O clone descobre a folga no item, aprende as fórmulas sem ser puxado por eles
// e, com a opção, bate peça por peça. Sem a opção, o cálculo é o de sempre.
const janelaFolga = (L: number, H: number) => ({
  perfis: [
    { Codigo: 'FFMAR', Nome: 'MARCO', Posicao: 'L', Corte: '90/90', Medida: String((L - 30) / 1000), Qtde: '2' },
    { Codigo: 'FFMON', Nome: 'MONTANTE', Posicao: 'H', Corte: '90/90', Medida: String((H - 54) / 1000), Qtde: '2' },
    { Codigo: 'FFTRV', Nome: 'TRAVESSA', Posicao: 'L', Corte: '90/90', Medida: String((L / 2 - 70) / 1000), Qtde: '4' },
    { Codigo: 'FFLAT', Nome: 'LATERAL', Posicao: 'H', Corte: '90/90', Medida: String((H - 80) / 1000), Qtde: '4' },
  ],
  vidros: [{ Codigo: 'VIDRO', Especificacao: 'INCOLOR', Posicao: '1', Largura: L / 2 - 76, Altura: H - 138, Qtde: '2' }],
})
const comFolgaVao: Amostra[] = Array.from({ length: 12 }, (_, i) => {
  const L = 900 + 70 * i, H = 1000 + ((i * 3) % 7) * 60, vao = i === 2 || i === 7
  return { itemId: 'fol-' + i, orcamentoId: 'f-' + i, largura: L, altura: H, quantidade: 1, composicao: vao ? janelaFolga(L - 24, H - 24) : janelaFolga(L, H) }
})
const fo = aprender(comFolgaVao)
assert.equal(descreverMedida(fo.componentes.find(c => c.codigo === 'FFMAR')!.regra.medida), 'L − 30')
for (const a of comFolgaVao) {
  const op = opcoesDoItem(fo.componentes, a.composicao, 1, a.largura, a.altura)
  assert.equal([...op].some(o => o.startsWith('folga:')), a.itemId === 'fol-2' || a.itemId === 'fol-7', a.itemId)
  const c = comparar(calcularItem(fo.componentes, a.largura, a.altura, op), linhasWvetro(a.composicao, 1))
  assert.ok(c.every(l => l.situacao === 'igual'), a.itemId + ': ' + JSON.stringify(c.filter(l => l.situacao !== 'igual')))
}
assert.equal([...opcoesDoItem(fo.componentes, comFolgaVao[2].composicao, 1, 1040, 1360)].find(o => o.startsWith('folga:')), opcaoFolga(24, 24))
// Porta: sem folga embaixo, desconta só metade na altura.
const portaVao = janelaFolga(1476, 2188)
assert.equal([...opcoesDoItem(fo.componentes, portaVao, 1, 1500, 2200)].find(o => o.startsWith('folga:')), opcaoFolga(24, 12))
assert.deepEqual(folgaDe(new Set([opcaoFolga(24, 12)])), { dL: 24, dH: 12 })
assert.deepEqual(calcularItem(fo.componentes, 1500, 2200, new Set([opcaoFolga(24, 12)])), calcularItem(fo.componentes, 1476, 2188, new Set()))
// Erro pequeno (menos de 4 peças) não vira folga.
assert.equal([...opcoesDoItem(fo.componentes, janelaFolga(1500, 1200), 1, 1503, 1200)].some(o => o.startsWith('folga:')), false)
console.log('OK clone W.Vetro: folga do vão descontada pelo W.Vetro')

// Acréscimo (folga negativa): porta fictícia com só 5 itens, em que 2 itens de um orçamento foram digitados com a medida
// menor e o W.Vetro cortou tudo 24 mm maior na largura e na altura. O clone reconhece o acréscimo no item e bate tudo.
const comAcrescimo: Amostra[] = [[840, 2100], [840, 2100], [900, 2200], [900, 2150], [900, 2150]].map(([L, H], i) => {
  const maior = i >= 3
  return { itemId: 'acr-' + i, orcamentoId: maior ? 'acr-b' : 'acr-a', largura: L, altura: H, quantidade: 1, composicao: maior ? janelaFolga(L + 24, H + 24) : janelaFolga(L, H) }
})
const ac = aprender(comAcrescimo)
assert.equal(descreverMedida(ac.componentes.find(c => c.codigo === 'FFMAR')!.regra.medida), 'L − 30')
for (const a of comAcrescimo) {
  const op = opcoesDoItem(ac.componentes, a.composicao, 1, a.largura, a.altura)
  assert.equal([...op].find(o => o.startsWith('folga:')), a.orcamentoId === 'acr-b' ? opcaoFolga(-24, -24) : undefined, a.itemId)
  const c = comparar(calcularItem(ac.componentes, a.largura, a.altura, op), linhasWvetro(a.composicao, 1))
  assert.ok(c.every(l => l.situacao === 'igual'), a.itemId + ': ' + JSON.stringify(c.filter(l => l.situacao !== 'igual')))
}
assert.deepEqual(folgaDe(new Set([opcaoFolga(-24, -24)])), { dL: -24, dH: -24 })
assert.deepEqual(calcularItem(ac.componentes, 900, 2150, new Set([opcaoFolga(-24, -24)])), calcularItem(ac.componentes, 924, 2174, new Set()))
// Sinais trocados (um eixo desconta e o outro acrescenta) não valem.
assert.deepEqual(folgaDe(new Set([opcaoFolga(24, -12)])), { dL: 0, dH: 0 })
console.log('OK clone W.Vetro: acréscimo (folga negativa) do W.Vetro')

// Porta fictícia de 1 folha que corre atrás da parede: o tubo superior e o trilho têm o dobro do vão
// (2 × L + 38 e 2 × L), a travessa continua L − 35.
const portaParede = (L: number, H: number) => ({
  perfis: [
    { Codigo: 'TBX', Nome: 'TUBO SUPERIOR', Posicao: 'L', Corte: '45/90', Medida: String((2 * L + 38) / 1000), Qtde: '1', CustoVlr: '10' },
    { Codigo: 'TRX', Nome: 'TRILHO SUPERIOR', Posicao: 'L', Corte: '90/90', Medida: String((2 * L) / 1000), Qtde: '1', CustoVlr: '10' },
    { Codigo: 'TVX', Nome: 'TRAVESSA', Posicao: 'L', Corte: '90/90', Medida: String((L - 35) / 1000), Qtde: '2', CustoVlr: '10' },
    { Codigo: 'MTX', Nome: 'MONTANTE', Posicao: 'H', Corte: '90/90', Medida: String((H - 40) / 1000), Qtde: '2', CustoVlr: '10' },
  ],
})
const parede: Amostra[] = [[710, 2100], [740, 1950], [800, 2100], [900, 2100], [1100, 2200], [1200, 2650]].map(([L, H], i) => (
  { itemId: 'par-' + i, orcamentoId: 'p-' + i, largura: L, altura: H, quantidade: 1, composicao: portaParede(L, H) }))
const pa = aprender(parede)
assert.equal(descreverMedida(pa.componentes.find(c => c.codigo === 'TBX')!.regra.medida), '2 × L + 38')
assert.equal(descreverMedida(pa.componentes.find(c => c.codigo === 'TRX')!.regra.medida), '2 × L')
assert.equal(descreverMedida(pa.componentes.find(c => c.codigo === 'TVX')!.regra.medida), 'L − 35')
for (const a of parede) assert.ok(comparar(calcularItem(pa.componentes, a.largura, a.altura, new Set()), linhasWvetro(a.composicao, 1)).every(l => l.situacao === 'igual'), a.itemId)
// Com 2 itens só não dá para separar o dobro de coincidência: continua a fórmula comum.
assert.notEqual(aprender(parede.slice(0, 2)).componentes.find(c => c.codigo === 'TRX')!.regra.medida!.fator, 2)
console.log('OK clone W.Vetro: dobro do vão (porta que corre atrás da parede)')

// Vidro fictício "L/2 − 66" que o W.Vetro arredonda em 0,5 a 1 mm (nenhum desvio se repete) e 2 itens de
// outra configuração com desvio exato −62. A moda exata ficava com −62 (2 itens); o desvio denso acha −66 (6 itens).
const vidroArred: [number, number, number][] = [[695, 282, 477], [1032, 450, 1682], [1035, 451, 1758], [1500, 683, 859], [1200, 535, 880], [1600, 734, 900], [1000, 438, 488], [1080, 478, 493]]
const correrVd: Amostra[] = vidroArred.map(([L, vl, H], i) => ({
  itemId: 'vd-' + i, orcamentoId: 'o-vd-' + i, largura: L, altura: H + 120, quantidade: 1,
  composicao: {
    perfis: [{ Codigo: 'TRX', Nome: 'TRILHO', Posicao: 'L', Corte: '90/90', Medida: String((L - 28) / 1000), Qtde: '1', CustoVlr: '10' }],
    vidros: [{ Codigo: 'VIDRO', Especificacao: 'INCOLOR 6MM', Posicao: '', Largura: vl, Altura: H, Qtde: '2', M2: '1', CustoVlr: '100' }],
  },
}))
const vd = aprender(correrVd)
assert.equal(descreverMedida(vd.componentes.find(c => c.codigo === 'VIDRO')!.regra.largura), 'L/2 − 66')
const vidrosIguais = correrVd.filter(a => comparar(calcularItem(vd.componentes, a.largura, a.altura, new Set()), linhasWvetro(a.composicao, 1)).every(l => l.situacao === 'igual'))
assert.equal(vidrosIguais.length, 6)
// Com todos os desvios iguais, continua a moda de sempre.
assert.equal(descreverMedida(r.componentes.find(c => c.codigo === 'VIDRO')!.regra.largura), 'L/2 − 76')
console.log('OK clone W.Vetro: desvio denso com arredondamento do W.Vetro')

// Bucha fictícia: 1 a cada 500 mm na travessa de cima e 2 a cada 500 mm da altura (as duas laterais).
// Com o mesmo peso nos dois eixos não fecha; com peso 2 na altura acerta todos.
const buchaMedidas: [number, number][] = [[1200, 2100], [1500, 2100], [1510, 2100], [2000, 2200], [2050, 2200], [2600, 2200], [1300, 900], [2600, 950], [1600, 2700], [3000, 2200]]
const buchaAm: Amostra[] = buchaMedidas.map(([L, H], i) => ({
  itemId: 'bu-' + i, orcamentoId: 'o-bu-' + i, largura: L, altura: H, quantidade: 1,
  composicao: {
    perfis: [{ Codigo: 'TRX', Nome: 'TRILHO', Posicao: 'L', Corte: '90/90', Medida: String((L - 28) / 1000), Qtde: '1', CustoVlr: '10' }],
    acessorios: [{ Codigo: 'XBUC', Nome: 'BUCHA', Qtde: String(Math.ceil(L / 500) + 2 * Math.ceil(H / 500)), CustoVlr: '1' }],
  },
}))
const bu = aprender(buchaAm).componentes.find(c => c.codigo === 'XBUC')!
assert.equal(descreverQuantidade(bu.regra.quantidade), '1 un a cada 500 mm da largura + 2 un a cada 500 mm da altura')
assert.equal(calcularItem([bu], 1800, 2400, new Set())[0].quantidade, 4 + 2 * 5)
// Peso igual nos dois eixos continua como antes.
assert.equal(descreverQuantidade({ tipo: 'degraus', base: 'S', pecas: 2, passo: 500, folga: 0, fixo: 1 }), '2 un a cada 500 mm da largura e da altura + 1')
console.log('OK clone W.Vetro: fixação com peso diferente na altura (laterais) e na largura')

// Plano de corte: 2 janelas, marco 1370 mm (2 por janela), barra de 6000 mm → cabem 4 em 1 barra.
import { planoDeCorte } from '../lib/cloneWvetroPlano'
const planoT = planoDeCorte([{ categoria: 'perfil', codigo: 'SU001', nome: 'MARCO', quantidade: 2, medida: 1370, chave: 'k' }], { SU001: { id: 'p1', tamanho_barra_mm: 6000 } }, 2, 0, 0)
assert.equal(planoT.barrasNovas, 1)
assert.equal(planoT.barras[0].sobra_mm, 6000 - 4 * 1370)
const planoP = planoDeCorte([{ categoria: 'perfil', codigo: 'SU999', nome: 'X', quantidade: 1, medida: 1000, chave: 'k2' }], {}, 1, 0, 0)
assert.deepEqual(planoP.barraPendente, ['SU999'])
console.log('OK plano de corte do clone')

// Fita fictícia vendida em metro: 0,2 m por fita, uma fita a cada 600 mm de largura (1200 → 0,4; 1500 → 0,6;
// 2000 → 0,8). Quantidade fracionada não entrava nos degraus e ficava "0,6 fixo", errando as larguras de 2 e 4 fitas.
const fitaMedidas = [1200, 1500, 1520, 1600, 1650, 1700, 1962, 2000, 1500, 1580]
const fitaAm: Amostra[] = fitaMedidas.map((L, i) => ({
  itemId: 'fi-' + i, orcamentoId: 'o-fi-' + i, largura: L, altura: 2200 + i * 10, quantidade: 1,
  composicao: {
    perfis: [{ Codigo: 'TRF', Nome: 'TRILHO', Posicao: 'L', Corte: '90/90', Medida: String((L - 28) / 1000), Qtde: '1', CustoVlr: '10' }],
    acessorios: [{ Codigo: 'XFITA', Nome: 'FITA', Qtde: (0.2 * Math.ceil(L / 600)).toFixed(1), CustoVlr: '1' }],
  },
}))
const fi = aprender(fitaAm).componentes.find(c => c.codigo === 'XFITA')!
assert.equal(fi.regra.quantidade.tipo, 'degraus')
assert.equal(fi.acertos, fitaMedidas.length)
assert.equal(descreverQuantidade(fi.regra.quantidade), '0,2 un a cada 600 mm da largura')
assert.ok(Math.abs(calcularItem([fi], 1800, 2200, new Set())[0].quantidade - 0.6) < 1e-9)
assert.ok(Math.abs(calcularItem([fi], 2500, 2200, new Set())[0].quantidade - 1) < 1e-9)
// Consumo contínuo (não múltiplo de uma fração) continua fora dos degraus.
const siliconeAm: Amostra[] = fitaMedidas.map((L, i) => ({
  itemId: 'si-' + i, orcamentoId: 'o-si-' + i, largura: L, altura: 2200, quantidade: 1,
  composicao: { acessorios: [{ Codigo: 'XSIL', Nome: 'SILICONE', Qtde: (0.3 * L / 1000 + 0.1717).toFixed(4), CustoVlr: '1' }] },
}))
assert.notEqual(aprender(siliconeAm).componentes.find(c => c.codigo === 'XSIL')!.regra.quantidade.tipo, 'degraus')
console.log('OK clone W.Vetro: fixação em degraus com quantidade fracionada (fita em metro)')

// Chumbador fictício de porta de giro: 2 a cada 500 mm da altura + 2 (H 1000 → 6; 2000 → 10; 2100 → 12; 2600 → 14).
// A reta arredondada (5 × H + 1) acerta todos menos o de 2000 mm; os degraus fecham em todos e passam a valer
// mesmo com ganho de 1 item só (antes exigiam 2). No empate entre degraus, fica o de um eixo só, sem folga nem
// fixo negativo (antes saía "2 a cada 450 mm da largura e da altura, folga 200, − 2", que erra porta mais larga).
const chumbMedidas: [number, number][] = [[800, 2100], [900, 2100], [700, 2100], [860, 2200], [800, 2200], [900, 2170], [900, 1000], [675, 2000], [803, 2600], [1000, 2200], [770, 2159], [730, 2150]]
const chumbAm: Amostra[] = chumbMedidas.map(([L, H], i) => ({
  itemId: 'ch-' + i, orcamentoId: 'o-ch-' + i, largura: L, altura: H, quantidade: 1,
  composicao: {
    perfis: [{ Codigo: 'CMX', Nome: 'CONTRAMARCO', Posicao: 'H', Corte: '90/90', Medida: String((H - 5) / 1000), Qtde: '2', CustoVlr: '10' }],
    acessorios: [{ Codigo: 'XCHU', Nome: 'CHUMBADOR', Qtde: String(2 * Math.ceil(H / 500) + 2), CustoVlr: '1' }],
  },
}))
const ch = aprender(chumbAm).componentes.find(c => c.codigo === 'XCHU')!
assert.equal(ch.regra.quantidade.tipo, 'degraus')
assert.equal(ch.acertos, chumbMedidas.length)
assert.equal(ch.regra.quantidade.tipo === 'degraus' && ch.regra.quantidade.base, 'H')
assert.equal(calcularItem([ch], 1400, 2100, new Set())[0].quantidade, 12)
assert.equal(calcularItem([ch], 900, 2700, new Set())[0].quantidade, 2 * 6 + 2)
assert.equal(calcularItem([ch], 900, 1400, new Set())[0].quantidade, 2 * 3 + 2)
console.log('OK clone W.Vetro: degraus que fecham em todos os itens vencem a reta arredondada')
