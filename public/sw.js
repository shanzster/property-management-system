/* Service worker for the installed app.
   Keeps the app shell and its hashed assets so the PMS opens instantly from the
   home screen and still loads when the signal drops. Data never goes through
   here: /api, Firestore and every other origin stay network-only. Bump VERSION
   to drop old caches; new deploys also get picked up because navigations are
   network-first. */

const VERSION = 'nirvana-shell-v3'; // v3: push notifications. v2: icons and manifest went network-first (v1 kept the Dec 1 lettermark icons forever)
const SHELL = ['/pms', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(SHELL)).catch(() => undefined).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Firestore, fonts, Cloudinary: untouched
  if (url.pathname.startsWith('/api/')) return; // live data is never cached

  // App navigations: fresh when online, the cached shell when not.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put('/pms', copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match('/pms').then((hit) => hit ?? Response.error())),
    );
    return;
  }

  // Only cache a real file: a 200 whose body is not the SPA's index.html (the host rewrites unknown
  // paths to it with a 200, so a missing icon used to be cached as a page, forever).
  const cacheable = (res) => res.ok && !/text\/html/i.test(res.headers.get('content-type') || '');
  const store = (res) => {
    if (cacheable(res)) { const copy = res.clone(); caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => undefined); }
    return res;
  };

  // Icons and the manifest change under the same names: network first, cache only when offline.
  if (url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(fetch(request).then(store).catch(() => caches.match(request).then((hit) => hit ?? Response.error())));
    return;
  }

  // Hashed build assets, brand files, floor plans: cache first, fill on the way through.
  if (/^\/(assets|brand|floorplans)\//.test(url.pathname)) {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then(store)));
  }
});

/* Push notifications (server/push.mjs sends them): a due post, a result, a test.
   Shown even when no PMS tab is open; tapping one opens the post. */
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'Nirvana', body: event.data ? event.data.text() : '' }; }
  const title = data.title || 'Nirvana';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    requireInteraction: Boolean(data.requireInteraction),
    vibrate: [120, 60, 120],
    data: { url: data.url || '/pms' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data && event.notification.data.url ? event.notification.data.url : '/pms';
  const url = /^https?:/.test(target) ? target : self.location.origin + target;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const same = wins.find((w) => w.url.startsWith(self.location.origin));
      if (same && 'navigate' in same && !/^https?:/.test(target)) return same.navigate(url).then((w) => w && w.focus());
      if (same && /^https?:/.test(target)) { same.focus(); return self.clients.openWindow(url); }
      return self.clients.openWindow(url);
    }),
  );
});
