const PACKAGE_MANIFEST = './package.json';
let cacheNamePromise;

async function resolveCacheName() {
  let manifest;
  try {
    const response = await fetch(PACKAGE_MANIFEST, { cache: 'no-store' });
    if (response.ok) manifest = await response.json();
  } catch { /* Use the cached manifest when offline. */ }
  if (!manifest?.version) {
    const cached = await caches.match(PACKAGE_MANIFEST);
    if (cached) manifest = await cached.json();
  }
  if (typeof manifest?.version !== 'string' || !manifest.version) {
    throw new Error('Unable to determine the application version for the service-worker cache.');
  }
  return `pme-shell-v${manifest.version}`;
}

function getCacheName() {
  cacheNamePromise ||= resolveCacheName();
  return cacheNamePromise;
}
const APP_SHELL = [
  "./",
  "./package.json",
  "./index.html",
  "./src/main.js",
  "./src/app.js",
  "./src/styles.css",
  "./src/core/utils.js",
  "./src/core/metadata.js",
  "./src/core/metadata-fields.js",
  "./src/core/export-formats.js",
  "./src/core/pandoc-export.js",
  "./src/core/markdown.js",
  "./src/core/citations.js",
  "./src/core/citation-edit.js",
  "./src/core/dom-insertion.js",
  "./src/core/editor-format.js",
  "./src/core/heading-ids.js",
  "./src/core/section-numbering.js",
  "./src/core/csl-catalog.js",
  "./src/core/footnotes.js",
  "./src/core/math.js",
  "./src/core/history.js",
  "./src/core/storage.js",
  "./src/core/backup.js",
  "./src/core/settings.js",
  "./src/project-config.js",
  "./vendor/pandoc/core.js",
  "./manifest.webmanifest",
  "./icon.svg",
  "./README.md",
  "./LICENSE",
  "./THIRD_PARTY_NOTICES.md",
  "./vendor/mathjax/es5/tex-chtml-full.js",
  "./vendor/mathjax/es5/input/tex/extensions/physics.js",
  "./vendor/mathjax/es5/output/chtml/fonts/tex.js",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_AMS-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Calligraphic-Bold.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Calligraphic-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Fraktur-Bold.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Fraktur-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Main-Bold.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Main-Italic.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Main-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Math-BoldItalic.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Math-Italic.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Math-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_SansSerif-Bold.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_SansSerif-Italic.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_SansSerif-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Script-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Size1-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Size2-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Size3-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Size4-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Typewriter-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Vector-Bold.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Vector-Regular.woff",
  "./vendor/mathjax/es5/output/chtml/fonts/woff-v2/MathJax_Zero.woff",
];

self.addEventListener('install', event => {
  // Cache entries individually so a missing/renamed optional asset does not
  // prevent the new worker from installing and leave the old shell active.
  event.waitUntil((async () => {
    const cache = await caches.open(await getCacheName());
    await Promise.allSettled(APP_SHELL.map(path => cache.add(path)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cacheName = await getCacheName();
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('pme-shell-') && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const isNavigation = event.request.mode === 'navigate' || url.pathname.endsWith('/');
  // Network-first for navigations and app code prevents ordinary reloads from
  // serving an out-of-date HTML/JS combination. Offline still falls back to
  // the current shell. Other resources use network-first too, with a cached
  // fallback, so a deployed update is picked up without a hard reload.
  event.respondWith((async () => {
    try {
      const response = await fetch(event.request);
      if (response.ok) {
        const copy = response.clone();
        const cache = await caches.open(await getCacheName());
        await cache.put(event.request, copy);
        if (isNavigation) await cache.put('./index.html', response.clone());
      }
      return response;
    } catch {
      const cached = await caches.match(event.request, { ignoreSearch: true });
      if (cached) return cached;
      if (isNavigation) return (await caches.match('./index.html')) || (await caches.match('./'));
      return new Response('Offline resource unavailable', { status: 503, statusText: 'Offline' });
    }
  })());
});
