const CACHE_NAME = 'pro-planner-v20';
const ASSETS = [
  './',
  './index.html',
  './index.html?app=new',
  './style.css?v=20',
  './app.js?v=20',
  './manifest.json',
  './icon.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (e) => {
  console.log('[Service Worker] Installing New Version:', CACHE_NAME);
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(ASSETS.map((asset) => cache.add(asset)));
    })
  );
});

self.addEventListener('activate', (e) => {
  console.log('[Service Worker] Activating & Cleaning Old Caches...');
  e.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(keyList.map((key) => {
        if (key !== CACHE_NAME) {
          console.log('[Service Worker] Removing old cache:', key);
          return caches.delete(key);
        }
      }));
    })
  );
  return self.clients.claim();
});

function isFreshAppAsset(request, requestUrl) {
  if (requestUrl.origin !== self.location.origin) return false;
  if (request.mode === 'navigate') return true;
  return /\.(?:html|css|js)$/i.test(requestUrl.pathname) || requestUrl.pathname.endsWith('/');
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const requestUrl = new URL(e.request.url);
  if (!['http:', 'https:'].includes(requestUrl.protocol)) return;

  // Network-first for HTML, CSS, and JS so updates appear on the very first load
  // while still falling back to cache automatically when offline.
  if (isFreshAppAsset(e.request, requestUrl)) {
    e.respondWith(
      fetch(e.request, { cache: 'no-cache' }).then((networkResponse) => {
        if (networkResponse && networkResponse.ok) {
          const responseClone = networkResponse.clone();
          const cacheKey = e.request.mode === 'navigate' ? './index.html' : e.request;
          caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, responseClone));
        }
        return networkResponse;
      }).catch(() => {
        if (e.request.mode === 'navigate') return caches.match('./index.html');
        return caches.match(e.request)
          .then((res) => res || caches.match(e.request, { ignoreSearch: true }))
          .then((res) => res || new Response('', { status: 504, statusText: 'Offline' }));
      })
    );
    return;
  }

  // Cache-first for static images, manifest, and external resources.
  e.respondWith(
    caches.match(e.request).then((response) => {
      if (response) return response;

      return fetch(e.request).then((networkResponse) => {
        if (networkResponse && networkResponse.ok && requestUrl.origin === self.location.origin) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(e.request, responseClone));
        }
        return networkResponse;
      }).catch(() => new Response('', { status: 504, statusText: 'Offline' }));
    })
  );
});
