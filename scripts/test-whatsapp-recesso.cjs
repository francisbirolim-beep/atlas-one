// Recesso do WhatsApp: datas, texto e quem recebe a mensagem (banco simulado; nada é enviado).
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const compilar = a => ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
require.extensions['.ts'] = (m, a) => m._compile(compilar(a), a)
const W = require('../lib/whatsappAutomacao.ts'), f = [{ inicio: '08:00', fim: '12:00' }, { inicio: '13:00', fim: '18:00' }], H = { dom: [], seg: f, ter: f, qua: f, qui: f, sex: f, sab: [] }
const R = { inicio: '2026-12-25', fim: '2027-01-06', mensagem: 'Estamos em recesso e voltamos {{retorno}}.' }, em = s => new Date(s + '-03:00')
assert.equal(W.recessoAtivo(R, em('2026-12-24T23:59:00')), false); assert.equal(W.recessoAtivo(R, em('2026-12-25T00:00:00')), true); assert.equal(W.recessoAtivo(R, em('2027-01-06T23:59:00')), true); assert.equal(W.recessoAtivo(R, em('2027-01-07T00:00:00')), false)
assert.equal(W.montarMensagemRecesso(R, H), 'Estamos em recesso e voltamos na quinta-feira, 7 de janeiro, às 08:00.'); assert.match(W.textoRetorno({ ...R, fim: '2027-01-08' }, H), /segunda-feira, 11 de janeiro/, 'pula o fim de semana')
assert.equal(W.inicioRecesso(R, em('2026-12-30T10:00:00')), em('2026-12-25T00:00:00').getTime()); assert.equal(W.inicioRecesso(R, em('2027-01-20T10:00:00')), null)
for (const x of [{}, { ...R, fim: '2026-12-01' }, { ...R, fim: '2027-02-30' }, { ...R, mensagem: 'oi' }, { ...R, fim: '2027-12-01' }]) assert.ok(W.validarRecesso(x, '2026-12-25').erro); assert.ok(W.validarRecesso(R, '2027-01-07').erro); assert.deepEqual(W.validarRecesso(R, '2026-12-25').recesso, R)

