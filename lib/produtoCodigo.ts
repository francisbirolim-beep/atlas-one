// Duplicar produto: sugere um código livre a partir do original (PL65 → PL66; PL-A → PL-A-2).
// Sem código no original, devolve vazio (o código é opcional no cadastro).
export function proximoCodigoLivre(codigo: string | null | undefined, existentes: (string | null | undefined)[]): string {
  const base = (codigo || '').trim().toUpperCase()
  if (!base) return ''
  const usados = new Set(existentes.filter(Boolean).map(c => String(c).trim().toUpperCase()))
  const m = base.match(/^(.*?)(\d+)$/)
  for (let i = 1; i < 10000; i++) {
    const candidato = m ? m[1] + String(Number(m[2]) + i).padStart(m[2].length, '0') : `${base}-${i + 1}`
    if (!usados.has(candidato)) return candidato
  }
  return ''
}
