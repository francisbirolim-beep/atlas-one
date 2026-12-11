import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'
import vm from 'node:vm'

// Run with Node 22.13+ and --experimental-vm-modules.
test('captura todas as linhas mesmo se a ordem física variar entre páginas', async () => {
  const rows = Array.from({ length: 2001 }, (_, id) => ({ id }))
  let requests = 0
  const client = {
    from() {
      let orderedById = false
      return {
        select() { return this },
        order(column, options) {
          orderedById = column === 'id' && options.ascending
          return this
        },
        range(first, last) {
          requests++
          const scan = orderedById || requests % 2 === 1 ? rows : [...rows].reverse()
          return { data: scan.slice(first, last + 1), error: null }
        },
      }
    },
  }
  const source = await readFile(new URL('../lib/backupServer.ts', import.meta.url), 'utf8')
  const server = new vm.SourceTextModule(stripTypeScriptTypes(source))
  const dependencies = {
    './supabaseAdmin': { supabaseAdmin: client },
    './backup': { TABELAS_BACKUP: ['tabela_de_teste'] },
  }
  await server.link(specifier => {
    const exports = dependencies[specifier]
    return new vm.SyntheticModule(Object.keys(exports), function () {
      for (const [key, value] of Object.entries(exports)) this.setExport(key, value)
    })
  })
  await server.evaluate()
  const { tabelas, resumo } = await server.namespace.capturarSnapshot()
  assert.equal(resumo.tabela_de_teste, rows.length)
  assert.equal(new Set(tabelas.tabela_de_teste.map(row => row.id)).size, rows.length)
  assert.equal(requests, 3)
})
