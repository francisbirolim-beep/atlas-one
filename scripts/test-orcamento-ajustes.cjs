// Ajuste de materiais no orçamento: troca, retirada, inclusão, vidro, padrão da empresa e desfazer. Dados fictícios.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: 1, target: 9, esModuleInterop: true } }).outputText, a)
const A = require('../lib/orcamentoAjustes.ts')
const prods = [{ id: 'pb', codigo: 'B2', nome: 'Perfil B', barra: 6000 }, { id: 'pc', codigo: 'C3', nome: 'Perfil C' }, { id: 'pr', codigo: 'R1', nome: 'Roldana nova', unidade: 'UN' }]
const achar = (id, c) => prods.find(p => p.id === id) || prods.find(p => c && p.codigo === c.toUpperCase()), barra = p => p?.barra || 0
const M = () => [{ id: '1', item_ref: 'a', categoria: 'perfil', codigo: 'A1', descricao: 'Perfil A', quantidade_ajustada: 2, comprimento_corte_mm: 1000, comprimento_barra_mm: 5800 }, { id: '2', item_ref: 'b', categoria: 'perfil', codigo: 'A1', descricao: 'Perfil A', quantidade_ajustada: 2, comprimento_corte_mm: 900 }, { id: '3', item_ref: 'a', categoria: 'acessorio', codigo: 'ROL', descricao: 'Roldana', quantidade_ajustada: 8 }, { id: '4', item_ref: 'a', categoria: 'vidro', codigo: 'VIDRO', descricao: '4 vidro(s) 819 × 2037 mm', cor_ref: 'INCOLOR', quantidade_ajustada: 6.67 }]
let n = 0; const aj = x => ({ id: 'j' + ++n, item_ref: 'a', justificativa: 'teste', ...x, dados: { chave: 'k' + n, seq: n, ...x.dados } }), vai = l => A.aplicarAjustes(M(), A.ajustesValendo(l), achar, barra), de = (r, id) => r.alterar.find(x => x.id === id)?.patch
// Troca só na esquadria escolhida e em sequência: A vira B, B vira C.
const t1 = aj({ componente_tipo: 'perfil', acao: 'substituir', codigo_origem: 'A1', codigo_destino: 'B2', produto_destino_id: 'pb' }), t2 = aj({ componente_tipo: 'perfil', acao: 'substituir', codigo_origem: 'B2', codigo_destino: 'C3', produto_destino_id: 'pc' })
let r = vai([t1]); assert.deepEqual([de(r, '1').codigo, de(r, '1').comprimento_corte_mm, de(r, '1').comprimento_barra_mm], ['B2', 1000, 6000]); assert.equal(de(r, '2'), undefined)
assert.equal(de(vai([t2, t1]), '1').codigo, 'C3', 'vale a ordem em que foi feito, não a da lista')
// Tirar e desfazer
const x = aj({ componente_tipo: 'acessorio', acao: 'remover', codigo_origem: 'ROL' }); assert.equal(de(vai([x]), '3').excluido, true); assert.equal(vai([x, aj({ componente_tipo: 'acessorio', acao: 'remover', dados: { anula: x.dados.chave } })]).alterar.length, 0, 'desfeito não vale')
// Incluir, trocar o incluído e tirar só o incluído, sem mexer no que veio da receita
const inc = aj({ componente_tipo: 'acessorio', acao: 'adicionar', codigo_destino: 'ROL', descricao_destino: 'Roldana extra', quantidade_override: 2 }); r = vai([inc]); assert.equal(r.incluir.length, 1); assert.equal(r.incluir[0].quantidade_ajustada, 2)
r = vai([inc, aj({ componente_tipo: 'acessorio', acao: 'remover', codigo_origem: 'ROL', dados: { alvo: inc.dados.chave } })]); assert.deepEqual([r.incluir.length, r.alterar.length], [0, 0])
r = vai([inc, aj({ componente_tipo: 'acessorio', acao: 'remover', codigo_origem: 'ROL' })]); assert.equal(de(r, '3').excluido, true); assert.equal(r.incluir.length, 1)
// Vidro: tamanho, tipo e peça a mais
assert.deepEqual(A.lerMedidaVidro('4 vidro(s) 819 × 2037 mm'), { pecas: 4, largura_mm: 819, altura_mm: 2037 }); assert.equal(A.lerMedidaVidro('ESPELHO'), null)
r = vai([aj({ componente_tipo: 'vidro', acao: 'substituir', codigo_origem: 'VIDRO', dados: { largura_mm: 1000, altura_mm: 2000, pecas: 3 } })]); assert.equal(de(r, '4').quantidade_ajustada, 6); assert.equal(de(r, '4').descricao, '3 vidro(s) 1000 × 2000 mm'); assert.equal(de(r, '4').cor_ref, undefined)
const v = aj({ componente_tipo: 'vidro', acao: 'adicionar', dados: { vidro: 'FUME', largura_mm: 500, altura_mm: 1000, pecas: 2 } }); r = vai([v]); assert.deepEqual([r.incluir[0].unidade, r.incluir[0].cor_ref, r.incluir[0].quantidade_ajustada, r.incluir[0].codigo], ['M2', 'FUME', 1, 'VIDRO'])
assert.equal(vai([v, aj({ componente_tipo: 'vidro', acao: 'substituir', dados: { alvo: v.dados.chave, vidro: 'VERDE' } })]).incluir[0].cor_ref, 'VERDE')
// Padrão da empresa: só na tipologia, multiplica pela quantidade da esquadria e pode ser retirado num orçamento
const pad = [{ id: 'P', tipologia_id: 't', componente_tipo: 'acessorio', acao: 'adicionar', codigo_destino: 'R1', produto_destino_id: 'pr', quantidade_override: 2 }, { id: 'Q', tipologia_id: 't', componente_tipo: 'perfil', acao: 'substituir', codigo_origem: 'A1', codigo_destino: 'B2', ativo: false }]
const ps = A.padroesDosItens([{ id: 'a', tipologia_id: 't', quantidade: 3 }, { id: 'b', tipologia_id: 'z' }], pad, i => i.id); assert.equal(ps.length, 1); assert.equal(ps[0].quantidade_override, 6)
assert.equal(vai([...ps, aj({ componente_tipo: 'acessorio', acao: 'remover', dados: { alvo: ps[0].dados.chave } })]).incluir.length, 0)
assert.ok(A.erroDoAjuste({ tipo: 'vidro', acao: 'adicionar', dados: { vidro: 'X', largura_mm: 0, altura_mm: 1, pecas: 1 } })); assert.ok(A.erroDoAjuste({ tipo: 'perfil', acao: 'adicionar', temDestino: true, quantidade: 1 })); assert.equal(A.erroDoAjuste({ tipo: 'acessorio', acao: 'substituir', temDestino: true }), '')
;(async () => {
  const mig = fs.readFileSync(require('node:path').join(__dirname, '../supabase/migrations/20261229180000_orcamento_ajuste_materiais_v1.sql'), 'utf8')
  const banco = await require('../lib/testador/bancoPostgres.ts').criarBancoPostgres([mig, mig]), sql = async t => { const q = await banco.sql(t); return Array.isArray(q) ? q : q.rows }
  const f = (await sql("select pg_get_functiondef('public.criar_revisao_orcamento(uuid,text,text,uuid,text)'::regprocedure) d"))[0].d; assert.equal(f.split('escopo,dados,justificativa').length, 3, 'a revisão copia os ajustes completos')
  const g = (await sql("select has_table_privilege('authenticated','public.orcamento_componentes_padrao','delete') d, has_table_privilege('anon','public.orcamento_componentes_padrao','select') a, has_column_privilege('authenticated','public.orcamento_componentes_padrao','empresa_id','insert') e"))[0]; assert.deepEqual([g.d, g.a, g.e], [false, false, false])
  await banco.fechar(); console.log('PASS: ajuste de materiais no orçamento')
})().catch(e => { console.error(e); process.exitCode = 1 })
