// Rodízio, regras, encerramento e nota: código real sobre a cópia vazia do banco em memória. Nada é enviado.
require('./testador/gerarPacote.cjs')
const assert = require('node:assert/strict'), fs = require('node:fs'), Module = require('node:module'), ts = require('typescript'), res = Module._resolveFilename
Module._resolveFilename = function (r, ...a) { return res.call(this, r.startsWith('@/') ? require('node:path').join(__dirname, '..', r.slice(2)) : r, ...a) }
require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, a)
const L = require('../lib/atendimentoAutomatico.ts'), U = '00000000-0000-4000-8000-000000000001'
for (const [t, n] of [['5', 5], [' nota 4 ', 4], ['3.', 3], ['5 janelas', null], ['10', null], ['0', null], ['ótimo', null], [null, null]]) assert.equal(L.lerNota(t), n, String(t))
assert.equal(L.proximoRodizio(['a', 'b', 'c'], 'c'), 'a'); assert.equal(L.proximoRodizio(['a', 'b'], 'saiu'), 'a'); assert.equal(L.proximoRodizio([], 'a'), null)
const m = (texto, o) => ({ texto, aberto: true, novo: false, ...o }), k = (palavras, o) => ({ palavras, quando: 'sempre', contato: 'todos', ...o })
assert.ok(L.regraCombina(k(['orçamento']), m('Bom dia, quero um ORCAMENTO!'))); assert.ok(!L.regraCombina(k(['porta']), m('portanto não'))); assert.ok(L.regraCombina(k(['quanto custa']), m('Quanto  custa?'))); assert.ok(!L.regraCombina(k([], { quando: 'fechado' }), m('oi'))); assert.ok(!L.regraCombina(k([], { contato: 'novo' }), m('oi'))); assert.ok(!L.regraCombina(k(['!!']), m('oi')))
assert.ok(L.validarAutomatico({ rodizio_ativo: true, rodizio_usuarios: [U], encerrar_horas: 48 }).erro); assert.ok(L.validarAutomatico({ encerrar_horas: 1 }).erro); assert.ok(L.validarAutomatico({ encerrar_horas: 48 }).valor)
assert.ok(L.validarRegra({ nome: 'x1', acoes: [{ tipo: 'constructor', valor: 'a' }] }).erro); assert.ok(L.validarRegra({ nome: 'x1', acoes: [{ tipo: 'equipe', valor: 'a' }] }).erro); assert.deepEqual(L.validarRegra({ nome: 'x1', condicoes: { palavras: 'a, b,, a' }, acoes: [{ tipo: 'prioridade', valor: 'alta' }] }).regra.condicoes.palavras, ['a', 'b'])

