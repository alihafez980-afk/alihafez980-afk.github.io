// روابط التحميل: استبدل القيم بروابط GitHub Releases أو Google Play بعد النشر.
// اتركها فارغة لتعطيل الزر مع رسالة «قريبًا».
const DOWNLOAD_URLS = {
  myrouter: "https://github.com/alihafez980-afk/ali-apps/releases/download/myrouter-1.4.0/myrouter-1.4.0.apk",
  smartpdf: "https://github.com/alihafez980-afk/ali-apps/releases/download/smart-pdf-1.1.1/smart-pdf-1.1.1.apk",
  masarifi: "https://github.com/alihafez980-afk/ali-apps/releases/download/masarifi-1.3.0/masarifi-1.3.0.apk",
  afyamate: "https://github.com/alihafez980-afk/ali-apps/releases/download/afyamate-1.1.6/afyamate-1.1.6.apk",
  azkar: "https://github.com/alihafez980-afk/ali-apps/releases/download/azkar-3.9.4/azkar-3.9.4.apk",
  iptvplayer: "https://github.com/alihafez980-afk/ali-apps/releases/download/iptvplayer-1.3.1/iptvplayer-1.3.1.apk",
  radio: "https://github.com/alihafez980-afk/ali-apps/releases/download/radio-1.5.4/radio-1.5.4.apk",
  // احتياطي فقط في حال كان الرابط فارغًا في الصفحة؛ المصدر الأساسي هو assets/apps-registry.json
};
const CONTACT_EMAIL = "alihafez@muse.ai"; // يظهر في صفحة التواصل والفوتر

function makeSvg(pathD, viewBox) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", viewBox || "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.1");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  pathD.forEach((d) => {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
  });
  return svg;
}

function isTrustedDownloadUrl(raw) {
  try {
    const u = new URL(String(raw || "").trim());
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    if (h === "github.com") {
      return u.pathname.startsWith("/alihafez980-afk/ali-apps/releases/download/");
    }
    return (
      h === "alihafezapps.com" ||
      h === "objects.githubusercontent.com" ||
      h === "release-assets.githubusercontent.com" ||
      h === "play.google.com"
    );
  } catch (e) {
    return false;
  }
}

document.querySelectorAll("[data-download]").forEach((el) => {
  const existing = (el.getAttribute("href") || "").trim();
  const url = isTrustedDownloadUrl(existing) ? existing : (DOWNLOAD_URLS[el.dataset.download] || "");
  if (isTrustedDownloadUrl(url)) {
    el.href = url;
    el.removeAttribute("aria-disabled");
    if (!el.querySelector("svg")) {
      el.prepend(makeSvg(["M12 3v12", "M7 10l5 5 5-5", "M5 20h14"]));
    }
  } else {
    el.setAttribute("aria-disabled", "true");
    el.title = "رابط التحميل هيتفعّل بعد النشر";
    if (!el.dataset.keepText) el.textContent = "التحميل قريبًا";
  }
});

document.querySelectorAll(".share-btn").forEach((el) => {
  if (el.querySelector("svg")) return;
  const href = el.getAttribute("href") || "";
  if (href.includes("wa.me")) {
    el.prepend(makeSvg(["M21 11.5a8.4 8.4 0 0 1-12.5 7.3L3 20l1.3-5.2A8.4 8.4 0 1 1 21 11.5z"]));
  } else if (href.includes("facebook.com")) {
    el.prepend(makeSvg(["M15 3h-3a4 4 0 0 0-4 4v3H5v4h3v7h4v-7h3l1-4h-4V7a1 1 0 0 1 1-1h2z"]));
  } else if (el.hasAttribute("data-copy-url")) {
    el.prepend(makeSvg(["M9 9h10v10H9z", "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"]));
  }
});

document.querySelectorAll("[data-contact-email]").forEach((mail) => {
  if (CONTACT_EMAIL) {
    mail.textContent = "";
    const a = document.createElement("a");
    a.href = "mailto:" + CONTACT_EMAIL;
    a.dir = "ltr";
    a.textContent = CONTACT_EMAIL;
    mail.appendChild(a);
  }
});

document.querySelectorAll("[data-copy-url]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const url = (btn.dataset.copyUrl || "").trim();
    if (!/^https:\/\//i.test(url)) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        const icon = btn.querySelector("svg");
        const label = document.documentElement.lang === "en" ? "Link copied ✓" : "اتنسخ الرابط ✓";
        btn.textContent = "";
        if (icon) btn.appendChild(icon);
        btn.appendChild(document.createTextNode(label));
      }).catch(() => {});
    }
  });
});

const menuBtn = document.querySelector(".menu-btn");
const nav = document.querySelector(".nav nav");
if (menuBtn && nav) {
  const closeMenu = () => {
    if (!nav.classList.contains("open")) return;
    nav.classList.remove("open");
    menuBtn.setAttribute("aria-expanded", "false");
  };
  menuBtn.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });
  nav.querySelectorAll("a[href]").forEach((a) => a.addEventListener("click", closeMenu));
  document.addEventListener("click", (e) => {
    if (nav.classList.contains("open") && !nav.contains(e.target) && !menuBtn.contains(e.target)) {
      closeMenu();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });
  // Highlight current active navigation link
  const curPath = window.location.pathname.replace(/\/index\.html$/i, "/");
  nav.querySelectorAll("a[href]").forEach((a) => {
    try {
      const linkUrl = new URL(a.getAttribute("href"), window.location.href);
      if (linkUrl.hash) return;
      const linkPath = linkUrl.pathname.replace(/\/index\.html$/i, "/");
      const isAppSub = linkPath.endsWith("/apps/") && curPath.includes("/apps/");
      const isArtSub = linkPath.endsWith("/articles/") && curPath.includes("/articles/");
      if (linkPath === curPath || isAppSub || isArtSub) {
        a.setAttribute("aria-current", "page");
      }
    } catch (e) {}
  });
}

const revealEls = Array.from(document.querySelectorAll(".reveal"));
const revealInView = () => {
  const vh = window.innerHeight || 800;
  revealEls.forEach((el) => {
    if (el.classList.contains("in")) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < vh + 180) el.classList.add("in");
  });
};
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("in");
        io.unobserve(e.target);
      }
    }),
    { threshold: 0.01, rootMargin: "0px 0px 180px 0px" }
  );
  revealEls.forEach((el) => io.observe(el));
}
window.addEventListener("scroll", revealInView, { passive: true });
revealInView();
setTimeout(revealInView, 350);

const year = document.querySelector("[data-year]");
if (year) year.textContent = new Date().getFullYear();
