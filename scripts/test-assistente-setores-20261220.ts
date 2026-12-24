import assert from 'node:assert/strict'
import { detectarIntencao, codigosCitados, perguntaSemCodigos, mesmoCodigo } from '../lib/assistenteObra'
import { classificarModulo, itemIADoGrupo } from '../lib/ai/roteadorSetor'
import { ehPerguntaProcesso } from '../lib/ai/academyProcesso'

const casos: [string, string | null][] = [
  ['Em que etapa está a obra?', 'etapa_obra'],
  ['como está a obra?', 'etapa_obra'],
  ['Qual o prazo de entrega da obra?', 'prazo_entrega'],
  ['quando vai ficar pronto?', 'prazo_entrega'],
  ['Os vidros já foram pedidos?', 'vidros'],
  ['Quais tipologias tem essa obra?', 'tipologias'],
  ['Quanto está em aberto desse cliente?', 'em_aberto'],
  ['Qual foi o último pagamento?', 'ultimo_pagamento'],
  ['Lista de perfil que vai comprar', 'lista_compra'],
  ['vai usar perfil Sul 008 nessa obra?', 'perfis'],
  ['Gerar plano de corte do orçamento', 'plano_corte'],
  ['Qual vai ser o CMV dessa obra?', 'cmv'],
  ['quem é o arquiteto?', null],
]
for (const [p, esperado] of casos) assert.equal(detectarIntencao(p), esperado, p)

const codigos = ['SUL-008', 'SU-039', '25-548 (L-715)', '30-023']
assert.deepEqual(codigosCitados('vai usar perfil Sul 008?', codigos), ['SUL-008'])
assert.deepEqual(codigosCitados('quantos kg do su039', codigos), ['SU-039'])
assert.deepEqual(codigosCitados('tem o L-715?', codigos), ['25-548 (L-715)'])
assert.deepEqual(codigosCitados('lista de compra', codigos), [])
assert.equal(perguntaSemCodigos('perfil Sul 008 da porta de giro', ['SUL-008']), 'perfil da porta de giro')
assert.ok(mesmoCodigo('sul008', ['SUL-008']))

assert.equal(classificarModulo('quanto falta receber do cliente?', ['comercial', 'financeiro', 'compras']), 'financeiro')
assert.equal(classificarModulo('os vidros já foram pedidos ao fornecedor?', ['comercial', 'financeiro', 'compras']), 'compras')
assert.equal(classificarModulo('como faço uma visita a um lead', ['comercial', 'financeiro']), 'comercial')
assert.equal(classificarModulo('xyz', ['producao']), 'producao')

// Item da IA no fim de cada setor do menu (computador e celular).
assert.deepEqual(
  ['Comercial', 'Produção', 'Engenharia', 'Compras', 'Financeiro', 'RH', 'Assistência'].map(g => itemIADoGrupo(g)?.label),
  ['IA do Comercial', 'IA da Produção', 'IA da Engenharia', 'IA de Compras', 'IA do Financeiro', 'IA do RH', 'IA da Assistência'],
)
assert.equal(itemIADoGrupo('Financeiro')?.href, '/atlas-ia/especialistas?modulo=financeiro')
assert.equal(itemIADoGrupo('Cadastros'), null)

assert.ok(ehPerguntaProcesso('Como faço um pedido de orçamento?'))
assert.ok(ehPerguntaProcesso('me ensina o passo a passo da venda'))
assert.ok(!ehPerguntaProcesso('quanto vendemos em novembro?'))
console.log('ok: assistente setores')
