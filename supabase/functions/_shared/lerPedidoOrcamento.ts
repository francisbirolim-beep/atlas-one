// Lê o pedido de orçamento escrito no grupo, sem IA. Regras puras: não acessa banco, rede nem relógio.
// O que não dá para afirmar vira pendência para uma pessoa conferir; nada é inventado.
export type ItemLido = { ambiente: string | null; tipo_esquadria: string; tipo_outro_texto: string | null; folhas: string | null; largura_mm: number | null; altura_mm: number | null; quantidade: number; descricao: string | null }
export type Leitura = { cliente_nome: string | null; cliente_whatsapp: string | null; cidade: string | null; acabamento: string | null; contramarco: string | null; tipo_medida: string | null; obra_nome: string | null; obra_endereco: string | null; itens: ItemLido[]; resumo: string | null; observacoes: string | null; pendencias: string[]; nome_duvidoso: boolean; eh_conversa: boolean }
export type Contexto = { remetentes?: string[]; cidades?: string[]; clientes?: string[]; totalAnexos?: number; aprendido?: Aprendido }
export type Aprendido = { naoSaoClientes: string[]; cidades: Record<string, string>; tipos: Record<string, string> }

export const normalizar = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const LIGACAO = new Set(['de', 'da', 'do', 'dos', 'das', 'e'])
// Palavras do ofício e do dia a dia: uma linha com elas não é, sozinha, o nome de alguém.
const COMUNS = new Set(('porta portas porat pora janela janelas vidro vidros box max maxim maxima maximar ar basculante pivo pivotante giro correr abrir folha folhas fixo fixa fixos fixas persiana persianas veneziana venezianas brise ripado ripada ripados bandeira portinhola portao portoes guarda corpo corrimao sacada tela mosquiteiro mosquiteira lambri lambril contramarco marco perfil fita motor trilho fechadura macaneta puxador tramela espelho divisoria pergolado cobertura fachada pele painel esquadria esquadrias aluminio metalica metalico laminada laminado temperado incolor fume pelicula espelhada verde protecao piscina armario armarios suprema gold integrada linha economica premium ' +
  'branco branca preto preta bronze fosco fosca amadeirado amadeirada natural champagne grafite cinza marrom cor dourado dourada anodizado anodizada ' +
  'sala quarto quartos cozinha banheiro banheiros wc lavabo suite varanda area gourmet garagem escritorio copa corredor closet lavanderia despensa hall escada pavimento piso superior terreo inferior social servico casal cima baixo frente fundo fundos lado direito direita esquerdo esquerda esquina canto maior menor maiores menores parede vao espaco ' +
  'largura altura comprimento medida medidas metro metros tamanho quantidade aproximadamente total parte projeto planta executivo corte detalhe obra casa predio apartamento loja condominio rua avenida av numero bairro cidade endereco ' +
  'orcamento orcamentos orcar assistencia pedido cliente contato atualizar atualizado atualiza alterar altera refazer revisao urgente aguardando aguarde aguarda feito pronto enviar enviado mandar manda fazer faz colocar coloca tirar trocar troca gerar ver olhar confirmar confirma ' +
  'um uma uns umas o a os as no na nos nas em com sem para pra pro por que se ou mas mais menos so tambem ja nao sim seria sera ser esta estao tem ter tinha isso isto esse essa este esta aqui ali la assim como qual quais quando onde quem quanto quantos queria quero quer pode podem poder posso vou vai vamos eu ele ela eles nos voces voce vcs meu minha seu sua dele dela muito bem bom boa ola oi dia tarde noite obrigado obrigada ok certo blz beleza favor gostaria conheci site conversar sobre tipo tipos igual mesmo mesma todo toda todos todas outro outra cada entre ate depois antes hoje amanha ontem imagem audio video documento foto fotos figurinha mensagem arquivo localizacao pdf sou').split(/\s+/))
