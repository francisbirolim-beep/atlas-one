// Atlas Ponto: avisos e abertura sem internet. Cuida só das telas em /ponto. Nenhuma resposta da API é guardada aqui.
const CACHE = 'atlas-ponto-v1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('atlas-ponto-') && k !== CACHE) await caches.delete(k)
  await self.clients.claim()
})()))
const fixo = p => p.startsWith('/_next/static/') || p.startsWith('/icons/') || p === '/ponto.webmanifest'
// A tela avisa quais arquivos usou: os da primeira visita foram baixados antes de este programa assumir.
self.addEventListener('message', e => {
  if (e.data?.tipo !== 'guardar') return
  e.waitUntil((async () => {
    const c = await caches.open(CACHE), usados = (Array.isArray(e.data.arquivos) ? e.data.arquivos : []).filter(u => { try { const x = new URL(u); return x.origin === self.location.origin && fixo(x.pathname) } catch { return false } })
    await Promise.allSettled(usados.map(async u => { if (!await c.match(u)) { const r = await fetch(u); if (r.ok) await c.put(u, r) } }))
    const pagina = await fetch('/ponto', { cache: 'no-store' }).catch(() => null)
    if (pagina?.ok && !pagina.redirected) await c.put('/ponto', pagina)
    // Arquivos de versões antigas do Atlas não se acumulam no celular.
    const todos = (await c.keys()).filter(r => new URL(r.url).pathname.startsWith('/_next/static/'))
    if (todos.length > 150) await Promise.allSettled(todos.filter(r => !usados.includes(r.url)).slice(0, todos.length - 100).map(r => c.delete(r)))
    e.source?.postMessage({ tipo: 'guardado', pronto: !!await c.match('/ponto') })
  })())
})
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== self.location.origin) return
  if (r.mode === 'navigate' && u.pathname === '/ponto') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE), corte = new AbortController(), t = setTimeout(() => corte.abort(), 5000)
      try { const x = await fetch('/ponto', { signal: corte.signal, credentials: 'same-origin' }); if (x.ok && !x.redirected) e.waitUntil(c.put('/ponto', x.clone())); return x }
      catch (erro) { const g = await c.match('/ponto'); if (g) return g; throw erro } finally { clearTimeout(t) }
    })())
  } else if (fixo(u.pathname)) {
    e.respondWith((async () => { const c = await caches.open(CACHE), g = await c.match(r); if (g) return g; const x = await fetch(r); if (x.ok) e.waitUntil(c.put(r, x.clone())); return x })())
  }
})
self.addEventListener('push', e => {
  let p = {}
  try { p = e.data ? e.data.json() : {} } catch {}
  e.waitUntil(self.registration.showNotification(p.title || 'Atlas Ponto', { body: p.body || 'Abra o ponto.', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: p.tag || 'ponto', renotify: true, requireInteraction: true, vibrate: [300, 150, 300, 150, 300], data: { href: '/ponto' } }))
})
self.addEventListener('notificationclick', e => {
  e.notification.close()
  e.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) if (new URL(c.url).pathname === '/ponto') return c.focus()
    return self.clients.openWindow('/ponto')
  })())
})
