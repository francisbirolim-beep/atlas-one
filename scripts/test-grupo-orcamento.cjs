// Card do grupo de orçamento: leitura sem IA, fluxo da função na cópia vazia do banco, rota e tabela. Dados fictícios. Nada chega à produção.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const js = t => ts.transpileModule(t, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText
require.extensions['.ts'] = (m, a) => m._compile(js(fs.readFileSync(a, 'utf8')), a)
const L = require('../supabase/functions/_shared/lerPedidoOrcamento.ts'), P = require('../lib/pedidoGrupo.ts')
const u = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), E = u(1), ANA = u(11), BIA = u(12), MESTRE = u(13), COL = u(21), GRUPO = u(31), OUTRO = u(32), AUT = u(41)
const ctx = { cidades: ['Cidade Alta', 'VALE VERDE - SP'], clientes: ['Loja Exemplo'], remetentes: ['Vendedor Modelo'] }
const ler = (t, x = {}) => L.lerPedidoOrcamento(t, { ...ctx, ...x })

// Leitura
let r = ler('[Vendedor Modelo] Maria Teste dos Santos\nSala\n07- 500 X 1500\n03- Janela de correr 2 f\n2000 X 1200\nWc social Max 800 X 600\n\n[Vendedor Modelo] Preto\n\n[Vendedor Modelo] Vale verde')
assert.deepEqual([r.cliente_nome, r.nome_duvidoso, r.cidade, r.acabamento, r.eh_conversa], ['Maria Teste dos Santos', false, 'VALE VERDE', 'preto', false])
assert.deepEqual(r.itens.map(i => [i.quantidade, i.tipo_esquadria, i.largura_mm, i.altura_mm, i.folhas, i.ambiente]), [[7, 'outro', 500, 1500, null, 'Sala'], [3, 'janela_correr', 2000, 1200, '2', 'Sala'], [1, 'janela_maximiar', 800, 600, null, 'Wc social']])
for (const [t, l, a] of [['0,80x2,10', 800, 2100], ['1,0X2,25M C/ FECHADURA', 1000, 2250], ['porta de 2,0 (altura) x 2,80 (largura)', 2800, 2000], ['2.30 alt 4.40', 4400, 2300], ['2,20 altura e 1,60 comprimento', 1600, 2200], ['120 x 210 cm', 1200, 2100], ['1.200 x 2.100', 1200, 2100]]) { const m = L.lerMedida(t); assert.deepEqual([m?.largura_mm, m?.altura_mm], [l, a], t) }
assert.equal(L.lerMedida('3100+6400+6300'), null); assert.equal(L.lerMedida('17 99999-0000'), null)
assert.ok(ler('Porta 0,80 x 210').pendencias.some(p => p.includes('unidade')), 'unidade deduzida pede conferência')
for (const t of ['Isso', 'Qual o nome do cliente?', 'MEDIDA DE 1500X1900 OS BOX?', 'Orçamento feito, numero 1351', 'Aguardando orçamento dos vidros.']) assert.equal(ler('[Vendedor Modelo] ' + t).eh_conversa, true, t)
assert.equal(ler('[Vendedor Modelo] Isso', { totalAnexos: 1 }).eh_conversa, false, 'com foto sempre vira card')
assert.equal(ler('[Vendedor Modelo] Vendedor Modelo').cliente_nome, null, 'quem mandou não é o cliente')
r = ler('Proteção piscina João Exemplo'); assert.deepEqual([r.cliente_nome, r.nome_duvidoso], ['João Exemplo', true])
r = ler('Atualizar\nJOSE MODELO-1407 SP.pdf'); assert.equal(r.cliente_nome, 'JOSE MODELO'); assert.ok(r.pendencias.some(p => p.includes('1407')))
r = ler('Cliente: Rita\n(17) 99999-0000\nCidade Alta Rua das Flores 10'); assert.deepEqual([r.cliente_nome, r.cliente_whatsapp, r.cidade, r.obra_endereco], ['Rita', '5517999990000', 'Cidade Alta', 'Rua das Flores 10'])

