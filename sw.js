// EMFstudy service worker: network first (updates show at once), cache as the offline fallback.
// Bump VERSION to drop every old cache on the next activation.
var VERSION = "emfstudy-v10";
var EXTRA = ["assets/icone-180.png", "assets/icone-192.png", "assets/icone-512.png", "assets/icone-maskable-512.png",
  "assets/fonts/rubik-latin.woff2", "assets/fonts/rubik-latin-ext.woff2"]; // fonts are referenced from css/app.css, not from index.html

function abs(path) { return new URL(path, self.registration.scope).href; }

self.addEventListener("install", function (event) {
  event.waitUntil((async function () {
    var cache = await caches.open(VERSION);
    var html = await (await fetch(abs("index.html"), { cache: "reload" })).text();
    var paths = ["./", "index.html"].concat(EXTRA);
    var re = /(?:href|src)="([^"]+)"/g, m;
    while ((m = re.exec(html))) {
      // Local files only: skip http(s):, //cdn, #anchors, data:, mailto:...
      if (!/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(m[1])) paths.push(m[1]);
    }
    // One missing file must not block the install.
    await Promise.all(paths.map(function (p) {
      return fetch(abs(p), { cache: "reload" }).then(function (r) {
        if (r.ok) return cache.put(abs(p), r);
      }).catch(function () {});
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", function (event) {
  event.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async function () {
    try {
      // fetch(req) keeps the navigation's redirect mode (a followed redirect would be refused for a page load).
      var res = await fetch(req, { cache: "no-cache" });
      if (res.ok) { var copy = res.clone(); event.waitUntil(caches.open(VERSION).then(function (c) { return c.put(req, copy); }).catch(function () {})); }
      return res;
    } catch (e) {
      var hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === "navigate") { hit = await caches.match(abs("index.html")); if (hit) return hit; }
      throw e;
    }
  })());
});
