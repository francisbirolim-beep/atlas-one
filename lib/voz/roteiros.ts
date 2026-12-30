// O que a voz fala em cada relatório. Sem banco, sem IA: o texto sai dos números do próprio Atlas.
import type { ItemMeta } from '../metasPdf'
const U = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const D = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'], C = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos']
const ate999 = (n: number): string => n === 100 ? 'cem' : [C[Math.floor(n / 100)], n % 100 < 20 ? (n % 100 ? U[n % 100] : '') : [D[Math.floor(n % 100 / 10)], n % 10 ? U[n % 10] : ''].filter(Boolean).join(' e ')].filter(Boolean).join(' e ')
/** Números por extenso até 999 milhões, para a voz não tropeçar em pontos e cifrões. */
export function porExtenso(valor: number, feminino = false): string {
  const n = Math.floor(Math.abs(valor)); if (!n) return 'zero'
  const mi = Math.floor(n / 1e6), mil = Math.floor(n % 1e6 / 1e3), r = n % 1e3
  const partes = [mi ? `${ate999(mi)} ${mi === 1 ? 'milhão' : 'milhões'}` : '', mil ? (mil === 1 ? 'mil' : `${ate999(mil)} mil`) : '', r ? ate999(r) : ''].filter(Boolean)
  const ligaE = r > 0 && (r < 100 || r % 100 === 0) || !r && mil > 0 && mi > 0
  const t = partes.length === 1 ? partes[0] : partes.slice(0, -1).join(', ') + (ligaE ? ' e ' : ', ') + partes[partes.length - 1]
  return feminino ? t.replace(/\bum\b/g, 'uma').replace(/\bdois\b/g, 'duas').replace(/entos\b/g, 'entas') : t
}
export const reaisFalado = (centavos: number) => { const r = Math.round(centavos / 100); return `${porExtenso(r)}${r >= 1e6 && r % 1e6 === 0 ? ' de' : ''} ${r === 1 ? 'real' : 'reais'}` }
const primeiro = (nome: string) => { const n = (nome || '').trim().split(/\s+/)[0] || ''; return n ? n[0].toUpperCase() + n.slice(1).toLowerCase() : '' }
const oi = (nome: string) => primeiro(nome) ? `Oi, ${primeiro(nome)}, tudo bem?` : 'Oi, tudo bem?'

export type DadosFalaMetas = { vendas: ItemMeta; visitas: ItemMeta; orcamentos: ItemMeta; conversao: number | null; aValidarCentavos: number }
export function roteiroMetas(nome: string, d: DadosFalaMetas): string {
  const p = (i: ItemMeta) => i.meta ? Math.round(i.real / i.meta * 100) : null, f = [`${oi(nome)} Aqui é o Atlas, com o resumo das vendas.`]
  const v = p(d.vendas)
  f.push(d.vendas.real > 0 ? `Neste mês, a empresa vendeu ${reaisFalado(d.vendas.real)}.` : 'Neste mês, ainda não tem venda validada.')
  if (v !== null) f.push(v >= 100 ? `A meta era ${reaisFalado(d.vendas.meta!)}, e ela já foi batida! Parabéns.` : `Isso dá ${porExtenso(v)} por cento da meta. Faltam ${reaisFalado(d.vendas.meta! - d.vendas.real)}.`)
  if (d.aValidarCentavos > 0) f.push(`Fora isso, tem ${reaisFalado(d.aValidarCentavos)} em vendas sem vendedor confirmado. Vale conferir.`)
  const V = d.visitas.real, O = d.orcamentos.real
  if (!V && !O) f.push('Nesta semana, ainda não tem visita nem orçamento lançado.')
  else f.push(`Nesta semana, o time fez ${V ? `${porExtenso(V, true)} ${V === 1 ? 'visita' : 'visitas'}` : 'nenhuma visita'} e ${O ? `${porExtenso(O)} ${O === 1 ? 'orçamento' : 'orçamentos'}` : 'nenhum orçamento'}.`)
  const metas = [d.visitas.meta ? `${porExtenso(d.visitas.meta, true)} visitas` : '', d.orcamentos.meta ? `${porExtenso(d.orcamentos.meta)} orçamentos` : ''].filter(Boolean)
  if (metas.length) f.push(`A meta da semana é de ${metas.join(' e ')}.`)
  if (d.conversao !== null && d.conversao > 0) f.push(`E de cada cem reais orçados no mês, ${porExtenso(Math.round(d.conversao))} viraram venda.`)
  f.push('Os detalhes estão no PDF. Até mais!')
  return f.join(' ')
}

