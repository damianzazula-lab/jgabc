// Service worker: makes the site installable and usable offline.
// Answers from the cache when a file is there (and refreshes it in the background),
// otherwise from the network. js/pwa.js downloads every file listed in
// offline-files.json into the same cache, so the whole app works without a connection.
var CACHE = 'chant-tools-v3';

self.addEventListener('install', function (event) {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key != CACHE; }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method != 'GET' || new URL(request.url).origin != self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(function (cache) {
    return cache.match(request, { ignoreSearch: true }).then(function (cached) {
      var fromNetwork = fetch(request).then(function (response) {
        if (response && response.ok) cache.put(request, response.clone());
        return response;
      });
      if (cached) {
        event.waitUntil(fromNetwork.catch(function () {}));
        return cached;
      }
      return fromNetwork;
    });
  }));
});
