/* Damit die App auch bei schlechtem Empfang startet: immer zuerst frisch laden, sonst die gemerkte Fassung.
   Nur die Dateien der App; Daten merkt sich die App selbst. Läuft nur über https (oder auf localhost). */
'use strict';
const NAME = 'tagesapp-4';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'common.js', 'quellen.js', 'nachrichten.js', 'tv-sender.js', 'daten.js', 'news.js', 'etf.js', 'tv.js',
  'bezahlsender.txt', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', '../EinfachBusBahn/config.js', '../EinfachBusBahn/ui.js',
  '../EinfachBusBahn/ui.css', '../EinfachBusBahn/vrr-api.js', '../EinfachBusBahn/vrr.js', '../EinfachBusBahn/vrr.css'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('tagesapp-') && k !== NAME).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(NAME);
    try {
      const fresh = await fetch(e.request.url, { cache: 'no-cache' });
      if (fresh.ok) cache.put(e.request, fresh.clone());
      return fresh;
    } catch (err) {
      const old = await cache.match(e.request, { ignoreSearch: true });
      if (old) return old;
      throw err;
    }
  })());
});
