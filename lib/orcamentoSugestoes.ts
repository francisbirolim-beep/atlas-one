// Sugere a tipologia de um pedido pelo texto, pelo tamanho e pelo que a empresa já orçou. Sem IA paga e sem banco.
export type TipologiaSugerivel = { id: string; label: string; chave: string; foto: string | null }
export type HistoricoTipologia = { tipologia: string; folhas: string | null; largura: number | null; altura: number | null; vezes: number }
export type SugestaoTipologia = TipologiaSugerivel & { folhas: string; linha: string; vezes: number; parecidos: number; motivo: string }

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const IGNORAR = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'com', 'sem', 'para', 'a', 'o', 'uma', 'um', 'folha', 'folhas', 'l', 'linha', 'mm', 'x', 'vidro', 'temperado', 'cor', 'preto', 'preta', 'branco', 'branca'])
const linhaDe = (label: string) => (/\(([^)]*)\)\s*$/.exec(label)?.[1] || '').replace(/^\s*(L\.|Linha)\s*/i, '').trim()
const corpo = (label: string) => label.replace(/\([^)]*\)\s*$/, '')
const palavras = (t: string) => norm(t).split(' ').filter(p => p && !IGNORAR.has(p) && !/^\d+$/.test(p)).map(p => p.length > 4 ? p.replace(/s$/, '') : p)
export const folhasDoTexto = (t: string) => { const m = /(?:^|\s)(\d{1,2})\s*(?:folhas?|fls?|f)\b/.exec(norm(t)); return m ? String(Number(m[1])) : '' }
const perto = (a: number | null, b: number | null) => !!a && !!b && Math.abs(a - b) <= b * 0.2

export function sugerirTipologias(pedido: { texto: string; largura: number | null; altura: number | null }, tipologias: TipologiaSugerivel[], historico: HistoricoTipologia[], max = 4): SugestaoTipologia[] {
  const conhecidas = new Set(tipologias.flatMap(t => palavras(t.label)))
  // Palavra que nenhuma tipologia usa (nome da sala, observação) não pode esconder as opções.
  const termos = [...new Set(palavras(pedido.texto))].filter(p => conhecidas.has(p)), folhas = folhasDoTexto(pedido.texto)
  if (!termos.length) return []
  // Pedido com número de folhas que a linha já tem pronto: a sequencial só aparece se a pessoa escrever "sequencial".
  const temExata = (linha: string) => !!folhas && tipologias.some(x => x.chave !== 'porta_correr_sequencial_suprema' && norm(linhaDe(x.label)) === linha && folhasDoTexto(corpo(x.label)) === folhas && termos.every(y => palavras(x.label).includes(y)))
  const hist = historico.map(h => ({ ...h, linha: norm(linhaDe(h.tipologia)), termos: new Set(palavras(h.tipologia)), nf: folhasDoTexto(corpo(h.tipologia)) || String(Number(h.folhas) || '') }))
  return tipologias.flatMap(t => {
    const p = new Set(palavras(t.label)), nf = folhasDoTexto(corpo(t.label))
    if (!termos.every(x => p.has(x)) || folhas && nf && nf !== folhas) return []
    // A porta sequencial é uma tipologia só, que atende de 2 a 6 folhas.
    if (t.chave === 'porta_correr_sequencial_suprema' && folhas && (Number(folhas) < 2 || Number(folhas) > 6)) return []
    if (t.chave === 'porta_correr_sequencial_suprema' && !termos.includes('sequencial') && temExata(norm(linhaDe(t.label)))) return []
    const linha = linhaDe(t.label), usos = hist.filter(h => h.linha === norm(linha) && termos.every(x => h.termos.has(x)) && (!(folhas || nf) || h.nf === (folhas || nf)))
    const vezes = usos.reduce((s, h) => s + h.vezes, 0), parecidos = usos.filter(h => perto(h.largura, pedido.largura) && (!pedido.altura || perto(h.altura, pedido.altura))).reduce((s, h) => s + h.vezes, 0)
    const quem = [linha && `linha ${linha}`, (folhas || nf) && `${folhas || nf} ${(folhas || nf) === '1' ? 'folha' : 'folhas'}`].filter(Boolean).join(', ')
    const motivo = parecidos ? `${parecidos} ${parecidos === 1 ? 'esquadria parecida já orçada' : 'esquadrias parecidas já orçadas'} neste tamanho (${quem || 'mesmo tipo'}).` : vezes ? `${vezes} já ${vezes === 1 ? 'orçada' : 'orçadas'} (${quem || 'mesmo tipo'}), em outros tamanhos.` : 'Combina com a descrição, mas ainda não foi usada.'
    // Sobra de palavras no nome quer dizer variação específica: a opção mais simples vem antes.
    const extras = [...p].filter(x => !termos.includes(x) && !norm(linha).split(' ').includes(x)).length
    return [{ ...t, folhas: folhas || nf, linha, vezes, parecidos, motivo, pontos: parecidos * 3 + vezes + (folhas && nf === folhas ? 2 : 0) - extras * 0.5 }]
  }).sort((a, b) => b.pontos - a.pontos || a.label.localeCompare(b.label, 'pt-BR')).slice(0, max).map(({ pontos: _p, ...s }) => s)
}
