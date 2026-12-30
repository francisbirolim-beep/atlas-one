// Voz dos relatórios: teto de gasto, modelos permitidos, conversão do áudio e a fila (sem cobrar de novo).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript')
require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, a)
const antigo = Module._resolveFilename
// O Next usa a versão de import do conversor; aqui o require precisa apontar para o mesmo arquivo.
const mp3 = path.join(__dirname, '../node_modules/@breezystack/lamejs/dist/lamejs.js')
Module._resolveFilename = function (r, ...x) { if (r === '@breezystack/lamejs') return mp3; return antigo.call(this, r.startsWith('@/') ? path.join(__dirname, '..', r.slice(2)) : r, ...x) }
let linha, limite, chamadas, envios, resposta, gastos
const alvo = path.join(__dirname, '../lib/supabaseAdmin.ts')
const tabela = nome => {
  let up, ins, filtros = {}
  const q = { select: () => q, order: () => q, limit: () => q, lte: () => q, lt: () => (filtros.velho = 1, q), gte: () => (filtros.mes = 1, q), eq: (c, v) => (filtros[c] = v, q), update: v => (up = v, q), insert: v => (ins = v, q), maybeSingle: () => (filtros.um = 1, q),
    then: (ok, no) => Promise.resolve().then(() => {
      if (ins) { envios.push(...ins); return { error: null } }
      if (nome === 'configuracoes_gerais') return { data: { valor: JSON.stringify({ ativo: true, limiteUsd: limite }) }, error: null }
      if (up) { if (filtros.velho) return { error: null }; if (filtros.status && linha.status !== filtros.status) return { data: [], error: null }; Object.assign(linha, up); return { data: [{ id: linha.id }], error: null } }
      if (filtros.mes) return { data: gastos.map(custo_usd => ({ custo_usd })), error: null }
      return { data: linha.status === 'pendente' ? { ...linha } : null, error: null }
    }).then(ok, no) }
  return q
}
require.cache[alvo] = { id: alvo, filename: alvo, loaded: true, exports: { supabaseAdmin: { from: tabela, storage: { from: () => ({ upload: async () => ({ error: null }) }) } } } }
const B = require('../lib/voz/base.ts'), F = require('../lib/voz/fila.ts')

const wav = (seg, taxa = 24000) => { const n = seg * taxa, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(taxa, 24); b.writeUInt32LE(taxa * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(i * 440 * 2 * Math.PI / taxa)), 44 + i * 2); return b }
const c = B.wavParaMp3(wav(2)); assert.equal(c.segundos, 2); assert.ok(c.mp3.length > 12000 && c.mp3[0] === 0xff); assert.throws(() => B.wavParaMp3(Buffer.from('nada')))
if (process.env.SALVAR_MP3) fs.writeFileSync(process.env.SALVAR_MP3, c.mp3)
assert.equal(B.lerLimiteVoz(null), 0); assert.equal(B.lerLimiteVoz('{"ativo":false,"limiteUsd":5}'), 0); assert.equal(B.lerLimiteVoz('{"ativo":true,"limiteUsd":999}'), B.LIMITE_MAXIMO_USD)
assert.equal(B.inicioDoMes(new Date('2027-01-01T01:00:00Z')), '2026-12-01T03:00:00.000Z')

