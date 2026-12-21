// Service worker: offline shell for the site's own pages/assets only.
// Cross-origin requests (AdSense, GitHub API/downloads) are never intercepted.
const CACHE = "ali-apps-v2";
const CORE = [
  "./",
  "./index.html",
  "./apps/azkar.html",
  "./apps/iptv-player.html",
  "./articles/index.html",
  "./contact.html",
  "./privacy.html",
  "./terms.html",
  "./assets/style.css",
  "./assets/script.js",
  "./assets/i18n.js",
  "./assets/features.js",
  "./assets/img/logo.svg",
  "./assets/img/icon-192.png",
  "./assets/img/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate") {
    // Pages: network-first so updates show immediately, cache as offline fallback.
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
          return res;
        })
        .catch(() => caches.match(e.request).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }
  // Assets: cache-first, refresh in the background.
  e.respondWith(
    caches.match(e.request).then((hit) => {
      const network = fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
