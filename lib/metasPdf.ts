import { jsPDF } from 'jspdf'

// PDFs de metas no layout aprovado (individual e gerencial). Somente dados reais recebidos.
export type ItemMeta = { rotulo: string; real: number; meta: number | null; dinheiro?: boolean; unidade?: string }
export type BlocoVendedor = { nome: string; itens: ItemMeta[] }

const NAVY: [number, number, number] = [18, 48, 75], TEAL: [number, number, number] = [22, 160, 133]
const PAINEL: [number, number, number] = [243, 246, 247], TRILHO: [number, number, number] = [235, 239, 242]
const TEXTO: [number, number, number] = [30, 41, 59], AMBAR: [number, number, number] = [180, 100, 20]

const reais = (c: number) => 'R$ ' + Math.round(c / 100).toLocaleString('pt-BR')
const num = (i: ItemMeta, n: number) => i.dinheiro ? reais(n) : n.toLocaleString('pt-BR')
const pct = (p: number) => (Math.round(p * 10) / 10).toString().replace('.', ',') + '%'
const fmtData = (d: string) => d.split('-').reverse().join('/')
export const periodoCurto = (inicio: string, fim: string) => `${inicio.slice(8)} A ${fmtData(fim).slice(0, 5)}`
const mesNome = (d: string) => ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'][Number(d.slice(5, 7)) - 1]
export { mesNome }

function status(i: ItemMeta) {
  if (i.meta === null) return { p: null as number | null, txt: 'Sem meta definida' }
  const p = i.meta > 0 ? (100 * i.real) / i.meta : null
  const falta = Math.max(0, i.meta - i.real), sobra = Math.max(0, i.real - i.meta)
  const un = i.dinheiro ? '' : ' ' + (i.unidade || '')
  const txt = p === null ? 'Meta zerada' : `${pct(p)} atingido | ${falta > 0 ? 'Faltam ' + num(i, falta) + (i.dinheiro ? '' : un) : 'Meta superada em ' + num(i, sobra) + (i.dinheiro ? '' : un)}`
  return { p, txt }
}
function barra(doc: jsPDF, x: number, y: number, w: number, p: number | null) {
  doc.setFillColor(...TRILHO); doc.roundedRect(x, y, w, 2.2, 1.1, 1.1, 'F')
  if (p && p > 0) { doc.setFillColor(...TEAL); doc.roundedRect(x, y, Math.max(2.2, (w * Math.min(100, p)) / 100), 2.2, 1.1, 1.1, 'F') }
}
function cabecalho(doc: jsPDF, titulo: string, sub: string, extra?: string) {
  doc.setFillColor(...NAVY); doc.roundedRect(10, 10, 190, extra ? 46 : 38, 3, 3, 'F')
  doc.setTextColor(110, 220, 200); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('ESQUADRIFÁCIO  |  ATLAS ONE', 18, 20)
  doc.setTextColor(255, 255, 255); doc.setFontSize(24); doc.text(titulo, 18, 32)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text(sub, 18, 40)
  if (extra) { doc.setFontSize(9); doc.text(extra, 18, 47) }
  return extra ? 66 : 58
}
function secao(doc: jsPDF, y: number, t: string) { doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(t, 11, y) }
function cartao(doc: jsPDF, x: number, y: number, w: number, titulo: string, i: ItemMeta) {
  const s = status(i)
  doc.setFillColor(...PAINEL); doc.roundedRect(x, y, w, 30, 2.5, 2.5, 'F')
  doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.text(titulo, x + 5, y + 7)
  doc.setFontSize(16); doc.text(i.meta === null ? num(i, i.real) : `${num(i, i.real)} / ${num(i, i.meta)}${i.dinheiro ? '' : ' ' + (i.unidade || '')}`, x + 5, y + 16)
  barra(doc, x + 5, y + 19, w - 10, s.p)
  doc.setTextColor(...TEXTO); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.text(s.txt, x + 5, y + 26)
}
function rodape(doc: jsPDF, linha: string, y = 280) {
  doc.setTextColor(...TEXTO); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.text(linha, 11, y)
}
const saida = (doc: jsPDF) => new Uint8Array(doc.output('arraybuffer'))

