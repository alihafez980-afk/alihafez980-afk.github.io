// Site features: dark mode, search, download stats, local reviews, newsletter.
// No fake data: reviews are stored only in the visitor's browser, stats come
// live from the GitHub Releases API, and the newsletter opens the mail app.
(function () {
  const script = document.querySelector('script[src*="assets/features.js"]');
  const base = script ? script.getAttribute("src").replace("assets/features.js", "") : "";
  const lang = () => (document.documentElement.lang === "en" ? "en" : "ar");
  const t = (ar, en) => (lang() === "en" ? en : ar);

  /* ---------- dark mode (saved) ---------- */
  const THEME_KEY = "ali-apps-theme";
  let themeBtn;
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    if (themeBtn) {
      themeBtn.textContent = theme === "dark" ? "☀️" : "🌙";
      themeBtn.setAttribute("aria-label",
        theme === "dark" ? t("الوضع النهاري", "Light mode") : t("الوضع الليلي", "Dark mode"));
    }
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
  }
  let savedTheme = null;
  try { savedTheme = localStorage.getItem(THEME_KEY); } catch (e) {}
  if (!savedTheme) savedTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

  /* ---------- search ---------- */
  const INDEX = [
    ["أذكاري: مواقيت الصلاة والأذكار والمصحف", "Azkari: prayer times, azkar and mushaf", "apps/azkar.html", "صلاة أذان أذكار مصحف قبلة prayer adhan qibla"],
    ["IPTV Player: مشغّل قوائمك الخاصة", "IPTV Player: your own playlists", "apps/iptv-player.html", "قنوات أفلام مسلسلات M3U Xtream channels movies"],
    ["راديو: إذاعات قرآن وأخبار مصرية مباشرة", "Radio: live Quran and Egyptian news stations", "apps/radio.html", "راديو إذاعة قرآن أخبار مصر تسجيل منبه radio quran news"],
    ["تطبيقاتي", "My apps", "index.html#apps", "تحميل download apps"],
    ["المقالات", "Articles", "articles/index.html", "مقالات نصائح articles tips"],
    ["إزاي تختار تطبيق مواقيت صلاة يناسبك؟", "How to choose a prayer-times app", "articles/choose-prayer-app.html", "مواقيت صلاة prayer times"],
    ["تحديد القبلة في البيت والسفر", "Finding the qibla at home and traveling", "articles/qibla-at-home.html", "قبلة بوصلة qibla compass"],
    ["خطة ذكر يومية في عشر دقائق", "A daily dhikr plan in ten minutes", "articles/daily-dhikr-plan.html", "ذكر تسبيح dhikr tasbih"],
    ["نظّم يومك حوالين الصلوات الخمس", "Organize your day around the five prayers", "articles/organize-day-prayers.html", "تنظيم صلاة organize prayer"],
    ["صندوق الطوارئ: أول هدف ادخار", "The emergency fund: first savings goal", "articles/emergency-fund.html", "ادخار توفير savings"],
    ["حافظ على بطارية أندرويد", "Save Android battery", "articles/android-battery-tips.html", "بطارية battery"],
    ["دليلك السريع لمميزات أذكاري", "Quick guide to Azkari features", "articles/azkar-features-guide.html", "أذكاري مميزات azkari features"],
    ["أذكار الصباح عادة ما تتقطعش", "Make morning azkar a habit", "articles/morning-azkar.html", "أذكار الصباح morning azkar"],
    ["توفّر من مرتبك", "Save from your salary", "articles/save-from-salary.html", "مرتب توفير salary save"],
    ["ليه مواقيت الصلاة بتختلف؟", "Why prayer times differ", "articles/prayer-times-accuracy.html", "مواقيت حساب prayer calculation"],
    ["تواصل معنا", "Contact us", "contact.html", "بريد تواصل contact email"],
    ["سياسة الخصوصية", "Privacy policy", "privacy.html", "خصوصية privacy"],
    ["شروط الاستخدام", "Terms of use", "terms.html", "شروط terms"],
  ];
  let searchInput, searchResults;
  function renderSearch(q) {
    if (!searchResults) return;
    q = (q || "").trim().toLowerCase();
    if (q.length < 2) { searchResults.innerHTML = ""; searchResults.hidden = true; return; }
    const hits = INDEX.filter((e) => (e[0] + " " + e[1] + " " + e[3]).toLowerCase().includes(q)).slice(0, 8);
    searchResults.hidden = false;
    searchResults.innerHTML = hits.length
      ? hits.map((e) => '<a href="' + base + e[2] + '">' + (lang() === "en" ? e[1] : e[0]) + "</a>").join("")
      : '<span class="search-none">' + t("مفيش نتائج مطابقة", "No matching results") + "</span>";
  }

  /* ---------- download stats from GitHub Releases API ---------- */
  let stats = null;
  function renderStats() {
    document.querySelectorAll("[data-stats]").forEach((el) => {
      if (!stats) return;
      const n = stats[el.dataset.stats];
      if (n == null) return;
      el.textContent = "⬇ " + n.toLocaleString(lang() === "en" ? "en-US" : "ar-EG") +
        t(" عملية تحميل من GitHub", " downloads from GitHub");
      el.hidden = false;
    });
  }
  if (document.querySelector("[data-stats]")) {
    fetch("https://api.github.com/repos/alihafez980-afk/ali-apps/releases?per_page=100")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((rels) => {
        stats = { azkar: 0, iptvplayer: 0, radio: 0 };
        rels.forEach((rel) => {
          const key = rel.tag_name.startsWith("azkar-") ? "azkar"
            : rel.tag_name.startsWith("iptvplayer-") ? "iptvplayer"
            : rel.tag_name.startsWith("radio-") ? "radio" : null;
          if (key) (rel.assets || []).forEach((a) => { stats[key] += a.download_count || 0; });
        });
        renderStats();
      })
      .catch(() => {}); // offline / rate-limited: stats line simply stays hidden
  }

  /* ---------- local reviews (honest: browser-only) ---------- */
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function loadReviews(app) {
    try { return JSON.parse(localStorage.getItem("ali-reviews-" + app) || "[]"); } catch (e) { return []; }
  }
  function renderReviews() {
    document.querySelectorAll("[data-review-list]").forEach((list) => {
      const items = loadReviews(list.dataset.reviewList);
      list.innerHTML = items.length
        ? items.map((r) =>
            '<article class="card review-card"><div class="stars" aria-label="' + r.stars + '/5">' +
            "★".repeat(r.stars) + "☆".repeat(5 - r.stars) + "</div><p>" + esc(r.text) +
            '</p><small>' + esc(r.name || t("زائر", "Visitor")) + " · " + esc(r.date) + "</small></article>"
          ).join("")
        : '<p class="sub">' + t("لسه مفيش آراء محفوظة على جهازك. كن أول واحد يجرّب ويكتب رأيه.",
                                "No reviews saved on your device yet. Be the first to try it and share your opinion.") + "</p>";
    });
  }
  document.querySelectorAll("[data-review-form]").forEach((form) => {
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const app = form.dataset.reviewForm;
      const data = new FormData(form);
      const items = loadReviews(app);
      items.unshift({
        stars: Math.min(5, Math.max(1, parseInt(data.get("stars"), 10) || 5)),
        name: String(data.get("name") || "").trim().slice(0, 60),
        text: String(data.get("text") || "").trim().slice(0, 500),
        date: new Date().toISOString().slice(0, 10),
      });
      try { localStorage.setItem("ali-reviews-" + app, JSON.stringify(items.slice(0, 50))); } catch (e) {}
      form.reset();
      renderReviews();
      const note = form.querySelector("[data-review-note]");
      if (note) note.textContent = t("اتحفظ رأيك على جهازك. عشان يوصل لعلي فعلًا، ابعته بالبريد من الرابط اللي تحت.",
                                     "Your review is saved on your device. To actually reach Ali, send it by email using the link below.");
    });
  });

  /* ---------- newsletter (honest: opens the mail app, nothing auto-sent) ---------- */
  document.querySelectorAll("[data-newsletter]").forEach((form) => {
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const email = String(new FormData(form).get("email") || "").trim();
      const subject = t("اشتراك في نشرة إصدارات تطبيقات علي حافظ", "Subscribe to Ali Hafez apps release updates");
      const body = t("عايز أعرف أول ما ينزل إصدار جديد. بريدي: ", "Please let me know when a new release is out. My email: ") + email;
      window.location.href = "mailto:alihafez@muse.ai?subject=" +
        encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    });
  });

  /* ---------- header controls ---------- */
  const nav = document.querySelector(".nav");
  if (nav) {
    const box = document.createElement("div");
    box.className = "search-box";
    searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.setAttribute("aria-label", t("بحث في الموقع", "Search the site"));
    searchResults = document.createElement("div");
    searchResults.className = "search-results";
    searchResults.hidden = true;
    box.append(searchInput, searchResults);
    searchInput.addEventListener("input", () => renderSearch(searchInput.value));
    document.addEventListener("click", (e) => { if (!box.contains(e.target)) searchResults.hidden = true; });
    themeBtn = document.createElement("button");
    themeBtn.type = "button";
    themeBtn.className = "theme-btn";
    themeBtn.addEventListener("click", () =>
      applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
    nav.append(box, themeBtn);
  }
  function syncLang() {
    if (searchInput) {
      searchInput.placeholder = t("ابحث في الموقع…", "Search the site…");
      searchInput.setAttribute("aria-label", t("بحث في الموقع", "Search the site"));
      renderSearch(searchInput.value);
    }
    applyTheme(document.documentElement.dataset.theme || savedTheme);
    if (installBtn) installBtn.textContent = t("📲 ثبّت الموقع كتطبيق", "📲 Install app");
    renderStats();
    renderReviews();
  }
  /* ---------- PWA: service worker + install button ---------- */
  let installBtn = null, deferredPrompt = null;
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register(base + "sw.js").catch(() => {});
  }
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (!installBtn && nav) {
      installBtn = document.createElement("button");
      installBtn.type = "button";
      installBtn.className = "theme-btn install-btn";
      installBtn.addEventListener("click", async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        await deferredPrompt.userChoice.catch(() => {});
        deferredPrompt = null;
        installBtn.hidden = true;
      });
      nav.appendChild(installBtn);
    }
    if (installBtn) { installBtn.hidden = false; syncLang(); }
  });
  window.addEventListener("appinstalled", () => { if (installBtn) installBtn.hidden = true; });

  const langBtn = document.querySelector(".lang-btn");
  if (langBtn) langBtn.addEventListener("click", () => setTimeout(syncLang, 0));
  applyTheme(savedTheme);
  syncLang();
})();
