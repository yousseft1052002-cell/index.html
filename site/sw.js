/* Keeps the app itself on the device, so it opens with no internet and your downloads play.
   Music and covers always come straight from their own services, and accounts from the server. Change VERSION when you change any file. */
const VERSION = 'laffa-7';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/fonts.css', 'css/app.css', 'css/more.css', ...['old', 'data', 'radio', 'util', 'words', 'site', 'key', 'sky', 'safe', 'cat', 'api', 'files', 'level', 'player', 'me', 'ads', 'deck', 'views', 'tops', 'air', 'plus', 'help', 'gate', 'move', 'app'].map(f => `js/${f}.js`), 'icons/favicon.png', 'icons/icon-192.png', 'icons/icon-512.png', ...['lalezar-latin-400', 'lalezar-latin-ext-400', 'lalezar-arabic-400', 'readex-pro-latin-wght', 'readex-pro-latin-ext-wght', 'readex-pro-arabic-wght'].map(f => `fonts/${f}-normal.woff2`)];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSION && x.startsWith('laffa-')).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || /\/(api|c1|admin)(\/|$)/.test(u.pathname)) return;   // accounts, the admin page and the song list are only useful online
  /* the network first, so an update shows up right away; the saved copy when there's no connection */
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)) } return r }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
