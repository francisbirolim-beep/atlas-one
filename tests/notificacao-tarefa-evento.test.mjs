import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'

test('uma notificação por evento e destinatário', async () => {
  const source = readFileSync(new URL('../lib/servidorTarefasEquipe.ts', import.meta.url), 'utf8')
  const fn = source.slice(source.indexOf('export async function notificarEnvolvidos')).replace('export async', 'async')
  const keys = new Set()
  const db = { from: () => ({ insert: async rows => {
    assert.equal(rows.length, 1)
    const row = rows[0]
    assert.equal(row.href, '/?tarefa=t1')
    assert.equal(row.usuario_id, 'b')
    const key = [row.usuario_id, row.origem_tipo, row.origem_id].join('|')
    assert.ok(!keys.has(key), 'colisão no índice da origem')
    keys.add(key)
    return {error:null}
  } }) }
  const notify = Function('supabaseAdmin', stripTypeScriptTypes(fn) + '\nreturn notificarEnvolvidos')(db)
  const tarefa = {id:'t1',empresa_id:'e',criado_por_id:'a',responsaveis_ids:['a','b','b']}
  for (const evento of [undefined,'status:hora:concluido','comentario:c1','comentario:c2']) {
    await notify(tarefa, 'a', 'Aviso', 'Teste', evento)
  }
  assert.equal(keys.size,4)
})
