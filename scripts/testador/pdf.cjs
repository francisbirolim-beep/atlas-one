// Gera os PDFs do testador. Uso: node scripts/testador/pdf.cjs <orcamento.json|-> <financeiro.json|-> <pasta de saída>
const fs = require('node:fs'), path = require('node:path')
const { chromium } = require('playwright')
const [, , arqOrc, arqFin, pasta] = process.argv
const R = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const N = v => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
const h = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
const css = `@page{size:A4;margin:14mm}*{box-sizing:border-box}body{font:11pt/1.4 Arial,sans-serif;color:#1c2733;margin:0}h1{font-size:18pt;margin:0 0 2mm}h2{font-size:13pt;margin:6mm 0 2mm}p{margin:0 0 2mm}
.nota{color:#516173}.quebra{break-before:page}table{width:100%;border-collapse:collapse;font-size:10pt}th{text-align:left;border-bottom:1.5px solid #1c2733;padding:1.5mm 1mm}td{border-bottom:1px solid #d5dce3;padding:1.2mm 1mm;vertical-align:top}tr{break-inside:avoid}thead{display:table-header-group}.d{text-align:right;white-space:nowrap}
.ok{color:#17693a;font-weight:700}.nao{color:#a8261c;font-weight:700}.total{font-size:14pt;font-weight:700}ul{margin:0 0 2mm;padding-left:5mm}li{margin-bottom:1mm}`
const doc = (titulo, corpo) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${titulo}</title><style>${css}</style></head><body>${corpo}</body></html>`

function orcamento(d) {
  const linhas = d.resultados.map(r => `<tr><td>${h(r.cenario.nome)}</td><td>${r.comparacao ? (r.comparacao.perfis.length + r.comparacao.acessorios.length ? '<span class="nao">Diferente</span>' : '<span class="ok">Igual</span>') : 'Sem amostra'}</td><td>${r.resumo?.pendentes ? `<span class="nao">${r.resumo.pendentes} sem custo</span>` : '<span class="ok">Completo</span>'}</td><td class="d">${r.resumo ? R(r.resumo.venda) : '-'}</td></tr>`).join('')
  const partes = d.resultados.map(r => {
    const s = r.resumo
    const semPerfis = r.componentes?.some(c => c.pendente && /^Perfis:/.test(c.descricao))
    return `<section class="quebra"><h1>Orçamento de teste</h1><p class="nota">Documento de teste, sem valor comercial. Cliente: TESTE AUTOMÁTICO.</p>
<h2>${h(d.tipologia)}</h2><p>${h(r.cenario.nome)}<br>Cor ${h(r.cenario.cor)} · Vidro ${h(r.cenario.vidro)} · Quantidade ${r.cenario.quantidade || 1}</p>
<table><tbody><tr><td>Custo calculado pelo Atlas</td><td class="d">${R(s.custo)}</td></tr><tr><td>Margem de ${r.cenario.margem_pct}% sobre o custo</td><td class="d">${R(s.venda - s.custo)}</td></tr><tr><td class="total">Preço de venda no Atlas hoje</td><td class="d total">${R(s.venda)}</td></tr>
${semPerfis ? '' : `<tr><td>Preço estimado com todas as peças e o vidro certo</td><td class="d">${R(s.custoEstimado * (1 + r.cenario.margem_pct / 100))}</td></tr>`}<tr><td>Sobra de barras (não cobrada para esta cor)</td><td class="d">${semPerfis ? '-' : R(s.sobra)}</td></tr></tbody></table>
<h2>O que o teste encontrou</h2><ul>${semPerfis ? '<li><span class="nao">Esta configuração não pode ser orçada:</span> a receita não tem o perfil da mão-de-amigo largo sem reforço, então nenhum perfil foi calculado.</li>' : r.falhas.map(f => `<li>${h(f)}</li>`).join('')}${r.comparacao && !r.comparacao.perfis.length && !r.comparacao.acessorios.length ? `<li><span class="ok">Quantidades e cortes iguais ao W.Vetro:</span> ${r.comparacao.totalPerfis} cortes de perfil e ${r.comparacao.totalAcessorios} acessórios conferidos.</li>` : ''}</ul>
<h2>Respostas dadas às perguntas</h2><table><thead><tr><th>Pergunta</th><th>Resposta</th><th>De onde veio</th></tr></thead><tbody>${r.perguntas.lista.map(q => `<tr><td>${h(q.pergunta)}</td><td>${h(q.resposta)}${q.naoValidada ? ' <span class="nao">(não validada)</span>' : ''}</td><td>${h(q.origem)}</td></tr>`).join('')}</tbody></table>
<h2>Composição do custo</h2><table><thead><tr><th>Código</th><th>Item</th><th class="d">Qtd.</th><th class="d">Corte (mm)</th><th class="d">Unitário</th><th class="d">Total</th></tr></thead><tbody>${r.componentes.map(c => `<tr><td>${h(c.codigo || '-')}</td><td>${h(c.descricao)}</td><td class="d">${N(c.quantidade)} ${h(c.unidade)}</td><td class="d">${c.corte ? N(c.corte) : '-'}</td><td class="d">${c.pendente ? '<span class="nao">sem custo</span>' : R(c.unitario)}</td><td class="d">${R(c.total)}</td></tr>`).join('')}</tbody></table></section>`
  }).join('')
  return doc('Teste de orçamento', `<h1>Teste automático de orçamento</h1><p>${h(d.tipologia)}, com dados do Atlas de ${h(d.extraidoEm.split('-').reverse().join('/'))}.</p>
