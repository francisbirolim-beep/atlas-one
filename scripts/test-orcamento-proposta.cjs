// Proposta, desconto, prazo pela cor, versões e a conta de perda, sobra e sucata.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript'), Module = require('node:module'), resolver = Module._resolveFilename
Module._resolveFilename = function (id, ...r) { return resolver.call(this, id.startsWith('@/') ? path.join(__dirname, '..', id.slice(2)) : id, ...r) }
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, f)
const P = require('../lib/orcamentoProposta.ts'), S = require('../lib/orcamentoSobra.ts'), A = require('../lib/aproveitamentoPerfis.ts')
const pad = P.PADRAO_PROPOSTA, item = (cor, x = {}) => ({ id: 'a', tipo_outro_texto: 'porta de correr 4 folhas ', linha_nome: 'SUPREMA', ambiente: 'SALA', largura_mm: 3500, altura_mm: 2200, quantidade: 1, contramarco: 'sem', variaveis: { wvetro_cor_aluminio: cor, vidro: 'INCOLOR 06MM - TEMPERADO', reforco_aba: 'sim', montante_mao_amigo: 'comum_reforco_externo', puxador: 'nao' }, ...x })
// Prazo
for (const c of ['preto', 'BRANCO', 'Branco Brilhante', 'preto_fosco', 'PINTURA PRETO', 'BRANCO POLAR UV']) assert.equal(P.prazoPelaCor({ itens: [item(c)] }, pad), pad.prazo_normal, c)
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

// Preto e pintura preto são a mesma cor
const Q = require('../lib/orcamentoCor.ts'), cs = [{ nome: 'PINTURA PRETO', adicional_kg: 3 }, { nome: 'PRETO', adicional_kg: 3 }, { nome: 'ANODIZADO PRETO', adicional_kg: 12 }]
assert.equal(Q.acharCor(cs, 'pintura preto').nome, 'PRETO'); assert.equal(Q.acharCor(cs, 'Preta').nome, 'PRETO'); assert.equal(Q.acharCor(cs, 'anodizado preto').adicional_kg, 12, 'anodizado continua separado'); assert.deepEqual(Q.opcoesDeCor(cs).map(x => x.label), ['PRETO', 'ANODIZADO PRETO']); assert.equal(Q.nomeDaCor('PINTURA PRETO'), 'PRETO'); assert.equal(Q.nomeDaCor('Preto Fosco'), 'Preto Fosco')
assert.equal(Q.nomeDaCor('Pintura branca'), 'BRANCO'); assert.equal(Q.chaveCor('PINTURA BRANCO'), 'branco'); assert.equal(Q.chaveCor('PINTURA BRANCO BRILHANTE'), 'pintura branco brilhante', 'brilhante continua separado')
// Corte juntando obras, resultado e lembrete
const C = require('../lib/corteConjunto.ts'), R = require('../lib/resultadoOrcamentos.ts'), cj = (obra, mm, cor = 'preto') => ({ obra, produto_id: 'p', cor_ref: cor, comprimento_mm: mm, barra_mm: 6000 })
const jt = C.juntarObras([cj('A', 3500), cj('B', 2400, 'PINTURA PRETO')], r); assert.deepEqual([jt.separado, jt.junto, jt.porPerfil.length], [2, 1, 1], 'mesma cor escrita diferente encaixa junto'); assert.equal(C.juntarObras([cj('A', 3500), cj('B', 2400, 'branco')], r).junto, 2, 'cor diferente não mistura')
const rs = R.resumoOrcamentos([{ venda: 210, custo: 100, desconto: 5 }, { venda: 500, custo: 0, desconto: 0 }]); assert.deepEqual([rs.venda, rs.lucro, Math.round(rs.sobreCusto), rs.semCusto], [710, 110, 110, 1])
assert.deepEqual(P.itensNaoVendidos({ itens: [item('preto', { quantidade: 2 }), item('preto', { id: 'b' })] }, [{ ref: 'a', quantidade: 1 }, { ref: 'b', quantidade: 1 }]), ['1 Porta de correr 4 folhas (Sala)'])

