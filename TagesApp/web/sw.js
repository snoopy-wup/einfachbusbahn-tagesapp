/* Damit die App auch ohne Verbindung zum PC startet: immer zuerst frisch laden, sonst die gemerkte Fassung.
   Nur die Dateien der App; Daten merkt sich die App selbst. Läuft nur über https (oder auf localhost). */
'use strict';
const NAME = 'tagesapp-1';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'common.js', 'news.js', 'etf.js', 'tv.js', 'manifest.webmanifest',
  'icon-180.png', 'icon-192.png', 'vrr/config.js', 'vrr/ui.js','vrr/ui.css', 'vrr/vrr-api.js', 'vrr/vrr.js', 'vrr/vrr.css'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('tagesapp-') && k !== NAME).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const base = new URL('./', self.location).pathname;
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith(base + 'api/') || url.pathname.startsWith(base + 'einfachbusbahn')) return;
  e.respondWith((async () => {
    const cache = await caches.open(NAME);
    try {
      const fresh = await fetch(e.request);
      if (fresh.ok) cache.put(e.request, fresh.clone());
      return fresh;
    } catch (err) {
      const old = await cache.match(e.request, { ignoreSearch: true });
      if (old) return old;
      throw err;
    }
  })());
});
