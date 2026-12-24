// Monetag service worker (push ads). Wrapped so a Monetag outage
// can never break the PWA offline shell below.
self.options = {"domain": "5gvci.com", "zoneId": 12557844}
self.lary = ""
try {
  importScripts('https://5gvci.com/act/files/service-worker.min.js?r=sw')
} catch (e) { /* Monetag unavailable; PWA continues without it. */ }

// Service worker: offline shell for the site's own pages/assets only.
// Cross-origin requests (AdSense, GitHub API/downloads) are never intercepted.
const CACHE = "ali-apps-v20";
const CORE = [
  "./",
  "./index.html",
  "./apps/azkar.html",
  "./apps/iptv-player.html",
  "./apps/radio.html",
  "./articles/index.html",
  "./articles/install-apk-safely.html",
  "./articles/evening-azkar-sleep.html",
  "./articles/quran-memorization-plan.html",
  "./articles/quran-radio-listening.html",
  "./articles/iptv-playlist-guide.html",
  "./articles/phone-storage-tips.html",
  "./articles/two-factor-authentication.html",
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
    // Pages: network first so updates/AdSense stay fresh, cache as offline fallback.
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
          return res;
        })
        .catch(() => caches.match(e.request).then((r) => r || caches.match("./index.html")))
    );
    return;
  }
  // Static assets: cache first, then network (and store a copy).
  e.respondWith(
    caches.match(e.request).then(
      (hit) =>
        hit ||
        fetch(e.request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
    )
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.registration.scope) && "focus" in client) {
          if ("navigate" in client) client.navigate(target).catch(() => {});
          return client.focus();
        }
      }
      return clients.openWindow(target);
    })
  );
});
