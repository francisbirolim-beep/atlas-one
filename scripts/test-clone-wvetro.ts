// Teste do clone W.Vetro com dados fictícios: aprende fórmulas conhecidas e confere cálculo e comparação.
import assert from 'node:assert/strict'
import { aprender, calcularItem, comparar, linhasWvetro, opcoesDoItem, descreverMedida, type Amostra } from '../lib/cloneWvetro'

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
console.log('OK clone W.Vetro: fórmulas, opções, preço sugerido, cálculo e comparação')
