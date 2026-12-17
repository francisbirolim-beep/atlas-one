// Exporta um relatório (mesmo formato da tela) para Excel (.xlsx), PDF e impressão.
import { formatarCelula, type ResultadoRelatorio } from '@/lib/relatoriosFinanceiro'

export type MetaExportacao = { empresa?: string; geradoPor?: string; geradoEm?: string }

const escXml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!)).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
const escHtml = escXml
const geradoTexto = (m: MetaExportacao) => `Gerado em ${new Date(m.geradoEm || Date.now()).toLocaleString('pt-BR')}${m.geradoPor ? ' por ' + m.geradoPor : ''}`

export function nomeArquivo(titulo: string, ext: string) {
  const base = titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/\s+/g, ' ')
  const d = new Date()
  return `${base || 'Relatorio'} ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.${ext}`
}

export function baixarArquivo(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

// Letra da coluna do Excel (0 → A, 26 → AA).
function letra(i: number) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26) } return s }
// Data ISO → número de série do Excel.
function serialExcel(iso: string) { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000 }

export async function gerarXlsx(r: ResultadoRelatorio, meta: MetaExportacao = {}): Promise<Blob> {
  const { zipSync, strToU8 } = await import('fflate')
  // Estilos: 0 normal, 1 título, 2 cabeçalho, 3 moeda, 4 data, 5 número, 6 total texto, 7 total moeda
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00;[Red]-&quot;R$&quot; #,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`
  const linhasXml: string[] = []
  let n = 0
  const txt = (col: number, v: string, s = 0) => `<c r="${letra(col)}${n}" t="inlineStr"${s ? ` s="${s}"` : ''}><is><t xml:space="preserve">${escXml(v)}</t></is></c>`
  const num = (col: number, v: number, s: number) => `<c r="${letra(col)}${n}" s="${s}"><v>${Number.isFinite(v) ? v : 0}</v></c>`
  const linha = (cells: string[]) => { linhasXml.push(`<row r="${n}">${cells.join('')}</row>`) }
  n++; linha([txt(0, r.titulo, 1)])
  n++; linha([txt(0, r.subtitulo)])
  n++; linha([txt(0, [meta.empresa, geradoTexto(meta)].filter(Boolean).join(' · '))])
  for (const res of r.resumo) { n++; linha([txt(0, res.rotulo, 6), res.tipo === 'moeda' ? num(1, res.valor, 7) : num(1, res.valor, 5)]) }
  for (const a of r.avisos) { n++; linha([txt(0, 'Atenção: ' + a)]) }
  n++
  n++; const linhaCab = n; linha(r.colunas.map((c, i) => txt(i, c.rotulo, 2)))
  for (const l of r.linhas) {
    n++
    linha(r.colunas.map((c, i) => {
      const v = l[c.id]
      if (v === null || v === undefined || v === '') return ''
      if (c.tipo === 'moeda') return num(i, Number(v), 3)
      if (c.tipo === 'numero') return num(i, Number(v), 5)
      if (c.tipo === 'data' && /^\d{4}-\d{2}-\d{2}/.test(String(v))) return num(i, serialExcel(String(v)), 4)
      return txt(i, String(v))
    }))
  }
  if (Object.keys(r.totais).length && r.linhas.length) {
    n++
    linha(r.colunas.map((c, i) => i === 0 ? txt(i, 'Total', 6) : r.totais[c.id] !== undefined ? num(i, r.totais[c.id], 7) : txt(i, '', 6)))
  }
  const cols = r.colunas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(10, Math.min(48, (c.largura || 10) * 1.5))}" customWidth="1"/>`).join('')
  const ultima = letra(Math.max(0, r.colunas.length - 1))
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="${linhaCab}" topLeftCell="A${linhaCab + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${cols}</cols><sheetData>${linhasXml.join('')}</sheetData>${r.linhas.length ? `<autoFilter ref="A${linhaCab}:${ultima}${linhaCab + r.linhas.length}"/>` : ''}
</worksheet>`
  const nomeAba = escXml(r.titulo.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Relatório')
  const arquivos: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${nomeAba}" sheetId="1" r:id="rId1"/></sheets>${r.linhas.length ? `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${nomeAba.replace(/'/g, "''")}'!$A$${linhaCab}:$${ultima}$${linhaCab + r.linhas.length}</definedName></definedNames>` : ''}</workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    'xl/styles.xml': strToU8(styles),
    'xl/worksheets/sheet1.xml': strToU8(sheet),
  }
  const zip = zipSync(arquivos, { level: 6 })
  return new Blob([zip], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

export async function gerarPdf(r: ResultadoRelatorio, meta: MetaExportacao = {}): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const L = 297, A = 210, M = 10, util = L - 2 * M
  const pesos = r.colunas.map(c => c.largura || 10)
  const soma = pesos.reduce((s, p) => s + p, 0) || 1
  const larg = pesos.map(p => (p / soma) * util)
  let y = M
  const corta = (t: string, w: number) => {
    if (doc.getTextWidth(t) <= w - 2) return t
    let s = t
    while (s.length > 1 && doc.getTextWidth(s + '…') > w - 2) s = s.slice(0, -1)
    return s + '…'
  }
  const direita = (tipo: string) => tipo === 'moeda' || tipo === 'numero'
  const cabecalho = () => {
    doc.setFillColor(226, 232, 240); doc.rect(M, y, util, 7, 'F')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5)
    let x = M
    r.colunas.forEach((c, i) => { const t = corta(c.rotulo, larg[i]); doc.text(t, direita(c.tipo) ? x + larg[i] - 1 : x + 1, y + 4.8, { align: direita(c.tipo) ? 'right' : 'left' }); x += larg[i] })
    y += 7
    doc.setFont('helvetica', 'normal')
  }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(r.titulo, M, y + 5); y += 8
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(71, 85, 105)
  for (const t of doc.splitTextToSize(r.subtitulo, util) as string[]) { doc.text(t, M, y + 3); y += 4 }
  doc.text([meta.empresa, geradoTexto(meta)].filter(Boolean).join(' · '), M, y + 3); y += 6
  doc.setTextColor(15, 23, 42)
  if (r.resumo.length) {
    const w = Math.min(50, util / Math.min(r.resumo.length, 6))
    r.resumo.forEach((res, i) => {
      const col = i % 6, lin = Math.floor(i / 6)
      const x = M + col * w, yy = y + lin * 11
      doc.setDrawColor(203, 213, 225); doc.roundedRect(x, yy, w - 2, 10, 1.5, 1.5)
      doc.setFontSize(6.5); doc.setTextColor(100, 116, 139); doc.text(corta(res.rotulo, w - 2), x + 1.5, yy + 3.5)
      doc.setFontSize(9); doc.setTextColor(15, 23, 42); doc.setFont('helvetica', 'bold'); doc.text(formatarCelula(res.valor, res.tipo), x + 1.5, yy + 8); doc.setFont('helvetica', 'normal')
    })
    y += Math.ceil(r.resumo.length / 6) * 11 + 2
  }
  for (const a of r.avisos) { doc.setFontSize(8); doc.setTextColor(146, 64, 14); doc.text('Atenção: ' + a, M, y + 3); y += 5 }
  doc.setTextColor(15, 23, 42)
  cabecalho()
  doc.setFontSize(7.5)
  const alturaLinha = 5.5
  r.linhas.forEach((l, idx) => {
    if (y + alturaLinha > A - M - 6) { doc.addPage(); y = M; cabecalho(); doc.setFontSize(7.5) }
    if (idx % 2 === 1) { doc.setFillColor(248, 250, 252); doc.rect(M, y, util, alturaLinha, 'F') }
    let x = M
    r.colunas.forEach((c, i) => {
      const t = corta(formatarCelula(l[c.id], c.tipo), larg[i])
      doc.text(t, direita(c.tipo) ? x + larg[i] - 1 : x + 1, y + 3.8, { align: direita(c.tipo) ? 'right' : 'left' })
      x += larg[i]
    })
    y += alturaLinha
  })
  if (!r.linhas.length) { doc.setFontSize(9); doc.text('Nenhum registro no período e filtros escolhidos.', M, y + 6); y += 8 }
  if (Object.keys(r.totais).length && r.linhas.length) {
    if (y + 7 > A - M - 6) { doc.addPage(); y = M; cabecalho() }
    doc.setFillColor(226, 232, 240); doc.rect(M, y, util, 7, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5)
    let x = M
    r.colunas.forEach((c, i) => {
      const t = i === 0 ? 'Total' : r.totais[c.id] !== undefined ? formatarCelula(r.totais[c.id], 'moeda') : ''
      if (t) doc.text(corta(t, larg[i]), direita(c.tipo) ? x + larg[i] - 1 : x + 1, y + 4.8, { align: direita(c.tipo) ? 'right' : 'left' })
      x += larg[i]
    })
  }
  const paginas = doc.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(100, 116, 139)
    doc.text(`Atlas One · ${r.titulo}`, M, A - 5)
    doc.text(`Página ${p} de ${paginas}`, L - M, A - 5, { align: 'right' })
  }
  return doc.output('blob')
}

export function htmlImpressao(r: ResultadoRelatorio, meta: MetaExportacao = {}) {
  const dir = (t: string) => (t === 'moeda' || t === 'numero' ? ' class="n"' : '')
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escHtml(r.titulo)}</title><style>
@page{size:A4 landscape;margin:10mm}body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;font-size:10px;margin:0}
h1{font-size:17px;margin:0 0 4px}p.s{color:#475569;margin:0 0 2px}.res{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
.res div{border:1px solid #cbd5e1;border-radius:6px;padding:4px 8px;min-width:110px}.res span{display:block;color:#64748b;font-size:9px}.res b{font-size:12px}
.av{color:#92400e;margin:4px 0}table{width:100%;border-collapse:collapse}th{background:#e2e8f0;text-align:left;padding:4px;font-size:9px}
td{padding:3px 4px;border-bottom:1px solid #e2e8f0;vertical-align:top}tr:nth-child(even) td{background:#f8fafc}.n{text-align:right;white-space:nowrap}
tfoot td{font-weight:bold;background:#e2e8f0}thead{display:table-header-group}tr{page-break-inside:avoid}</style></head><body>
<h1>${escHtml(r.titulo)}</h1><p class="s">${escHtml(r.subtitulo)}</p><p class="s">${escHtml([meta.empresa, geradoTexto(meta)].filter(Boolean).join(' · '))}</p>
<div class="res">${r.resumo.map(x => `<div><span>${escHtml(x.rotulo)}</span><b>${escHtml(formatarCelula(x.valor, x.tipo))}</b></div>`).join('')}</div>
${r.avisos.map(a => `<p class="av">Atenção: ${escHtml(a)}</p>`).join('')}
<table><thead><tr>${r.colunas.map(c => `<th${dir(c.tipo)}>${escHtml(c.rotulo)}</th>`).join('')}</tr></thead><tbody>
${r.linhas.length ? r.linhas.map(l => `<tr>${r.colunas.map(c => `<td${dir(c.tipo)}>${escHtml(formatarCelula(l[c.id], c.tipo))}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${r.colunas.length}">Nenhum registro no período e filtros escolhidos.</td></tr>`}
</tbody>${Object.keys(r.totais).length && r.linhas.length ? `<tfoot><tr>${r.colunas.map((c, i) => `<td${dir(c.tipo)}>${i === 0 ? 'Total' : r.totais[c.id] !== undefined ? escHtml(formatarCelula(r.totais[c.id], 'moeda')) : ''}</td>`).join('')}</tr></tfoot>` : ''}</table>
</body></html>`
}

// Imprime por um iframe escondido (funciona também quando o navegador bloqueia janelas novas).
export function imprimirRelatorio(r: ResultadoRelatorio, meta: MetaExportacao = {}) {
  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(iframe)
  const doc = iframe.contentDocument
  if (!doc) { iframe.remove(); return }
  doc.open(); doc.write(htmlImpressao(r, meta)); doc.close()
  setTimeout(() => {
    try { iframe.contentWindow?.focus(); iframe.contentWindow?.print() } finally { setTimeout(() => iframe.remove(), 60000) }
  }, 250)
}