const CORES: Array<[RegExp, string]> = [[/\bbranc[oa]\b/, 'branco'], [/\bpret[oa]\b/, 'preto'], [/\bbronze\b/, 'bronze'], [/\bamadeirad[oa]\b/, 'amadeirado'], [/\bchampagne\b/, 'champagne'], [/\bgrafite\b/, 'grafite'], [/\bcinza\b/, 'cinza'], [/\bmarrom\b/, 'marrom'], [/\banodizad[oa] natural\b|\baluminio natural\b/, 'natural']]
const TIPOS: Array<[RegExp, string, string | null]> = [
  [/\bporta(?:s)? (?:de )?correr\b/, 'porta_correr', null], [/\bjanela(?:s)? (?:de )?correr\b/, 'janela_correr', null],
  [/\bporta(?:s)? (?:de )?(?:giro|abrir)\b/, 'porta_abrir', null], [/\bporta(?:s)? pivo(?:tante)?s?\b/, 'porta_pivotante', null],
  [/\bporta balcao\b/, 'outro', 'Porta balcão'], [/\bmax(?:i|im|ima)?(?: ?ar)?\b/, 'janela_maximiar', null], [/\bbasculantes?\b/, 'janela_basculante', null],
  [/\bbox\b/, 'box', null], [/\bportinhola\b/, 'outro', 'Portinhola'], [/\bpersianas?\b/, 'outro', 'Persiana'], [/\bbrise\b/, 'outro', 'Brise'],
  [/\bvenezianas?\b/, 'outro', 'Veneziana'], [/\bjanelas? pivo(?:tante)?s?\b/, 'outro', 'Janela pivotante'], [/\bguarda corpo\b/, 'outro', 'Guarda-corpo'], [/\bcorrimao\b/, 'outro', 'Corrimão'],
  [/\bprotecao (?:de )?piscina\b/, 'outro', 'Proteção de piscina'], [/\bportao\b/, 'outro', 'Portão'], [/\btela mosquiteir[oa]\b/, 'outro', 'Tela mosquiteira'], [/\bripad[oa]s?\b/, 'outro', 'Ripado'],
  [/\bporta(?:s)?\b/, 'outro', 'Porta'], [/\bjanela(?:s)?\b/, 'outro', 'Janela'],
]
const PECA = /^(portas?|janelas?|max\w*|persianas?|box|basculantes?|brise|venezianas?|portinhola|vidros?|fita|pivo\w*|giro|correr|folhas?|fix[oa]s?|ripad[oa]s?|tela|instalacao|para|que|onde|casa|de|do|da|com|em|no|na|e|x)$/
/** Pedaço da linha que diz o lugar, sem o nome da peça: "Wc social Max" vira "Wc social". */
function ambienteDe(linha: string) {
  const p = limparItem(linha).split(' '), i = p.findIndex(x => /^(sala|cozinha|quartos?|suite|banheiro|wc|lavabo|varanda|area|garagem|escritorio|copa|corredor|closet|lavanderia|despensa|hall|armario|loja)$/.test(normalizar(x)))
  if (i < 0) return null
  let f = i + 1
  while (f < p.length && f < i + 4 && !PECA.test(normalizar(p[f])) && !/\d/.test(p[f])) f++
  return p.slice(i, f).join(' ')
}
function tipoDe(texto: string, aprendido?: Aprendido): { tipo: string; outro: string | null } | null {
  const n = normalizar(texto)
  for (const [frase, tipo] of Object.entries(aprendido?.tipos || {})) if (frase && ` ${n} `.includes(` ${frase} `)) return { tipo, outro: null }
  for (const [re, tipo, outro] of TIPOS) if (re.test(n)) return { tipo, outro }
  return null
}
const NUM = String.raw`(\d{1,2}\.\d{3}(?![\d,.])|\d+(?:[.,]\d+)?)(?!\d|[.,]\d)`, UN = String.raw`(?:\s*(mm|cm|metros?|mts?|m)(?![a-wyzà-ÿ]))?`, ROT = String.raw`\s*(?:de\s+)?\(?\s*(alt(?:ura)?|larg(?:ura)?|comp(?:rimento)?)?\.?\s*\)?`
const MEDIDA = new RegExp(`${NUM}${UN}${ROT}\\s*(?:[x×*]|\\be\\b|\\bpor\\b)?\\s*${NUM}${UN}(?![\\d])${ROT}`, 'i')
type Valor = { mm: number; certo: boolean }
function emMm(bruto: string, un?: string): Valor | null {
  const milhar = /^\d{1,2}\.\d{3}$/.test(bruto), v = Number(milhar ? bruto.replace('.', '') : bruto.replace(',', '.'))
  if (!Number.isFinite(v) || v <= 0) return null
  const u = (un || '').toLowerCase(), decimal = !milhar && /[.,]/.test(bruto)
  const mm = u === 'mm' ? v : u === 'cm' ? v * 10 : u ? v * 1000 : decimal || v < 13 ? v * 1000 : v < 300 ? v * 10 : v
  return mm >= 100 && mm <= 20000 ? { mm: Math.round(mm), certo: Boolean(u) || decimal || v >= 500 } : null
}
/** "1200 x 2100", "0,80x210", "2,0 (altura) x 2,80 (largura)", "2.30 alt 4.40". Sem rótulo, a ordem é largura x altura. */
export function lerMedida(texto: string, alturaPrimeiro = false) {
  const m = MEDIDA.exec(texto)
  if (!m) return null
  const [inteiro, a, ua, ra, b, ub, rb] = m, sep = /[x×*]/i.test(inteiro), rotulo = Boolean(ra || rb)
  if (!sep && !(rotulo && /[.,]|mm|cm|\bm/i.test(inteiro))) return null
  const p = emMm(a, ua || undefined), s = emMm(b, ub || undefined)
  if (!p || !s) return null
  const alt = (r?: string) => Boolean(r && /^alt/i.test(r)), larg = (r?: string) => Boolean(r && /^(larg|comp)/i.test(r))
  const invertida = alt(ra) || larg(rb) || (!rotulo && alturaPrimeiro)
  return { largura_mm: invertida ? s.mm : p.mm, altura_mm: invertida ? p.mm : s.mm, certo: p.certo && s.certo, inicio: m.index, fim: m.index + inteiro.length }
}
const folhasDe = (n: string) => n.match(/\b(\d{1,2}) ?(?:folhas?|fls?|f)\b/)?.[1] || (/\buma folha\b/.test(n) ? '1' : /\bduas folhas\b/.test(n) ? '2' : null)
const quantidadeDe = (antes: string) => { const m = antes.match(/^\s*[-•*⁠]*\s*(\d{1,3})\s*(?:[-–]|und?\.?\b|unid\w*\b|p[cç]s?\b)?\s*(?=[-–A-Za-zÀ-ÿ]|$)/); const v = m ? Number(m[1]) : 0; return v > 0 && v <= 500 && !/^\s*[-•*⁠]*\s*\d{1,2} ?(?:folhas?|fls?|f)\b/i.test(antes) ? { v, resto: antes.slice(m![0].length) } : { v: 1, resto: antes } }
const limparItem = (v: string) => v.replace(/^[\s\-–•*⁠:.,()]+|[\s\-–•*⁠:.,()]+$/g, '').replace(/\s+/g, ' ')

