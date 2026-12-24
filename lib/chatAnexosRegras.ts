// Regras puras dos links temporários dos arquivos do chat (testadas em scripts/test-chat-anexos.cjs).

export const VALIDADE_LINK_SEGUNDOS = 60 * 60
/** Renova antes de vencer, para o link nunca expirar com a conversa aberta. */
export const RENOVAR_ANTES_MS = 15 * 60_000
export type LinkAssinado = { url: string; venceEm: number }

const MARCA = '/storage/v1/object/public/chat-anexos/'

/** Caminho do arquivo no armazenamento, ou null se o endereço não for do chat. */
export function caminhoAnexoChat(url: string | null | undefined): string | null {
  if (!url) return null
  const i = url.indexOf(MARCA)
  if (i < 0) return null
  try { return decodeURIComponent(url.slice(i + MARCA.length).split(/[?#]/)[0]) || null } catch { return null }
}

export function anexosParaAssinar(mensagens: { anexo_url?: string | null }[], links: Record<string, LinkAssinado>, agora: number) {
  const caminhos = new Set<string>()
  for (const m of mensagens) {
    const c = caminhoAnexoChat(m.anexo_url)
    if (c && !(links[c] && links[c].venceEm - agora > RENOVAR_ANTES_MS)) caminhos.add(c)
  }
  return [...caminhos].sort()
}

export function comLinksAssinados<T extends { anexo_url?: string | null }>(mensagens: T[], links: Record<string, LinkAssinado>): T[] {
  return mensagens.map(m => {
    const c = caminhoAnexoChat(m.anexo_url)
    return c ? { ...m, anexo_url: links[c]?.url || null } : m
  })
}
