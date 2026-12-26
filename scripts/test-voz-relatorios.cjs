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
  console.log('test-voz-relatorios: ok')
})().catch(e => { console.log(e); process.exit(1) })