const R = require('../lib/voz/roteiros.ts')
assert.equal(R.porExtenso(1), 'um'); assert.equal(R.porExtenso(100), 'cem'); assert.equal(R.porExtenso(22, true), 'vinte e duas'); assert.equal(R.porExtenso(200, true), 'duzentas')
assert.equal(R.reaisFalado(12643050), 'cento e vinte e seis mil, quatrocentos e trinta e um reais'); assert.equal(R.reaisFalado(200000000), 'dois milhões de reais'); assert.equal(R.reaisFalado(110000), 'mil e cem reais'); assert.equal(R.reaisFalado(105000000), 'um milhão e cinquenta mil reais')
const im = (real, meta) => ({ rotulo: '', real, meta }), dm = { vendas: im(5000000, 10000000), visitas: im(1, 10), orcamentos: im(0, null), conversao: 31.6, aValidarCentavos: 0 }
const fm = R.roteiroMetas('FRANCIS BIROLIM', dm); assert.match(fm, /^Oi, Francis,/); assert.match(fm, /cinquenta por cento da meta\. Faltam cinquenta mil reais/); assert.match(fm, /uma visita e nenhum orçamento/); assert.match(fm, /A meta da semana é de dez visitas\./); assert.ok(!/\d|undefined|null/.test(fm), fm)
assert.match(R.roteiroMetas('', { ...dm, vendas: im(0, null), visitas: im(0, null), conversao: null }), /ainda não tem venda validada\. Nesta semana, ainda não tem visita/)
const fl = R.roteiroLeis('Ana', Array.from({ length: 5 }, (_, i) => ({ titulo: `Título ${i}. https://x.y/z`, areas: ['rh'] })), true); assert.match(fl, /cinco mudanças/); assert.match(fl, /As outras duas estão no PDF/); assert.ok(!fl.includes('http')); assert.ok(!/atlas/i.test(fl)); assert.match(R.roteiroLeis('Ana', [{ titulo: 'T', areas: ['rh'], topicos: ['Muda a jornada.'], analise: { efeito: 'afeta', porque: 'vale para todos.' } }], false, new Date('2027-01-05T22:00:00Z')), /^Ô Ana, boa noite! Tudo certo aí\?.*O negócio é o seguinte: Muda a jornada\. Pode afetar vocês, porque vale para todos\./); if (process.env.VER) console.log(fm + '\n\n' + fl)
const nt = (i, k = 2) => ({ titulo: `Notícia ${i} https://x.y/z`, areas: [i % 2 ? 'rh' : 'tributario'], topicos: Array(k).fill('Muda o percentual do FGTS no primeiro emprego a partir de janeiro. '.repeat(3)), analise: { efeito: i ? 'conferir' : 'nao_afeta', porque: 'é só para saber.' } })
const f1 = R.roteiroNoticias('ANA', [nt(0)]); assert.match(f1, /uma notícia[\s\S]*É de impostos: Notícia 0\. O que diz: Muda[\s\S]*não muda nada, porque é só para saber\.[\s\S]*link/); assert.ok(!/http|\.\.|undefined/.test(f1), f1); if (process.env.VER) console.log(f1)
for (const n of [2, 5, 12, 30]) { const t = R.roteiroNoticias('Ana', Array.from({ length: n }, (_, i) => nt(i))); assert.ok(t.length <= 1900 && /Um abraço!$/.test(t), n + ': ' + t.length) }
assert.match(R.roteiroNoticias('Ana', [nt(1), nt(2)], true), /resumo da semana: saíram duas notícias/)
assert.deepEqual([B.lerConfigVoz('{').ativo, B.lerConfigVoz({ ativo: true, modelo: 'outro/caro', voz: 'x' }).modelo], [false, B.VOZ_PADRAO.modelo])

