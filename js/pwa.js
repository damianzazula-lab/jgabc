// Registers the service worker (sw.js) and downloads the whole app for offline use.
// The list of files is offline-files.json; progress is shown in a small badge.
(function () {
  if (!('serviceWorker' in navigator) || !window.caches || !/^https?:$/.test(location.protocol)) return;
  var CACHE = 'chant-tools-v3'; // same name as in sw.js
  var badge = null;

  function show(text, done) {
    if (!badge) {
      badge = document.createElement('div');
      badge.className = 'hide-print';
      badge.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:4000;padding:5px 10px;border-radius:6px;' +
        'background:#2b2b2b;color:#fff;font:13px sans-serif;opacity:.9';
      document.body.appendChild(badge);
    }
    badge.textContent = text;
    if (done) setTimeout(function () { if (badge) { badge.parentNode.removeChild(badge); badge = null; } }, 6000);
  }

  function download() {
    return fetch('offline-files.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (files) {
      return caches.open(CACHE).then(function (cache) {
        return cache.keys().then(function (keys) {
          var have = {};
          keys.forEach(function (request) { have[request.url] = true; });
          var todo = files.filter(function (file) { return !have[new URL(file, location.href).href]; });
          if (!todo.length) return;
          var total = files.length, count = total - todo.length, failed = 0, next = 0;
          function worker() {
            if (next >= todo.length) return Promise.resolve();
            var file = todo[next++];
            return cache.add(file).catch(function () { ++failed; }).then(function () {
              ++count;
              if (count % 20 == 0) show('Offline: pobieranie ' + count + ' / ' + total);
              return worker();
            });
          }
          show('Offline: pobieranie ' + count + ' / ' + total);
          var workers = [];
          for (var i = 0; i < 6; ++i) workers.push(worker());
          return Promise.all(workers).then(function () {
            show(failed ? 'Offline: brakuje ' + failed + ' plików, uruchom ponownie z siecią' : 'Offline: gotowe, aplikacja działa bez sieci', true);
          });
        });
      });
    });
  }

  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').then(function () {
      return navigator.serviceWorker.ready;
    }).then(function () {
      if (navigator.onLine !== false) setTimeout(function () { download().catch(function () {}); }, 3000);
    }).catch(function () {});
  });
})();
