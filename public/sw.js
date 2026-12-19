/**
 * NimePulse Service Worker - Mobile Native PWA & Push Notifications Engine
 */

const CACHE_NAME = 'nimepulse-v4';
const OFFLINE_URL = '/offline.html';
const STATIC_ASSETS = [
  '/',
  OFFLINE_URL,
  '/manifest.json',
  '/logo-full.png',
  '/logo-icon.png',
  '/icon-192x192.png',
  '/icon-512x512.png',
  '/favicon-32x32.png',
  '/notification-badge.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('[SW] Cache prefetch warning:', err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Network-first navigation with offline fallback, Cache-first for static icons
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Ignore non-GET, non-HTTP, or cross-origin image/CDN requests (handled natively by browser)
  if (event.request.method !== 'GET' || !url.protocol.startsWith('http') || url.origin !== self.location.origin) {
    return;
  }

  // Page navigations: network first with branded offline fallback page
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(async () => {
        const cached = await caches.match(OFFLINE_URL);
        return cached || Response.error();
      })
    );
    return;
  }

  // Static images and icons: cache first with network fallback
  if (url.pathname.match(/\.(png|jpg|jpeg|svg|ico|webp)$/)) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        });
      })
    );
    return;
  }
});

// Mobile Push Notifications handler
self.addEventListener('push', (event) => {
  let data = {
    title: 'NimePulse Broadcast Radar',
    body: 'A tracked anime has a new schedule update!',
    url: '/schedule'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        data = {
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.slice(0, 120) : data.title,
          body: typeof parsed.body === 'string' ? parsed.body.slice(0, 300) : data.body,
          url: typeof parsed.url === 'string' ? parsed.url : data.url
        };
      }
    } catch {
      data.body = String(event.data.text() || data.body).slice(0, 300);
    }
  }

  const options = {
    body: data.body,
    icon: '/icon-192x192.png',
    badge: '/notification-badge.png',
    vibrate: [200, 100, 200],
    data: {
      url: data.url || '/schedule'
    },
    actions: [
      { action: 'open', title: 'Open Radar' }
    ]
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

// Notification click event handler (opens app directly on mobile device)
function resolveSafeNotificationUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.startsWith('/') || rawUrl.startsWith('//') || rawUrl.startsWith('/\\')) {
    return '/schedule';
  }
  for (let i = 0; i < rawUrl.length; i++) {
    const code = rawUrl.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) {
      return '/schedule';
    }
  }
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    if (parsed.origin !== self.location.origin) {
      return '/schedule';
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/schedule';
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification.data && event.notification.data.url;
  const targetUrl = resolveSafeNotificationUrl(rawUrl);

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      // If a window is already open, focus it and navigate
      for (const client of windowClients) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      // Otherwise open a new window
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