function nomeNaLinha(linha: string, proibidos: Set<string>): { nome: string; duvida: boolean } | null {
  const marcado = linha.match(/(?:\bcliente|\bsou(?:\s+[oa])?|\bme chamo|\bmeu nome [eé]|^~)\s*:?\s*([^\d,;:?!()\n]{3,60})$/i)
  const base = (marcado ? marcado[1] : linha).replace(/^[~\s]+|\(.*?\)/g, '').replace(/[.\s]+$/, '').trim()
  if (/[\d?!@/:;,_+=%"]/.test(base) || base.length > 60) return null
  let p = base.split(/\s+/).filter(Boolean), cortou = false
  const comum = (x: string) => COMUNS.has(normalizar(x))
  // "Proteção piscina Fulano de Tal": tira as palavras do ofício das pontas e confere o que sobrou.
  while (p.length && (comum(p[0]) || LIGACAO.has(normalizar(p[0])))) { p = p.slice(1); cortou = true }
  while (p.length && (comum(p[p.length - 1]) || LIGACAO.has(normalizar(p[p.length - 1])))) { p = p.slice(0, -1); cortou = true }
  const fortes = p.filter(x => !LIGACAO.has(normalizar(x)))
  if (p.length > 7 || fortes.length < (marcado ? 1 : 2) || fortes.some(x => comum(x) || !/^[A-Za-zÀ-ÿ'´`.-]{2,}$/.test(x))) return null
  if (!/^[A-ZÀ-Þ]/.test(p[0]) || (cortou && !marcado && fortes.some(x => !/^[A-ZÀ-Þ]/.test(x)))) return null
  const nome = p.join(' ')
  return proibidos.has(normalizar(nome)) ? null : { nome, duvida: cortou && !marcado }
}

export function lerPedidoOrcamento(conteudo: string, ctx: Contexto = {}): Leitura {
  const remetentes = new Set((ctx.remetentes || []).map(normalizar)), linhas: string[] = []
  for (const bruta of String(conteudo || '').split(/\n/)) {
    const m = bruta.match(/^\[([^\]]{1,80})\]\s?(.*)$/)
    if (m) remetentes.add(normalizar(m[1]))
    const l = (m ? m[2] : bruta).replace(/[\u2060\u200b\u200e\u200f]/g, '').trim()
    if (l && !/^(📷|🎤|🎥|📄|📎|📍|👤)/u.test(l) && l !== '[Mensagem]') linhas.push(l)
  }
  const cidades = new Map<string, string>()
  for (const c of ctx.cidades || []) { const limpa = String(c || '').replace(/\s*[-/]\s*[A-Za-z]{2}\s*$/, '').trim(), k = normalizar(limpa); if (k.length > 2 && !COMUNS.has(k) && !cidades.has(k)) cidades.set(k, limpa) }
  for (const [de, para] of Object.entries(ctx.aprendido?.cidades || {})) cidades.set(de, para)
  const clientes = new Map((ctx.clientes || []).map(c => [normalizar(c), c] as const))
  const proibidos = new Set([...remetentes, ...(ctx.aprendido?.naoSaoClientes || []).map(normalizar)])
  const pend: string[] = [], itens: ItemLido[] = []
  let nome: { nome: string; duvida: boolean } | null = null, cidade: string | null = null, acabamento: string | null = null, contramarco: string | null = null, fone: string | null = null
  let tipoAtras: { texto: string; tipo: string; outro: string | null; folhas: string | null; v: number } | null = null, ambiente: string | null = null, alturaPrimeiro = false, medidaIncerta = false, documento: string | null = null, endereco: string | null = null, tipoGlobal: { tipo: string; outro: string | null } | null = null, folhasGlobal: string | null = null
  const semMedida: ItemLido[] = [], palavrasSozinhas: string[] = []
  let usados = false

  for (let linha of linhas) {
    const pdf = linha.match(/^(.+)\.(pdf|docx?|xlsx?|dwg)$/i)
    if (pdf) {
      // "FULANO DE TAL-1234 SP.pdf": orçamento anterior mandado para atualizar.
      const d = pdf[1].match(/^([A-Za-zÀ-ÿ .']+?)\s*-\s*(\d{3,6})\b/), n = d && nomeNaLinha(d[1].trim(), proibidos)
      if (d) documento = d[2]
      if (n && !nome) nome = { ...n, duvida: false }
      continue
    }
    const tel = linha.match(/(?:\+?55[\s-]?)?\(?\b([1-9]\d)\)?[\s-]?(9?\d{4})[\s-]?(\d{4})\b/)
    if (tel && !lerMedida(linha)) { if (!fone) fone = '55' + tel[1] + tel[2] + tel[3]; linha = linha.replace(tel[0], ' ').trim(); if (!linha) continue }
    const n = normalizar(linha)
    if (cidades.has(n) && !clientes.has(n)) { cidade = cidade || cidades.get(n)!; continue }
    const rua = linha.match(/(?:^|[\s,-])((?:rua|av\.?|avenida|travessa|alameda|rodovia|estrada)\s.{3,120})$/i)
    if (rua && !lerMedida(linha)) {
      endereco = endereco || rua[1].trim()
      const antes = normalizar(linha.slice(0, rua.index))
      if (cidades.has(antes)) cidade = cidade || cidades.get(antes)!
      continue
    }
    if (!acabamento) for (const [re, cor] of CORES) if (re.test(n) && (n.split(' ').length <= 5 || /\b(cor|aluminio|perfil|esquadria)/.test(n))) { acabamento = cor; break }
    if (/\bsem contramarco\b/.test(n)) contramarco = 'sem'; else if (/\bcom contramarco\b/.test(n)) contramarco = 'com'
    if (/^altura x largura$|\balt(ura)? x larg/.test(n)) { alturaPrimeiro = true; continue }
    if (/\blarg(ura)? x alt/.test(n)) { alturaPrimeiro = false; continue }

    const folhas = folhasDe(n)
    let resto = linha, achou = false
    // Uma linha pode trazer mais de um item; o que vem antes de cada medida descreve aquele item.
    for (let i = 0; i < 6; i++) {
      const md = lerMedida(resto, alturaPrimeiro)
      if (!md) break
      const antes = resto.slice(0, md.inicio), depois = resto.slice(md.fim), q = quantidadeDe(antes), rotulo = limparItem(q.resto)
      const proprio = tipoDe(rotulo, ctx.aprendido) || (lerMedida(depois) ? null : tipoDe(depois, ctx.aprendido)), t = proprio || (tipoAtras && { tipo: tipoAtras.tipo, outro: tipoAtras.outro })
      const amb = ambienteDe(rotulo)
      const cauda = lerMedida(depois) ? '' : limparItem(depois)
      itens.push({ ambiente: amb || ambiente, tipo_esquadria: t?.tipo || 'outro', tipo_outro_texto: t?.outro || null, folhas: folhas || tipoAtras?.folhas || null, largura_mm: md.largura_mm, altura_mm: md.altura_mm, quantidade: q.v > 1 || proprio ? q.v : tipoAtras?.v || 1, descricao: [!proprio && tipoAtras?.texto, rotulo, cauda].filter(Boolean).join(' · ').slice(0, 300) || null })
      if (!md.certo) medidaIncerta = true
      achou = true; resto = depois
    }
    if (achou) {
      // O tipo da linha de cima já foi usado por esta medida.
      if (tipoAtras) { semMedida.pop(); usados = true }
      tipoAtras = null; continue
    }
    const t = tipoDe(linha, ctx.aprendido), nl = nomeNaLinha(linha, proibidos)
    if (nl && (!nome || (nome.duvida && !nl.duvida))) { if (!nome || clientes.has(normalizar(nl.nome)) || !nl.duvida) nome = nl }
    if (t) {
      const q = quantidadeDe(linha), amb = ambienteDe(linha)
      if (amb) ambiente = amb
      tipoAtras = { texto: limparItem(q.resto), ...t, folhas, v: q.v }
      if (t.tipo !== 'outro' || !tipoGlobal) { tipoGlobal = t; folhasGlobal = folhas }
      semMedida.push({ ambiente: amb || ambiente, tipo_esquadria: t.tipo, tipo_outro_texto: t.outro, folhas, largura_mm: null, altura_mm: null, quantidade: q.v, descricao: limparItem(q.resto).slice(0, 300) || null })
    } else {
      const a = n.split(' ').length <= 5 && !nl && ambienteDe(linha) ? limparItem(linha) : null
      if (a) ambiente = a
      else if (!nl && !/\d/.test(n) && n.split(' ').length === 1 && n.length > 2 && !COMUNS.has(n) && !remetentes.has(n)) palavrasSozinhas.push(limparItem(linha).replace(/[?!]+$/, ''))
    }
  }
  // Tipo dito uma vez só, antes ou depois das medidas, vale para os itens que ficaram sem tipo.
  const tiposDitos = new Set(semMedida.map(i => i.tipo_esquadria + '|' + i.tipo_outro_texto))
  if (itens.length && tipoGlobal && !usados && tiposDitos.size === 1) for (const i of itens) if (i.tipo_esquadria === 'outro' && !i.tipo_outro_texto) { i.tipo_esquadria = tipoGlobal.tipo; i.tipo_outro_texto = tipoGlobal.outro; i.folhas = i.folhas || folhasGlobal }
  const finais = (itens.length ? itens : semMedida).slice(0, 40)
  const nomes = [...clientes.keys()]
  if (nome && !clientes.has(normalizar(nome.nome))) {
    const fim = [...cidades.keys()].find(c => normalizar(nome!.nome).endsWith(' ' + c))
    if (fim) { nome.duvida = true; pend.push(`Conferir se "${cidades.get(fim)}" é a cidade ou faz parte do nome.`) }
  }
  if (!nome) {
    const conhecida = palavrasSozinhas.find(p => nomes.filter(k => k === normalizar(p)).length === 1)
    if (conhecida) nome = { nome: conhecida, duvida: true }
    else if (palavrasSozinhas.length) pend.push(`Conferir se é o cliente ou a cidade: ${palavrasSozinhas.slice(0, 3).join(', ')}.`)
  }
  const perguntas = linhas.length > 0 && linhas.every(l => /\?\s*$/.test(l) || l.length < 2)
  const eh_conversa = !(ctx.totalAnexos || 0) && !documento && !fone && (perguntas || (!nome && !finais.length))
  if (nome?.duvida) pend.push(`Conferir o nome do cliente: ${nome.nome}.`)
  if (medidaIncerta) pend.push('Conferir as medidas: a mensagem não diz a unidade.')
  if (documento) pend.push(`Pedido cita o documento nº ${documento}: conferir se é atualização de orçamento.`)
  if (finais.length && !itens.length) pend.push('Faltam as medidas.')
  const resumo = [nome && `Cliente ${nome.nome}`, finais.length && `${finais.length} ${finais.length === 1 ? 'item' : 'itens'}`, documento && `documento nº ${documento}`, /\bassistencia\b/.test(normalizar(linhas.join(' '))) && 'fala em assistência'].filter(Boolean).join(', ')
  return { cliente_nome: nome?.nome || null, cliente_whatsapp: fone, cidade, acabamento, contramarco, tipo_medida: null, obra_nome: null, obra_endereco: endereco, itens: finais, resumo: resumo || null, observacoes: null, pendencias: pend, nome_duvidoso: Boolean(nome?.duvida), eh_conversa }
}

const vazio = (v: unknown) => v === null || v === undefined || String(v).trim() === ''
/** A IA só completa o que a leitura da mensagem não achou. O que está escrito vence. */
export function juntarLeituras(local: Leitura, ia: any): Leitura {
  if (!ia || typeof ia !== 'object') return local
  const r: Leitura = { ...local, pendencias: [...local.pendencias] }
  if (local.nome_duvidoso && !vazio(ia.cliente_nome)) { r.cliente_nome = String(ia.cliente_nome).trim(); r.nome_duvidoso = false; r.pendencias = r.pendencias.filter(p => !p.startsWith('Conferir o nome')) }
  for (const k of ['cliente_nome', 'cliente_whatsapp', 'cidade', 'acabamento', 'contramarco', 'tipo_medida', 'obra_nome', 'obra_endereco', 'observacoes'] as const) if (vazio(r[k]) && !vazio(ia[k])) r[k] = String(ia[k]).trim()
  if (!vazio(ia.resumo)) r.resumo = String(ia.resumo).trim()
  const outros = Array.isArray(ia.itens) ? ia.itens : []
  if (!local.itens.length) r.itens = outros
  else if (outros.length === local.itens.length) r.itens = local.itens.map((i, n) => {
    const o = outros[n] || {}, x: any = { ...i }
    for (const k of ['ambiente', 'folhas', 'largura_mm', 'altura_mm', 'descricao']) if (vazio(x[k]) && !vazio(o[k])) x[k] = o[k]
    if (x.tipo_esquadria === 'outro' && !x.tipo_outro_texto && !vazio(o.tipo_esquadria)) { x.tipo_esquadria = o.tipo_esquadria; x.tipo_outro_texto = o.tipo_outro_texto || null }
    return x
  })
  else if (outros.length) r.pendencias.push(`Conferir os itens: a mensagem tem ${local.itens.length} com leitura direta e a IA contou ${outros.length}.`)
  for (const p of Array.isArray(ia.pendencias) ? ia.pendencias : []) if (!vazio(p)) r.pendencias.push(String(p).trim())
  if (r.itens.some((i: any) => i?.largura_mm && i?.altura_mm)) r.pendencias = r.pendencias.filter(p => p !== 'Faltam as medidas.')
  r.pendencias = [...new Set(r.pendencias)].slice(0, 30)
  return r
}

/** Correções já feitas pela equipe viram regra: nome que não era cliente, cidade escrita de outro jeito e tipo de peça. */
export function aprenderCorrecoes(correcoes: any[]): Aprendido {
  const naoSaoClientes = new Set<string>(), cidades: Record<string, string> = {}, votos = new Map<string, Map<string, number>>()
  for (const c of correcoes || []) {
    const d = c?.diferencas || {}, mudou = (x: any) => x && !vazio(x.antes) && !vazio(x.depois) && normalizar(x.antes) !== normalizar(x.depois)
    // Nome completado ("Maria" virou "Maria Teste") não é erro; nome trocado por outro é.
    if (mudou(d.cliente_nome) && !normalizar(d.cliente_nome.depois).includes(normalizar(d.cliente_nome.antes)) && !normalizar(d.cliente_nome.antes).split(' ').some((p: string) => p.length > 2 && normalizar(d.cliente_nome.depois).split(' ').includes(p))) naoSaoClientes.add(normalizar(d.cliente_nome.antes))
    if (mudou(d.cidade) && !(normalizar(d.cidade.antes) in cidades)) cidades[normalizar(d.cidade.antes)] = String(d.cidade.depois).trim()
    const a = d.itens?.antes, b = d.itens?.depois
    if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) a.forEach((x: any, i: number) => {
      const frase = normalizar(x?.tipo_outro_texto || ''), para = String(b[i]?.tipo_esquadria || '')
      if (frase.length > 3 && para && para !== 'outro' && para !== x?.tipo_esquadria) { const v = votos.get(frase) || new Map(); v.set(para, (v.get(para) || 0) + 1); votos.set(frase, v) }
    })
  }
  // Tipo só vira regra quando a mesma troca foi feita duas vezes e nunca de outro jeito.
  const tipos: Record<string, string> = {}
  for (const [frase, v] of votos) { const [[para, n]] = [...v].sort((x, y) => y[1] - x[1]); if (v.size === 1 && n >= 2) tipos[frase] = para }
  return { naoSaoClientes: [...naoSaoClientes], cidades, tipos }
}
/** Espera entre as tentativas da IA, em minutos. Depois da última, fica para uma pessoa. */
export const ESPERA_IA = [2, 15, 60]
export const proximaTentativaIA = (feitas: number, agora: number) => feitas >= 1 && feitas <= ESPERA_IA.length ? new Date(agora + ESPERA_IA[feitas - 1] * 60_000).toISOString() : null
