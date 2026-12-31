// Lightweight network-only service worker for NarsiTechSolutions PWA.
// No caching: API calls, auth, and OTP flows always go to the network.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Network-only passthrough (no cache). Keeps OTP/API requests fresh.
  if (event.request.method !== 'GET') {
    event.respondWith(fetch(event.request));
    return;
  }
  event.respondWith(fetch(event.request));
});