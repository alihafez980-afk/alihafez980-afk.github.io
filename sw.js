// Service worker: offline shell for the site's own pages/assets only.
// Cross-origin requests (AdSense, Adsterra, GitHub API/downloads) are never intercepted.
const CACHE = "ali-apps-v75";
const CORE = [
  "./",
  "./index.html",
  "./404.html",
  "./about.html",
  "./apps/index.html",
  "./apps/myrouter.html",
  "./apps/smart-pdf.html",
  "./apps/masarifi.html",
  "./apps/azkar.html",
  "./apps/iptv-player.html",
  "./apps/radio.html",
  "./apps/afyamate.html",
  "./articles/index.html",
  "./articles/router-security-guide.html",
  "./articles/salary-budget-50-30-20.html",
  "./articles/scan-documents-pdf-offline.html",
  "./articles/afyamate-health-guide.html",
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
  "./firebase-applet-config.json",
  "./assets/apps-registry.json",
  "./assets/style.css",
  "./assets/theme-init.js",
  "./assets/script.js",
  "./assets/i18n.js",
  "./assets/features.js",
  "./assets/ads.js",
  "./assets/onesignal-init.js",
  "./assets/reviews-cloud.js",
  "./assets/contact-cloud.js",
  "./assets/img/logo.svg",
  "./assets/img/icon-192.png",
  "./assets/img/icon-512.png",
];

function isCacheableSameOriginResponse(res) {
  if (!res || !res.ok || res.type !== "basic") return false;
  const cc = (res.headers.get("cache-control") || "").toLowerCase();
  return !cc.includes("no-store");
}

function safeSameOriginUrl(raw) {
  try {
    const resolved = new URL(String(raw || ""), self.location.origin);
    if (resolved.origin === self.location.origin) return resolved.href;
  } catch (e) {}
  return self.registration.scope;
}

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
  if (url.pathname.endsWith(".apk") || url.pathname.startsWith("/ali-apps/")) return;
  if (e.request.mode === "navigate" || /\.(js|css|json)$/i.test(url.pathname)) {
    // Pages and code/config: network first so updates take effect immediately, cache as offline fallback.
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (isCacheableSameOriginResponse(res)) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(e.request, { ignoreSearch: true })
            .then((r) => r || (e.request.mode === "navigate" ? caches.match("./index.html") : new Response("", { status: 503 })))
        )
    );
    return;
  }
  // Media/images: cache first, then network (and store a basic same-origin copy).
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(e.request)
          .then((res) => {
            if (isCacheableSameOriginResponse(res)) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(e.request, copy));
            }
            return res;
          })
          .catch(() => new Response("", { status: 503 }))
    )
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = safeSameOriginUrl(e.notification.data && e.notification.data.url);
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
