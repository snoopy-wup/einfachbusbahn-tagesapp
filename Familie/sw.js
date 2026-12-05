/* Merkt sich die Start-Seite, damit sie auch ohne Internet am iPhone aufgeht und sagt, was fehlt. Nur diese Dateien. */
'use strict';
const NAME = 'familie-start-1';
const FILES = ['./', 'index.html', 'start.js', 'icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('familie-start-') && k !== NAME).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(NAME);
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
      const fresh = await fetch(e.request.url, { cache: 'no-cache', signal: ctl.signal });
      clearTimeout(t);
      if (fresh.ok) cache.put(e.request, fresh.clone());
      return fresh;
    } catch (err) {
      const old = await cache.match(e.request, { ignoreSearch: true });
      if (old) return old;
      throw err;
    }
  })());
});
