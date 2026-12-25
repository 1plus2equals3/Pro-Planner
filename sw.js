const CACHE_NAME = 'pro-planner-v21';
const ASSETS = [
  './',
  './index.html',
  './index.html?app=new',
  './style.css?v=21',
  './app.js?v=21',
  './manifest.json',
  './icon.png',
  './icon-192.png',
  './icon-512.png'
];

const scheduledTimers = new Map();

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

async function cancelScheduledTag(tag) {
  if (scheduledTimers.has(tag)) {
    clearTimeout(scheduledTimers.get(tag));
    scheduledTimers.delete(tag);
  }
  try {
    const notifications = await self.registration.getNotifications({ tag, includeTriggered: true });
    notifications.forEach((n) => n.close());
  } catch (err) {
    try {
      const notifications = await self.registration.getNotifications({ tag });
      notifications.forEach((n) => n.close());
    } catch (_) {}
  }
}

async function scheduleNotification({ tag, triggerAt, title, body }) {
  await cancelScheduledTag(tag);
  const delay = triggerAt - Date.now();
  if (delay < -60000) return;

  const options = {
    body: body || '',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag,
    renotify: true,
    requireInteraction: true,
    vibrate: [280, 120, 280, 120, 420],
    data: { url: './index.html?app=new', tag }
  };

  // Use OS-level Notification Triggers API when available (survives closed app).
  if (delay > 0 && typeof self.TimestampTrigger === 'function') {
    try {
      await self.registration.showNotification(title, {
        ...options,
        showTrigger: new self.TimestampTrigger(triggerAt)
      });
      return;
    } catch (_) {}
  }

  // Fallback in-SW timer while the service worker stays alive.
  const fire = () => {
    scheduledTimers.delete(tag);
    self.registration.showNotification(title, options).catch(() => {});
  };
  if (delay <= 0) {
    fire();
  } else if (delay <= 2147483647) {
    scheduledTimers.set(tag, setTimeout(fire, delay));
  }
}

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SCHEDULE_TIMER' && data.triggerAt) {
    event.waitUntil(scheduleNotification({
      tag: data.tag || 'pro-planner-timer',
      triggerAt: Number(data.triggerAt),
      title: data.title || 'Timer finished',
      body: data.body || ''
    }));
  } else if (data.type === 'CANCEL_TIMER') {
    event.waitUntil(cancelScheduledTag(data.tag || 'pro-planner-timer'));
  } else if (data.type === 'SCHEDULE_REMINDER' && data.id && data.triggerAt) {
    event.waitUntil(scheduleNotification({
      tag: `pro-planner-rem-${data.id}`,
      triggerAt: Number(data.triggerAt),
      title: data.title || 'Reminder',
      body: data.body || ''
    }));
  } else if (data.type === 'CANCEL_REMINDER' && data.id) {
    event.waitUntil(cancelScheduledTag(`pro-planner-rem-${data.id}`));
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './index.html?app=new';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});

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
