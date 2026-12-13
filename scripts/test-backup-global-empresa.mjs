import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'

test('snapshot global informa empresa_id nulo sem recorrer ao default de tenant', async () => {
  const source = await readFile(new URL('../lib/backupServer.ts', import.meta.url), 'utf8')
  const server = new vm.SourceTextModule(stripTypeScriptTypes(source))
  let payload
  const registro = { id: 'backup-de-teste', tipo: 'automatico', resumo: {} }
  const client = {
    from(table) {
      assert.equal(table, 'backups')
      return {
        insert(row) { payload = row; return this },
        select(columns) { assert.equal(columns, 'id, created_at, tipo, resumo'); return this },
        single() {
          if (!Object.hasOwn(payload, 'empresa_id')) {
            return { error: { code: '42501', message: 'permission denied for function current_empresa_id' } }
          }
          assert.equal(payload.empresa_id, null)
          return { data: registro, error: null }
        },
      }
    },
  }
  const deps = { './supabaseAdmin': { supabaseAdmin: client }, './backup': { TABELAS_BACKUP: [] } }
  await server.link(specifier => {
    const exports = deps[specifier]
    return new vm.SyntheticModule(Object.keys(exports), function () {
      for (const [key, value] of Object.entries(exports)) this.setExport(key, value)
    })
  })
  await server.evaluate()
  const resultado = await server.namespace.salvarBackup('automatico', 'teste')
  assert.equal(resultado, registro)
  assert.equal(payload.tipo, 'automatico')
  assert.equal(payload.criado_por_nome, 'teste')
})
