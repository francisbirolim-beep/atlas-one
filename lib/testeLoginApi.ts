import { tokenAtual } from '@/lib/auth'

/** Sem corpo: lista os logins de teste. Com corpo: prorroga, encerra ou torna definitivo. */
export async function fetchTeste(corpo?: unknown) {
  const token = await tokenAtual()
  if (!token) throw new Error('Sua sessão expirou. Entre novamente no Atlas.')
  const r = await fetch('/api/usuarios/teste', {
    method: corpo ? 'POST' : 'GET', cache: 'no-store',
    headers: { Authorization: `Bearer ${token}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || 'Não foi possível falar com o servidor.')
  return j
}