// IA só completa
const local = ler('Maria Teste\nPorta 800 x 2100')
let j = L.juntarLeituras(local, { cliente_nome: 'Outro Nome', cidade: 'Cidade Alta', itens: [{ tipo_esquadria: 'porta_abrir', largura_mm: 999, altura_mm: 999, folhas: '1' }], pendencias: ['Ver lado'] })
assert.deepEqual([j.cliente_nome, j.cidade, j.itens[0].largura_mm, j.itens[0].folhas], ['Maria Teste', 'Cidade Alta', 800, '1'])
assert.equal(L.juntarLeituras(local, null), local)
// Aprender com a equipe
const cor = (antes, depois, itens) => ({ diferencas: { ...(antes ? { cliente_nome: { antes, depois } } : {}), ...(itens ? { itens: { antes: [itens[0]], depois: [itens[1]] } } : {}) } })
const porta = [{ tipo_esquadria: 'outro', tipo_outro_texto: 'Portinhola' }, { tipo_esquadria: 'l_suprema_portinhola' }]
let ap = L.aprenderCorrecoes([cor('Bela Vista', 'Rui Teste'), cor('Rita', 'Rita Exemplo'), cor(0, 0, porta), cor(0, 0, porta), { diferencas: { cidade: { antes: 'Vale Verd', depois: 'Vale Verde' } } }])
assert.deepEqual(ap, { naoSaoClientes: ['bela vista'], cidades: { 'vale verd': 'Vale Verde' }, tipos: { portinhola: 'l_suprema_portinhola' } })
r = ler('Bela Vista\nVale verd\nPortinhola 400 x 600', { aprendido: ap }); assert.deepEqual([r.cliente_nome, r.cidade, r.itens[0].tipo_esquadria], [null, 'Vale Verde', 'l_suprema_portinhola'])
assert.deepEqual(L.aprenderCorrecoes([cor(0, 0, porta)]).tipos, {}, 'uma troca só ainda não é regra')
assert.deepEqual(P.faltaNoPedido({ cliente_nome: 'Cliente a identificar', itens: [{ tipo_esquadria: 'box' }] }), ['cliente', 'medidas', 'cor', 'cidade'])
assert.deepEqual(P.faltaNoPedido({ cliente_nome: 'Rui', cidade: 'X', acabamento: 'preto', itens: [{ tipo_esquadria: 'box', largura_mm: 1, altura_mm: 1 }] }), [])

