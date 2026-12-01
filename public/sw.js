/* Service worker for the installed app.
   Keeps the app shell and its hashed assets so the PMS opens instantly from the
   home screen and still loads when the signal drops. Data never goes through
   here: /api, Firestore and every other origin stay network-only. Bump VERSION
   to drop old caches; new deploys also get picked up because navigations are
   network-first. */

const VERSION = 'nirvana-shell-v1';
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

  // Hashed build assets, icons, brand files, floor plans: cache first, fill on the way through.
  if (/^\/(assets|icons|brand|floorplans)\//.test(url.pathname) || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => undefined);
        }
        return res;
      })),
    );
  }
});
