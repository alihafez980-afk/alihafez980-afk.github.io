/**
 * Centralized, non-intrusive ad manager for Ali Hafez Apps.
 *
 * Supported providers:
 *   - "none"     : All .ad-slot containers stay cleanly hidden (zero layout shift).
 *   - "adsterra" : Native Banner and Responsive Display Banner — BOTH strictly isolated
 *                  inside opaque-origin sandboxed iframes so third-party ad scripts can
 *                  never touch parent DOM, download links, localStorage, or Firebase Auth.
 *   - "adsense"  : Responsive Google AdSense <ins class="adsbygoogle"> units.
 */
(function () {
  "use strict";

  const ADS_CONFIG = Object.freeze({
    provider: "adsterra", // "none" | "adsterra" | "adsense"

    adsense: Object.freeze({
      client: "ca-pub-1027429688309597",
      defaultSlot: "", // e.g. "1234567890"
      slots: Object.freeze({
        home: "",
        "apps-dir": "",
        "app-page": "",
        "articles-index": "",
        article: "",
      }),
    }),

    adsterra: Object.freeze({
      // Option A — Native Banner (isolated inside opaque-origin iframe; never injected into parent DOM):
      nativeScriptUrl: "https://bauval.org/21/69e64017d83603506e49ec33d248a4f1",
      nativeContainerId: "container-69e64017d83603506e49ec33d248a4f1",

      // Option B — Display Banner (300x250 Medium Rectangle — fits both desktop & mobile cleanly):
      bannerDesktop: Object.freeze({
        key: "81a3459b3ca075c4e564735068966ca3",
        width: 300,
        height: 250,
        scriptUrl: "https://bauval.org/22/81a3459b3ca075c4e564735068966ca3",
      }),
      bannerMobile: Object.freeze({
        key: "81a3459b3ca075c4e564735068966ca3",
        width: 300,
        height: 250,
        scriptUrl: "https://bauval.org/22/81a3459b3ca075c4e564735068966ca3",
      }),
    }),
  });

  function isSafeHttpsUrl(raw) {
    try {
      const u = new URL(String(raw || ""));
      return u.protocol === "https:";
    } catch (_) {
      return false;
    }
  }

  function escHtml(raw) {
    return String(raw || "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function isEnglish() {
    return document.documentElement.lang === "en";
  }

  function makeLabel() {
    const label = document.createElement("span");
    label.className = "ad-label";
    label.setAttribute("data-ad-label", "1");
    label.textContent = isEnglish() ? "Advertisement" : "إعلان";
    return label;
  }

  function syncLabels() {
    const text = isEnglish() ? "Advertisement" : "إعلان";
    document.querySelectorAll("[data-ad-label]").forEach((el) => {
      el.textContent = text;
    });
  }

  function renderAdsense(slotEl) {
    const placement = slotEl.dataset.adPlacement || "";
    const slotId =
      (ADS_CONFIG.adsense.slots && ADS_CONFIG.adsense.slots[placement]) ||
      ADS_CONFIG.adsense.defaultSlot;
    if (!ADS_CONFIG.adsense.client || !slotId) return false;

    slotEl.textContent = "";
    slotEl.appendChild(makeLabel());

    const body = document.createElement("div");
    body.className = "ad-body";
    const ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "block";
    ins.setAttribute("data-ad-client", ADS_CONFIG.adsense.client);
    ins.setAttribute("data-ad-slot", slotId);
    ins.setAttribute("data-ad-format", "auto");
    ins.setAttribute("data-full-width-responsive", "true");
    body.appendChild(ins);
    slotEl.appendChild(body);
    slotEl.classList.add("ad-live");

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      return true;
    } catch (_) {
      return false;
    }
  }

  function renderAdsterraBannerFrame(slotEl, cfg) {
    if (!cfg || !cfg.key || !isSafeHttpsUrl(cfg.scriptUrl)) return false;
    slotEl.textContent = "";
    slotEl.appendChild(makeLabel());

    const body = document.createElement("div");
    body.className = "ad-body";

    const frame = document.createElement("iframe");
    frame.className = "ad-frame";
    frame.title = isEnglish() ? "Advertisement" : "إعلان";
    const w = Math.max(120, Math.min(1000, parseInt(cfg.width, 10) || 300));
    const h = Math.max(50, Math.min(600, parseInt(cfg.height, 10) || 250));
    frame.width = String(w);
    frame.height = String(h);
    frame.style.width = w + "px";
    frame.style.maxWidth = "100%";
    frame.style.height = h + "px";
    frame.setAttribute("scrolling", "no");
    frame.setAttribute("frameborder", "0");
    frame.setAttribute("loading", "lazy");
    frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    // Strict opaque-origin sandbox (NEVER combine allow-scripts + allow-same-origin on srcdoc)
    // so ad scripts cannot access parent DOM, cookies, localStorage, or Firebase Auth IndexedDB.
    frame.setAttribute(
      "sandbox",
      "allow-scripts allow-popups allow-popups-to-escape-sandbox"
    );

    const opts = JSON.stringify({
      key: String(cfg.key),
      format: "iframe",
      height: h,
      width: w,
      params: {},
    }).replace(/</g, "\\u003c");
    const safeUrl = escHtml(cfg.scriptUrl);
    frame.srcdoc =
      '<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body{margin:0;padding:0;overflow:hidden;display:flex;justify-content:center;align-items:center;background:transparent}</style></head><body>' +
      "<script>atOptions=" +
      opts +
      ";</" +
      'script><script referrerpolicy="strict-origin-when-cross-origin" src="' +
      safeUrl +
      '"></' +
      "script></body></html>";

    body.appendChild(frame);
    slotEl.appendChild(body);
    slotEl.classList.add("ad-live");
    return true;
  }

  let nativeMounted = false;

  function renderAdsterraNative(slotEl) {
    const url = ADS_CONFIG.adsterra.nativeScriptUrl;
    const containerId = String(ADS_CONFIG.adsterra.nativeContainerId || "").replace(/[^A-Za-z0-9_-]/g, "");
    if (!isSafeHttpsUrl(url) || !containerId || nativeMounted) return false;
    nativeMounted = true;

    slotEl.textContent = "";
    slotEl.appendChild(makeLabel());

    const body = document.createElement("div");
    body.className = "ad-body ad-body--native";

    // Strictly isolate third-party native ad script in an opaque-origin sandboxed iframe
    // while sending only site origin via strict-origin-when-cross-origin so new-domain units fill cleanly.
    const frame = document.createElement("iframe");
    frame.className = "ad-frame";
    frame.title = isEnglish() ? "Advertisement" : "إعلان";
    frame.style.width = "100%";
    frame.style.maxWidth = "728px";
    frame.style.height = "260px";
    frame.setAttribute("scrolling", "no");
    frame.setAttribute("frameborder", "0");
    frame.setAttribute("loading", "lazy");
    frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    frame.setAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox");

    const safeUrl = escHtml(url);
    frame.srcdoc =
      '<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent}</style></head><body>' +
      '<div id="' + containerId + '"></div>' +
      '<script async referrerpolicy="strict-origin-when-cross-origin" data-cfasync="false" src="' + safeUrl + '"></' + "script>" +
      "</body></html>";

    body.appendChild(frame);
    slotEl.appendChild(body);
    slotEl.classList.add("ad-live");
    return true;
  }

  function renderAdsterraBanner(slotEl) {
    const isMobile = window.matchMedia("(max-width: 780px)").matches;
    const primary = isMobile
      ? ADS_CONFIG.adsterra.bannerMobile
      : ADS_CONFIG.adsterra.bannerDesktop;
    const fallback = isMobile
      ? ADS_CONFIG.adsterra.bannerDesktop
      : ADS_CONFIG.adsterra.bannerMobile;
    return (
      renderAdsterraBannerFrame(slotEl, primary) ||
      renderAdsterraBannerFrame(slotEl, fallback)
    );
  }

  function renderAdsterra(slotEl, index) {
    const fmt = (slotEl.dataset.adFormat || "").toLowerCase();
    if (fmt === "banner") {
      return renderAdsterraBanner(slotEl) || renderAdsterraNative(slotEl);
    }
    if (fmt === "native" || index === 0) {
      return renderAdsterraNative(slotEl) || renderAdsterraBanner(slotEl);
    }
    return renderAdsterraBanner(slotEl);
  }

  function mountSlot(slotEl, index) {
    if (slotEl.dataset.adMounted === "1") return;
    slotEl.dataset.adMounted = "1";
    if (ADS_CONFIG.provider === "adsense") {
      renderAdsense(slotEl);
    } else if (ADS_CONFIG.provider === "adsterra") {
      renderAdsterra(slotEl, index);
    }
  }

  function init() {
    if (!ADS_CONFIG.provider || ADS_CONFIG.provider === "none") return;
    const slots = Array.from(document.querySelectorAll(".ad-slot"));
    if (!slots.length) return;

    // Reveal minimal 1px sentinel box so IntersectionObserver fires reliably
    slots.forEach((el) => el.classList.add("ad-ready"));

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            io.unobserve(entry.target);
            mountSlot(entry.target, slots.indexOf(entry.target));
          });
        },
        { rootMargin: "450px 0px" }
      );
      slots.forEach((el) => io.observe(el));
    } else {
      slots.forEach((el, idx) => mountSlot(el, idx));
    }

    const obs = new MutationObserver(syncLabels);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang"],
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
