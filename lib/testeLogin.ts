// Login de teste com prazo: regras puras (testadas em scripts/test-login-teste.cjs).
// A trava de verdade está no banco (migration 20261224230000) e em lib/supabaseAdmin.ts.

export type AppTeste = 'ponto' | 'chat' | 'sistema'
export const APPS_TESTE: AppTeste[] = ['ponto', 'chat', 'sistema']
export const NOME_APP: Record<AppTeste, string> = { ponto: 'Atlas Ponto', chat: 'Atlas Chat (só equipe)', sistema: 'Atlas Sistema' }
export const MAX_DIAS_TESTE = 90
/** Etiqueta no login (app_metadata). Só o servidor grava; serve para não consultar nada para quem não é teste. */
export const MARCA_TESTE = 'atlas_teste'

export type Teste = { expira_em: string; apps: AppTeste[]; encerrado_em: string | null; convertido_em: string | null }

export function lerPrazo(quantidade: unknown, unidade: unknown): number | null {
  const n = Number(quantidade)
  if (!Number.isInteger(n) || n < 1 || (unidade !== 'horas' && unidade !== 'dias')) return null
  const ms = n * (unidade === 'horas' ? 3_600_000 : 86_400_000)
  return ms <= MAX_DIAS_TESTE * 86_400_000 ? ms : null
}

export function lerApps(valor: unknown): AppTeste[] | null {
  if (!Array.isArray(valor) || !valor.length || !valor.every(v => APPS_TESTE.includes(v as AppTeste))) return null
  return APPS_TESTE.filter(a => valor.includes(a))
}

export type Situacao = 'definitivo' | 'ativo' | 'encerrado'
export function situacaoTeste(t: Teste, agora = Date.now()): Situacao {
  if (t.convertido_em) return 'definitivo'
  // Data ilegível conta como vencida.
  return !t.encerrado_em && Date.parse(t.expira_em) > agora ? 'ativo' : 'encerrado'
}

/** Pode usar pelo menos um destes aplicativos agora? */
export function testeLibera(t: Teste, apps: AppTeste[], agora = Date.now()) {
  const s = situacaoTeste(t, agora)
  return s === 'definitivo' || (s === 'ativo' && apps.some(a => t.apps.includes(a)))
}

/** Prorrogar soma ao que ainda falta; se já venceu ou foi encerrado, conta a partir de agora. */
export function novoVencimento(t: Teste, ms: number, agora = Date.now()) {
  return new Date((situacaoTeste(t, agora) === 'ativo' ? Date.parse(t.expira_em) : agora) + ms).toISOString()
}

/** Aplicativos que atendem cada rota do servidor. Sem regra própria, a rota é do Atlas Sistema. */
export function appsDaRota(pathname: string): AppTeste[] {
  if (pathname.startsWith('/api/comunicacao/chat/')) return ['chat', 'sistema']
  return ['sistema']
}

/** Para onde mandar o login de teste que abriu uma tela fora do que foi liberado. null = pode ficar. */
export function destinoTeste(pathname: string, apps: AppTeste[]): string | null {
  const ponto = pathname === '/ponto' || pathname.startsWith('/ponto/')
  const chat = pathname.startsWith('/atlas-chat/app')
  if (pathname === '/entrada' || (ponto && apps.includes('ponto')) || (chat && apps.includes('chat'))) return null
  if (!ponto && !chat && apps.includes('sistema')) return null
  return '/entrada'
}

export function textoRestante(expira: string, agora = Date.now()) {
  const min = Math.ceil((Date.parse(expira) - agora) / 60_000)
  if (!(min > 0)) return 'encerrado'
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 48) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`
  const d = Math.floor(h / 24)
  return h % 24 ? `${d} dias e ${h % 24} h` : `${d} dias`
}