export function pdfIndividual(a: { nome: string; dataHora: string; vendas?: ItemMeta; visitas?: ItemMeta; orcamentos?: ItemMeta; mes: string; semana: string }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  let y = cabecalho(doc, 'Seu relatório de metas', `${a.nome}  •  ${a.dataHora}`, 'Acompanhamento individual')
  const blocos: [string, string, ItemMeta | undefined][] = [
    [`01  VENDAS  |  ${a.mes}`, 'VENDAS VALIDADAS / META MENSAL', a.vendas],
    [`02  VISITAS  |  ${a.semana}`, 'VISITAS REALIZADAS / META SEMANAL', a.visitas],
    [`03  ORÇAMENTOS  |  ${a.semana}`, 'ORÇAMENTOS REALIZADOS / META SEMANAL', a.orcamentos],
  ]
  for (const [t, c, i] of blocos) { if (!i) continue; secao(doc, y, t); cartao(doc, 10, y + 4, 190, c, i); y += 42 }
  secao(doc, y, '04  FOCO PARA A PRÓXIMA SEMANA')
  doc.setFillColor(...PAINEL); doc.roundedRect(10, y + 4, 190, 28, 2.5, 2.5, 'F'); doc.setTextColor(...TEXTO); doc.setFont('helvetica', 'normal'); doc.setFontSize(10)
  const foco: string[] = []
  if (a.visitas?.meta) foco.push(`Planejar ${a.visitas.meta} visitas ao longo da semana.`)
  if (a.orcamentos?.meta) foco.push(`Buscar ${a.orcamentos.meta} novos orçamentos qualificados.`)
  foco.push('Retomar propostas em aberto e priorizar negociações.')
  foco.forEach((f, k) => doc.text('•  ' + f, 14, y + 12 + k * 7))
  y += 38
  doc.setFillColor(...NAVY); doc.roundedRect(10, y, 190, 20, 2.5, 2.5, 'F'); doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text('Cada visita abre uma oportunidade.', 15, y + 9)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text('Mantenha a consistência para transformar orçamentos em vendas.', 15, y + 15)
  rodape(doc, 'Uso individual restrito. Valores com vendedor confirmado no Atlas.', 280)
  return saida(doc)
}