;(async () => {
  const mig = fs.readFileSync('supabase/migrations/20261229160000_whatsapp_grupo_orcamento_leitura_v1.sql', 'utf8')
  const pronto = await require('../lib/testador/bancoPostgres.ts').criarBancoPostgres([]), sql = pronto.sql
  await sql('set session_replication_role=replica')
  const lit = v => v === null || v === undefined ? 'null' : typeof v === 'object' ? `'${JSON.stringify(v).replace(/'/g, "''")}'` : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${String(v).replace(/'/g, "''")}'`
  for (const [t, l] of [['empresas', { id: E, nome: 'E', slug: 'e' }], ['usuarios', { id: ANA, empresa_id: E, nome: 'Ana', email: 'ana@exemplo.test', role: 'funcionario' }], ['kanban_colunas', { id: COL, empresa_id: E, nome: 'Fazer orçamento', ordem: 1 }],
    ['atendimento_whatsapp_grupos', { id: GRUPO, empresa_id: E, whatsapp_canal_id: u(51), grupo_jid: 'a@g.us', nome: 'Orçamento /  ASSISTÊNCIA' }], ['atendimento_whatsapp_grupos', { id: OUTRO, empresa_id: E, whatsapp_canal_id: u(51), grupo_jid: 'b@g.us', nome: 'Fotos' }],
    ['atendimento_whatsapp_grupo_automacoes', { id: AUT, empresa_id: E, grupo_id: GRUPO, tipo: 'orcamento', ativo: true, janela_agregacao_minutos: 1, criar_tarefa: false }], ['atendimento_whatsapp_grupo_automacoes', { id: u(42), empresa_id: E, grupo_id: OUTRO, tipo: 'orcamento', ativo: true, janela_agregacao_minutos: 60 }],
    ['ai_runtime_endpoints', { chave: 'opencode_gateway', base_url: 'https://ia.example', ativo: true }]]) await sql(`insert into public.${t}(${Object.keys(l)}) values(${Object.values(l).map(lit)})`)
  const aplicar = () => sql('do $aplicar$ begin execute $mig$' + mig + '$mig$; end $aplicar$')
  await aplicar(); assert.equal((await sql(`select ativo from atendimento_whatsapp_grupo_automacoes where id='${u(42)}'`))[0].ativo, false, 'grupo que nunca criava card começa desligado')
  await sql(`update atendimento_whatsapp_grupo_automacoes set ativo=true where id='${u(42)}'`); await aplicar()
  assert.equal((await sql(`select ativo from atendimento_whatsapp_grupo_automacoes where id='${AUT}'`))[0].ativo, true)
  assert.equal((await sql(`select ativo from atendimento_whatsapp_grupo_automacoes where id='${u(42)}'`))[0].ativo, true, 'rodar de novo não desliga o que a empresa ligou')

  // Cliente Supabase mínimo sobre o Postgres em memória
  const cond = c => { const m = c.match(/^([\w]+)\.(eq|lte|lt|gte|gt|is)\.(.*)$/); const op = { eq: '=', lte: '<=', lt: '<', gte: '>=', gt: '>', is: 'is' }[m[2]]; return `${m[1]} ${op} ${m[3] === 'null' || (m[2] === 'is') ? m[3] : lit(m[3])}` }
  let antesDeGravar = null
  const from = t => {
    const w = []; let op = 'select', d, um = false, ordem = '', lim = ''
    const q = {}; q.select = () => q; q.eq = (k, v) => { w.push(`${k}=${lit(v)}`); return q }; q.neq = (k, v) => { w.push(`${k}<>${lit(v)}`); return q }; q.is = (k, v) => { w.push(`${k} is ${v}`); return q }; q.not = (k, o, v) => { w.push(`${k} ${o} not ${v}`); return q }
    q.in = (k, l) => { w.push(`${k} in (${l.map(lit)})`); return q }; q.gte = (k, v) => { w.push(`${k}>=${lit(v)}`); return q }; q.lte = (k, v) => { w.push(`${k}<=${lit(v)}`); return q }
    q.or = x => { w.push('(' + x.match(/and\([^)]*\)|[^,]+/g).map(p => p.startsWith('and(') ? '(' + p.slice(4, -1).split(',').map(cond).join(' and ') + ')' : cond(p)).join(' or ') + ')'); return q }
    q.order = () => q; q.limit = n => { lim = ` limit ${n}`; return q }; q.range = (a, b) => { lim = ` limit ${b - a + 1} offset ${a}`; return q }
    q.update = x => { op = 'update'; d = x; return q }; q.insert = x => { op = 'insert'; d = [].concat(x); return q }; q.maybeSingle = q.single = () => { um = true; return q }
    q.then = (a, b) => (async () => {
      const onde = w.length ? ' where ' + w.join(' and ') : '', tab = `public.${t}`
      try {
        if (op === 'update' && antesDeGravar?.t === t) { const f = antesDeGravar.f; antesDeGravar = null; await f() }
        let l = op === 'select' ? await sql(`select to_jsonb(x) j from ${tab} x${onde}${ordem}${lim}`) : op === 'update' ? await sql(`update ${tab} x set ${Object.entries(d).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${lit(v)}`)}${onde} returning to_jsonb(x) j`) : []
        if (op === 'insert') for (const x of d) l.push(...await sql(`insert into ${tab} as x(${Object.keys(x)}) values(${Object.entries(x).map(([k, v]) => Array.isArray(v) && k === 'fotos_urls' ? "'{}'" : lit(v))}) returning to_jsonb(x) j`))
        l = l.map(x => x.j); return { data: um ? l[0] || null : l, error: null }
      } catch (e) { return { data: null, error: { message: e.message, code: e.code } } }
    })().then(a, b)
    return q
  }
  const db = { from, storage: { from: () => ({ download: async () => ({ data: new Blob([new Uint8Array(4)]), error: null }) }) } }

  // Função do WhatsApp com a IA simulada
  let ia = async () => { throw Object.assign(new Error('The signal has been aborted'), { name: 'AbortError' }) }, chamadas = []
  const fonte = fs.readFileSync('supabase/functions/whatsapp-gateway/index.ts', 'utf8') + '\nexport { estruturarIntakeComIA, retomarIntakes, processarIntakesVencidos }'
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', 'Deno', 'fetch', js(fonte))(n => n.startsWith('npm:') ? { createClient: () => db } : n.endsWith('lerPedidoOrcamento.ts') ? L : {}, mod, mod.exports, { env: { get: () => 'x' }, serve() {} }, async (url, o) => {
    if (String(url).endsWith('/session')) return new Response('{"id":"s"}')
    const b = JSON.parse(o.body); chamadas.push(b.parts.length); const x = await ia(b); return x instanceof Response ? x : new Response(JSON.stringify({ parts: [{ type: 'text', text: JSON.stringify(x) }] }))
  })
  const G = mod.exports, um = async (t, id) => (await sql(`select * from ${t} where id='${id}'`))[0]
  const pacote = (n, texto, x = {}) => sql(`insert into atendimento_whatsapp_intakes(id,empresa_id,automacao_id,grupo_id,participante_jid,participante_nome,status,conteudo_bruto,mensagens_ids,anexos,ultima_mensagem_em,created_at) values('${u(n)}','${E}','${AUT}','${GRUPO}','p','Vendedor Modelo','aberto',${lit(texto)},'[]',${lit(x.anexos || [])},now()-interval '5 min',now())`)
  const vencer = () => sql(`update atendimento_whatsapp_intakes set ai_proxima_tentativa_em=now()-interval '1 min' where ai_proxima_tentativa_em is not null`)

  // IA fora do ar: o card já nasce preenchido pela mensagem e a tentativa fica marcada
  await pacote(101, '[Vendedor Modelo] Maria Teste\nPorta de correr 2 folhas 2000 x 2100\nPreto')
  await G.processarIntakesVencidos({ empresa_id: E }, 'tok')
  let c = await um('orcamentos', u(101)), i = await um('atendimento_whatsapp_intakes', u(101))
  assert.deepEqual([c.cliente_nome, c.acabamento, c.itens[0].tipo_esquadria, Number(c.largura_mm), c.coluna_id], ['Maria Teste', 'preto', 'porta_correr', 2000, COL])
  assert.deepEqual([i.status, i.ai_status, i.ai_tentativas, !!i.ai_proxima_tentativa_em], ['processado', 'erro', 1, true])
  // Antes da hora não repete; na hora repete e completa só o vazio, sem outro card e sem desfazer o que a pessoa fez
  await G.retomarIntakes(E, 'tok'); assert.equal(chamadas.length, 1)
  await sql(`update orcamentos set acabamento='bronze', coluna_id='${u(22)}', observacoes='Escrito pela equipe', updated_at=now() where id='${u(101)}'`)
  ia = async () => ({ cliente_nome: 'Nome Errado', cidade: 'Cidade Alta', acabamento: 'branco', itens: [{ tipo_esquadria: 'janela_correr', largura_mm: 1, altura_mm: 1, quantidade: 9, ambiente: 'Sala' }], resumo: 'ok', pendencias: [] })
  await vencer(); await Promise.all([G.retomarIntakes(E, 'tok'), G.retomarIntakes(E, 'tok')])
  c = await um('orcamentos', u(101)); i = await um('atendimento_whatsapp_intakes', u(101))
  assert.equal(chamadas.length, 2, 'duas chamadas juntas: só uma pega'); assert.equal((await sql('select count(*)::int n from orcamentos'))[0].n, 1)
  assert.deepEqual([c.cliente_nome, c.cidade, c.acabamento, c.coluna_id, c.observacoes, c.itens[0].tipo_esquadria, c.itens[0].largura_mm, c.itens[0].ambiente], ['Maria Teste', 'Cidade Alta', 'bronze', u(22), 'Escrito pela equipe', 'porta_correr', 2000, 'Sala'])
  assert.deepEqual([i.ai_status, i.ai_erro, i.ai_proxima_tentativa_em], ['concluido', null, null])

  // Pessoa salva no mesmo instante da IA: a mudança dela fica
  await pacote(102, '[Vendedor Modelo] Rui Exemplo\nBox 900 x 1900'); antesDeGravar = { t: 'orcamentos', f: () => sql(`update orcamentos set cidade='Escolhida', updated_at=now()+interval '1 s' where id='${u(102)}'`) }
  await G.processarIntakesVencidos({ empresa_id: E }, 'tok'); assert.equal((await um('orcamentos', u(102))).cidade, 'Escolhida')

  // Foto recusada pela IA: lê o texto assim mesmo e avisa
  chamadas = []; ia = async b => b.parts.length > 1 ? new Response('{}', { status: 400 }) : { cidade: 'Cidade Alta', itens: [], pendencias: [] }
  await pacote(103, '[Vendedor Modelo] Lia Teste', { anexos: [{ media_path: 'a/b.jpg', mime_type: 'image/jpeg' }] }); await G.processarIntakesVencidos({ empresa_id: E }, 'tok')
  c = await um('orcamentos', u(103)); assert.deepEqual(chamadas, [2, 1]); assert.equal(c.cidade, 'Cidade Alta'); assert.ok(c.ia_fontes.pendencias.some(p => p.includes('fotos')))

  // Conversa não vira card; a pessoa manda criar e ele aparece
  await pacote(104, '[Vendedor Modelo] Isso'); await G.processarIntakesVencidos({ empresa_id: E }, 'tok')
  assert.equal((await um('atendimento_whatsapp_intakes', u(104))).status, 'conversa'); assert.equal(await um('orcamentos', u(104)), undefined)
  let eu = { id: ANA, nome: 'Ana', role: 'funcionario', empresa_id: E }, pode = true
  const NextResponse = { json: (d, o = {}) => ({ status: o.status || 200, json: async () => d }) }, m2 = { exports: {} }
  new Function('require', 'module', 'exports', js(fs.readFileSync('app/api/integracoes/whatsapp/orcamento-grupo/route.ts', 'utf8')))(n => ({ 'next/server': { NextResponse }, '@/lib/atlasChatEntradaServer': { autenticarTenantCentral: async () => eu }, '@/lib/acessoUsuarioServer': { usuarioPodeAcaoServer: async () => pode }, '@/lib/supabaseAdmin': { supabaseAdmin: db } })[n], m2, m2.exports)
  const post = async b => { const x = await m2.exports.POST({ json: async () => b }); return [x.status, await x.json()] }
  assert.deepEqual((await (await m2.exports.GET({})).json()).conversas.map(x => x.texto), ['Isso'])
  assert.equal((await post({ acao: 'criar_card', id: u(104) }))[0], 200); assert.equal((await post({ acao: 'nao_e_pedido', id: u(104) }))[0], 409)
  await G.retomarIntakes(E, 'tok'); assert.equal((await um('orcamentos', u(104))).cliente_nome, 'Cliente a identificar')
  await sql(`update atendimento_whatsapp_grupo_automacoes set separar_conversa=false where id='${AUT}'`); await pacote(105, '[Vendedor Modelo] Isso'); await G.processarIntakesVencidos({ empresa_id: E }, 'tok'); assert.ok(await um('orcamentos', u(105)), 'desligado, tudo vira card como antes')

  // Parado no meio: volta sozinho, uma vez, e tem fim
  await pacote(106, '[Vendedor Modelo] Ivo Teste\nBox 900 x 1900'); await sql(`update atendimento_whatsapp_intakes set fechado_em=now(), ai_status='processando', updated_at=now()-interval '20 min' where id='${u(106)}'`)
  await G.retomarIntakes(E, 'tok'); assert.equal((await um('orcamentos', u(106))).cliente_nome, 'Ivo Teste')
  ia = async () => new Response('{}', { status: 500 }); await pacote(107, '[Vendedor Modelo] Eva Teste'); await G.processarIntakesVencidos({ empresa_id: E }, 'tok')
  for (let n = 0; n < 6; n++) { await vencer(); await G.retomarIntakes(E, 'tok') }
  i = await um('atendimento_whatsapp_intakes', u(107)); assert.deepEqual([i.ai_tentativas, i.ai_proxima_tentativa_em], [4, null], 'quatro leituras no total e para')
  await sql(`update orcamentos set ia_validacao_status='validado', cidade=null where id='${u(107)}'`); ia = async () => ({ cidade: 'Cidade Alta', itens: [] })
  assert.equal((await post({ acao: 'ler_de_novo', id: u(107) }))[0], 200); await G.retomarIntakes(E, 'tok'); assert.equal((await um('orcamentos', u(107))).cidade, null, 'card conferido não muda')

  // Assumir
  pode = false; assert.equal((await post({ acao: 'assumir', id: u(101) }))[0], 403); pode = true
  assert.equal((await post({ acao: 'assumir', id: u(101) }))[1].patch.assumido_por_nome, 'Ana')
  eu = { ...eu, id: BIA, nome: 'Bia' }; const [s, e] = await post({ acao: 'assumir', id: u(101) }); assert.equal(s, 409); assert.match(e.error, /Ana/); assert.equal((await post({ acao: 'soltar', id: u(101) }))[0], 409)
  eu = { ...eu, id: MESTRE, nome: 'Mestre', role: 'master' }; assert.equal((await post({ acao: 'assumir', id: u(101) }))[0], 200); assert.equal((await post({ acao: 'soltar', id: u(101) }))[0], 200)
  assert.deepEqual((await sql(`select acao from historico where orcamento_id='${u(101)}' order by created_at`)).map(x => x.acao), ['Assumiu o orçamento', 'Assumiu o orçamento', 'Soltou o orçamento'])

  const cfg = fs.readFileSync('app/api/integracoes/whatsapp/configuracao/route.ts', 'utf8')
  assert.ok(!/grupo_automacoes'\)\s*\.delete\(/.test(cfg), 'salvar a configuração não apaga pedidos do grupo')
  await pronto.fechar()
  console.log('PASS: grupo de orçamento — leitura sem IA, IA só completa, nova tentativa sem card em dobro, conversa separada, assumir e aprender')
})().catch(e => { console.error(e); process.exit(1) })
