const CACHE_NAME = 'pme-shell-v1.1.0';
const APP_SHELL = ['./', './index.html', './src/main.js', './src/app.js', './src/styles.css', './src/core/utils.js', './src/core/metadata.js', './src/core/markdown.js', './src/core/citations.js', './src/core/footnotes.js', './src/core/math.js', './src/core/history.js', './src/core/storage.js', './src/core/backup.js', './src/core/settings.js', './src/project-config.js', './manifest.webmanifest', './icon.svg', './README.md', './LICENSE'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('pme-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    if (response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)); }
    return response;
  }).catch(() => caches.match('./index.html'))));
});