export type AlertaFala = { titulo: string; areas: string[]; publicado_em?: string | null; topicos?: string[]; base?: string[]; analise?: { efeito: string; porque: string } }
export const saudacao = (agora = new Date()) => { const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(agora)); return h < 12 ? 'bom dia' : h < 18 ? 'boa tarde' : 'boa noite' }
/** Recado falado, direto: o que mudou, o que pode afetar e quem confirma. Serve para ouvir e para encaminhar. */
export function roteiroLeis(nome: string, alertas: AlertaFala[], urgente: boolean, agora = new Date()): string {
  const n = alertas.length, limpa = (t: string, max = 220) => { const x = t.replace(/https?:\/\/\S+/g, '').replace(/^\d{2}\/\d{2}\/\d{4}\s+/, '').replace(/\s+/g, ' ').trim().replace(/[.;:]+$/, ''); return x.length > max ? x.slice(0, max).replace(/\s+\S*$/, '') : x }
  const f = [`${primeiro(nome) ? `Ô ${primeiro(nome)}` : 'Oi'}, ${saudacao(agora)}! Tudo certo aí?`, n === 1 ? 'Ó, saiu uma mudança na lei e achei melhor já te avisar, porque pode pegar vocês.' : `Ó, saíram ${porExtenso(n, true)} mudanças na lei e achei melhor já te avisar, porque podem pegar vocês.`]
  if (urgente) f.push(n === 1 ? 'E essa tem prazo, ou já começa a valer.' : 'Elas têm prazo, ou já começam a valer.')
  alertas.slice(0, 3).forEach((a, i) => {
    f.push(`${n === 1 ? 'É' : ['A primeira é', 'A segunda é', 'A terceira é'][i]} ${a.areas.includes('rh') ? (a.areas.length > 1 ? 'de funcionários e de impostos' : 'de funcionários') : 'de impostos'}: ${limpa(a.titulo)}.`)
    const pontos = (a.topicos || []).slice(0, n === 1 ? 3 : 1); if (pontos.length) f.push(`O negócio é o seguinte: ${pontos.map(t => limpa(t, 260)).join('. ')}.`)
    if (a.base?.length && n === 1) f.push(`Isso está escrito ${a.base.map(b => (/^(art|Ato|Decreto)/.test(b) ? 'no ' : 'na ') + b.replace(/^art\. /, 'artigo ').replace(/\/(\d{4})$/, ' de $1')).join(' e ')}.`)
    if (a.analise) f.push(`${a.analise.efeito === 'afeta' ? 'Pode afetar vocês, porque' : 'Vale conferir, porque'} ${limpa(a.analise.porque)}.`)
  })
  if (n > 3) f.push(`As outras ${porExtenso(n - 3, true)} estão no PDF.`)
  f.push('Te mandei por escrito também, com o link e o PDF. Antes de mexer em qualquer coisa, dá um toque no contador ou no advogado, beleza? Um abraço!')
  return f.join(' ')
}

/** As notícias do dia, ou o resumo da semana, explicadas num áudio só. Fala o que está na própria publicação, sem inventar, e cabe inteiro no limite da voz. */
export function roteiroNoticias(nome: string, alertas: AlertaFala[], semana = false, agora = new Date(), max = 1900): string {
  const n = alertas.length, limpa = (t: string) => t.replace(/https?:\/\/\S+/g, '').replace(/^\d{2}\/\d{2}\/\d{4}\s+/, '').replace(/[*•]/g, '').replace(/\s+/g, ' ').trim().replace(/[.;:]+$/, '')
  const quantas = n === 1 ? 'uma notícia' : `${porExtenso(n, true)} notícias`
  const abre = `${primeiro(nome) ? `Ô ${primeiro(nome)}` : 'Oi'}, ${saudacao(agora)}! ${semana ? `Passando o resumo da semana: ${n === 1 ? 'saiu' : 'saíram'} ${quantas}.` : `Separei ${quantas} para você ficar por dentro. Nada urgente.`}`
  const fecho = 'O link de cada uma está na mensagem escrita. Antes de mudar qualquer coisa, confirma com o contador, beleza? Um abraço!'
  const fala = (a: AlertaFala, i: number, pontos: number) => {
    const p = (a.topicos || []).slice(0, pontos).map(limpa).filter(Boolean)
    return [`${n === 1 ? 'É' : i === 0 ? 'A primeira é' : i === n - 1 ? 'E a última é' : 'Outra é'} ${a.areas.includes('rh') ? (a.areas.includes('tributario') ? 'de funcionários e de impostos' : 'de funcionários') : 'de impostos'}: ${limpa(a.titulo)}.`,
      p.length ? `O que diz: ${p.join('. ')}.` : '', a.analise ? `${a.analise.efeito === 'nao_afeta' ? 'Para vocês não muda nada, porque' : a.analise.efeito === 'afeta' ? 'Pode afetar vocês, porque' : 'Para vocês:'} ${limpa(a.analise.porque)}.` : ''].filter(Boolean).join(' ')
  }
  // Se não couber, explica menos de cada uma antes de deixar alguma de fora. Nunca corta frase no meio.
  for (const pontos of [2, 1]) { const t = [abre, ...alertas.map((a, i) => fala(a, i, pontos)), fecho].join(' '); if (t.length <= max) return t }
  const f: string[] = []
  for (let i = 0; i < n; i++) { const x = fala(alertas[i], i, 1); if ([abre, ...f, x, fecho].join(' ').length > max - 60) break; f.push(x) }
  return [abre, ...f, ...(f.length < n ? ['As outras estão na mensagem escrita.'] : []), fecho].join(' ')
}
