// Fontes oficiais do vigia de leis e a classificação das publicações (sem IA, sem custo).
export type Area = 'tributario' | 'rh'
export type Regime = 'simples' | 'hibrido' | 'presumido' | 'real'
export type Publicacao = { chave: string; fonte: string; titulo: string; url: string; publicado_em: string | null; areas: Area[]; regimes: Regime[]; nivel: 'info' | 'atencao' | 'urgente' }
export type FonteVigia = { id: string; nome: string; url: string; link: RegExp; area: Area; /** Lista de notícias da imprensa (RSS): entra só na mensagem de notícias do dia, nunca como urgente. */ rss?: boolean }

export const FONTES_VIGIA: FonteVigia[] = [
  { id: 'receita', nome: 'Receita Federal', area: 'tributario', url: 'https://www.gov.br/receitafederal/pt-br/assuntos/noticias', link: /^https:\/\/www\.gov\.br\/receitafederal\/pt-br\/assuntos\/noticias\/.*[a-z0-9]+-[a-z0-9-]+$/i },
  { id: 'simples', nome: 'Portal do Simples Nacional', area: 'tributario', url: 'https://www8.receita.fazenda.gov.br/SimplesNacional/', link: /^https:\/\/www8\.receita\.fazenda\.gov\.br\/SimplesNacional\/Noticias\/NoticiaCompleta\.aspx\?id=[\w-]+$/i },
  { id: 'cgibs', nome: 'Comitê Gestor do IBS', area: 'tributario', url: 'https://www.cgibs.gov.br/', link: /^https:\/\/www\.cgibs\.gov\.br\/[a-z0-9-]+$/i },
  { id: 'esocial', nome: 'eSocial', area: 'rh', url: 'https://www.gov.br/esocial/pt-br/noticias', link: /^https:\/\/www\.gov\.br\/esocial\/pt-br\/noticias\/.*[a-z0-9]+-[a-z0-9-]+$/i },
  { id: 'trabalho', nome: 'Ministério do Trabalho', area: 'rh', url: 'https://www.gov.br/trabalho-e-emprego/pt-br/noticias-e-conteudo', link: /^https:\/\/www\.gov\.br\/trabalho-e-emprego\/pt-br\/noticias-e-conteudo\/\d{4}\/[^/]+\/[a-z0-9-]+$/i },
  { id: 'agenciabrasil', nome: 'Agência Brasil', area: 'tributario', rss: true, url: 'https://agenciabrasil.ebc.com.br/rss/economia/feed.xml', link: /^https:\/\/agenciabrasil\.ebc\.com\.br\/[\w/-]+$/i },
  { id: 'camara', nome: 'Câmara dos Deputados', area: 'tributario', rss: true, url: 'https://www.camara.leg.br/noticias/rss/dinamico/ECONOMIA', link: /^https:\/\/www\.camara\.leg\.br\/noticias\/[\w-]+/i },
  { id: 'contabeis', nome: 'Portal Contábeis', area: 'tributario', rss: true, url: 'https://www.contabeis.com.br/rss/noticias/', link: /^https:\/\/www\.contabeis\.com\.br\/noticias\/\d+\/[\w-]+$/i },
]

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const limpar = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&([a-z])(acute|grave|circ|tilde|cedil|uml);/gi, (_, l, a) => (l + ({ acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', cedil: '\u0327', uml: '\u0308' } as Record<string, string>)[a.toLowerCase()]).normalize('NFC')).replace(/&(ordm|ordf|ndash|mdash|rsquo|lsquo|ldquo|rdquo);/g, (_, n) => ({ ordm: 'º', ordf: 'ª', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' } as Record<string, string>)[n])
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/\s+/g, ' ').trim()

