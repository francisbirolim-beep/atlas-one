export type CepEnderecoViaCep = {
  cep?: string
  logradouro?: string
  complemento?: string
  bairro?: string
  localidade?: string
  uf?: string
  erro?: boolean | string
}

export function normalizarTextoEndereco(valor: string) {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
}

function normalizarRua(valor: string) {
  return normalizarTextoEndereco(valor).replace(/^(rua|avenida|av|travessa|alameda|praca|estrada|rodovia|r) /, '')
}

export function formatarCep(valor: string) {
  const digitos = valor.replace(/\D/g, '')
  return /^\d{8}$/.test(digitos) ? digitos.replace(/^(\d{5})(\d{3})$/, '$1-$2') : ''
}

const ROMANOS: Record<string, string> = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' }

/** Normaliza bairro para comparar OSM x ViaCEP ("Parra I" = "Parra 1", "Jd." = "Jardim"). */
export function normalizarBairro(valor: string) {
  return normalizarTextoEndereco(valor)
    .split(' ').map(t => ROMANOS[t] || (t === 'jd' ? 'jardim' : t === 'vl' ? 'vila' : t === 'pq' ? 'parque' : t === 'res' ? 'residencial' : t))
    .join(' ')
}

function bairroCorresponde(a: string, b: string) {
  const x = normalizarBairro(a), y = normalizarBairro(b)
  return Boolean(x && y) && (x === y || x.includes(y) || y.includes(x))
}

function mesmaCidadeUf(item: CepEnderecoViaCep, cidade: string, uf: string) {
  return normalizarTextoEndereco(item.localidade || '') === normalizarTextoEndereco(cidade) &&
    normalizarTextoEndereco(item.uf || '') === normalizarTextoEndereco(uf)
}

export function cepCorrespondeAoEndereco(
  item: CepEnderecoViaCep | null,
  rua: string,
  cidade: string,
  uf: string,
) {
  if (!item || item.erro || !formatarCep(item.cep || '') || !rua || !cidade || !uf) return false
  // CEP genérico de cidade, sem logradouro, não identifica a rua onde está o GPS.
  return Boolean(item.logradouro) && normalizarRua(item.logradouro || '') === normalizarRua(rua) &&
    mesmaCidadeUf(item, cidade, uf)
}

/** Complementos seguros para pesquisa ViaCEP por UF/cidade/logradouro.
 * Quando existem CEPs diferentes na mesma rua, não escolhe nenhum automaticamente.
 */
export function selecionarComplementoViaCep(
  respostas: CepEnderecoViaCep[],
  rua: string,
  bairro: string,
  cidade: string,
  uf: string,
  numero = '',
) {
  const candidatos = respostas.filter(item =>
    !item.erro && formatarCep(item.cep || '') && Boolean(item.logradouro) &&
    normalizarRua(item.logradouro || '') === normalizarRua(rua) &&
    mesmaCidadeUf(item, cidade, uf))
  const comBairro = bairro ? candidatos.filter(item =>
    bairroCorresponde(item.bairro || '', bairro)) : candidatos
  const selecionados = comBairro.length ? comBairro : candidatos
  const ceps = [...new Set(selecionados.map(item => formatarCep(item.cep || '')).filter(Boolean))]
  const bairros = [...new Set(selecionados.map(item => (item.bairro || '').trim()).filter(Boolean))]
  const opcoes = selecionados.map(item => ({
    cep: formatarCep(item.cep || ''), bairro: (item.bairro || '').trim(), complemento: (item.complemento || '').trim(),
  }))
  // Vários CEPs na mesma rua: só escolhe sozinho se a faixa de numeração (ViaCEP) apontar um único CEP.
  const porFaixa = ceps.length > 1 ? escolherCepPorFaixa(opcoes, numero) : ''
  const cep = ceps.length === 1 ? ceps[0] : porFaixa
  return {
    cep,
    bairro: cep ? (opcoes.find(o => o.cep === cep)?.bairro || '') : (bairros.length === 1 ? bairros[0] : ''),
    correspondencias: selecionados.length,
    ambiguo: ceps.length > 1 && !cep,
    opcoes: ceps.length > 1 ? opcoes : [],
  }
}

