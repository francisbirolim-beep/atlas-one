// PDF para levar ao contador ou advogado, gerado no próprio aparelho.
import type { AvisoPronto } from './avisos'
import type { Clausula, ItemBase, Oportunidade } from './base'
const data = (d?: string | null) => d ? d.slice(0, 10).split('-').reverse().join('/') : 'sem data'
export type AlertaPdf = { titulo: string; url: string; fonte: string; publicado_em: string | null; resumo: string | null }
type DadosPdf = { regime: string; mudancas: ItemBase[]; alertas: AlertaPdf[]; oportunidades: Oportunidade[] }
async function documento() {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }), M = 16, W = 178, FIM = 280
  let y = 20
  const texto = (t: string, tam = 11, negrito = false, depois = 1.5, link?: string) => {
    doc.setFont('helvetica', negrito ? 'bold' : 'normal'); doc.setFontSize(tam)
    const h = tam * 0.46
    for (const l of doc.splitTextToSize(t, W)) { if (y + h > FIM) { doc.addPage(); y = 20 } if (link) { doc.setTextColor(25, 75, 160); doc.textWithLink(l, M, y, { url: link }); doc.setTextColor(0) } else doc.text(l, M, y); y += h }
    y += depois
  }
  const bloco = (altura: number) => { if (y + altura > FIM) { doc.addPage(); y = 20 } }
  const secao = (t: string) => { y += 4; bloco(30); texto(t, 14, true, 3) }
  const item = (titulo: string, linhas: string[], fonte?: string, url?: string) => { bloco(22); texto(titulo, 11, true, 0.5); linhas.filter(Boolean).forEach(l => texto(l, 11, false, 0.5)); if (fonte) texto('Fonte: ' + fonte, 10, false, 0, url); texto('Parecer do profissional: ____________________________________________', 11, false, 5) }
  return { doc, texto, secao, item }
}
/** O que acompanha o recado no WhatsApp: serve para encaminhar ao escritório. */
export async function gerarPdfAvisos(avisos: AvisoPronto[]): Promise<Blob> {
  const { doc, texto, item } = await documento()
  texto('Mudanças na lei: pontos para conferir', 17, true, 2)
  texto(new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }), 11, false, 5)
  for (const a of avisos) item(a.titulo, [...(a.topicos.length ? ['O que mudou:', ...a.topicos.map(t => '- ' + t)] : []), `Para a empresa: ${a.analise.porque}`], `${a.fonte}, ${data(a.publicado_em)}`, a.url)
  return doc.output('blob')
}
export async function gerarPdfVigia(d: DadosPdf): Promise<Blob> {
  const { doc, texto, secao, item } = await documento()
  texto('Mudanças de lei para análise', 17, true, 2)
  texto(`Regime analisado: ${d.regime}. Gerado em ${new Date().toLocaleDateString('pt-BR')} pelo Atlas One.`)
  texto('Material de apoio. Cada ponto precisa ser confirmado na lei pelo contador ou advogado antes de qualquer decisão.')
  const comPrazo = d.mudancas.filter(i => i.prazo).sort((a, b) => a.prazo!.localeCompare(b.prazo!))
  if (comPrazo.length) { secao('Datas próximas'); for (const i of comPrazo) item(`${data(i.prazo)}: ${i.titulo}`, [i.texto, 'O que fazer: ' + i.fazer], i.fonte, i.url) }
  secao('Outras mudanças'); for (const i of d.mudancas.filter(x => !x.prazo)) item(i.titulo, [i.texto, 'O que fazer: ' + i.fazer], i.fonte, i.url)
  if (d.alertas.length) { secao('Publicações oficiais recentes'); for (const a of d.alertas) item(a.titulo, [a.resumo || ''], `${a.fonte}, ${data(a.publicado_em)}`, a.url) }
  secao('Oportunidades para analisar'); for (const o of d.oportunidades) item(o.titulo, [o.porque, 'Documentos: ' + o.levar, 'Cuidado: ' + o.cuidado], o.fonte, o.url)
  return doc.output('blob')
}

const GRUPOS: [Clausula['grupo'], string][] = [['obrigatorio', 'Precisa constar por causa da nova jornada'], ['util', 'Vale discutir'], ['evitar', 'Evitar']]
export async function gerarPdfContrato(clausulas: Clausula[]): Promise<Blob> {
  const { doc, texto, secao, item } = await documento()
  texto('Aditivo do contrato de trabalho: pontos para o advogado trabalhista', 16, true, 2)
  texto(`Gerado em ${new Date().toLocaleDateString('pt-BR')} pelo Atlas One. Os textos são rascunhos. Não assinar com o empregado antes da validação do advogado e da consulta à convenção coletiva.`)
  for (const [g, nome] of GRUPOS) { const l = clausulas.filter(c => c.grupo === g); if (!l.length) continue; secao(nome); for (const c of l) item(c.titulo, [c.porque, c.texto ? 'Rascunho: "' + c.texto + '"' : '', 'Cuidado: ' + c.cuidado], c.fonte, c.url) }
  return doc.output('blob')
}