export function pdfGerencial(a: { dataHora: string; mes: string; semana: string; vendas: ItemMeta; aValidarCentavos: number; visitas: ItemMeta; orcamentos: ItemMeta; vendedores: BlocoVendedor[]; acoes: string[]; notaMeta: string; conversaoMes?: number | null }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  let y = cabecalho(doc, 'Relatório comercial de metas', `Gerencial  •  ${a.dataHora}`)
  secao(doc, y, `01  META GERAL DA EMPRESA  |  ${a.mes}`); cartao(doc, 10, y + 4, 190, 'VENDAS VALIDADAS / META MENSAL', a.vendas)
  doc.setTextColor(...TEXTO); doc.setFont('helvetica', 'normal'); doc.setFontSize(8)
  doc.text(`A validar: ${reais(a.aValidarCentavos)} (sem vendedor confirmado; não incluídos nas vendas validadas). ${a.notaMeta}`, 11, y + 38, { maxWidth: 188 })
  doc.text(`Taxa de conversão financeira do mês (vendas de orçamentos do período ÷ valor orçado): ${a.conversaoMes == null ? 'sem orçamentos no período' : a.conversaoMes.toFixed(1).replace('.', ',') + '%'}`, 11, y + 44, { maxWidth: 188 })
  y += 50
  secao(doc, y, `02  ATIVIDADES DA SEMANA  |  ${a.semana}`)
  cartao(doc, 10, y + 4, 93, 'VISITAS REALIZADAS', a.visitas); cartao(doc, 107, y + 4, 93, 'ORÇAMENTOS REALIZADOS', a.orcamentos)
  y += 42
  secao(doc, y, '03  DESEMPENHO POR VENDEDOR'); y += 4
  for (const v of a.vendedores) {
    const h = 12 + v.itens.length * 9
    if (y + h > 262) { doc.addPage(); y = 14 }
    doc.setFillColor(...PAINEL); doc.roundedRect(10, y, 190, h, 2.5, 2.5, 'F')
    doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text(v.nome, 14, y + 8)
    v.itens.forEach((i, k) => {
      const yy = y + 16 + k * 9, s = status(i)
      doc.setFontSize(9); doc.setTextColor(...NAVY); doc.text(i.rotulo, 14, yy)
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...TEXTO); doc.text(i.meta === null ? num(i, i.real) + ' (sem meta)' : `${num(i, i.real)} / ${num(i, i.meta)}`, 62, yy)
      barra(doc, 112, yy - 2.4, 36, s.p); doc.setFontSize(8); doc.text(s.txt, 152, yy, { maxWidth: 46 }); doc.setFont('helvetica', 'bold')
    })
    y += h + 4
  }
  if (y + 40 > 285) { doc.addPage(); y = 14 }
  secao(doc, y + 4, '04  AÇÕES RECOMENDADAS'); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...TEXTO)
  a.acoes.forEach((t, k) => doc.text('•  ' + t, 14, y + 12 + k * 6, { maxWidth: 182 }))
  rodape(doc, 'Uso gerencial restrito. Metas gerais e individuais independentes.', 288)
  return saida(doc)
}
export { AMBAR }

export type LinhaPeriodo = { nome: string; visitas: number; orcamentos: number; valorOrcado: number; vendas: number; valorVendido: number; conversao: number | null; vendasMes?: ItemMeta }
// Relatório por período (quinzenal / fechamento do mês). Individual quando houver uma única linha.
export function pdfPeriodo(a: { titulo: string; periodo: string; dataHora: string; linhas: LinhaPeriodo[]; nota?: string; individual?: boolean }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  let y = cabecalho(doc, a.titulo, `${a.individual ? a.linhas[0]?.nome + '  •  ' : ''}${a.dataHora}`, a.periodo)
  for (const l of a.linhas) {
    const h = l.vendasMes ? 70 : 40
    if (y + h > 280) { doc.addPage(); y = 14 }
    doc.setFillColor(...PAINEL); doc.roundedRect(10, y, 190, h, 2.5, 2.5, 'F')
    doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text(l.nome, 14, y + 8)
    doc.setFontSize(9); doc.setTextColor(...TEXTO); doc.setFont('helvetica', 'normal')
    const col: [string, string][] = [['Visitas', String(l.visitas)], ['Orçamentos', String(l.orcamentos)], ['Valor orçado', reais(l.valorOrcado)], ['Vendas', String(l.vendas)], ['Valor vendido', reais(l.valorVendido)], ['Conversão', l.conversao === null ? '—' : pct(l.conversao)]]
    col.forEach(([t, v], k) => { const x = 14 + (k % 3) * 62, yy = y + 16 + Math.floor(k / 3) * 11; doc.setFont('helvetica', 'normal'); doc.text(t, x, yy); doc.setFont('helvetica', 'bold'); doc.text(v, x, yy + 5) })
    if (l.vendasMes) cartao(doc, 14, y + 38, 182, 'VENDAS VALIDADAS / META MENSAL', l.vendasMes)
    y += h + 4
  }
  if (a.nota) { if (y > 270) { doc.addPage(); y = 14 } doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...TEXTO); doc.text(a.nota, 11, y + 4, { maxWidth: 188 }) }
  rodape(doc, 'Uso restrito. Dados reais do Atlas; vendas com vendedor confirmado entram nas metas individuais.', 290)
  return saida(doc)
}