// Assuntos que interessam a uma indústria de esquadrias. O que não bate com nada é ignorado.
const TRIBUTARIO = /\b(simples nacional|cbs|ibs|imposto seletivo|reforma tributaria|tributacao sobre o consumo|split payment|pgdas|das\b|defis|mei|simei|lucro (real|presumido)|irpj|csll|pis|cofins|ipi|icms|iss\b|dctf|dctfweb|efd|sped|ecf|ecd|dirbi|per\/?dcomp|parcelamento|transacao tributaria|autorregularizacao|malha fiscal|nota fiscal|nf-e|nfs-e|documentos? fisca(l|is)|cnpj|e-cac|aluminio|dividendos|agenda tributaria)\b/
const RH = /\b(esocial|fgts|inss|previdenciari\w+|contribuic\w+ previdenciari\w+|jornada|escala 6x1|clt|empregador\w*|salario minimo|salario-familia|decimo terceiro|13o salario|ferias|vale-(transporte|alimentacao|refeicao)|pat\b|consignad\w+|credito do trabalhador|aprendiz\w*|estagi\w+|norma regulamentadora|nr-?\s?\d+|psicossocia\w+|seguranca e saude no trabalho|acidentes? de trabalho|cat\b|registro de ponto|igualdade salarial|abono salarial|dctfweb|folha de pagamento|rescis\w+|seguro-desemprego|terceirizacao|convenc\w+ coletiva)\b/
const RUIDO = /\b(apreen\w+|cocaina|drogas|contraband\w+|leilao|mercadorias? (irregular|apreendid)\w*|onibus|concurso|irpf|restituicao|despachante|aduan\w+|alfandega|operacao \w+ (apura|combate|investiga|conclui)|emprego domestico|empregador domestico|manutencao programada|parada do esocial|instabilidade|instala comissao|minha casa)\b/
const URGENTE = /\b(prazo|termina|ultimo dia|ultimos dias|ate \d{1,2} de|obrigatori\w+|entra em vigor|passa a valer|adia\w*|prorrog\w+|amplia prazo|ampliam prazo|suspens\w+|suspenso)\b/

export function classificar(titulo: string, area: Area): Pick<Publicacao, 'areas' | 'regimes' | 'nivel'> | null {
  const t = semAcento(titulo)
  const trib = TRIBUTARIO.test(t), rh = RH.test(t)
  if ((!trib && !rh) || RUIDO.test(t)) return null
  const areas: Area[] = [...(trib ? ['tributario' as const] : []), ...(rh ? ['rh' as const] : [])]
  const regimes = new Set<Regime>()
  if (/simples nacional|pgdas|\bdas\b|defis|simei/.test(t)) { regimes.add('simples'); regimes.add('hibrido') }
  if (/regime regular/.test(t)) regimes.add('hibrido')
  if (/lucro presumido/.test(t)) regimes.add('presumido')
  if (/lucro real|\becf\b|per\/?dcomp|nao.cumulativ/.test(t)) regimes.add('real')
  if (!regimes.size) for (const r of ['simples', 'hibrido', 'presumido', 'real'] as Regime[]) regimes.add(r)
  const forte = /simples nacional|\bcbs\b|\bibs\b|reforma tributaria|escala 6x1|jornada|salario minimo|regime regular/.test(t)
  return { areas: areas.length ? areas : [area], regimes: [...regimes], nivel: URGENTE.test(t) ? (forte ? 'urgente' : 'atencao') : forte ? 'atencao' : 'info' }
}

