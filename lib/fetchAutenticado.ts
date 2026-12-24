import { tokenAtual } from '@/lib/auth'

/** fetch para rotas internas do Atlas que exigem login: envia o token da sessão atual. */
export async function fetchAutenticado(url: string, init: RequestInit = {}) {
  const token = await tokenAtual()
  const headers = new Headers(init.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  return fetch(url, { ...init, headers })
}
