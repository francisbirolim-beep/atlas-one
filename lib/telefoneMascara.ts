// Telefone brasileiro enquanto digita: (17) 99999-9999 ou (17) 3333-3333.
/** Número com +, 0800, código do país ou qualquer letra fica como foi digitado. */
export function mascararTelefone(valor: string) {
  if (!/^[\d\s().-]*$/.test(valor)) return valor
  const d = valor.replace(/\D/g, '')
  if (!d) return ''
  if (d[0] === '0' || d.length > 11) return /^[\d\s]*$/.test(valor) ? valor : d
  if (d.length <= 2) return '(' + d
  const corte = d.length === 11 ? 7 : 6
  return `(${d.slice(0, 2)}) ${d.slice(2, corte)}${d.length > corte ? '-' + d.slice(corte) : ''}`
}

/** Onde o cursor deve parar: depois da mesma quantidade de dígitos que havia antes dele. */
export function cursorDepoisDosDigitos(texto: string, digitos: number) {
  if (digitos <= 0) return 0
  let n = 0
  for (let i = 0; i < texto.length; i++) if (/\d/.test(texto[i]) && ++n === digitos) return i + 1
  return texto.length
}

const EXCLUIR = /\b(id|busca|buscar|pesquisa|pesquisar|filtro|filtrar|nome|cpf|mensagem|token|chave|codigo|limite|minutos?|horas?|dias?|quantidade|link|url|senha)\b/
/** Recebe os textos que identificam o campo (nome, rótulo, dica), já sem acento e em minúsculas. */
export function campoDeTelefone(textos: string[]) {
  const t = textos.map(x => x.trim()).filter(Boolean)
  return t.some(x => /^(novo )?(telefone|whatsapp|celular)/.test(x)) && !t.some(x => EXCLUIR.test(x))
}
