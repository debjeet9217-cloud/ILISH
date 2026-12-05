/**
 * Service Worker — ILISH Taste of Bengal
 * Offline Caching, Runtime Image Caching & PWA Support
 */

const CACHE_NAME = 'ilish-bengal-v47';
const IMAGE_CACHE_NAME = 'ilish-images-v4';

const STATIC_ASSETS = [
  './',
  'index.html',
  'menu.html',
  'reservation.html',
  'FONT/style.css',
  'CSS/style.css',
  'CSS/menu.css',
  'CSS/reservation.css',
  'CSS/booking-pass.css',
  'CSS/dish-modal.css',
  'JS/main.js',
  'JS/reservation.js',
  'JS/booking-pass.js',
  'JS/dish-modal.js',
  'IMAGES/logo.webp',
  'IMAGES/alpona.webp',
  'IMAGES/sig_doi_ilish.webp',
  'IMAGES/sig_chingri_malaikari.webp',
  'IMAGES/sig_ilish_macher_jhol.webp',
  'IMAGES/sig_ilish_kalia.webp',
  'manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((k) => {
          if (k !== CACHE_NAME && k !== IMAGE_CACHE_NAME) return caches.delete(k);
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Runtime Image Caching (Cache-First strategy for images)
  if (event.request.destination === 'image' || url.pathname.includes('/IMAGES/')) {
    event.respondWith(
      caches.open(IMAGE_CACHE_NAME).then(async (cache) => {
        const cachedResponse = await cache.match(event.request);
        if (cachedResponse) return cachedResponse;

        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse && networkResponse.status === 200) {
            cache.put(event.request, networkResponse.clone());
          }
          return networkResponse;
        } catch (err) {
          // Fallback to static cached placeholder if available
          return cache.match('IMAGES/alpona.webp') || Response.error();
        }
      })
    );
    return;
  }

  // HTML Navigation Requests: Network-First (CRIT-06 fix)
  const isHtml = event.request.mode === 'navigate' || 
                 (event.request.headers.get('accept') && event.request.headers.get('accept').includes('text/html'));

  if (isHtml) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseToCache));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(event.request).then((cached) => cached || caches.match('index.html'));
        })
    );
    return;
  }

  // Stale-While-Revalidate strategy for static app assets (CSS, JS, Fonts)
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        // Return cached while fetching update in background
        fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, networkResponse);
            });
          }
        }).catch(() => {});
        return cachedResponse;
      }

      return fetch(event.request).then((networkResponse) => {
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
          return networkResponse;
        }
        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache);
        });
        return networkResponse;
      }).catch(() => {
        // Fallback for HTML documents
        if (event.request.headers.get('accept') && event.request.headers.get('accept').includes('text/html')) {
          return caches.match('index.html');
        }
      });
    })
  );
});
