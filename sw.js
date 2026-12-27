/* Keeps the app itself on the device, so it opens with no internet and your downloads play.
   Music and covers always come straight from their own services. Change VERSION when you change any file. */
const VERSION = 'laffa-5';
const FILES = ['./', 'index.html', 'old.html', 'privacy.html', 'manifest.webmanifest', 'css/fonts.css', 'css/app.css', 'js/data.js', 'js/radio.js', 'js/util.js', 'js/full.js', 'js/sky.js', 'js/safe.js', 'js/api.js', 'js/files.js', 'js/level.js', 'js/player.js', 'js/deck.js', 'js/views.js', 'js/air.js', 'js/app.js', 'icons/favicon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/lalezar-latin-400-normal.woff2', 'fonts/lalezar-latin-ext-400-normal.woff2', 'fonts/lalezar-arabic-400-normal.woff2', 'fonts/readex-pro-latin-wght-normal.woff2', 'fonts/readex-pro-latin-ext-wght-normal.woff2', 'fonts/readex-pro-arabic-wght-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSION && x.startsWith('laffa-')).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/full/')) return;   // the song lists are only useful online
  /* the network first, so an update shows up right away; the saved copy when there's no connection */
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)) } return r }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
