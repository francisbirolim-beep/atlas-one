import { tokenAtual } from '@/lib/auth'

export async function apiRH<T = Record<string, never>>(url: string, metodo = 'GET', corpo?: unknown): Promise<T> {
  const t = await tokenAtual()
  if (!t) throw new Error('Sessão expirada. Faça login novamente.')
  const r = await fetch('/api/rh/' + url, { method: metodo, cache: 'no-store', headers: { Authorization: 'Bearer ' + t, ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || 'Não foi possível concluir.')
  return j as T
}
export const mensagemErro = (e: unknown) => e instanceof Error ? e.message : 'Não foi possível concluir.'
export const dataBR = (v: string | null | undefined) => v ? v.slice(0, 10).split('-').reverse().join('/') : ''
