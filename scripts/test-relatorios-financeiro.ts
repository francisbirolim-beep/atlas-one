import assert from 'assert'
import fs from 'fs'
import { unzipSync, strFromU8 } from 'fflate'
import { fluxoPorDia, formatarCelula, RELATORIOS_FINANCEIRO, type ResultadoRelatorio } from '../lib/relatoriosFinanceiro'
import { gerarPdf, gerarXlsx, htmlImpressao, nomeArquivo } from '../lib/exportarRelatorio'

const rel: ResultadoRelatorio = {
  titulo: 'Contas a pagar', subtitulo: 'Vencimento: 01/12/2026 a 31/12/2026 · Todos',
  colunas: [
    { id: 'vencimento', rotulo: 'Vencimento', tipo: 'data' }, { id: 'fornecedor', rotulo: 'Fornecedor', tipo: 'texto' },
    { id: 'valor', rotulo: 'Valor', tipo: 'moeda' }, { id: 'atraso', rotulo: 'Dias atraso', tipo: 'numero' },
  ],
  linhas: [
    { vencimento: '2026-12-10', fornecedor: 'Vidraçaria São João & Cia <teste>', valor: 1234.56, atraso: 6 },
    { vencimento: '2026-12-20', fornecedor: 'Alumínio Ltda', valor: 99.9, atraso: null },
  ],
  totais: { valor: 1334.46 },
  resumo: [{ rotulo: 'Títulos', valor: 2, tipo: 'numero' }, { rotulo: 'Total', valor: 1334.46, tipo: 'moeda' }],
  avisos: ['Exemplo de aviso'],
}

;(async () => {
  assert.equal(RELATORIOS_FINANCEIRO.length, 9)
  assert.equal(formatarCelula('2026-12-10', 'data'), '10/12/2026')
  assert.match(formatarCelula(1234.5, 'moeda'), /1\.234,50/)
  assert.equal(formatarCelula(null, 'moeda'), '—')

  const f = fluxoPorDia([
    { tipo: 'entrada', situacao: 'realizado', data: '2026-12-02', valor: 100 },
    { tipo: 'saida', situacao: 'previsto', data: '2026-12-01', valor: 30 },
    { tipo: 'saida', situacao: 'realizado', data: '2026-12-02', valor: 20 },
  ], 'todos')
  assert.deepEqual(f.map(x => [x.data, x.saldo_dia, x.acumulado]), [['2026-12-01', -30, -30], ['2026-12-02', 80, 50]])
  assert.equal(fluxoPorDia([{ tipo: 'saida', situacao: 'previsto', data: '2026-12-01', valor: 30 }], 'realizado').length, 0)

  // Excel: zip válido, valores numéricos, datas como série, texto escapado.
  const xlsx = new Uint8Array(await (await gerarXlsx(rel, { geradoPor: 'Teste' })).arrayBuffer())
  const arquivos = unzipSync(xlsx)
  for (const k of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']) assert.ok(arquivos[k], k)
  const sheet = strFromU8(arquivos['xl/worksheets/sheet1.xml'])
  assert.ok(sheet.includes('<v>1234.56</v>'), 'moeda como número')
  assert.ok(sheet.includes('<v>46366</v>'), 'data como série do Excel (10/12/2026)')
  assert.ok(sheet.includes('Vidraçaria São João &amp; Cia &lt;teste&gt;'), 'texto escapado')
  fs.mkdirSync(process.argv[2] || '/tmp/relatorios-teste', { recursive: true })
  const pasta = process.argv[2] || '/tmp/relatorios-teste'
  fs.writeFileSync(pasta + '/teste.xlsx', xlsx)

  // PDF: arquivo válido com título.
  const pdf = Buffer.from(await (await gerarPdf(rel, { geradoPor: 'Teste' })).arrayBuffer())
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  fs.writeFileSync(pasta + '/teste.pdf', pdf)

  // Impressão: HTML escapado.
  const html = htmlImpressao(rel)
  assert.ok(html.includes('&lt;teste&gt;') && !html.includes('<teste>'))
  assert.equal(nomeArquivo('Contas a pagar por fornecedor', 'pdf').replace(/\d{4}-\d{2}-\d{2}/, 'D'), 'Contas a pagar por fornecedor D.pdf')

  // API: só leitura, empresa do token, permissão do Financeiro.
  const api = fs.readFileSync('app/api/financeiro/relatorios/route.ts', 'utf8')
  assert.ok(!/\.(insert|update|delete|upsert|rpc)\(/.test(api), 'relatório não grava nada')
  assert.ok(/podeFinanceiroTela\(u, ACOES_FINANCEIRO_TELAS\.relatorio\)/.test(api))
  assert.equal((api.match(/\.from\('financeiro_[a-z_]+'\)/g) || []).length, (api.match(/eq\('empresa_id', c\.empresa\)/g) || []).length, 'toda consulta filtra a empresa')
  console.log('ok relatórios financeiro')
})().catch(e => { console.error(e); process.exit(1) })
