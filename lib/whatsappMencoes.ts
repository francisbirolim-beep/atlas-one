// Arroba nos grupos do WhatsApp: lista de quem está no grupo e quem foi marcado no texto.
export type MembroGrupo = { jid: string; nome: string; telefone: string | null; usuarioId?: string | null }
export type Mencao = { nome: string; jid: string; telefone: string | null }
export const TODOS = 'todos'
const LETRA = new RegExp("[\\p{L}\\p{N}]", "u")

/** O que está sendo digitado depois do último @, antes do cursor. null = não está marcando ninguém. */
export function arrobaDigitada(texto: string, cursor: number): { inicio: number; busca: string } | null {
  const m = /(^|\s)@([^\s@]{0,30}(?: [^\s@]{1,30})?)$/.exec(texto.slice(0, cursor))
  return m ? { inicio: cursor - m[2].length - 1, busca: m[2] } : null
}

const simples = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function sugestoesArroba(membros: MembroGrupo[], busca: string): MembroGrupo[] {
  const q = simples(busca)
  return membros.filter(m => simples(m.nome).split(/\s+/).some(p => p.startsWith(q)) || simples(m.nome).startsWith(q) || (/^\d{4,}$/.test(q) && String(m.telefone || '').includes(q))).slice(0, 8)
}

/** Marcados que continuam escritos no texto. "@todos" marca o grupo inteiro. Nome maior primeiro: "@Ana Paula" não vira "@Ana". */
export function mencoesDoTexto(texto: string, membros: MembroGrupo[]): { mencoes: Mencao[]; todos: boolean } {
  let resto = texto
  const tirar = (nome: string) => {
    const alvo = '@' + nome, i = resto.toLowerCase().indexOf(alvo.toLowerCase())
    const depois = resto[i + alvo.length] || ''
    if (i < 0 || (i > 0 && !/\s/.test(resto[i - 1])) || LETRA.test(depois)) return false
    resto = resto.slice(0, i) + ' '.repeat(alvo.length) + resto.slice(i + alvo.length); return true
  }
  const todos = tirar(TODOS), mencoes: Mencao[] = []
  for (const m of [...membros].sort((a, b) => b.nome.length - a.nome.length)) if (tirar(m.nome)) mencoes.push({ nome: m.nome, jid: m.jid, telefone: m.telefone })
  return { mencoes, todos }
}
