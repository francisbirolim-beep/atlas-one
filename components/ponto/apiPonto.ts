import { tokenAtual } from '@/lib/auth'

export async function apiPonto<T = Record<string, never>>(url = '', metodo = 'GET', corpo?: unknown): Promise<T> {
  const t = await tokenAtual()
  if (!t) throw new SemEnvio(navigator.onLine ? 'Sua sessão terminou. Entre de novo.' : 'Sem internet.')
  const form = corpo instanceof FormData
  let r: Response
  try { r = await fetch('/api/ponto' + url, { method: metodo, cache: 'no-store', signal: 'timeout' in AbortSignal ? AbortSignal.timeout(25_000) : undefined, headers: { Authorization: 'Bearer ' + t, ...(corpo && !form ? { 'Content-Type': 'application/json' } : {}) }, body: form ? corpo : corpo ? JSON.stringify(corpo) : undefined }) } catch { throw new SemEnvio('Sem internet.') }
  const j = await r.json().catch(() => ({}))
  if (r.status === 401) throw new SemEnvio('Sua sessão terminou. Entre de novo.')
  if (!r.ok) throw Object.assign(new Error(j.error || 'Não foi possível concluir.'), { status: r.status })
  return j as T
}
export const mensagem = (e: unknown) => e instanceof TypeError || e instanceof SemEnvio && e.message === 'Sem internet.' ? 'Sem conexão. Nada foi confirmado; tente de novo.' : e instanceof Error ? e.message : 'Não foi possível concluir.'

/** Falha de rede ou de sessão: a batida pode ser guardada e enviada depois. */
export class SemEnvio extends Error {}
export const abrirFoto = (id: string, tipo: 'marcacao' | 'teste' = 'marcacao') => abrirLink(`/foto?${tipo}=${id}`)
export const abrirArquivo = (id: string) => abrirLink('/justificativas?arquivo=' + id)
export const abrirFolhaAssinada = (id: string) => abrirLink('/fechamento?arquivo=' + id)
export const abrirRecibo = (id: string) => abrirLink('/banco?arquivo=' + id)
async function abrirLink(rota: string) {
  // A janela abre já no toque; depois da espera o Safari bloquearia.
  const j = window.open('', '_blank')
  try { const { url } = await apiPonto<{ url: string }>(rota); if (j) { j.opener = null; j.location.href = url } else window.location.href = url } catch (e) { j?.close(); throw e }
}
