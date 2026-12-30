// Proposta, desconto, prazo pela cor, versões e a conta de perda, sobra e sucata.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript'), Module = require('node:module'), resolver = Module._resolveFilename
Module._resolveFilename = function (id, ...r) { return resolver.call(this, id.startsWith('@/') ? path.join(__dirname, '..', id.slice(2)) : id, ...r) }
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, f)
const P = require('../lib/orcamentoProposta.ts'), S = require('../lib/orcamentoSobra.ts'), A = require('../lib/aproveitamentoPerfis.ts')
const pad = P.PADRAO_PROPOSTA, item = (cor, x = {}) => ({ id: 'a', tipo_outro_texto: 'porta de correr 4 folhas ', linha_nome: 'SUPREMA', ambiente: 'SALA', largura_mm: 3500, altura_mm: 2200, quantidade: 1, contramarco: 'sem', variaveis: { wvetro_cor_aluminio: cor, vidro: 'INCOLOR 06MM - TEMPERADO', reforco_aba: 'sim', montante_mao_amigo: 'comum_reforco_externo', puxador: 'nao' }, ...x })
// Prazo
for (const c of ['preto', 'BRANCO', 'Branco Brilhante', 'preto_fosco']) assert.equal(P.prazoPelaCor({ itens: [item(c)] }, pad), pad.prazo_normal, c)
for (const c of ['amadeirado', 'bronze', 'preto e amadeirado', '']) assert.equal(P.prazoPelaCor({ itens: [item(c)] }, pad), pad.prazo_especial, c)
assert.equal(P.prazoPelaCor({ itens: [item('preto'), item('amadeirado')] }, pad), pad.prazo_especial, 'duas cores: vale o maior')
// Item
const d = P.dadosDoItem(item('preto'), 0, {})
assert.equal(d.nome, 'Porta de correr 4 folhas'); assert.equal(d.descricao, 'Reforço de aba e reforço externo na mão de amigo.')
assert.deepEqual(d.campos, [['Linha', 'Suprema'], ['Ambiente', 'Sala'], ['Medida', '3.500 x 2.200 mm'], ['Cor', 'Preto'], ['Contramarco', 'Não'], ['Vidro', 'Incolor 6 mm temperado']])
assert.equal(P.dadosDoItem(item('preto', { descricao: 'Porta de correr 4 folhas' }), 0, {}).observacao, ''); assert.equal(P.dadosDoItem(item('preto', { observacao_cliente: 'Puxador de 1.200 mm' }), 0, {}).observacao, 'Puxador de 1.200 mm')
assert.equal(P.dadosDoItem(item('preto', { descricao_proposta: '' }), 0, {}).descricao, '', 'descrição apagada à mão fica vazia')
// Condições
const c = P.condicoesDaProposta({ itens: [item('preto')], proposta: { emitida_em: '2026-12-30' } }, pad); assert.equal(c.validaAte, '2027-01-06'); assert.equal(c.prazo, pad.prazo_normal)
assert.equal(P.condicoesDaProposta({ itens: [], created_at: '2026-12-31T01:00:00Z' }, pad).emitidaEm, '2026-12-30', 'dia de Brasília')
// Desconto
const v = new Map([['a', 1000], ['b', 500]])
assert.deepEqual([P.calcularDesconto({ desconto: { tipo: 'pct', valor: 5 } }, 5633.15, v)].map(x => [x.total, x.liquido])[0], [281.66, 5351.49])
const m = P.calcularDesconto({ desconto: { tipo: 'pct', valor: 10 }, descontos_itens: { a: { tipo: 'valor', valor: 100 }, sumiu: { tipo: 'valor', valor: 99 } } }, 1500, v); assert.deepEqual([m.nosItens, m.geral, m.liquido], [100, 140, 1260])
assert.equal(P.calcularDesconto({ desconto: { tipo: 'valor', valor: 9999 } }, 1500, v).liquido, 0)
assert.equal(P.descontoPrecisaLiberar(5, {}, pad), false); assert.equal(P.descontoPrecisaLiberar(5.1, {}, pad), true); assert.equal(P.descontoPrecisaLiberar(8, { liberacao: { pct: 8 } }, pad), false); assert.equal(P.descontoPrecisaLiberar(9, { liberacao: { pct: 8 } }, pad), true)
// Telefone, margem e serviços
assert.deepEqual(['17.99167-0070', '(17)99176-4080', '5517996361318', '', '123'].map(P.telefoneBR), ['(17) 99167-0070', '(17) 99176-4080', '(17) 99636-1318', '', ''])
assert.equal(P.margemParaVenda(2100, 1000), 110); assert.equal(P.margemParaVenda(2200, 1000, 100), 110); assert.equal(P.margemParaVenda(900, 1000), null)
const sv = P.servicosDaProposta([{ categoria: 'frete', descricao: 'Frete', preco_venda: 50 }, { categoria: 'instalacao', descricao: 'Instalação', item_ref: 'a', preco_venda: 80 }, { categoria: 'perfil', descricao: 'SU053' }], {}); assert.deepEqual(sv.map(x => x.modo), ['preco', 'ocultar'])
// Trava e versão
assert.equal(P.orcamentoTravado({ status: 'rascunho', proposta: {} }), false); assert.equal(P.orcamentoTravado({ status: 'rascunho', proposta: { travada_em: 'x' } }), true); assert.equal(P.numeroDaVersao({ numero: 737, revisao_versao: 2 }), '737/1'); assert.equal(P.numeroDaVersao({ numero: 737, revisao_versao: 1 }), '737')
const dif = P.diferencas({ orcamento: { itens: [item('preto')], valor_estimado: 100 }, componentes: [] }, { orcamento: { itens: [item('branco')], valor_estimado: 120 }, componentes: [] }, false); assert.equal(dif.length, 2); assert.match(dif[0], /cor Preto para Branco/)
// Barras: 6000 mm com 40 de perda no preto e 80 no amadeirado
const corte = (cor, mm, q) => ({ id: cor + mm, produto_id: 'p', codigo: 'SU053', cor_ref: cor, comprimento_mm: mm, quantidade: q, comprimento_barra_mm: 6000 }), r = S.montarRegras(), op = { perdaBarraMm: x => S.perdaDaBarra(r, x), minimoDoPerfilMm: id => S.minimoDoPerfil(r, id) }
const calc = (...c) => A.otimizarPerfis(c, [], op).barras
assert.equal(calc(corte('preto', 2700, 2))[0].sobra_final_mm, 560); assert.equal(calc(corte('preto', 2700, 2))[0].reaproveitavel, true)
assert.equal(calc(corte('amadeirado', 2700, 2))[0].sobra_final_mm, 520); assert.equal(calc(corte('preto', 2800, 2))[0].reaproveitavel, false)
assert.equal(calc(corte('preto', 3000, 2)).length, 2, 'com a perda, duas de 3000 não cabem mais'); assert.equal(calc(corte('preto', 5990, 1))[0].sobra_final_mm, 0, 'corte quase do tamanho da barra ainda sai')
assert.equal(A.otimizarPerfis([corte('preto', 3000, 2)], []).barras.length, 1, 'sem a regra nova, nada muda')
const cobra = (cor, mm, q) => S.destinoDaBarra(calc(corte(cor, mm, q))[0], mm * q).cobrarMm
assert.equal(cobra('preto', 2700, 2), 40, 'preto: só a perda'); assert.equal(cobra('preto', 2800, 2), 400, 'preto: perda e sucata'); assert.equal(cobra('amadeirado', 2700, 2), 600, 'outra cor: tudo')
assert.equal(S.custoDaSobra(1000, 1, 36, 13), 23); assert.equal(S.custoDaSobra(1000, 1, 10, 13), 0)
assert.equal(S.montarRegras('{"disco":4}', { minimos: { p: 300 } }, { perda_normal: 50 }).minimos.p, 300)
const bs = calc(corte('preto', 2700, 4)).map((b, i) => ({ ...b, id: String(i) })), g = S.agruparBarras(bs, bs.flatMap(b => b.cortes.map(x => ({ ...x, barra_id: b.id })))); assert.equal(g[0].barras, 2); assert.equal(g[0].planos.length, 1); assert.equal(g[0].planos[0].vezes, 2)
console.log('PASS: proposta, desconto, versões e sobra das barras')