// Imprensa: só o que é acontecimento (lei, decisão, prazo, mudança). Matéria de "como fazer", carreira e curiosidade fica de fora.
const IMPRENSA_TRIB = /\b(impostos?|tribut\w+|taxacao|micro e pequen\w+|pequenas empresas|microempresas?|construcao civil|aluminio)\b/
const IMPRENSA_RH = /\b(trabalhador\w*|trabalhista\w*|empregad\w+|funcionari\w+|primeiro emprego|contratacao|contratacoes|licenca-(maternidade|paternidade)|insalubridade|periculosidade)\b/
const NOVIDADE = /\b(lei|leis|medida provisoria|mp|pec|decreto|portaria|projeto|aprova\w*|sancion\w+|veta\w*|vetos?|stf|stj|tst|supremo|justica|decid\w+|decisao|muda\w*|mudancas?|nov[oa]s?|passa\w* a|entra\w* em vigor|reajust\w+|aument\w+|reduz\w*|reducao|adia\w*|prorrog\w+|prazo|termina|regulament\w+|anuncia\w*|publica\w*|preserva|acaba|fim d[aeo])\b/
const RUIDO_IMPRENSA = /\b(aposent\w+|carreiras?|profissoes|vagas|greve|malha fina|lote|anuidade|curso|confira os mais|retrospectiva|ibovespa|bolsa|dolar|loteria|futebol|precatorios|cultura|audiovisual)\b/
export function classificarImprensa(titulo: string): Pick<Publicacao, 'areas' | 'regimes' | 'nivel'> | null {
  const t = semAcento(titulo)
  if (/\?\s*$/.test(titulo) || !NOVIDADE.test(t) || RUIDO.test(t) || RUIDO_IMPRENSA.test(t)) return null
  const base = classificar(titulo, 'tributario'), areas = new Set<Area>(base?.areas || [])
  if (IMPRENSA_TRIB.test(t)) areas.add('tributario')
  if (IMPRENSA_RH.test(t)) areas.add('rh')
  if (!areas.size) return null
  return { areas: [...areas], regimes: base?.regimes || ['simples', 'hibrido', 'presumido', 'real'], nivel: 'info' }
}
export function extrairFeed(xml: string, fonte: FonteVigia, agora = new Date()): Publicacao[] {
  const campo = (item: string, nome: string) => limpar((new RegExp(`<${nome}\\b[^>]*>([\\s\\S]*?)</${nome}>`, 'i').exec(item)?.[1] || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'))
  const out = new Map<string, Publicacao>()
  for (const [item] of xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const titulo = campo(item, 'title'), data = Date.parse(campo(item, 'pubDate'))
    let url: string; try { const u = new URL(campo(item, 'link')); u.hash = ''; u.search = ''; url = u.toString().replace(/\/$/, '') } catch { continue }
    // Só notícia dos últimos dois dias: fonte nova não despeja coisa velha.
    if (!fonte.link.test(url) || titulo.length < 25 || Number.isNaN(data) || agora.getTime() - data > 2 * 86400000) continue
    const c = classificarImprensa(titulo)
    if (c) out.set(url, { chave: url.slice(0, 500), fonte: fonte.nome, titulo: titulo.slice(0, 400), url, publicado_em: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(data)), ...c })
  }
  return [...out.values()]
}
/** A mesma notícia em dois sites conta uma vez. Fica a primeira da lista, e as fontes oficiais vêm primeiro. */
export function semRepetidas(l: Publicacao[]): Publicacao[] {
  const palavras = (t: string) => new Set(semAcento(t).split(/[^a-z0-9]+/).filter(p => p.length > 3)), imprensa = new Set(FONTES_VIGIA.filter(f => f.rss).map(f => f.nome)), fica: { p: Publicacao; w: Set<string> }[] = []
  for (const p of l) {
    const w = palavras(p.titulo)
    if (imprensa.has(p.fonte) && fica.some(x => { const n = [...w].filter(y => x.w.has(y)).length; return n >= 4 && n / Math.min(w.size, x.w.size) >= 0.6 })) continue
    fica.push({ p, w })
  }
  return fica.map(x => x.p)
}

function dataPerto(html: string): string | null {
  const m = limpar(html).match(/\b(\d{2})\/(\d{2})\/(20\d{2})\b/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}

// Lê a lista de notícias da página: junta os links da fonte e a data mais próxima, antes do próximo link.
export function extrairPublicacoes(html: string, fonte: FonteVigia): Publicacao[] {
  const corpo = html.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  const achados: { url: string; titulo: string; ini: number; fim: number }[] = []
  for (const m of corpo.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(m[1])?.[1]
    if (!href) continue
    let url: string
    try { const u = new URL(limpar(href), fonte.url); u.hash = ''; url = u.toString().replace(/\/$/, '') } catch { continue }
    const titulo = limpar(m[2])
    if (!fonte.link.test(url) || titulo.length < 25) continue
    achados.push({ url, titulo, ini: m.index!, fim: m.index! + m[0].length })
  }
  const out = new Map<string, Publicacao>()
  achados.forEach((a, i) => {
    if (out.has(a.url)) return
    const c = classificar(a.titulo, fonte.area)
    if (!c) return
    const depois = corpo.slice(a.fim, Math.min(achados.slice(i + 1).find(x => x.url !== a.url)?.ini ?? a.fim + 1500, a.fim + 1500))
    const antes = corpo.slice(Math.max(achados.slice(0, i).reverse().find(x => x.url !== a.url)?.fim ?? 0, a.ini - 300), a.ini)
    out.set(a.url, { chave: a.url.slice(0, 500), fonte: fonte.nome, titulo: a.titulo.slice(0, 400), url: a.url, publicado_em: dataPerto(depois) || dataPerto(antes), ...c })
  })
  return [...out.values()]
}

// Primeiro parágrafo útil da notícia, para o Master entender sem abrir o site.
export function extrairResumo(html: string): string | null {
  const og = /<meta[^>]+(?:name|property)=["'](?:og:description|description)["'][^>]*content=["']([^"']{40,})["']/i.exec(html)?.[1]
  if (og) return limpar(og).slice(0, 700)
  const main = /<(?:main|article)\b[^>]*>([\s\S]*?)<\/(?:main|article)>/i.exec(html)?.[1] || ''
  for (const p of main.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) { const t = limpar(p[1]); if (t.length > 80) return t.slice(0, 700) }
  return null
}

// Os pontos da notícia, com as palavras da própria publicação: datas, prazos, valores e obrigações primeiro.
const PESA = /\b(a partir de|ate \d|prazo|dever\w+|obrigat\w+|precis\w+|passa\w* a|deixa\w* de|entra em vigor|prorrog\w+|adia\w+|multas?|aliquotas?|nao (e|sera|havera|muda)|continua\w*|lei|resolucao|portaria|instrucao normativa|emenda|decreto)\b/
export function extrairTopicos(html: string, max = 4): string[] {
  const corpo = html.replace(/<(script|style|noscript|nav|header|footer|aside)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  const main = /<(?:main|article)\b[^>]*>([\s\S]*?)<\/(?:main|article)>/i.exec(corpo)?.[1] || corpo, frases: string[] = []
  for (const m of main.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)) for (const f of limpar(m[2]).split(/(?<=[.!?;])\s+(?=[A-ZÀ-Ý"“])/)) {
    const t = f.trim().replace(/[;:]$/, '.')
    if (t.length >= 50 && t.length <= 320 && !/compartilh|cookies|publicado em|atualizado em|fale conosco|clique aqui|saiba mais|direitos reservados/i.test(t) && !frases.includes(t)) frases.push(t)
  }
  const nota = (t: string) => { const s = semAcento(t); return (PESA.test(s) ? 2 : 0) + (/\d{1,2}\/\d{1,2}|\d{1,2}º? de [a-z]+|r\$|\d%/.test(s) ? 2 : 0) }
  const boas = frases.map((t, i) => ({ t, i, n: nota(t) + (i === 0 ? 1 : 0) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n || a.i - b.i).slice(0, max)
  return boas.sort((a, b) => a.i - b.i).map(x => x.t)
}

/** As leis citadas na publicação, para o recado dizer onde está escrito. Só o que aparece no texto; nada é deduzido. */
export function extrairBaseLegal(html: string, max = 2): string[] {
  const t = limpar(html.replace(/<(script|style|nav|header|footer|aside)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')), vistos = new Map<string, string>()
  for (const m of t.matchAll(/(?:(art(?:igo|\.)\s*\d+[ºo°]?)(?:,[^,.;()]{1,40}){0,3}\s+d[ao]\s+)?\b(Lei Complementar|Emenda Constitucional|Medida Provisória|Instrução Normativa(?: RFB)?|Resolução CGSN|Ato Conjunto RFB\/CGIBS|Decreto|Lei)\s*(?:n\.?\s*[ºo°]\.?\s*)?(\d[\d.]*)\s*(?:\/\s*(\d{4})|,?\s+de\s+(?:\d{1,2}[ºo°]?\s+de\s+[a-zç]+\s+de\s+)?(\d{4}))/gi)) {
    const nome = `${m[2]} ${m[3].replace(/\.$/, '')}/${m[4] || m[5]}`, antes = vistos.get(nome), art = m[1]?.replace(/^art(igo|\.)\s*/i, 'art. ')
    if (!antes || !antes.startsWith('art') && art) vistos.set(nome, art ? `${art} da ${nome}`.replace(/ da (Ato|Decreto)/, ' do $1') : nome)
  }
  return [...vistos.values()].slice(0, max)
}
