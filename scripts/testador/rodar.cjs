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
  } else if (qual === 'fluxo') {
    const r = await require('../../lib/testador/fluxoCompleto.ts').testarFluxoCompleto(ler(a || require('node:path').join(__dirname, 'configFluxo.json')))
    let etapa = ''
    for (const p of r.passos) { if (p.etapa !== etapa) console.log('\n' + (etapa = p.etapa)); console.log(' ', p.ok ? (p.manual ? 'OK, À MÃO' : 'OK') : 'QUEBRA', '|', p.titulo, '|', p.obtido) }
    if (b) fs.writeFileSync(b, JSON.stringify(r, null, 1))
    // Quebras que já conhecemos e esperam decisão. Uma quebra NOVA reprova o teste.
    const conhecidas = ['Preencher o vendedor no orçamento', 'Outra empresa do Atlas não recebe esta venda', 'Comissão aparece sozinha para aprovar', 'Lista de materiais pela medida final', 'Pedido de compra nasce da obra', 'Nota já sabe para qual obra vai', 'Material da obra não fica livre no estoque', 'Quadro de Perfis, Acessórios e Vidros anda sozinho', 'Compra entra no custo da obra', 'Chegada entra no custo da obra', 'Produzir e concluir a peça', 'Concluir a ordem pelo processo técnico']
    const quebras = r.passos.filter(p => !p.ok).map(p => p.titulo), novas = quebras.filter(t => !conhecidas.includes(t)), certas = conhecidas.filter(t => !quebras.includes(t))
    console.log(`\n${r.passos.length} passos, ${quebras.length} quebras.${certas.length ? ' Já resolvidas, tirar da lista: ' + certas.join('; ') : ''}`)
    if (novas.length || !r.passos.some(p => p.titulo === 'Finalizar a obra' && p.ok)) { console.error('QUEBRA NOVA:', novas.join('; ') || 'o fluxo não chegou ao fim'); process.exitCode = 1 }
  } else { console.error('Use: financeiro | orcamento | fluxo'); process.exitCode = 1 }
})()
