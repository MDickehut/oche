// Bei jeder Änderung an der App VERSION erhöhen, sonst behält das iPad den alten Stand.
const VERSION = '1.0.0';
const CACHE = 'oche-' + VERSION;
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/sofia-sans.woff2', 'fonts/sofia-sans-xcond.woff2',
  'voice/caller.json', 'voice/caller.bin', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['app', 'board', 'bot', 'checkout', 'engine', 'modes', 'sound', 'stats', 'store'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('oche-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => await c.match(e.request, { ignoreSearch: true })
    ?? (e.request.mode === 'navigate' ? await c.match('index.html') : null) ?? fetch(e.request)));
});
