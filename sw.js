// Кэш, чтобы приложение открывалось без интернета (например, в зале).
const CACHE = 'trenirovki-v10';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(CORE.map(url => new Request(url, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('trenirovki-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function loadApp(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request, {cache: 'no-cache'});
    if (response.ok) {
      await cache.put('./index.html', response.clone()).catch(() => {});
      return response;
    }
    return await cache.match('./index.html') || response;
  } catch {
    return await cache.match('./index.html') || Response.error();
  }
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.url.includes('openfoodfacts')) return; // база продуктов — всегда из сети
  const url = new URL(e.request.url);
  const scope = self.registration.scope;
  if (e.request.mode === 'navigate' && (url.origin + url.pathname === scope || url.origin + url.pathname === scope + 'index.html')) {
    e.respondWith(loadApp(e.request));
    return;
  }
  // Остальные ресурсы открываем из кэша и обновляем в фоне.
  e.respondWith(caches.match(e.request).then(cached => {
    const net = fetch(e.request).then(res => {
      if (res && (res.ok || res.type === 'opaque')) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => cached);
    return cached || net;
  }));
});
