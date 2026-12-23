// Roda os testes pela linha de comando.
//   node scripts/testador/rodar.cjs financeiro [saida.json]
//   node scripts/testador/rodar.cjs orcamento <dados.json> <cenarios.json> [saida.json]
require('./gerarPacote.cjs')
const fs = require('node:fs')
const ts = require('typescript')
require.extensions['.ts'] = (m, arq) => m._compile(ts.transpileModule(fs.readFileSync(arq, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, arq)
const [, , qual, a, b, c] = process.argv
const ler = f => JSON.parse(fs.readFileSync(f, 'utf8'))
;(async () => {
  if (qual === 'financeiro') {
    const r = await require('../../lib/testador/financeiroPagar.ts').testarFinanceiroPagar()
    for (const p of r.passos) console.log(p.ok ? 'OK' : 'FALHOU', p.titulo, '|', p.obtido)
    if (a) fs.writeFileSync(a, JSON.stringify(r, null, 1))
    if (r.passos.some(p => !p.ok)) process.exitCode = 1
  } else if (qual === 'orcamento') {
    const dados = ler(a), resultados = []
    for (const cen of ler(b)) resultados.push(await require('../../lib/testador/orcamento.ts').testarOrcamento(dados, cen))
    for (const r of resultados) console.log(r.falhas.length ? 'FALHOU' : 'OK', r.cenario.nome, r.resumo?.venda, '\n  ', r.falhas.join('\n   '))
    if (c) fs.writeFileSync(c, JSON.stringify({ tipologia: dados.tipologia.label, extraidoEm: dados.extraido_em, resultados }, null, 1))
  } else { console.error('Use: financeiro | orcamento'); process.exitCode = 1 }
})()
