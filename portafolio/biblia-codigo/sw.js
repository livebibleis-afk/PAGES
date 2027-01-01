/* Caches the shell and any chapter already fetched so a later visit
   does not wait on the network. Chapter files are public-domain RVR 1909.
   sw.js itself is not cached here, so a published update can still install. */
const CACHE = 'biblia-codigo-v1';
const SHELL = [
  './',
  './manifest.webmanifest',
  './favicon.png',
  './icon-192.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL).catch(function () {});
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE ? null : caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;
  /* The HTML is refreshed in the background so a published page can update.
     Chapters, icons and the manifest stay cached: the text does not change
     unless CACHE above is renamed. */
  if (req.destination === 'document') event.respondWith(staleWhileRevalidate(event, req));
  else event.respondWith(cacheFirst(req));
});

function putIfOk(cache, req, res) {
  if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
  return res;
}

function cacheFirst(req) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) { return putIfOk(cache, req, res); });
    });
  });
}

function staleWhileRevalidate(event, req) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(req).then(function (cached) {
      var update = fetch(req).then(function (res) {
        return putIfOk(cache, req, res);
      }).catch(function () { return null; });
      if (cached) {
        event.waitUntil(update);
        return cached;
      }
      return update.then(function (res) {
        if (res) return res;
        return new Response('Sin conexión y sin copia guardada.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      });
    });
  });
}
