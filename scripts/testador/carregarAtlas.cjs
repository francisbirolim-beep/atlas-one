// Carrega os arquivos .ts do Atlas no Node, trocando só o acesso ao banco pelo banco em memória.
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const raiz = path.join(__dirname, '..', '..')

function prepararAtlas(cliente, trocas = {}) {
  const original = Module._resolveFilename
  Module._resolveFilename = function (pedido, ...args) {
    return original.call(this, pedido.startsWith('@/') ? path.join(raiz, pedido.slice(2)) : pedido, ...args)
  }
  const falsos = {
    [path.join(raiz, 'lib/supabase.ts')]: { supabase: cliente },
    [path.join(raiz, 'lib/auth.ts')]: { usuarioAtual: async () => ({ id: 'testador', nome: 'Testador automático', role: 'master' }) },
    ...Object.fromEntries(Object.entries(trocas).map(([k, v]) => [path.join(raiz, k), v])),
  }
  require.extensions['.ts'] = function (modulo, arquivo) {
    if (falsos[arquivo]) { modulo.exports = falsos[arquivo]; return }
    modulo._compile(ts.transpileModule(fs.readFileSync(arquivo, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    }).outputText, arquivo)
  }
  return rel => require(path.join(raiz, rel))
}
module.exports = { prepararAtlas, raiz }
