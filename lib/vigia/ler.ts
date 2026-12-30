import { consultarFonteHttp } from '@/lib/contabilidade/monitoramento'
export async function lerHtml(url: string, rss = false) {
  const r = await consultarFonteHttp(url)
  if (!r.ok || !r.body || !(rss ? /xml/i : /text\/html/i).test(r.headers.get('content-type') || '')) { await r.body?.cancel(); throw new Error('Resposta HTTP ' + r.status) }
  const leitor = r.body.getReader(), partes: Uint8Array[] = []
  let n = 0
  for (;;) { const { done, value } = await leitor.read(); if (done) break; n += value.byteLength; if (n > 3_000_000) { await leitor.cancel(); throw new Error('Página grande demais') } partes.push(value) }
  const bytes = Buffer.concat(partes)
  const charset = /charset=["']?([\w-]+)/i.exec(r.headers.get('content-type') || '')?.[1] || /(?:charset|encoding)=["']?([\w-]+)/i.exec(bytes.subarray(0, 2000).toString('latin1'))?.[1] || 'utf-8'
  try { return new TextDecoder(charset).decode(bytes) } catch { return bytes.toString('utf8') }
}
