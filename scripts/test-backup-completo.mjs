import assert from 'node:assert/strict'
import { caminhoSeguro as c, lerConfig, paraApagar, semRepetir, comPrazo } from './backup-completo/backup.mjs'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { amostra, devolver, recusa } from './backup-completo/restaurar-arquivos.mjs'
import { separar } from './backup-completo/restaurar.mjs'
assert.deepEqual(lerConfig('A_B= x=y \n# C=1\nD="a b"'), { A_B: 'x=y', D: 'a b' })
assert.equal(lerConfig('DESTINO="/a/BACKUP "').DESTINO, '/a/BACKUP ', 'espaço no fim da pasta é mantido')
assert.equal(lerConfig('S="a"b"').S, 'a"b')
assert.equal(semRepetir('Abc123xyz#9'.repeat(4)), 'Abc123xyz#9'); assert.equal(semRepetir('aaaa'), 'aaaa'); assert.equal(semRepetir('Senha-unica-1'), 'Senha-unica-1')
assert.equal(c('fotos', 'a/b.png'), 'fotos/a/b.png'); assert.equal(c('f', 'a:b?.png'), 'f/a%3ab%3f.png'); assert.equal(c('f', '../x'), 'f/%2e%2e/x'); assert.equal(c('f', 'con.txt'), 'f/%_con.txt')
assert.notEqual(c('f', 'a%3ab'), c('f', 'a:b')); assert.ok(c('f', 'x'.repeat(300) + '.png').length < 180)
const dias = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 10, 20 + i)).toISOString().slice(0, 10))
const fora = paraApagar([...dias, 'outra-pasta'], 30); assert.equal(fora.length, 9); assert.ok(!fora.includes('2026-11-20') && fora.includes('2026-11-21') && !fora.includes('outra-pasta'))
assert.equal(await comPrazo(Promise.resolve(7), 1000, 'x'), 7); await assert.rejects(comPrazo(new Promise(() => {}), 20, 'atlas.dump'), /não respondeu/)
const sep = separar(['10; 0 1 TABLE DATA auth identities x', '11; 0 2 TABLE DATA auth users x', '12; 0 3 TABLE DATA storage buckets x', '13; 0 4 TABLE DATA public clientes x', '14; 0 5 POLICY storage objects regra x', '15; 0 6 TABLE DATA cron job x'].join('\n'))
assert.match(sep.antes.at(-1), /auth identities/, 'identidade de login entra depois do usuário'); assert.equal(sep.antes.length, 3); assert.equal(sep.principal.length, 1); assert.equal(sep.depois.length, 1)
// Volta dos arquivos, com um servidor de mentira
const it = (bucket, n, tipo = 'image/png') => Array.from({ length: n }, (_, i) => ({ bucket, nome: `${bucket}${i}${tipo}`, tipo }))
const am = amostra([...it('a', 100), ...it('a', 5, 'application/pdf'), ...it('b', 1), ...it('c', 30)], 10); assert.equal(am.length, 10); assert.deepEqual(new Set(am.map(x => x.bucket)), new Set(['a', 'b', 'c'])); assert.ok(am.some(x => x.tipo === 'application/pdf'))
const novo = { SUPABASE_URL: 'https://novo.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_x' }
assert.equal(recusa(novo, { SUPABASE_URL: 'https://z.supabase.co', SUPABASE_SECRET_KEY: 'outra' }), ''); assert.ok(recusa({ ...novo, SUPABASE_URL: 'https://urtqbvjpwnrfaayolymt.supabase.co' })); assert.ok(recusa(novo, { SUPABASE_SECRET_KEY: 'sb_secret_x' })); assert.ok(recusa({ SUPABASE_URL: 'x' }))
assert.ok(recusa({ ...novo, SUPABASE_SECRET_KEY: 'eyJ.' + Buffer.from('{"ref":"urtqbvjpwnrfaayolymt"}').toString('base64url') + '.x' }))
const raiz = mkdtempSync(join(tmpdir(), 'volta-')), guardado = new Map(); mkdirSync(join(raiz, 'fotos')); writeFileSync(join(raiz, 'fotos/a%3ab.png'), 'imagem'); writeFileSync(join(raiz, 'fotos/troca.png'), 'imagem'); writeFileSync(join(raiz, 'fotos/curto.png'), 'x')
const srv = createServer((q, r) => { const ps = []; q.on('data', d => ps.push(d)); q.on('end', () => { if (q.method === 'POST') { guardado.set(q.url, [q.url.includes('troca') ? Buffer.from('outra!') : Buffer.concat(ps), q.headers['content-type']]); return r.end('{}') } const g = guardado.get(q.url); if (!g) { r.statusCode = 404; return r.end() } r.setHeader('content-type', g[1]); r.end(g[0]) }) })
await new Promise(ok => srv.listen(0, ok))
const f = (nome, arquivo, tam = 6) => ({ bucket: 'fotos', nome, arquivo: 'fotos/' + arquivo, tam, tipo: 'image/png' })
const volta = await devolver([f('pasta/a:b ç.png', 'a%3ab.png'), f('troca.png', 'troca.png'), f('curto.png', 'curto.png'), f('sumiu.png', 'sumiu.png'), f('x', '../../x')], raiz, { ...novo, SUPABASE_URL: `http://127.0.0.1:${srv.address().port}` }); srv.close(); srv.closeAllConnections()
assert.equal(volta.certos, 1); assert.equal(volta.falhas.length, 4); assert.ok(guardado.has('/storage/v1/object/fotos/pasta/a%3Ab%20%C3%A7.png'), 'nome original'); assert.match(volta.falhas.find(x => /troca/.test(x.arquivo)).motivo, /conteúdo diferente/)
console.log('Backup completo: regras ok')
