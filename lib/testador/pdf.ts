// PDF do resultado de um teste, gerado no próprio aparelho.
export type ResultadoTeste = any
const R = (v: any) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')
const N = (v: any) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 })

export async function gerarPdfTeste(r: ResultadoTeste): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const M = 14, W = 182, FIM = 283
  let y = 18
  const espaco = (h: number) => { if (y + h > FIM) { doc.addPage(); y = 18 } }
  const texto = (t: string, tam = 11, negrito = false) => {
    doc.setFont('helvetica', negrito ? 'bold' : 'normal'); doc.setFontSize(tam)
    const h = tam * 0.45
    for (const l of doc.splitTextToSize(t, W)) { espaco(h); doc.text(l, M, y); y += h }
    y += 1.5
  }
  const secao = (t: string) => { y += 3; espaco(20); texto(t, 13, true) }
  const tabela = (cab: string[], larg: number[], linhas: string[][], direita: number[] = []) => {
    const linha = (cels: string[], negrito: boolean) => {
      doc.setFont('helvetica', negrito ? 'bold' : 'normal'); doc.setFontSize(10)
      const partes = cels.map((c, i) => doc.splitTextToSize(c, larg[i] - 3) as string[])
      const h = Math.max(...partes.map(p => p.length)) * 4.3 + 2
      if (y + h > FIM) { doc.addPage(); y = 18; if (!negrito) { linha(cab, true); doc.setFont('helvetica', 'normal') } }
      let x = M
      partes.forEach((p, i) => { p.forEach((l, j) => doc.text(l, direita.includes(i) ? x + larg[i] - 1 : x, y + j * 4.3, direita.includes(i) ? { align: 'right' } : undefined)); x += larg[i] })
      y += h; doc.setDrawColor(210); doc.line(M, y - 4.2, M + W, y - 4.2); y += 1
    }
    linha(cab, true); linhas.forEach(l => linha(l, false))
  }
  texto(`Teste do Atlas: ${r.titulo}`, 16, true)
  texto(`Feito em ${new Date().toLocaleString('pt-BR')}. Documento de teste, sem valor comercial. Nada foi gravado no Atlas.`)
  if (r.tipo === 'passos') {
    const ok = r.passos.filter((p: any) => p.ok).length
    texto(ok === r.passos.length ? `Deu certo: os ${ok} passos passaram.` : `${r.passos.length - ok} de ${r.passos.length} passos falharam.`, 12, true)
    secao('Passo a passo')
    tabela(['O que fazer', 'O que deve acontecer', 'O que aconteceu', ''], [70, 48, 48, 16], r.passos.map((p: any, i: number) => [`${i + 1}. ${p.titulo}\n${p.comoFazer}`, p.esperado, p.obtido, p.ok ? 'OK' : 'Falhou']))
  } else if (r.tipo === 'fluxo') {
    const p: any[] = r.passos, q = p.filter(x => !x.ok), mao = p.filter(x => x.ok && x.manual)
    texto(`${p.length - q.length - mao.length} passo(s) funcionaram, ${mao.length} só andaram à mão e ${q.length} quebraram.`, 12, true)
    texto(`Feito em uma cópia vazia do banco, com as regras de ${r.regrasDe.split('-').reverse().join('/')} e a configuração da empresa. Vendedor: ${r.vendedor}.`)
    if (q.length) { secao('Onde o fluxo quebra'); tabela(['Etapa', 'O que deveria acontecer', 'O que aconteceu'], [30, 72, 80], q.map(x => [x.etapa, `${x.titulo}: ${x.esperado}`, x.obtido])) }
    for (const etapa of [...new Set<string>(p.map(x => x.etapa))]) { secao(etapa); tabela(['O que fazer', 'O que aconteceu', ''], [90, 70, 22], p.filter(x => x.etapa === etapa).map(x => [`${x.titulo}\n${x.comoFazer}`, x.obtido, x.ok ? x.manual ? 'À mão' : 'OK' : 'Quebrou'])) }
  } else {
    texto(`${r.cenario.nome}. Cor ${r.cenario.cor}. Vidro ${r.cenario.vidro || 'não escolhido'}.`)
    if (r.resumo) tabela(['Resumo', ''], [130, 52], [['Custo', R(r.resumo.custo)], [`Margem de ${N(r.cenario.margem_pct)}% sobre o custo`, R(r.resumo.venda - r.resumo.custo - (r.resumo.cobrarSobra ? r.resumo.sobra : 0))], ['Sobra de barras ' + (r.resumo.cobrarSobra ? '(cobrada)' : '(não cobrada)'), R(r.resumo.sobra)], ['Preço de venda', R(r.resumo.venda)]], [1])
    secao('O que o teste encontrou')
    if (!r.falhas.length) texto('Nenhum problema encontrado.')
    for (const f of r.falhas) texto('- ' + f)
    texto(r.comparacao ? (r.comparacao.perfis.length + r.comparacao.acessorios.length ? 'Quantidades diferentes do W.Vetro.' : 'Quantidades e cortes iguais à amostra do W.Vetro.') : 'Ainda não há amostra do W.Vetro para esta configuração.')
    if (r.perguntas?.lista?.length) { secao('Respostas dadas às perguntas'); tabela(['Pergunta', 'Resposta', 'De onde veio'], [70, 62, 50], r.perguntas.lista.map((q: any) => [q.pergunta, q.resposta + (q.naoValidada ? ' (não validada)' : ''), q.origem])) }
    if (r.componentes?.length) { secao('Composição do custo'); tabela(['Código', 'Item', 'Qtd.', 'Corte mm', 'Unitário', 'Total'], [24, 64, 25, 19, 25, 25], r.componentes.map((c: any) => [c.codigo || '-', c.descricao, `${N(c.quantidade)} ${c.unidade}`, c.corte ? N(c.corte) : '-', c.pendente ? 'sem custo' : R(c.unitario), R(c.total)]), [2, 3, 4, 5]) }
  }
  return doc.output('blob')
}
