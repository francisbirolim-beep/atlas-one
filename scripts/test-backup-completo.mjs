import assert from 'node:assert/strict'
import { caminhoSeguro as c, lerConfig, paraApagar, semRepetir, comPrazo } from './backup-completo/backup.mjs'
assert.deepEqual(lerConfig('A_B= x=y \n# C=1\nD="a b"'), { A_B: 'x=y', D: 'a b' })
assert.equal(lerConfig('DESTINO="/a/BACKUP "').DESTINO, '/a/BACKUP ', 'espaço no fim da pasta é mantido')
assert.equal(lerConfig('S="a"b"').S, 'a"b')
assert.equal(semRepetir('Abc123xyz#9'.repeat(4)), 'Abc123xyz#9'); assert.equal(semRepetir('aaaa'), 'aaaa'); assert.equal(semRepetir('Senha-unica-1'), 'Senha-unica-1')
assert.equal(c('fotos', 'a/b.png'), 'fotos/a/b.png'); assert.equal(c('f', 'a:b?.png'), 'f/a%3ab%3f.png'); assert.equal(c('f', '../x'), 'f/%2e%2e/x'); assert.equal(c('f', 'con.txt'), 'f/%_con.txt')
assert.notEqual(c('f', 'a%3ab'), c('f', 'a:b')); assert.ok(c('f', 'x'.repeat(300) + '.png').length < 180)
const dias = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 10, 20 + i)).toISOString().slice(0, 10))
const fora = paraApagar([...dias, 'outra-pasta'], 30); assert.equal(fora.length, 9); assert.ok(!fora.includes('2026-11-20') && fora.includes('2026-11-21') && !fora.includes('outra-pasta'))
assert.equal(await comPrazo(Promise.resolve(7), 1000, 'x'), 7); await assert.rejects(comPrazo(new Promise(() => {}), 20, 'atlas.dump'), /não respondeu/)
console.log('Backup completo: regras ok')