<p>As quantidades e os cortes batem com o W.Vetro. O preço ainda não está certo: há perfis entrando sem custo e o vidro usa o preço de outro vidro.</p>
<table><thead><tr><th>Teste</th><th>W.Vetro</th><th>Custo</th><th class="d">Venda no Atlas hoje</th></tr></thead><tbody>${linhas}</tbody></table>
<h2>O que precisa ser corrigido</h2><ul><li><b>Perfis sem custo.</b> Os perfis que mudam conforme a resposta (mão-de-amigo e travessa inferior) não são procurados no cadastro de produtos e entram com custo zero. A tela de precificação avisa da pendência, mas o valor mostrado sai menor.</li>
<li><b>SU246 no cadastro.</b> Está gravado como "SU 246", com espaço, e sem tamanho de barra.</li>
<li><b>Preço do vidro.</b> O Atlas pega o primeiro vidro do histórico da tipologia, mesmo quando o escolhido é outro.</li>
<li><b>Largo sem reforço.</b> Falta o perfil externo. Uma receita antiga do próprio Atlas, ainda não validada, usa o SU242. Falta confirmar no W.Vetro.</li></ul>
<p class="nota">O preço estimado soma os perfis que faltam pelo peso (R$ 36,00 por kg) e usa a última referência de custo do vidro escolhido. O teste não gravou nada no Atlas.</p>${partes}`)
}
function financeiro(d) {
  const ok = d.passos.filter(p => p.ok).length
  return doc('Teste do financeiro', `<h1>Teste do financeiro: conta a pagar e fluxo de caixa</h1>
<p>${ok === d.passos.length ? `<span class="ok">Deu certo:</span> os ${ok} passos passaram.` : `<span class="nao">${d.passos.length - ok} de ${d.passos.length} passos falharam.</span>`} O teste usou uma conta fictícia de R$ 1.000,00 e não gravou nada no Atlas.</p>
<h2>Passo a passo</h2><table><thead><tr><th></th><th>O que fazer</th><th>O que deve acontecer</th><th>O que aconteceu</th><th></th></tr></thead><tbody>${d.passos.map((p, i) => `<tr><td>${i + 1}</td><td><b>${h(p.titulo)}</b><br>${h(p.comoFazer)}</td><td>${h(p.esperado)}</td><td>${h(p.obtido)}</td><td class="${p.ok ? 'ok' : 'nao'}">${p.ok ? 'OK' : 'Falhou'}</td></tr>`).join('')}</tbody></table>
<h2>O que este teste não cobre</h2><p>As telas em si (botões e celular), as regras de acesso do banco e o contas a receber.</p>`)
}
;(async () => {
  const b = await chromium.launch(), pg = await b.newPage()
  for (const [arq, fn, nome] of [[arqOrc, orcamento, 'Teste orcamento PC4 Suprema'], [arqFin, financeiro, 'Teste financeiro contas a pagar']]) {
    if (arq === '-') continue
    await pg.setContent(fn(JSON.parse(fs.readFileSync(arq, 'utf8'))))
    await pg.pdf({ path: path.join(pasta, nome + '.pdf'), format: 'A4', preferCSSPageSize: true, printBackground: true })
  }
  await b.close()
})()
