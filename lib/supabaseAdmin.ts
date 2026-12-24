import { AuthError, createClient, type User } from '@supabase/supabase-js'
import { MARCA_TESTE, testeLibera, type AppTeste, type Teste } from './testeLogin'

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

// ── Login de teste com prazo ──
// Toda rota confere o login por supabaseAdmin.auth.getUser. Por isso a trava do prazo fica aqui, num lugar só.
// Quem não tem a etiqueta de teste segue exatamente como antes, sem consulta a mais.
const getUserOriginal = supabaseAdmin.auth.getUser.bind(supabaseAdmin.auth)
const ehTeste = (u: User | null | undefined) => Boolean(u?.app_metadata?.[MARCA_TESTE])

async function conferirTeste(token: string | undefined, apps: AppTeste[]) {
  const r = await getUserOriginal(token)
  if (!r.data?.user || !ehTeste(r.data.user)) return r
  const { data, error } = await supabaseAdmin.from('usuarios_teste')
    .select('expira_em,apps,encerrado_em,convertido_em').eq('usuario_id', r.data.user.id).maybeSingle()
  // Na dúvida, o login de teste não entra.
  if (!error && data && testeLibera(data as Teste, apps)) return r
  return { data: { user: null }, error: new AuthError('Período de teste encerrado ou aplicativo não liberado.', 401) } as unknown as typeof r
}

supabaseAdmin.auth.getUser = ((token?: string) => conferirTeste(token, ['sistema'])) as typeof supabaseAdmin.auth.getUser

/** Como getUser, para rotas que também atendem quem só tem o Ponto ou o Chat no teste. */
export const usuarioDoTokenPara = (token: string, apps: AppTeste[]) => conferirTeste(token, apps)

/** Sem a trava do prazo: só para dizer à própria pessoa a situação do teste e para o Master administrar. */
export const usuarioDoTokenSemPrazo = (token: string) => getUserOriginal(token)