const { criarBancoPostgres } = require('../lib/testador/bancoPostgres.ts'), { criarAtlas } = require('../lib/testador/atlas.gerado.js')
const base = require('node:zlib').gunzipSync(Buffer.from(require('../lib/testador/esquema.json').gz, 'base64')).toString(), sql = n => fs.readFileSync(__dirname + '/../supabase/migrations/' + n, 'utf8')
;(async () => {
  const mig = [['atendimento_equipes', '20261226100000_atendimento_central_v1.sql'], ['atendimento_recessos', '20261226150000_whatsapp_plantao_v1.sql'], ['atendimento_automatico', '20261226190000_atendimento_automatico_v1.sql']].filter(([t]) => !base.includes(t)).map(([t, n]) => t === 'atendimento_recessos' ? sql(n).slice(0, sql(n).indexOf('-- Do começo')) : sql(n))
  const banco = await criarBancoPostgres(mig), adm = banco.cliente(null), id = banco.novoId, E = id(), O = id(), K = id(), D = id(), G = id(), CN = id()
  const por = async (t, d) => { const r = await adm.from(t).insert(d).select('*'); if (r.error) throw Error(t + ': ' + r.error.message); return r.data }, ler = async (t, f = {}) => { let q = adm.from(t).select('*'); for (const x in f) q = q.eq(x, f[x]); const r = await q; if (r.error) throw Error(r.error.message); return r.data }
  await banco.sql('set session_replication_role = replica')
  await por('empresas', [{ id: E, nome: 'E', slug: 'e' }, { id: O, nome: 'O', slug: 'o' }]); await por('usuarios', [[K, 'KEILA'], [D, 'DAIANE'], [G, 'GABRIEL']].map(([i, nome]) => ({ id: i, nome, role: 'funcionario', empresa_id: E, email: i + '@t.invalid' })))
  await por('atendimento_whatsapp_canais', { id: CN, empresa_id: E, nome: 'P', principal: true, ativo: true, gateway_status: 'connected', numero_declarado: '5517900000000' })
  await por('atendimento_whatsapp_distribuicao', { empresa_id: E, usuario_principal_id: K, ativo: true })
  const S = criarAtlas({ trocas: { 'lib/supabaseAdmin.ts': { supabaseAdmin: adm }, 'lib/supabase.ts': { supabase: adm } }, externos: {} })('lib/atendimentoAutomaticoServer.ts')
  const T0 = Date.now(), hora = n => new Date(T0 + n * 3600000), iso = n => hora(n).toISOString(); let tel = 0
  const conversa = async (o = {}) => (await por('atendimento_conversas', { empresa_id: E, whatsapp_canal_id: CN, telefone: '55179' + String(++tel).padStart(8, '0'), contato_nome: 'Cliente ' + tel, status: 'aguardando', responsavel_id: K, whatsapp_chat_tipo: 'contato', ultima_entrada_em: iso(0), created_at: iso(-100), ...o }))[0]
  const msg = (c, direcao, n, texto, o = {}) => por('atendimento_mensagens', { empresa_id: E, conversa_id: c.id, direcao, tipo: 'texto', texto, created_at: iso(n), payload: {}, ...o })
  const passo = async n => { const c = await S.prepararAutomatico(hora(n)); await S.antesDaFila(c); await S.depoisDaFila(c); for (const x of c) assert.ok(!x.r.erros, 'sem erro'); return c[0]?.r }, dono = async c => (await ler('atendimento_conversas', { id: c.id }))[0], fila = () => ler('atendimento_fila_saida')
  // Desligado não faz nada.
  const velha = await conversa(); await msg(velha, 'entrada', 0, 'oi'); assert.equal(await passo(0.01), undefined); assert.equal((await dono(velha)).responsavel_id, K)
  // Rodízio: um para cada, sem mexer em quem já tem outro dono, em grupo ou no que chegou antes de ligar.
  await por('atendimento_automatico', { empresa_id: E, rodizio_ativo: true, rodizio_usuarios: [K, D, G], rodizio_desde: iso(0.5) })
  const a = [], em = iso(1); for (let i = 0; i < 4; i++) { const c = await conversa({ ultima_entrada_em: iso(1 + i / 1000) }); await msg(c, 'entrada', 1 + i / 1000, 'oi'); a.push(c) }
  const outro = await conversa({ responsavel_id: G, ultima_entrada_em: em }), grupo = await conversa({ whatsapp_chat_tipo: 'grupo', ultima_entrada_em: em }), falando = await conversa({ ultima_entrada_em: em }); await msg(falando, 'saida', -2, 'Bom dia, te mando já', { usuario_id: K })
  const soRobo = await conversa({ ultima_entrada_em: iso(1.01) }); await msg(soRobo, 'saida', -2, 'Fechado', { usuario_nome: 'Mensagem automática', payload: { automacao: 'fora_horario' } }); await msg(soRobo, 'saida', -1.99, 'Fechado')
  assert.equal((await passo(1.02)).rodizio, 5); assert.deepEqual((await Promise.all(a.map(dono))).map(c => c.responsavel_id), [K, D, G, K]); assert.equal((await dono(soRobo)).responsavel_id, D, 'resposta automática não conta como conversa')
  for (const [c, d] of [[outro, G], [grupo, K], [falando, K], [velha, K]]) assert.equal((await dono(c)).responsavel_id, d)
  assert.equal((await passo(1.04)).rodizio, 0, 'não gira duas vezes')
  await adm.from('atendimento_whatsapp_canais').update({ fechado_manual: true }).eq('id', CN); await conversa({ ultima_entrada_em: iso(1.05) }); assert.equal((await passo(1.06)).rodizio, 0, 'fechado não gira'); await adm.from('atendimento_whatsapp_canais').update({ fechado_manual: false }).eq('id', CN)
  await adm.from('atendimento_automatico').update({ rodizio_ativo: false }).eq('empresa_id', E)
  // Regras: uma vez por dia, com resposta, etiqueta, prioridade e dono.
  const [et] = await por('atendimento_etiquetas', { empresa_id: E, nome: 'Orçamento' }), [de] = await por('atendimento_etiquetas', { empresa_id: O, nome: 'De fora' })
  await por('atendimento_regras_automaticas', { empresa_id: E, nome: 'Orçamento', ativo: true, desde: iso(1.9), condicoes: k(['orçamento']), acoes: [{ tipo: 'mensagem', valor: 'Oi, {{primeiro_nome}}!' }, { tipo: 'etiqueta_mais', valor: et.id }, { tipo: 'etiqueta_mais', valor: de.id }, { tipo: 'prioridade', valor: 'alta' }, { tipo: 'atribuir', valor: D }] })
  const r1 = await conversa({ ultima_entrada_em: iso(2) }), r2 = await conversa({ ultima_entrada_em: iso(2), status: 'em_atendimento' }), r3 = await conversa({ ultima_entrada_em: iso(2) }); await msg(r1, 'entrada', 2, 'quero orcamento'); await msg(r2, 'entrada', 2, 'Orçamento?'); await msg(r3, 'entrada', 2, 'bom dia')
  assert.equal((await passo(2.01)).regras, 2); let x = await dono(r1); assert.equal(x.responsavel_id, D); assert.equal(x.prioridade, 'alta'); assert.equal((await dono(r2)).responsavel_id, K, 'não tira de quem atende'); assert.equal((await dono(r3)).prioridade, null)
  assert.deepEqual((await ler('atendimento_conversa_etiquetas', { conversa_id: r1.id })).map(e => e.etiqueta_id), [et.id], 'etiqueta de outra empresa não entra'); assert.deepEqual((await fila()).map(f => f.texto), ['Oi, Cliente!', 'Oi, Cliente!'])
  await msg(r1, 'entrada', 2.02, 'orçamento por favor'); assert.equal((await passo(2.03)).regras, 0, 'uma vez por dia'); await adm.from('atendimento_regras_automaticas').update({ ativo: false }).eq('empresa_id', E)
  // Encerramento: só o que uma pessoa respondeu e o cliente deixou parado.
  await adm.from('atendimento_automatico').update({ encerrar_ativo: true, encerrar_horas: 24, encerrar_mensagem: 'Até mais!', encerrar_desde: iso(3) }).eq('empresa_id', E)
  const par = (s, e, o) => conversa({ status: 'em_atendimento', ultima_entrada_em: iso(e), ultima_saida_em: iso(s), ...o })
  const p1 = await par(4, 3.5), esp = await par(4, 5), rob = await par(4, 3.5), adi = await par(4, 3.5, { adiada_em: iso(4) }), nova = await par(20, 19), antes = await par(2.5, 2); for (const [c, n] of [[p1, 4], [esp, 4], [adi, 4], [nova, 20], [antes, 2.5]]) await msg(c, 'saida', n, 'Segue o valor', { usuario_id: K }); await msg(rob, 'saida', 4, 'Fechado', { payload: { automacao: 'x' } })
  assert.equal((await passo(29)).encerradas, 1); assert.equal((await dono(p1)).status, 'finalizado'); for (const c of [esp, rob, adi, nova, antes]) assert.equal((await dono(c)).status, 'em_atendimento'); assert.equal((await fila()).at(-1).texto, 'Até mais!')
  // Nota: pede uma vez, lê só o número, volta a encerrar e não vira conversa na fila.
  await adm.from('atendimento_automatico').update({ encerrar_ativo: false, avaliacao_ativa: true, avaliacao_mensagem: 'Nota?', avaliacao_desde: iso(30) }).eq('empresa_id', E)
  const fim = async (n, o) => { const c = await par(n, n - 1, { status: 'finalizado', ...o }); if (!o?.mudo) await msg(c, 'saida', n, 'Obrigado', { usuario_id: K }); await por('atendimento_eventos', { empresa_id: E, conversa_id: c.id, tipo: 'conversa_finalizada', usuario_id: K, created_at: iso(n) }); return c }
  const n1 = await fim(31), n2 = await fim(31), n3 = await fim(31), gr = await fim(31, { whatsapp_chat_tipo: 'grupo' }); assert.equal((await passo(31.01)).pedidas, 3); assert.equal((await passo(31.02)).pedidas, 0, 'não repete')
  const volta = async (c, n, t) => { await msg(c, 'entrada', n, t); await adm.from('atendimento_conversas').update({ status: 'aguardando', ultima_entrada_em: iso(n) }).eq('id', c.id) }
  await volta(n1, 31.1, '5'); await volta(n2, 31.1, 'Preciso de 3 portas'); assert.equal((await passo(31.11)).notas, 1); assert.equal((await dono(n1)).status, 'finalizado'); assert.equal((await dono(n2)).status, 'aguardando')
  const av = async c => (await ler('atendimento_avaliacoes', { conversa_id: c.id }))[0]; assert.equal((await av(n1)).nota, 5); assert.equal((await av(n2)).nota, null); assert.equal(await av(gr), undefined)
  await passo(80); assert.equal((await av(n3)).encerrada, true, 'depois de 48 h não espera mais'); await volta(n3, 81, '4'); await passo(81.01); assert.equal((await av(n3)).nota, null)
  await adm.from('atendimento_whatsapp_canais').update({ gateway_status: 'offline' }).eq('id', CN); assert.equal(await passo(82), undefined, 'desconectado não age')
  console.log('OK: atendimento automático (rodízio, regras, encerramento e nota)'); process.exit(0)
})().catch(e => { console.error(e); process.exit(1) })
