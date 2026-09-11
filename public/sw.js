// Service worker — caches ONLY hashed static assets. Page navigations, RSC
// payloads, and API calls always go straight to the network, so the app can
// never serve a stale or wrong page (previously the offline fallback to "/"
// bounced every tab to the dashboard).
const CACHE = 'faith-hub-v3';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isHashedStatic(url) {
  return url.pathname.startsWith('/_next/static/') ||
    /\.(?:js|css|woff2?|png|jpe?g|svg|gif|webp|ico)$/.test(url.pathname);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Let navigations, RSC fetches, and API requests hit the network untouched.
  if (req.mode === 'navigate' || req.headers.get('RSC') || url.pathname.startsWith('/api/')) {
    return;
  }

  // Static assets only: cache-first (they're content-hashed, so always fresh).
  if (isHashedStatic(url)) {
    e.respondWith(
      caches.match(req).then(cached => cached || fetch(req).then(res => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(req, clone));
        }
        return res;
      }))
    );
  }
});
