// Junta o código real do Atlas usado nos testes em um arquivo só, onde o acesso ao banco pode ser trocado
// pelo banco em memória sem tocar nas páginas em produção. Roda antes do dev, do typecheck e do build.
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const raiz = path.join(__dirname, '..', '..')
const ENTRADAS = ['lib/orcamentoPrecificacao.ts', 'lib/engenhariaRegrasTipologia.ts', 'app/api/financeiro/contas-pagar/route.ts', 'app/api/financeiro/fluxo-caixa/route.ts',
  // Fluxo completo: do orçamento à instalação.
  'lib/orcamentos.ts', 'lib/vendas.ts', 'lib/setorKanban.ts', 'lib/medicaoFinalV2.ts', 'lib/medicaoChecklistV2.ts', 'lib/vendaFluxoResumo.ts', 'lib/comissaoFechamento.ts', 'lib/comissaoExtras.ts', 'lib/atendimentoAutomaticoServer.ts',
  ...['comercial/comissoes', 'rh/comissao', 'rh/holerites', 'rh/holerites/previa', 'comercial/premios-parceiros', 'comercial/vendedor-obra', 'medicao-final/[id]/conferencia', 'producao/medicoes-finais/sincronizar', 'producao/operacoes', 'producao/separacao', 'producao/kanban/movimentar', 'compras/solicitacoes', 'compras/carrinhos', 'compras/nf-entrada/confirmar', 'compras/recebimentos/[nfId]', 'compras/recebimento-integrado', 'vendas/cmv', 'vendas/cmv/recebimentos', 'vendas/instalacao/preparar', 'vendas/instalacao/item', 'financeiro/cliente-recebimento'].map(r => `app/api/${r}/route.ts`)]
// Sempre trocados pelo teste: se faltar a troca, o teste para em vez de acessar o banco real.
const TROCADOS = new Set(['lib/supabase.ts', 'lib/auth.ts', 'lib/supabaseAdmin.ts', 'lib/comprasServer.ts', 'lib/acessoUsuarioServer.ts', 'lib/financeiroTelasPermissao.ts', 'lib/tenantServer.ts', 'lib/comprasPermissoesServer.ts', 'lib/nfEntradaAcessoServer.ts', 'lib/upload.ts', 'lib/ai/aprendizadoAtlas.ts'])
const modulos = new Map()
function resolver(pedido, de) {
  const base = pedido.startsWith('@/') ? path.join(raiz, pedido.slice(2)) : path.join(raiz, path.dirname(de), pedido)
  const achado = [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts')].find(p => fs.existsSync(p) && fs.statSync(p).isFile())
  if (!achado) throw new Error(`Testador: não achei ${pedido} (em ${de})`)
  return path.relative(raiz, achado).split(path.sep).join('/')
}
function incluir(arq) {
  if (modulos.has(arq) || TROCADOS.has(arq)) return
  const js = ts.transpileModule(fs.readFileSync(path.join(raiz, arq), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, removeComments: true } }).outputText
  const deps = {}
  modulos.set(arq, { js, deps })
  for (const [, pedido] of js.matchAll(/require\(["']([^"']+)["']\)/g)) {
    if (!/^(\.|@\/)/.test(pedido)) continue
    deps[pedido] = resolver(pedido, arq)
    incluir(deps[pedido])
  }
}
ENTRADAS.forEach(incluir)
const corpo = [...modulos].map(([arq, m]) => `${JSON.stringify(arq)}: [${JSON.stringify(m.deps)}, function (module, exports, carregar, window, fetch) {\n${m.js.replace(/\brequire\(/g, 'carregar(')}\n}]`).join(',\n')
fs.writeFileSync(path.join(raiz, 'lib/testador/atlas.gerado.js'), `// Arquivo gerado por scripts/testador/gerarPacote.cjs. Não editar.
const modulos = {
${corpo}
}
exports.criarAtlas = function (o) {
  const prontos = {}
  function abrir(arq) {
    if (o.trocas[arq]) return o.trocas[arq]
    if (prontos[arq]) return prontos[arq].exports
    if (!modulos[arq]) throw new Error('Testador: "' + arq + '" precisa ser trocado pelo teste')
    const [deps, fn] = modulos[arq]
    const m = (prontos[arq] = { exports: {} })
    fn(m, m.exports, function (p) {
      if (deps[p]) return abrir(deps[p])
      if (o.externos && o.externos[p]) return o.externos[p]
      throw new Error('Testador: pacote externo não previsto: ' + p)
    }, o.window, o.fetch)
    return m.exports
  }
  return abrir
}
`)
console.log(`Testador: ${modulos.size} arquivos do Atlas preparados.`)
