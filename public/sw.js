// Offline support: the app and every picture you have already seen keep working without internet.
const CACHE = "startales-v2";
const SHELL = ["./", "index.html", "style.css", "app.js", "cards.json", "cards-es.json", "manifest.webmanifest", "icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;

  const save = (response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return response;
  };

  if (url.pathname.includes("/img/")) {
    // Pictures never change: use the saved copy first.
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then(save)));
  } else {
    // Everything else: try the internet first so updates show up, fall back to the saved copy.
    event.respondWith(
      fetch(request).then(save).catch(() => caches.match(request, { ignoreSearch: true }))
    );
  }
});
