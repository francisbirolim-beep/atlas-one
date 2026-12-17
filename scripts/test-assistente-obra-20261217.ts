import assert from 'node:assert/strict'
import { detectarIntencao as d, numeroCitado, itensDoPayload, filtrarItensCitados, barrasDoPayload, acessoriosDosItens, cortesDosItens, perfisAgrupados, planoCorteDosCortes, relatorioListaCorte } from '../lib/assistenteObra'

// Perguntas do Francis (17/12/2026)
assert.equal(d('Quanto está em aberto desse cliente?'), 'em_aberto')
assert.equal(d('que dia que ele pagou?'), 'ultimo_pagamento')
assert.equal(d('Qual de data foi o último pagamento'), 'ultimo_pagamento')
assert.equal(d('Qual foi as datas que teve pagamento'), 'pagamentos')
assert.equal(d('gere um recibo de algum pagamento anterior'), 'recibo')
assert.equal(d('eu queria saber quantos quilos de perfil usou essa obra'), 'kg_perfil')
assert.equal(d('eu quero uma lista de perfil que vai comprar'), 'lista_compra')
assert.equal(d('quantos de acessório tem tal porta'), 'acessorios')
assert.equal(d('gera uma lista de corte do orçamento 1234'), 'lista_corte')
assert.equal(d('gera o plano de corte da tipologia porta de giro'), 'plano_corte')
assert.equal(d('qual é o tipo de perfil que usa nessa tipologia'), 'perfis')
assert.equal(d('quantas sobras deu'), 'sobras')
assert.equal(d('qual vai ser o CMV dessa obra'), 'cmv')
assert.equal(d('Qual o orçamento eu fiz primeiro?'), 'primeiro_orcamento')
assert.equal(d('Bom dia'), 'saudacao')
assert.equal(d('qual a cor do céu'), null)
assert.equal(numeroCitado('lista de corte do orçamento 1234'), '1234')

const payload = {
  Nro: '55', Barras: [{ PerfilCodigo: 'LG056', PerfilNome: 'MARCO', PerfilCorNome: 'PRETO', OrcamentoBarraQtde: '3', OrcamentoBarraPeso: '12,5' }, { PerfilCodigo: 'MP347', PerfilNome: 'ARREMATE', PerfilCorNome: 'PRETO', OrcamentoBarraQtde: '2', OrcamentoBarraPeso: '4.25' }],
  Itens: [
    { Id: '1', Nome: 'PORTA DE GIRO 1 FOLHA', Codigo: 'PG1', Qtde: '1', Largura: '800', Altura: '2100', Perfil: [{ Codigo: 'LG056', Nome: 'MARCO', Cor: 'PRETO', Qtde: '2.00000', Medida: '2.10000', Corte: '45/45' }, { Codigo: 'LG056', Nome: 'MARCO', Cor: 'PRETO', Qtde: '1.00000', Medida: '0.80000', Corte: '45/45' }], Acessorios: [{ Codigo: 'FC01', Nome: 'FECHADURA', Qtde: '1', Cor: 'PRETO' }, { Codigo: 'DB02', Nome: 'DOBRADIÇA', Qtde: '3' }] },
    { Id: '2', Nome: 'JANELA DE CORRER 2 FOLHAS', Codigo: 'JC2', Qtde: '2', Largura: '1200', Altura: '1000', Perfil: [{ Codigo: 'MP347', Nome: 'ARREMATE', Cor: 'PRETO', Qtde: '4.00000', Medida: '1.20000', Corte: '45/45' }], Acessorios: [{ Codigo: 'DB02', Nome: 'DOBRADIÇA', Qtde: '2' }] },
  ],
}
const itens = itensDoPayload(payload)
assert.equal(itens.length, 2)
assert.equal(filtrarItensCitados(itens, 'quantos acessórios tem a porta de giro').itens.length, 1)
assert.equal(filtrarItensCitados(itens, 'quantos acessórios tem essa obra').filtrado, false)
const barras = barrasDoPayload(payload)
assert.equal(barras.reduce((s, b) => s + b.pesoKg, 0), 16.75)
const ac = acessoriosDosItens(itens)
assert.equal(ac.find(a => a.codigo === 'DB02')!.quantidade, 5)
const cortes = cortesDosItens(itens)
assert.equal(cortes.length, 3)
assert.equal(cortes[0].medidaMm, 2100)
const pg = perfisAgrupados(cortes)
assert.equal(pg.find(p => p.codigo === 'LG056')!.metros, 5)
const plano = planoCorteDosCortes(cortes, { LG056: { id: 'a', tamanho_barra_mm: 6000 } }, 0, 300)
assert.ok(plano.barrasNovas >= 2)
assert.deepEqual(plano.barraPendente, ['MP347'])
const rel = relatorioListaCorte(cortes, 'Lista de corte', 'teste')
assert.equal(rel.linhas.length, 3)
console.log('ok: assistente do Cliente 360 (intenções, materiais, cortes, plano)')
