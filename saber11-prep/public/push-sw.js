// Notificaciones push de "Mi curso" (lo carga el service worker de la app, ver vite.config.js → importScripts).
self.addEventListener('push', (e) => {
  let d = { titulo: 'Mi curso', cuerpo: '', url: '/icfes/#/curso?s=tareas' }
  try { d = { ...d, ...e.data.json() } } catch { d.cuerpo = e.data?.text() ?? '' }
  const icono = self.registration.scope + 'icono.svg'
  e.waitUntil(self.registration.showNotification(d.titulo, { body: d.cuerpo, icon: icono, badge: icono, data: { url: d.url }, tag: d.tag }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = e.notification.data?.url ?? self.registration.scope
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => 'focus' in x); if (c) { c.navigate(url); return c.focus() } return self.clients.openWindow(url)
  }))
})
