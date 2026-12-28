// Service Worker：讓已安裝到手機的 App 在沒有網路時仍可開啟（照片辨識仍需網路）
const CACHE = 'vocabulary-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const response = await fetch('./', { cache: 'no-store' });
      await cache.put('./', response.clone());
      const html = await response.text();
      const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
        .map((match) => new URL(match[1], self.registration.scope))
        .filter((url) => url.origin === self.location.origin);
      await cache.addAll(urls.map((url) => url.href));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// 網路優先、離線時使用快取；只處理本站檔案，絕不快取 API 請求
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const key = request.mode === 'navigate' ? './' : request;
      try {
        const response = await fetch(request);
        if (response.ok) event.waitUntil(cache.put(key, response.clone()));
        return response;
      } catch (err) {
        const cached = await cache.match(key);
        if (cached) return cached;
        throw err;
      }
    })()
  );
});
