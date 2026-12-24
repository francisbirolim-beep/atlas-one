import { tokenAtual } from '@/lib/auth'

export async function apiPonto<T = Record<string, never>>(url = '', metodo = 'GET', corpo?: unknown): Promise<T> {
  const t = await tokenAtual()
  if (!t) throw new Error('Sessão expirada. Faça login novamente.')
  const form = corpo instanceof FormData
  const r = await fetch('/api/ponto' + url, { method: metodo, cache: 'no-store', headers: { Authorization: 'Bearer ' + t, ...(corpo && !form ? { 'Content-Type': 'application/json' } : {}) }, body: form ? corpo : corpo ? JSON.stringify(corpo) : undefined })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || 'Não foi possível concluir.')
  return j as T
}
export const mensagem = (e: unknown) => e instanceof TypeError ? 'Sem conexão. Nada foi confirmado; tente de novo.' : e instanceof Error ? e.message : 'Não foi possível concluir.'

export async function abrirFoto(id: string) {
  // A janela abre já no toque; depois da espera o Safari bloquearia.
  const j = window.open('', '_blank')
  try { const { url } = await apiPonto<{ url: string }>('/foto?marcacao=' + id); if (j) { j.opener = null; j.location.href = url } else window.location.href = url } catch (e) { j?.close(); throw e }
}