let T, log; const E = 'emp'
const db = { rpc: async (n, a) => { T.plantao = (T.plantao || 0) + 1; T.plantaoPara = a.p_usuario; return { data: 0, error: null } }, from(t) {
  const c = { t }, q = {}; for (const k of ['select', 'eq', 'gte', 'or', 'limit', 'in', 'like', 'order', 'filter', 'lt']) q[k] = (...a) => { if (k === 'gte') c.gte = a; if (k === 'lt') c.lt = a; if (k === 'eq' && ['conversa_id', 'direcao'].includes(a[0])) (c.eq ||= []).push(a); if (k === 'eq' && a[0] === 'id') c.id = a[1]; return q }
  q.insert = d => { c.insert = d; log.push(c); return q }; q.update = d => { c.update = d; log.push(c); return q }
  const r = () => { if (c.insert) { const o = { id: t + T[t].length, created_at: new Date(T.agora).toISOString(), ...c.insert }; T[t].push(o); return o } if (c.update) { const o = T[t].find(x => x.id === c.id); Object.assign(o, c.update); return [o] } return (T[t] || []).filter(x => (!c.gte || x[c.gte[0]] >= c.gte[1]) && (!c.lt || x[c.lt[0]] < c.lt[1]) && (c.eq || []).every(([k, v]) => x[k] === undefined || x[k] === v)).map(x => ({ ...x })) }
  const um = async () => { const x = r(); return { data: Array.isArray(x) ? x[0] : x, error: null } }
  q.single = um; q.maybeSingle = um; q.then = (a, b) => Promise.resolve({ data: r(), error: null }).then(a, b); return q
} }
const N = { exports: {} }; new Function('require', 'module', 'exports', compilar('lib/nomeDeTratamento.ts'))(require, N, N.exports)
const mod = { exports: {} }; new Function('require', 'module', 'exports', compilar('lib/whatsappAutomacaoServer.ts'))(x => x.endsWith('supabaseAdmin') ? { supabaseAdmin: db } : x.endsWith('nomeDeTratamento') ? N.exports : W, mod, mod.exports)
const montar = (o = {}) => { log = []; T = { agora: 0, atendimento_recessos: [], atendimento_whatsapp_distribuicao: [{ empresa_id: E, usuario_principal_id: 'K', secundarios_ids: ['D'], prazo_minutos: 5, ativo: true, repasse_automatico: true, fora_horario_ativo: true, responsavel_fora_horario_id: 'F', updated_at: '2026-12-17T00:00:00Z' }], atendimento_whatsapp_canais: [{ id: 'c', gateway_status: 'connected', horario_atendimento_ativo: true, horario_semanal: H, mensagem_fora_horario: 'Fechado.', recesso_inicio: R.inicio, recesso_fim: R.fim, recesso_mensagem: R.mensagem }], atendimento_conversas: [], atendimento_eventos: [], atendimento_mensagens: [], atendimento_fila_saida: [], notificacoes: [], usuarios: [{ id: 'F', nome: 'Fora' }], ...o } }
const conversa = (id, quando, x) => T.atendimento_conversas.push({ id, telefone: '55', contato_nome: 'Cliente', responsavel_id: 'K', status: 'aguardando', ultima_entrada_em: em(quando).toISOString(), ...x })
const rodar = s => { T.agora = em(s).getTime(); return mod.exports.executarAutomacaoWhatsApp(em(s)) }, enviados = () => T.atendimento_fila_saida.map(x => x.texto)
;(async () => {
  montar(); conversa('a', '2026-12-28T10:00:00'); await rodar('2026-12-28T10:01:00')
  assert.deepEqual(enviados(), ['Estamos em recesso e voltamos na quinta-feira, 7 de janeiro, às 08:00.'], 'segunda-feira em horário comercial'); assert.equal(T.atendimento_conversas[0].responsavel_id, 'F'); assert.equal(T.notificacoes[0].usuario_id, 'F'); assert.equal(T.plantaoPara, 'F', 'avisa o plantão no particular')
  await rodar('2026-12-28T10:02:00'); T.atendimento_conversas[0].ultima_entrada_em = em('2027-01-02T09:00:00').toISOString(); await rodar('2027-01-02T09:01:00'); assert.equal(enviados().length, 1, 'uma vez só no recesso inteiro')
  montar(); conversa('b', '2026-12-28T15:00:00', { responsavel_id: 'F' }); T.atendimento_mensagens.push({ conversa_id: 'b', created_at: em('2026-12-26T10:00:00').toISOString(), texto: 'Bom dia, eu atendo.', payload: {} }); await rodar('2026-12-28T15:01:00'); assert.equal(enviados().length, 0, 'quem já fala com uma pessoa não recebe')
  montar(); conversa('c', '2026-12-24T17:00:00'); await rodar('2026-12-25T09:00:00'); assert.equal(enviados().length, 0, 'mensagem de antes do recesso não recebe')
  montar(); conversa('d', '2026-12-25T10:00:00'); T.atendimento_eventos.push({ conversa_id: 'd', tipo: 'automacao_mensagem_fora_horario', created_at: em('2026-12-25T02:00:00').toISOString(), dados: { texto: 'Fechado.' } }); await rodar('2026-12-25T10:01:00'); assert.equal(enviados().length, 1, 'aviso comum da madrugada não impede o do recesso')
  montar(); conversa('e', '2026-12-26T10:00:00'); await rodar('2026-12-26T10:01:00'); await rodar('2027-01-07T08:01:00'); assert.equal(T.atendimento_conversas[0].responsavel_id, 'K', 'na volta, o que ficou sem resposta vai para o principal')
  montar(); T.atendimento_whatsapp_distribuicao[0].fora_horario_ativo = false; conversa('g', '2026-12-28T10:00:00'); await rodar('2026-12-28T10:01:00'); assert.equal(enviados().length, 0)
  montar(); T.atendimento_whatsapp_canais[0].recesso_inicio = null; conversa('h', '2026-12-28T10:00:00'); await rodar('2026-12-28T10:01:00'); assert.equal(enviados().length, 0); assert.equal(T.atendimento_conversas[0].responsavel_id, 'K', 'sem recesso nada muda'); assert.equal(T.plantao, undefined, 'aberta: o plantão não é chamado')
  montar({ atendimento_recessos: [{ inicio: '2026-12-29', fim: '2026-12-29', mensagem: 'Hoje não abrimos, voltamos {{retorno}}.' }] }); T.atendimento_whatsapp_canais[0].recesso_inicio = null; conversa('j', '2026-12-29T10:00:00'); await rodar('2026-12-29T10:01:00'); assert.deepEqual(enviados(), ['Hoje não abrimos, voltamos na quarta-feira, 30 de dezembro, às 08:00.'], 'dia avulso'); assert.equal(T.atendimento_conversas[0].responsavel_id, 'F')
  montar(); T.atendimento_whatsapp_canais[0].recesso_inicio = null; conversa('i', '2026-12-26T10:00:00'); await rodar('2026-12-26T10:01:00'); assert.deepEqual(enviados(), ['Fechado.'], 'fora do horário comum continua igual')
  // Almoço e conversa que já estava com alguém da equipe
  const semRecesso = () => { montar(); T.atendimento_whatsapp_canais[0].recesso_inicio = null }
  // Conversa encerrada: a equipe agradeceu 14:58, o cliente disse "por nada" 15:02. Nada sai às 18:00 nem nos dias seguintes.
  const msg = (id, quando, direcao, texto) => T.atendimento_mensagens.push({ conversa_id: id, created_at: em(quando).toISOString(), direcao, texto, payload: {} })
  const dias = async (...h) => { for (const x of h) await rodar(x) }
  semRecesso(); conversa('m', '2027-01-14T15:02:00', { contato_nome: 'Vidraçaria Modelo MARCELA' }); msg('m', '2027-01-14T14:58:00', 'saida', 'MUITO OBRIGADA'); msg('m', '2027-01-14T15:02:00', 'entrada', 'Por nada')
  await dias('2027-01-14T18:01:00', '2027-01-15T06:02:00', '2027-01-15T18:03:00', '2027-01-16T06:04:00'); assert.equal(enviados().length, 0, 'escreveu com a empresa aberta: nenhuma mensagem automática')
  semRecesso(); conversa('n', '2027-01-14T18:05:00'); msg('n', '2027-01-14T17:58:00', 'saida', 'Muito obrigada'); msg('n', '2027-01-14T18:05:00', 'entrada', 'Por nada'); await rodar('2027-01-14T18:06:00'); assert.equal(enviados().length, 0, 'despedida depois de fechar também não')
  semRecesso(); conversa('o', '2027-01-14T19:00:00', { contato_nome: 'Vidraçaria Modelo MARCELA' }); msg('o', '2027-01-10T10:00:00', 'entrada', 'Bom dia'); msg('o', '2027-01-14T19:00:00', 'entrada', 'Consegue ver um vidro para mim')
  await dias('2027-01-14T19:01:00', '2027-01-15T07:30:00', '2027-01-15T19:31:00', '2027-01-16T08:00:00'); assert.deepEqual(enviados(), ['Olá, Marcela, tudo bem?\n\nFechado.'], 'cliente conhecido: uma vez só e pelo nome')
  semRecesso(); conversa('k', '2027-01-11T12:20:00'); await rodar('2027-01-11T12:21:00'); assert.equal(T.atendimento_conversas[0].responsavel_id, 'F', 'almoço conta como fechado'); assert.equal(T.plantaoPara, 'F', 'almoço avisa o plantão')
  semRecesso(); conversa('l', '2027-01-11T12:20:00', { responsavel_id: 'D', status: 'em_atendimento' }); await rodar('2027-01-11T12:25:00'); assert.equal(T.atendimento_conversas[0].responsavel_id, 'D', 'espera 10 minutos por quem está atendendo')
  await rodar('2027-01-11T12:31:00'); assert.equal(T.atendimento_conversas[0].responsavel_id, 'F', 'ninguém respondeu: vai para o plantão'); assert.equal(T.atendimento_conversas[0].status, 'aguardando'); assert.equal(enviados().length, 0, 'sem mensagem automática no meio da conversa')
  await rodar('2027-01-11T12:32:00'); assert.equal(enviados().length, 0, 'nem no minuto seguinte')
  await rodar('2027-01-11T13:01:00'); assert.equal(T.atendimento_conversas[0].responsavel_id, 'D', 'na abertura volta para quem estava com o cliente')
  semRecesso(); conversa('m', '2027-01-11T12:20:00', { responsavel_id: 'D', status: 'em_atendimento' }); T.atendimento_mensagens.push({ conversa_id: 'm', created_at: em('2027-01-11T12:24:00').toISOString(), texto: 'Já vejo.', payload: {} }); await rodar('2027-01-11T12:40:00'); assert.equal(T.atendimento_conversas[0].responsavel_id, 'D', 'respondida fica com a pessoa')
  semRecesso(); conversa('n', '2027-01-11T11:55:00', { responsavel_id: 'D', status: 'em_atendimento' }); await rodar('2027-01-11T12:30:00'); assert.equal(T.atendimento_conversas[0].responsavel_id, 'D', 'chegou com a empresa aberta: não muda de mão')
  console.log('PASS: recesso com datas, texto, uma mensagem por conversa, encaminhamento e volta ao principal.')
})().catch(e => { console.error(e); process.exitCode = 1 })