;(async () => {
  const { PGlite } = await import('@electric-sql/pglite'), db = new PGlite(), ler = f => fs.readFileSync(path.join(__dirname, f), 'utf8')
  const E = '00000000-0000-0000-0000-0000000000e1', M = '00000000-0000-0000-0000-0000000000a1', F = '00000000-0000-0000-0000-0000000000a2', O = '00000000-0000-0000-0000-0000000000c1', S1 = '00000000-0000-0000-0000-0000000000d1', PR = '00000000-0000-0000-0000-0000000000d2', K = '00000000-0000-0000-0000-0000000000f1'
  await db.exec(`create schema auth;create schema private;create role anon;create role authenticated;create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;` + ler('fixtures/orcamento-schema.sql') +
    `create function private.current_empresa_id() returns uuid language sql as $$ select empresa_id from public.usuarios where id=auth.uid() $$;create function private.is_master_atlas() returns boolean language sql as $$ select exists(select 1 from public.usuarios where id=auth.uid() and role='master') $$;create function private.pode_validar_preco(u uuid) returns boolean language sql as $$ select exists(select 1 from public.usuarios where id=u and role='master') $$;`)
  await db.exec(ler('../supabase/migrations/20261230170000_orcamento_proposta_v1.sql')); await db.exec(ler('../supabase/migrations/20261230170000_orcamento_proposta_v1.sql'))
  for (const _ of [1, 2]) await db.exec(ler('../supabase/migrations/20261230180000_venda_parcial_permissao_v1.sql'))
  assert.doesNotMatch((await db.query(`select pg_get_functiondef('public.criar_versao_orcamento_v1(uuid,text,jsonb,uuid[])'::regprocedure) f`)).rows[0].f, /delete from public\.orcamento_item_componentes_overrides/, 'o usuário não tem permissão de apagar ajustes')
  await db.exec(`insert into usuarios(id,nome,role,empresa_id) values('${M}','Mestre','master','${E}'),('${F}','Vendedor','funcionario','${E}');insert into kanban_colunas(id,ordem) values('${K}',1);insert into produtos(id,empresa_id) values('${PR}','${E}');
    insert into orcamentos(id,numero,empresa_id,status,itens,valor_estimado,revisao_grupo_id,revisao_versao,revisao_atual,proposta) values('${O}',737,'${E}','enviado','[{"id":"a","quantidade":2},{"quantidade":1},{"id":"c","quantidade":1}]',3150,'${O}',1,true,'{"travada_em":"x","emitida_em":"y","forma_pagamento":"PIX"}');
    insert into orcamento_item_precificacao(orcamento_id,item_ref,preco_venda,custo_total) values('${O}','a',2000,1000),('${O}','item-2',500,200),('${O}','c',600,300);
    insert into orcamento_precificacao_componentes(id,orcamento_id,item_ref,categoria,descricao,quantidade,custo_total,preco_venda,origem_custo,referencia_custo_dados,excluido) values('${S1}','${O}',null,'frete','Frete',1,20,50,'manual','{"motivo_manual":"combinado"}',false),(gen_random_uuid(),'${O}','a','acessorio','Roldana',8,80,160,'manual','{"motivo_manual":"x"}',false),(gen_random_uuid(),'${O}','c','acessorio','Fecho',1,10,20,'produto','{}',false)`)
  const um = async (q, p) => (await db.query(q, p)).rows[0], como = u => db.exec(`select set_config('t.uid','${u}',false)`)
  await como(F)
  const v = (await um(`select criar_versao_orcamento_v1('${O}','trocar cor') id`)).id, nv = await um('select * from orcamentos where id=$1', [v])
  assert.deepEqual([nv.numero, nv.revisao_versao, nv.revisao_atual, nv.status, nv.proposta, nv.revisao_criada_por_nome], [737, 2, true, 'rascunho', { forma_pagamento: 'PIX' }, 'Vendedor'])
  assert.equal((await um('select count(*)::int n from orcamento_precificacao_componentes where orcamento_id=$1 and referencia_custo_dados ? $2', [v, 'motivo_manual'])).n, 2, 'valor na mão e motivo vão juntos'); assert.equal((await um(`select revisao_atual a from orcamentos where id='${O}'`)).a, false)
  // Venda parcial: 1 de 2 do item a, mais o item sem id próprio, sem o frete
  const pv = (await um(`select criar_versao_orcamento_v1('${v}','parcial','[{"ref":"a","quantidade":1},{"ref":"item-2","quantidade":1}]','{}') id`)).id, vp = await um('select * from orcamentos where id=$1', [pv])
  assert.deepEqual(vp.itens, [{ id: 'a', quantidade: 1 }, { id: 'item-2', quantidade: 1 }]); assert.equal(Number(vp.valor_estimado), 1550); assert.equal(Number(vp.custo_estimado), 720)
  assert.equal(Number((await um(`select quantidade q from orcamento_precificacao_componentes where orcamento_id=$1 and item_ref='a'`, [pv])).q), 4); assert.equal((await um('select proposta p from orcamentos where id=$1', [v])).p.venda_parcial.versao_id, pv); assert.equal((await um('select jsonb_array_length(itens) n from orcamentos where id=$1', [v])).n, 3, 'original fica inteiro')
  const frete = (await um(`select id from orcamento_precificacao_componentes where orcamento_id=$1 and item_ref is null`, [v])).id
  const sf = (await um(`select criar_versao_orcamento_v1('${v}','sem frete','[{"ref":"c","quantidade":1}]',array['${frete}']::uuid[]) id`)).id; assert.equal(Number((await um('select valor_estimado v from orcamentos where id=$1', [sf])).v), 600)
  for (const ruim of ['[{"ref":"a","quantidade":3}]', '[{"ref":"zz","quantidade":1}]', '[]', '[{"ref":"a","quantidade":1.5}]']) await assert.rejects(db.query(`select criar_versao_orcamento_v1('${v}','x','${ruim}')`), /Confira os itens/)
  // Só o master libera desconto; quem não é não consegue nem criar nem apagar a liberação
  await db.query(`update orcamentos set proposta=proposta||'{"liberacao":{"pct":20}}' where id=$1`, [v]); assert.equal((await um('select proposta p from orcamentos where id=$1', [v])).p.liberacao, undefined)
  await como(M); await db.query(`update orcamentos set proposta=proposta||'{"liberacao":{"pct":20}}' where id=$1`, [v]); await como(F); await db.query(`update orcamentos set proposta='{"liberacao":{"pct":50}}' where id=$1`, [v]); assert.equal((await um('select proposta p from orcamentos where id=$1', [v])).p.liberacao.pct, 20)
  await assert.rejects(db.query(`select salvar_sobra_minima_perfil_v1('${PR}',400)`), /permissão/); await como(M); assert.equal((await um(`select salvar_sobra_minima_perfil_v1('${PR}',400) ok`)).ok, true); assert.equal((await um('select sobra_minima_validada_por n from produtos')).n, 'Mestre')
  // De novo sobre a cópia fiel do banco, com as chaves e os gatilhos de verdade
  const real = await require('../lib/testador/bancoPostgres.ts').criarBancoPostgres([]), adm = real.cliente(null), id = real.novoId, EM = id(), US = id(), CL = id(), COL = id(), OR = id()
  const por = async (t, x) => { const r = await adm.from(t).insert(x); assert.equal(r.error, null, t + ': ' + JSON.stringify(r.error)) }
  await real.sql(`insert into auth.users(id) values('${US}')`).catch(() => {})
  await por('empresas', { id: EM, nome: 'TESTE', slug: 'teste' }); await por('usuarios', { id: US, nome: 'VENDEDOR', email: 'v@teste.invalid', role: 'master', empresa_id: EM }); await por('clientes', { id: CL, nome: 'CLIENTE', empresa_id: EM }); await por('kanban_colunas', { id: COL, nome: 'Novo', ordem: 1, empresa_id: EM })
  await por('orcamentos', { id: OR, empresa_id: EM, cliente_id: CL, cliente_nome: 'CLIENTE', coluna_id: COL, tipo_esquadria: 'outro', largura_mm: 1000, altura_mm: 1000, quantidade: 1, modo_entrada: 'formulario', origem: 'outros', status: 'rascunho', revisao_grupo_id: OR, revisao_versao: 1, revisao_atual: true, valor_estimado: 1500, itens: [{ id: 'a', quantidade: 2 }, { id: 'b', quantidade: 1 }], proposta: { travada_em: '2026-12-30' } })
  for (const [r, v] of [['a', 1000], ['b', 500]]) { await por('orcamento_item_precificacao', { orcamento_id: OR, empresa_id: EM, item_ref: r, preco_venda: v, custo_total: v / 2 }); await por('orcamento_precificacao_componentes', { orcamento_id: OR, empresa_id: EM, item_ref: r, categoria: 'acessorio', descricao: 'Roldana', quantidade: 4, custo_unitario: 10, custo_total: 40, preco_venda: 80, origem_custo: 'manual' }) }
  const eu = real.cliente(US), n1 = await eu.rpc('criar_versao_orcamento_v1', { p_orcamento_id: OR, p_motivo: 'cor' }); assert.equal(n1.error, null, JSON.stringify(n1.error))
  const n2 = await eu.rpc('criar_versao_orcamento_v1', { p_orcamento_id: n1.data, p_motivo: 'Venda parcial', p_itens: [{ ref: 'a', quantidade: 1 }], p_sem_servicos: [] }); assert.equal(n2.error, null, JSON.stringify(n2.error))
  const fim = (await adm.from('orcamentos').select('*').eq('id', n2.data).maybeSingle()).data; assert.deepEqual([Number(fim.valor_estimado), fim.revisao_versao, fim.itens.length, fim.empresa_id, fim.coluna_id], [500, 3, 1, EM, COL])
  console.log('PASS: proposta, desconto, versões, venda parcial e sobra das barras'); process.exit(0)
})().catch(e => { console.error(e); process.exit(1) })
