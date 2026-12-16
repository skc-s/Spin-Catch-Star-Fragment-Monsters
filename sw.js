// Minimal offline cache for the static PWA build.
// Navigations: network first (3s timeout, then cache) so updates land
// and a stalled network never hangs the page load; assets: cache first.
// Bump VERSION to invalidate.
const VERSION = "hoshimon-v43";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) =>
      // Tolerate missing files (e.g. icons not uploaded yet) so one
      // 404 does not fail the whole install.
      Promise.all(
        ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"].map((url) =>
          cache.add(url).catch(() => {}),
        ),
      ),
    ),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => cached);
      if (request.mode === "navigate") {
        // Network first with a short timeout: if the network stalls,
        // fall back to the cache instead of hanging the page load.
        const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), 3000));
        return Promise.race([network.then((r) => r || cached), timeout]);
      }
      // Assets: cache first.
      return cached || network;
    }),
  );
});
