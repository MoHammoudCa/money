// Network first, so a new version shows up as soon as it's deployed.
// The last good copy is kept for when there's no signal.
const CACHE = 'money-v1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  // The page itself is always re-checked with the server. Otherwise the browser can hold on to an old copy
  // for a few minutes after a deploy, and that copy points at files the deploy has already removed.
  const page = req.mode === 'navigate'
  e.respondWith(
    (page ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req))
      .then((res) => {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(req, copy))
        return res
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./')))
  )
})
