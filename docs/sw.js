const cacheName = "invest-simulator-app-v8";
const assets = [
  "./", "./index.html", "./style.css", "./app.mjs?v=13", "./price-csv.mjs", "./simulation.mjs?v=7",
  "./manifest.webmanifest", "./manifest-en.webmanifest", "./en/", "./en/index.html", "./install.js", "./feedback.mjs?v=3", "./feedback-config.mjs?v=1", "./vendor/xlsx.mini.min.js", "./icons/icon-180.png",
  "./icons/icon-192.png", "./icons/icon-512.png", "./prices/stock.csv", "./prices/crypto.csv",
  "./prices/etf.csv", "./prices/index.csv", "./prices/us-stock.csv", "./prices/europe-stock.csv",
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});

self.addEventListener("activate", event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key =>
      key.startsWith("invest-simulator-app-") && key !== cacheName
    ).map(key => caches.delete(key)))),
    self.clients.claim(),
  ]));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (request.method !== "GET" || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(request) ??
      (request.mode === "navigate" ? await cache.match(url.pathname.startsWith(new URL("./en/", scope).pathname) ? "./en/" : "./") : Response.error());
  }));
});
