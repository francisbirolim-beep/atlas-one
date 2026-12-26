// Endereço do RH em campos separados. No banco continua um texto só (rh_pessoas.endereco), sempre no mesmo formato:
// "Rua Tal, 220 - Bairro - Cidade/UF - CEP 00000-000". Texto antigo é lido sem perder nenhuma palavra.
export type EnderecoRH = { cep: string; tipo: string; rua: string; numero: string; bairro: string; cidade: string; uf: string }
export const TIPOS_VIA = ['Rua', 'Avenida', 'Travessa', 'Alameda', 'Praça', 'Estrada', 'Rodovia', 'Viela', 'Via']
const LIMITE = 250
const APELIDOS: Record<string, string> = { r: 'Rua', av: 'Avenida', aven: 'Avenida', tv: 'Travessa', trav: 'Travessa', al: 'Alameda', pc: 'Praça', pca: 'Praça', est: 'Estrada', estr: 'Estrada', rod: 'Rodovia' }
const simples = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const limpo = (v: string) => v.replace(/\s+/g, ' ').trim()
const semSeparador = (v: string) => limpo(v).replace(/ - /g, ' ')

export const enderecoVazio = (): EnderecoRH => ({ cep: '', tipo: 'Rua', rua: '', numero: '', bairro: '', cidade: '', uf: '' })

export function mascararCep(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 8)
  return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d
}

/** "Avenida Brasil" → tipo Avenida, rua Brasil. Sem tipo conhecido, tipo fica vazio e o texto fica inteiro. */
export function separarTipo(v: string) {
  const texto = limpo(v), m = /^(\S+?)(\.\s*|\s+)(.+)$/.exec(texto)
  if (m) {
    const p = simples(m[1]), tipo = TIPOS_VIA.find(t => simples(t) === p) || APELIDOS[p]
    if (tipo) return { tipo, rua: m[3] }
  }
  return { tipo: '', rua: texto }
}

/** "Rua Tal, 220" → tipo, rua e número. O que não for reconhecido fica inteiro no nome da rua. */
export function lerVia(texto: string) {
  const via = separarTipo(texto), e = { tipo: via.tipo, rua: via.rua, numero: '' }
  const virgula = e.rua.indexOf(', ')
  if (virgula > 0) { e.numero = e.rua.slice(virgula + 2); e.rua = e.rua.slice(0, virgula) }
  else if (e.tipo !== 'Rodovia') {
    // Texto antigo, sem vírgula: "MANOEL FRANCISCO LOPES 220M"
    const n = /^(.*\D)\s(\d+\s?[a-z]?|s\/n[ºo°]?)$/i.exec(e.rua)
    if (n) { e.rua = n[1].trim(); e.numero = n[2] }
  }
  return e
}

export function montarVia(e: { tipo: string; rua: string; numero: string }) {
  const rua = limpo(e.rua)
  return [rua ? limpo(e.tipo + ' ' + rua) : '', limpo(e.numero)].filter(Boolean).join(', ')
}

export function lerEndereco(texto: string): EnderecoRH {
  let resto = limpo(texto)
  if (!resto) return enderecoVazio()
  const e = { ...enderecoVazio(), tipo: '' }
  const cep = /(?:^| - )CEP (\d{5}-\d{3})$/.exec(resto)
  if (cep) { e.cep = cep[1]; resto = resto.slice(0, cep.index) }
  const cidade = /(?:^| - )((?:(?! - )[^/])+)\/([A-Z]{2})$/.exec(resto)
  if (cidade) { e.cidade = cidade[1]; e.uf = cidade[2]; resto = resto.slice(0, cidade.index) }
  const corte = resto.indexOf(' - ')
  if (corte >= 0) { e.bairro = resto.slice(corte + 3); resto = resto.slice(0, corte) }
  return { ...e, ...lerVia(resto) }
}

export function montarEndereco(e: EnderecoRH) {
  const rua = semSeparador(e.rua), numero = semSeparador(e.numero)
  const via = rua ? limpo(e.tipo + ' ' + rua) : ''
  const cidade = semSeparador(e.cidade).replace(/\//g, ' '), uf = e.uf.trim().toUpperCase()
  return [
    [via, numero].filter(Boolean).join(', '), semSeparador(e.bairro),
    cidade && uf.length === 2 ? cidade + '/' + uf : cidade,
    e.cep.replace(/\D/g, '').length === 8 ? 'CEP ' + mascararCep(e.cep) : '',
  ].filter(Boolean).join(' - ').slice(0, LIMITE)
}