export type OpcaoCep = { cep: string; bairro: string; complemento: string; rua?: string }

/** Interpreta o complemento da ViaCEP ("até 798/799", "de 800/801 ao fim", "de 1 a 99 - lado ímpar").
 * Devolve o CEP só quando exatamente uma opção contém o número informado. */
export function escolherCepPorFaixa(opcoes: OpcaoCep[], numero: string) {
  const n = parseInt(numero.replace(/\D/g, ''), 10)
  if (!Number.isFinite(n) || n <= 0) return ''
  const contem = (complemento: string) => {
    const c = normalizarTextoEndereco(complemento)
    if (!c) return false
    const lado = /lado (par|impar)/.exec(c)?.[1]
    if (lado === 'par' && n % 2 !== 0) return false
    if (lado === 'impar' && n % 2 === 0) return false
    const ate = /^ate (\d+)/.exec(c)
    if (ate) return n <= Number(ate[1]) + 1
    const aoFim = /^de (\d+).* ao fim/.exec(c)
    if (aoFim) return n >= Number(aoFim[1])
    const faixa = /^de (\d+)(?: \d+)? a (\d+)/.exec(c)
    if (faixa) return n >= Number(faixa[1]) && n <= Number(faixa[2]) + 1
    return false
  }
  const ok = [...new Set(opcoes.filter(o => contem(o.complemento)).map(o => o.cep))]
  return ok.length === 1 ? ok[0] : ''
}

function diferencas(a: string, b: string) {
  let linha = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const nova = [i]
    for (let j = 1; j <= b.length; j++) nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    linha = nova
  }
  return linha[b.length]
}

/** Palavras do nome que servem para procurar a rua nos Correios quando o nome inteiro não é encontrado. */
export function palavrasDaRua(rua: string) {
  return [...new Set(normalizarRua(rua).split(' ').filter(p => p.length >= 4 && !/\d/.test(p)))].slice(0, 3)
}

/** O mapa e os Correios às vezes escrevem o mesmo nome com letras diferentes ("Groco Magion" x "Croco Magron").
 * Devolve sugestões para a pessoa confirmar; nunca é usado para preencher sozinho. */
export function ruasParecidas(respostas: CepEnderecoViaCep[], rua: string, cidade: string, uf: string): OpcaoCep[] {
  const alvo = normalizarRua(rua).split(' ')
  // Nome de uma palavra só é curto demais para comparar: "Acre" e "Acra" podem ser ruas diferentes.
  if (alvo.length < 2) return []
  const achadas = new Map<string, OpcaoCep & { d: number }>()
  for (const item of respostas) {
    const cep = formatarCep(item.cep || ''), nome = normalizarRua(item.logradouro || '').split(' ')
    if (item.erro || !cep || nome.length !== alvo.length || !mesmaCidadeUf(item, cidade, uf)) continue
    const porPalavra = alvo.map((p, i) => p === nome[i] ? 0 : p.length < 4 || /\d/.test(p + nome[i]) ? 9 : diferencas(p, nome[i]))
    const d = porPalavra.reduce((s, x) => s + x, 0)
    if (d < 1 || d > 3 || porPalavra.some((x, i) => x > (alvo[i].length >= 7 ? 2 : 1)) || !porPalavra.includes(0)) continue
    achadas.set(cep, { cep, bairro: (item.bairro || '').trim(), complemento: (item.complemento || '').trim(), rua: (item.logradouro || '').trim(), d })
  }
  return [...achadas.values()].sort((a, b) => a.d - b.d).slice(0, 4).map(({ d: _d, ...o }) => o)
}

export function selecionarCepViaCep(respostas: CepEnderecoViaCep[], rua: string, bairro: string, cidade: string, uf: string) {
  return selecionarComplementoViaCep(respostas, rua, bairro, cidade, uf).cep || null
}
