const scope = self.registration.scope;
const prefix = 'gestione-personale:' + scope + ':';
const cacheName = prefix + '1.3';
const resources = [
  'index.html', 'stile.css', 'app.mjs', 'modello.mjs', 'archivio.mjs',
  'manifest.webmanifest', 'icona-192.png', 'icona-512.png',
].map(path => new URL(path, scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(resources.map(url => new Request(url, { cache: 'reload' })))
  ));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const cleanUrl = new URL(request.url);
  cleanUrl.search = '';
  const isStart = request.mode === 'navigate' && (cleanUrl.href === scope || cleanUrl.href === resources[0]);
  const resource = isStart ? resources[0] : cleanUrl.href;
  if (!resources.includes(resource)) return;
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(resource)) || fetch(request)));
});
