const CACHE_NAME = 'hongtian-pwa-v1';
const APP_SHELL = [
  '/',
  '/index.html',
  '/style.css',
  '/app.js',
  '/manifest.webmanifest',
  '/icon.png',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache authenticated/API/LINE/order data. The app must always see
  // the newest key and property state when it is online.
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/line/') ||
    url.pathname.startsWith('/order/') ||
    url.pathname.startsWith('/borrow/')
  ) return;

  // Network-first prevents an installed app from getting stuck on an old UI.
  // The cache is only an offline fallback for the app shell/static assets.
  event.respondWith(
    fetch(request)
      .then(response => {
        if (response && response.ok && APP_SHELL.includes(url.pathname)) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(url.pathname, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(url.pathname);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          return (await caches.match('/')) || (await caches.match('/index.html'));
        }
        throw new Error('offline');
      })
  );
});
