/* YardScout service worker — instant launches + works offline in the yard.
   Strategy: network-first with cache fallback for everything same-origin, so the
   app is always fresh when online but still opens (with the last-seen inventory)
   when cell signal dies between the rows of cars. */

const CACHE = 'jh-v227';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './data.js',
  './assets/badge-app-store.svg',
  './assets/badge-google-play.png',
  './app.js',
  './forecast.js',
  './api.js',
  './privacy.html',
  './terms.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Only clean up old SHELL caches (jh-v*). The app owns 'jh-data-v1'
      // (inventory cache-first storage) — deleting it here would silently
      // undo the app's put on every SW update/first install.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('jh-v') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // The big inventory file is managed by the app itself (Cache API,
  // cache-first + background revalidate in app.js) — network-first here would
  // make every repeat visit wait on the full ~37MB download and store a
  // duplicate copy.
  if (url.pathname.endsWith('/data/inventory_live.json')) return;
  // Same for the radius-first shards (data/inv/): app.js keeps them in its
  // own jh-data store, versioned per scan (?v=<scrapedAt>). Network-first
  // here would cache a copy of every scan's shards under its own URL.
  // Never precached either — which shards a user needs depends on where
  // they are.
  if (url.pathname.includes('/data/inv/')) return;
  e.respondWith(
    fetch(e.request)
      .then((resp) => {
        if (resp.ok) {
          const clone = resp.clone();
          caches.open(CACHE).then((c) => c.put(e.request, clone));
        }
        return resp;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

/* ===== Web Push (watchlist alerts) =====
 * Payloads are JSON {title, body, url, scan?, cars?} encrypted end-to-end by
 * the backend (backend/src/push.js) — the push service in the middle can't
 * read them. scan + cars (2026-12-01): the scan the alerted cars are from and
 * the cars themselves; the page fetches that scan past the caches and shows
 * the car from the push until its list has it (app.js ALERT ARRIVAL). */
self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (err) { data = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(data.title || 'YardScout', {
    body: data.body || 'A watched car just hit the yard.',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: 'yardscout-alert',      // collapse repeats into one banner
    data: { url: data.url || './', scan: data.scan || null, cars: Array.isArray(data.cars) ? data.cars : null },
  }));
});

/* A new window can only be given a url: the scan and the cars ride in its
 * hash after #alert=<id> (&scan=, &ac= as JSON), which app.js reads once
 * and clears. Pages from before jh-v227 read only the #alert= part. */
function alertUrl(target, d) {
  if (!/#alert=[^&]+/.test(target)) return target;
  let u = target;
  if (d.scan) u += '&scan=' + encodeURIComponent(String(d.scan));
  if (Array.isArray(d.cars) && d.cars.length) u += '&ac=' + encodeURIComponent(JSON.stringify(d.cars));
  return u;
}

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  const target = new URL(d.url || './', self.location.href).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope) && 'focus' in w) {
        // Tell the already-open app which car the alert was about — it
        // refetches fresh inventory and focuses the card (app.js
        // 'open-alert' handler). Navigating instead would reload the app.
        w.postMessage({ type: 'open-alert', url: target, scan: d.scan || null, cars: d.cars || null });
        return w.focus();
      }
    }
    return clients.openWindow(alertUrl(target, d));
  }));
});
