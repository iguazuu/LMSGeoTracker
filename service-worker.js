/* Agar aplikasi bisa dibuka offline (HTTPS / localhost).
   Saat online, file terbaru selalu diambil dari server; cache dipakai saat offline. */
const VERSION = 'ppg-v5';
const ASSETS = [
  './', 'index.html', 'manifest.json',
  'data/default-data.js',
  'css/style.css', 'css/dashboard.css', 'css/tasks.css', 'css/responsive.css',
  'js/utils.js', 'js/database.js', 'js/settings.js', 'js/import-export.js', 'js/tasks.js',
  'js/dashboard.js', 'js/courses.js', 'js/calendar.js', 'js/activity.js', 'js/app.js',
  'libs/lucide/icons.js', 'libs/chart/chart.umd.js', 'libs/exceljs/exceljs.min.js',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
  'assets/fonts/inter-latin-400-normal.woff2', 'assets/fonts/inter-latin-500-normal.woff2',
  'assets/fonts/inter-latin-600-normal.woff2', 'assets/fonts/inter-latin-700-normal.woff2'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('ppg-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const res = await fetch(url.href, { cache: 'no-cache' });
      if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
