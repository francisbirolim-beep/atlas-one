// Avisos do Atlas Ponto. Separado do /sw.js: cuida só das telas em /ponto e não guarda páginas.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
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
