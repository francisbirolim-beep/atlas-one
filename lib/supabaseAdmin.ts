import { createClient } from '@supabase/supabase-js'

// Cliente administrativo — SÓ pode ser usado em código de servidor (API routes),
// nunca em componentes 'use client'. Usa a chave secreta do Supabase.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const secretKey = process.env.SUPABASE_SECRET_KEY!

// Auditoria: repassa ao banco o usuário que fez a chamada à API (sub do Bearer da requisição atual), para o
// Histórico de alterações mostrar quem fez, e não só "Sistema". É apenas um rótulo de auditoria; a autorização
// continua sendo feita por cada rota. Fora de uma requisição (cron, scripts) nada é enviado.
function usuarioDaRequisicao(): string | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { headers } = require('next/headers') as { headers: () => Headers }
    const auth = headers().get('authorization') || ''
    const token = /^Bearer\s+(.+)$/i.exec(auth)?.[1]
    const parte = token?.split('.')[1]
    if (!parte) return null
    const sub = JSON.parse(Buffer.from(parte.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))?.sub
    return typeof sub === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sub) ? sub : null
  } catch {
    return null
  }
}

function fetchComUsuario(input: RequestInfo | URL, init?: RequestInit) {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const sub = url.includes('/rest/v1/') ? usuarioDaRequisicao() : null
  if (!sub) return fetch(input, init)
  const h = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined))
  h.set('x-atlas-usuario', sub)
  return fetch(input, { ...init, headers: h })
}

export const supabaseAdmin = createClient(supabaseUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
  global: { fetch: fetchComUsuario },
})
