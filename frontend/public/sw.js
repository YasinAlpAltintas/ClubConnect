// INC-102: ClubConnect service worker. It makes the app installable and shows the last loaded
// page when the network is gone. Pages always come from the network first, so a new deploy is
// picked up right away; scripts, styles and the API are never touched here.
// INC-82 (push notifications) will add its 'push' and 'notificationclick' handlers to this file.
const CACHE = 'clubconnect-shell-v1'

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put('/', copy))
        }
        return response
      })
      .catch(() => caches.match('/').then((cached) => cached ?? Response.error())),
  )
})