global.fetch = async (u, o) => { chamadas.push([u, o]); return resposta() }
console.error = () => {}
const ok = b => () => new Response(JSON.stringify({ audio: b.toString('base64'), warnings: [] }))
const rodar = async (v = {}, l = 1, g = []) => { linha = { id: 'x', empresa_id: 'e', usuario_id: 'u', canal_envio_id: 'c', telefone: '5517999999999', legenda: 'Oi', roteiro: 'a'.repeat(1000), modelo: 'google/gemini-3.8-flash-tts', voz: 'Kore', instrucoes: 'calma', status: 'pendente', custo_usd: 0, ...v }; limite = l; gastos = g; chamadas = []; envios = []; return F.processarFilaVoz('t') }
;(async () => {
  resposta = ok(wav(1))
  assert.deepEqual(await rodar(), { feito: 1 }); assert.equal(linha.status, 'pronto'); assert.equal(linha.segundos, 1); assert.ok(linha.custo_usd > 0 && linha.custo_usd < 0.05)
  const corpo = JSON.parse(chamadas[0][1].body); assert.equal(corpo.instructions, 'calma'); assert.equal(corpo.outputFormat, 'wav')
  assert.deepEqual(envios.map(e => [e.tipo, e.telefone, e.canal_envio_id]), [['text', '5517999999999', 'c'], ['audio', '5517999999999', 'c']]); assert.ok(envios[1].payload.mediaPath.startsWith('e/saida/'))
  await F.processarFilaVoz('t'); assert.equal(chamadas.length, 1) // pronto não gera de novo
  resposta = ok(Buffer.alloc(900, 1)); await rodar({ modelo: 'elevenlabs/eleven-v4' }); assert.equal(linha.status, 'pronto'); assert.equal(JSON.parse(chamadas[0][1].body).language, 'pt'); assert.ok(Math.abs(linha.custo_usd - 0.08) < 1e-9)
  await rodar({}, 0); assert.equal(chamadas.length, 0); assert.equal(linha.status, 'erro')            // empresa sem limite não gasta
  await rodar({ modelo: 'elevenlabs/eleven-v4' }, 1, [0.95]); assert.equal(chamadas.length, 0)         // passaria do teto
  await rodar({ modelo: 'outro/caro' }); assert.equal(chamadas.length, 0); assert.equal(linha.status, 'erro')
  resposta = () => new Response('sem credito', { status: 402 }); await rodar(); assert.equal(linha.status, 'pendente'); assert.equal(linha.custo_usd, 0); assert.ok(linha.tentar_em); assert.equal(envios.length, 0)
  resposta = () => new Response('x', { status: 500 }); await rodar(); assert.equal(linha.status, 'erro'); assert.ok(linha.custo_usd > 0) // falha não repete a cobrança

  // Aviso de lei: o texto sai sempre; PDF e áudio só para quem ligou, e uma falha deles não derruba o texto.
  let semCanal = false
  const leis = async (voz, quebra, esperado = 1) => {
    const gravados = [], alerta = { id: 'a', titulo: 'Prazo do eSocial', url: 'https://x', fonte: 'eSocial', nivel: 'urgente', areas: ['rh'], publicado_em: '2026-12-26', resumo: 'r', created_at: '2026-12-26T18:00:00Z' }
    const dados = { usuarios: { id: 'u', nome: 'Francis', role: 'master' }, whatsapp_pessoas: { telefone: '5517999999999' }, atendimento_whatsapp_canais: { id: 'p' }, whatsapp_envio_config: { tributario_canal_id: 'c' }, whatsapp_canais_envio: { id: 'c', numero_conectado: '5517999999999', gateway_status: semCanal ? 'disconnected' : 'connected', ativo: true } }
    const S = require(alvo).supabaseAdmin, guarda = { ...S }
    S.storage = { from: () => ({ upload: async () => ({ error: quebra ? Error('x') : null }) }) }
    S.from = t => { let um, up, chave; const q = new Proxy({}, { get: (_, k) => k === 'then' ? (ok, no) => Promise.resolve({ error: null, data: t === 'configuracoes_gerais' ? { valor: JSON.stringify(chave.startsWith('voz') ? voz : { ativo: true, usuarioId: 'u', desde: '2026-12-26T00:00:00Z', hora: 18 }) } : t === 'vigia_alertas' ? (up ? [{ id: 'a' }] : [alerta]) : um ? dados[t] : null }).then(ok, no) : (...a) => { if (k === 'maybeSingle') um = 1; if (k === 'update') up = 1; if (k === 'insert') gravados.push([t, a[0]]); if (k === 'eq' && a[0] === 'chave') chave = a[1]; return q } }); return q }
    try { assert.equal(await require('../lib/vigia/avisosServidor.ts').enviarAvisos('e', new Date('2026-12-26T19:00:00Z')), esperado) } finally { Object.assign(S, guarda) }
    return gravados
  }
  // Nenhuma página é aberta no teste: sem a publicação, vale o resumo guardado.
  resposta = () => new Response('', { status: 404 })
  const vz = { ativo: true, limiteUsd: 1, usuarioId: 'u', leis: true, metas: false }
  // Sexta-feira? Não: 26/12/2026 é sábado às 16h, dentro da janela do resumo da semana, mas ele foi ligado depois da sexta.
  let g = await leis(vz); assert.deepEqual(g.map(x => [x[0], x[1].tipo || 'text']), [['whatsapp_envios', 'text'], ['whatsapp_envios', 'text'], ['whatsapp_envios', 'document'], ['audios_voz', 'text']])
  for (const x of g) { assert.equal(x[1].canal_envio_id, 'c', 'sempre pelo número de envio'); assert.equal(x[1].canal_principal_id, undefined, 'nunca pelo número da empresa') }
  assert.match(g[3][1].roteiro, /Prazo do eSocial/); assert.match(g[0][1].texto, /pode pegar vocês[\s\S]*O que mudou:\n• r/); assert.match(g[0][1].texto, /^\*RH\* · com prazo/); assert.match(g[1][1].texto, /Isso afeta a gente/); assert.match(g[2][1].payload.fileName, /- RH\.pdf$/); assert.equal(g[3][1].legenda, '*RH* · áudio')
  assert.equal((await leis({ ...vz, leis: false })).length, 2); assert.equal((await leis(vz, true)).length, 2)
  semCanal = true; assert.deepEqual(await leis(vz, false, 0), [], 'número desconectado: nada sai'); semCanal = false
  console.log('test-voz-relatorios: ok')
})().catch(e => { console.log(e); process.exit(1) })
