// Site features: dark mode, search, download stats, local reviews, newsletter,
// browser update notifications. No fake data: reviews and the notification
// opt-in are stored only in the visitor's browser, stats come live from the
// GitHub Releases API, and the newsletter opens the mail app. Notifications
// are local (new articles / new GitHub release detected on a visit) plus
// OneSignal web push, which can arrive while the site is closed. OneSignal
// runs on its own scope (/push/onesignal/), so it never replaces sw.js.
(function () {
  const script = document.querySelector('script[src*="assets/features.js"]');
  const base = script ? script.getAttribute("src").split("?")[0].replace("assets/features.js", "") : "";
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
    ["صحتي ودوائي: متابعة الأدوية والصحة والساعة الذكية", "AfyaMate: medications, health & smartwatch tracker", "apps/afyamate.html", "صحتي دوائي صحة أدوية دواء ماء نوم ساعة صيام ضغط سكر PDF afyamate health medication water sleep"],
    ["دليلك لمتابعة الأدوية والساعة الذكية والصيام في صحتي ودوائي", "Guide to medications, smartwatch & fasting in AfyaMate", "articles/afyamate-health-guide.html", "صحتي دوائي أدوية ساعة ذكية صيام ماء روشتة afyamate health medication smartwatch fasting"],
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
    ["إزاي تثبّت تطبيق APK بأمان؟", "How to install an APK safely", "articles/install-apk-safely.html", "APK تثبيت أمان أذونات install safety permissions"],
    ["أذكار المساء والنوم", "Evening and sleep azkar", "articles/evening-azkar-sleep.html", "أذكار المساء نوم evening sleep azkar"],
    ["خطة حفظ قرآن واقعية", "A realistic Qur'an memorization plan", "articles/quran-memorization-plan.html", "حفظ قرآن مراجعة memorization quran"],
    ["سماع إذاعة القرآن", "Listening to Qur'an radio", "articles/quran-radio-listening.html", "إذاعة قرآن تلاوة راديو quran radio recitation"],
    ["قوائم M3U وحسابات Xtream", "M3U playlists and Xtream accounts", "articles/iptv-playlist-guide.html", "M3U Xtream IPTV قائمة playlist"],
    ["حرّر مساحة موبايلك", "Free up your phone storage", "articles/phone-storage-tips.html", "مساحة تخزين تنظيف كاش storage cleanup cache"],
    ["فعّل التحقق بخطوتين", "Enable two-factor authentication", "articles/two-factor-authentication.html", "تحقق بخطوتين أمان حسابات 2FA security accounts"],
    ["عن المطور علي حافظ", "About developer Ali Hafez", "about.html", "علي حافظ مطور عن الموقع about developer"],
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

  /* ---------- download stats + live latest releases from GitHub Releases API ---------- */
  let stats = null;
  let latestByApp = null;
  const RELEASE_APP_INFO = {
    afyamate: { ar: "صحتي ودوائي", en: "AfyaMate", page: "apps/afyamate.html" },
    azkar: { ar: "أذكاري", en: "Azkari", page: "apps/azkar.html" },
    radio: { ar: "راديو", en: "Radio", page: "apps/radio.html" },
    iptvplayer: { ar: "IPTV Player", en: "IPTV Player", page: "apps/iptv-player.html" },
  };
  function renderStats() {
    const loc = lang() === "en" ? "en-US" : "ar-EG";
    if (stats) {
      document.querySelectorAll("[data-stats]").forEach((el) => {
        const n = stats[el.dataset.stats];
        if (n == null) return;
        el.textContent = "⬇ " + n.toLocaleString(loc) +
          t(" عملية تحميل من GitHub", " downloads from GitHub");
        el.hidden = false;
      });
      const heroDl = document.querySelector("[data-hero-downloads]");
      if (heroDl) {
        const total = Object.values(stats).reduce((a, b) => a + (b || 0), 0);
        if (total > 0) {
          heroDl.innerHTML = "<b>" + total.toLocaleString(loc) + "+</b><span>" +
            t("عملية تحميل مباشرة من GitHub", "Direct downloads from GitHub") + "</span>";
          heroDl.hidden = false;
        }
      }
    }
    const relWrap = document.querySelector("[data-latest-releases]");
    if (relWrap && latestByApp) {
      const order = ["afyamate", "azkar", "radio", "iptvplayer"].filter((k) => latestByApp[k]);
      relWrap.innerHTML = order.map((k) => {
        const rel = latestByApp[k];
        const info = RELEASE_APP_INFO[k];
        const dt = rel.published_at ? new Date(rel.published_at).toLocaleDateString(loc, { year: "numeric", month: "short", day: "numeric" }) : "";
        const apk = (rel.assets || []).find((a) => a.name && a.name.endsWith(".apk"));
        const dlUrl = apk ? apk.browser_download_url : (base + info.page);
        const ver = rel.tag_name.replace(/^[a-z]+-/i, "");
        return '<article class="card release-card">' +
          '<div class="review-card-head"><b>' + (lang() === "en" ? info.en : info.ar) + '</b><span class="tag">v' + ver + '</span></div>' +
          '<small>' + (dt ? t("نُشر في ", "Released ") + dt : "") + '</small>' +
          '<div class="release-actions"><a class="btn btn-teal" href="' + dlUrl + '">' + t("تحميل APK", "Download APK") + '</a>' +
          '<a class="release-more" href="' + base + info.page + '">' + t("التفاصيل", "Details") + '</a></div></article>';
      }).join("");
    }
  }
  if (document.querySelector("[data-stats]") || document.querySelector("[data-latest-releases]")) {
    fetch("https://api.github.com/repos/alihafez980-afk/ali-apps/releases?per_page=100")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((rels) => {
        stats = { azkar: 0, iptvplayer: 0, radio: 0, afyamate: 0 };
        latestByApp = {};
        rels.forEach((rel) => {
          const key = rel.tag_name.startsWith("azkar-") ? "azkar"
            : rel.tag_name.startsWith("iptvplayer-") ? "iptvplayer"
            : rel.tag_name.startsWith("radio-") ? "radio"
            : rel.tag_name.startsWith("afyamate-") ? "afyamate" : null;
          if (key) {
            (rel.assets || []).forEach((a) => { stats[key] += a.download_count || 0; });
            if (!latestByApp[key]) latestByApp[key] = rel;
          }
        });
        renderStats();
      })
      .catch(() => {}); // offline / rate-limited: stats line simply stays hidden
  }

  /* ---------- reviews are handled live via assets/reviews-cloud.js (Firestore) ---------- */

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

  /* ---------- browser update notifications (local opt-in, honest limits) ---------- */
  // Bump CONTENT_VERSION whenever new articles/content ship; returning
  // opted-in visitors then get one local notification about the update.
  const CONTENT_VERSION = "2026-12-26-all-apps-v2";
  const NOTIFY_KEY = "ali-notify-optin";
  const SEEN_CONTENT_KEY = "ali-notify-seen-content";
  const SEEN_RELEASE_KEY = "ali-notify-seen-release";
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  const notifySupported = "Notification" in window;
  const notifyOn = () => notifySupported && Notification.permission === "granted" && store.get(NOTIFY_KEY) === "1";
  // Mirror the local opt-in into OneSignal so push also arrives closed-site.
  // Must wait for init: the deferred queue does not await the init callback,
  // so optIn pushed right after it ran before init finished and failed silently.
  async function oneSignalPush(action) {
    try {
      const OneSignal = await Promise.race([
        window.OneSignalReady || Promise.resolve(null),
        new Promise((r) => setTimeout(() => r(null), 15000)),
      ]);
      if (!OneSignal) return false;
      await OneSignal.User.PushSubscription[action]();
      if (action !== "optIn") return true;
      for (let i = 0; i < 20 && !OneSignal.User.PushSubscription.optedIn; i++)
        await new Promise((r) => setTimeout(r, 500));
      return !!OneSignal.User.PushSubscription.optedIn;
    } catch (e) { return false; }
  }
  if (notifyOn()) oneSignalPush("optIn").then((ok) => { // migrate earlier local opt-ins
    const status = document.querySelector("[data-notify-status]");
    if (status && !ok) status.textContent = t(
      "إذن المتصفح مفعّل، بس اشتراك الإشعارات والموقع مقفول لسه ما اكتملش. حدّث الصفحة وجرّب تاني.",
      "Browser permission is on, but the closed-site push subscription has not completed yet. Refresh and try again.");
  });
  async function showUpdateNotification(title, body, url) {
    const opts = { body, icon: base + "assets/img/icon-192.png", badge: base + "assets/img/icon-192.png",
                   tag: "ali-apps-update", data: { url: new URL(base + url, location.href).href } };
    try {
      const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : null;
      if (reg && reg.showNotification) { await reg.showNotification(title, opts); return; }
    } catch (e) {}
    try { new Notification(title, opts); } catch (e) {}
  }
  function checkForUpdates() {
    if (!notifyOn()) return;
    const seenContent = store.get(SEEN_CONTENT_KEY);
    if (seenContent && seenContent !== CONTENT_VERSION) {
      showUpdateNotification(t("مقالات جديدة على موقع علي حافظ", "New articles on Ali Hafez Apps"),
        t("نزلت مقالات جديدة عن التطبيقات والأذكار والتقنية. اضغط للقراءة.",
          "New articles about apps, azkar, and technology are out. Tap to read."),
        "articles/index.html");
    }
    store.set(SEEN_CONTENT_KEY, CONTENT_VERSION);
    fetch("https://api.github.com/repos/alihafez980-afk/ali-apps/releases/latest")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((rel) => {
        const tag = rel && rel.tag_name;
        if (!tag) return;
        const seen = store.get(SEEN_RELEASE_KEY);
        if (seen && seen !== tag) {
          showUpdateNotification(t("إصدار جديد من تطبيقات علي", "New Ali Hafez app release"),
            t("نزل إصدار جديد: ", "A new release is out: ") + tag + t(". اضغط للتحميل.", ". Tap to download."),
            "index.html#apps");
        }
        store.set(SEEN_RELEASE_KEY, tag);
      })
      .catch(() => {}); // offline / rate-limited: silently retry next visit
  }
  function renderNotify() {
    document.querySelectorAll("[data-notify-btn]").forEach((btn) => {
      btn.textContent = notifyOn()
        ? t("الإشعارات مفعّلة ✓ اضغط للإيقاف", "Notifications on ✓ Tap to turn off")
        : t("فعّل إشعارات التحديثات", "Enable update notifications");
    });
  }
  document.querySelectorAll("[data-notify-btn]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const status = document.querySelector("[data-notify-status]");
      const say = (ar, en) => { if (status) status.textContent = t(ar, en); };
      if (!notifySupported) {
        say("المتصفح ده مش بيدعم الإشعارات. جرّب متصفح حديث أو اشترك بالبريد.",
            "This browser does not support notifications. Try a modern browser or subscribe by email.");
        return;
      }
      if (notifyOn()) { // local opt-out; browser permission itself stays user-controlled
        store.set(NOTIFY_KEY, "0");
        oneSignalPush("optOut");
        say("اتوقفت إشعارات التحديثات على الجهاز ده. تقدر تفعّلها تاني في أي وقت.",
            "Update notifications are off on this device. You can turn them back on anytime.");
        renderNotify();
        return;
      }
      let permission = Notification.permission;
      if (permission === "default") permission = await Notification.requestPermission().catch(() => "denied");
      if (permission !== "granted") {
        say("الإذن مرفوض. لو عايز تفعّلها، اسمح بالإشعارات للموقع من إعدادات المتصفح وبعدين اضغط الزر تاني.",
            "Permission was denied. To enable it, allow notifications for this site in your browser settings, then tap the button again.");
        return;
      }
      store.set(NOTIFY_KEY, "1");
      store.set(SEEN_CONTENT_KEY, CONTENT_VERSION);
      say("بنفعّل الإشعارات…", "Enabling notifications…");
      const subscribed = await oneSignalPush("optIn");
      if (subscribed) {
        say("تمام، الإشعارات اتفعّلت على الجهاز ده. هتوصلك تنبيهات بالمقالات والإصدارات الجديدة حتى والموقع مقفول.",
            "Done, notifications are on for this device. You will be alerted about new articles and releases even while the site is closed.");
      } else {
        say("إذن المتصفح اتفعّل، بس اشتراك الإشعارات والموقع مقفول ما اكتملش. حدّث الصفحة وجرّب تاني.",
            "Browser permission is on, but the closed-site push subscription did not complete. Refresh the page and try again.");
      }
      renderNotify();
      showUpdateNotification(t("إشعارات تطبيقات علي حافظ", "Ali Hafez Apps notifications"),
        t("اتفعّلت بنجاح. هننبّهك هنا بالمقالات والإصدارات الجديدة.",
          "Enabled successfully. We will alert you here about new articles and releases."),
        "index.html");
      checkForUpdates();
    });
  });
  checkForUpdates();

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
    renderNotify();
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

  /* ---------- app category filters ---------- */
  const filterBtns = document.querySelectorAll("[data-app-filter]");
  const appsGrid = document.querySelector("[data-apps-grid]");
  if (filterBtns.length && appsGrid) {
    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const cat = btn.dataset.appFilter;
        filterBtns.forEach((b) => b.classList.toggle("active", b === btn));
        appsGrid.querySelectorAll("[data-category]").forEach((card) => {
          const cats = (card.dataset.category || "").split(/\s+/);
          card.hidden = cat !== "all" && !cats.includes(cat);
        });
      });
    });
  }

  /* ---------- full-screen screenshot lightbox ---------- */
  const shotGroups = document.querySelectorAll(".shots, .phones");
  if (shotGroups.length) {
    const backdrop = document.createElement("div");
    backdrop.className = "lb-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.innerHTML =
      '<button class="lb-close" type="button" aria-label="إغلاق">✕</button>' +
      '<button class="lb-nav lb-prev" type="button" aria-label="السابق">‹</button>' +
      '<div class="lb-stage"><img alt=""></div>' +
      '<div class="lb-caption"></div>' +
      '<button class="lb-nav lb-next" type="button" aria-label="التالي">›</button>';
    document.body.appendChild(backdrop);

    const lbImg = backdrop.querySelector(".lb-stage img");
    const lbCap = backdrop.querySelector(".lb-caption");
    const btnClose = backdrop.querySelector(".lb-close");
    const btnPrev = backdrop.querySelector(".lb-prev");
    const btnNext = backdrop.querySelector(".lb-next");
    let groupImgs = [];
    let currentIdx = 0;

    function showAt(idx) {
      if (!groupImgs.length) return;
      currentIdx = (idx + groupImgs.length) % groupImgs.length;
      const target = groupImgs[currentIdx];
      lbImg.src = target.currentSrc || target.src;
      lbImg.alt = target.alt || "";
      const fig = target.closest("figure");
      const cap = fig && fig.querySelector("figcaption");
      lbCap.textContent = (cap && cap.textContent) || target.alt || "";
      const multi = groupImgs.length > 1;
      btnPrev.hidden = !multi;
      btnNext.hidden = !multi;
    }
    function openLb(imgs, idx) {
      groupImgs = imgs;
      showAt(idx);
      backdrop.classList.add("open");
      document.body.style.overflow = "hidden";
    }
    function closeLb() {
      backdrop.classList.remove("open");
      document.body.style.overflow = "";
    }

    shotGroups.forEach((group) => {
      const imgs = Array.from(group.querySelectorAll("img"));
      imgs.forEach((img, idx) => {
        img.addEventListener("click", () => openLb(imgs, idx));
      });
    });

    btnClose.addEventListener("click", closeLb);
    btnPrev.addEventListener("click", (e) => { e.stopPropagation(); showAt(currentIdx - 1); });
    btnNext.addEventListener("click", (e) => { e.stopPropagation(); showAt(currentIdx + 1); });
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) closeLb(); });
    let touchX = null;
    backdrop.addEventListener("touchstart", (e) => {
      if (e.touches && e.touches.length === 1) touchX = e.touches[0].clientX;
    }, { passive: true });
    backdrop.addEventListener("touchend", (e) => {
      if (touchX == null || !e.changedTouches || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchX;
      touchX = null;
      if (Math.abs(dx) < 42) return;
      const rtl = document.documentElement.dir === "rtl";
      showAt(currentIdx + ((dx < 0) === rtl ? -1 : 1));
    }, { passive: true });
    document.addEventListener("keydown", (e) => {
      if (!backdrop.classList.contains("open")) return;
      if (e.key === "Escape") closeLb();
      else if (e.key === "ArrowLeft") showAt(currentIdx + (document.documentElement.dir === "rtl" ? 1 : -1));
      else if (e.key === "ArrowRight") showAt(currentIdx + (document.documentElement.dir === "rtl" ? -1 : 1));
    });
  }

  /* ---------- offline QR quick-download card & sticky bar on app pages ---------- */
  const appHero = document.querySelector(".app-hero");
  if (appHero) {
    const heroDl = appHero.querySelector("[data-download]");
    const dlInfo = appHero.querySelector(".dl-info");
    const appKey = heroDl && heroDl.dataset.download;
    const qrFiles = {
      afyamate: "assets/img/qr-afyamate.svg",
      azkar: "assets/img/qr-azkar.svg",
      radio: "assets/img/qr-radio.svg",
      iptvplayer: "assets/img/qr-iptvplayer.svg",
    };
    if (dlInfo && appKey && qrFiles[appKey]) {
      const qrBox = document.createElement("div");
      qrBox.className = "dl-qr";
      qrBox.innerHTML =
        '<img src="' + base + qrFiles[appKey] + '" alt="QR" loading="lazy">' +
        '<div class="dl-qr-text"><b></b><span></span></div>';
      dlInfo.appendChild(qrBox);
      const syncQr = () => {
        qrBox.querySelector("b").textContent = t("تحميل سريع بالكاميرا (QR)", "Quick camera download (QR)");
        qrBox.querySelector("span").textContent = t(
          "لو فاتح الموقع من الكمبيوتر، امسح الكود بكاميرا موبايلك لتحميل ملف APK مباشرة.",
          "Browsing on desktop? Scan with your phone camera to download the APK directly."
        );
      };
      syncQr();
      if (langBtn) langBtn.addEventListener("click", () => setTimeout(syncQr, 0));
    }
    if (heroDl && heroDl.href) {
      const iconEl = appHero.querySelector(".app-icon");
      const titleEl = appHero.querySelector("h1");
      const tagEl = appHero.querySelector(".tag");
      const bar = document.createElement("div");
      bar.className = "sticky-dl";
      bar.innerHTML =
        (iconEl ? '<img src="' + iconEl.getAttribute("src") + '" alt="">' : "") +
        '<div class="sticky-dl-meta"><b></b><small></small></div>' +
        '<a class="btn btn-teal" href="' + heroDl.href + '"></a>';
      document.body.appendChild(bar);
      const syncBar = () => {
        bar.querySelector("b").textContent = titleEl ? titleEl.textContent.trim() : "";
        bar.querySelector("small").textContent = tagEl ? tagEl.textContent.trim() : "";
        bar.querySelector("a").textContent = t("حمّل التطبيق", "Download APK");
      };
      syncBar();
      if (langBtn) langBtn.addEventListener("click", () => setTimeout(syncBar, 0));
      const updateBar = () => {
        const rect = appHero.getBoundingClientRect();
        const show = rect.bottom < 0;
        bar.classList.toggle("show", show);
        document.body.classList.toggle("has-sticky-dl", show);
      };
      window.addEventListener("scroll", updateBar, { passive: true });
      updateBar();
    }
  }

  /* ---------- article category filters + inline search (articles/index.html) ---------- */
  const artFilterBtns = document.querySelectorAll("[data-article-filter]");
  const artSearch = document.querySelector("[data-article-search]");
  const artGrid = document.querySelector("[data-articles-grid]");
  if (artGrid && (artFilterBtns.length || artSearch)) {
    let activeCat = "all";
    const applyArticleFilter = () => {
      const q = (artSearch ? artSearch.value : "").trim().toLowerCase();
      artGrid.querySelectorAll("[data-article-cat]").forEach((card) => {
        const cats = (card.dataset.articleCat || "").split(/\s+/);
        const matchCat = activeCat === "all" || cats.includes(activeCat);
        const matchQ = !q || card.textContent.toLowerCase().includes(q);
        card.hidden = !(matchCat && matchQ);
      });
    };
    artFilterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCat = btn.dataset.articleFilter || "all";
        artFilterBtns.forEach((b) => b.classList.toggle("active", b === btn));
        applyArticleFilter();
      });
    });
    if (artSearch) artSearch.addEventListener("input", applyArticleFilter);
  }

  /* ---------- article reading progress, estimated read time & related articles ---------- */
  const prose = document.querySelector("main .prose");
  const isArticlePage = Boolean(prose && /\/articles\/(?!index\.html$)[^/]+\.html$/i.test(location.pathname));
  if (isArticlePage) {
    const bar = document.createElement("div");
    bar.className = "read-progress";
    bar.setAttribute("aria-hidden", "true");
    document.body.appendChild(bar);
    const updateProgress = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100));
      bar.style.width = pct.toFixed(1) + "%";
    };
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress, { passive: true });
    updateProgress();

    const words = (prose.textContent || "").trim().split(/\s+/).filter(Boolean).length;
    const mins = Math.max(1, Math.round(words / 180));
    const h1 = prose.querySelector("h1");
    const readPill = document.createElement("div");
    readPill.className = "read-time-pill";
    if (h1) h1.insertAdjacentElement("afterend", readPill);

    const currentFile = location.pathname.split("/").pop();
    const articleEntries = INDEX.filter((e) => e[2].startsWith("articles/") && e[2] !== "articles/index.html" && !e[2].endsWith("/" + currentFile));
    const seed = currentFile.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
    const picked = [];
    for (let i = 0; i < Math.min(3, articleEntries.length); i++) {
      picked.push(articleEntries[(seed + i * 3) % articleEntries.length]);
    }
    const relatedWrap = document.createElement("aside");
    relatedWrap.className = "related-articles";
    prose.appendChild(relatedWrap);

    const syncArticleTools = () => {
      readPill.textContent = lang() === "en"
        ? "⏱ " + mins + " min read"
        : "⏱ وقت القراءة: " + (mins === 1 ? "دقيقة واحدة" : mins === 2 ? "دقيقتان" : mins + " دقائق");
      relatedWrap.innerHTML =
        "<h3>" + t("مقالات أخرى قد تهمّك", "More articles you may like") + "</h3>" +
        '<div class="related-grid">' +
        picked.map((e) =>
          '<a class="card related-card" href="' + base + e[2] + '">' +
          "<b>" + (lang() === "en" ? e[1] : e[0]) + "</b>" +
          "<span>" + t("اقرأ المقال ←", "Read article →") + "</span></a>"
        ).join("") +
        "</div>";
    };
    syncArticleTools();
    new MutationObserver(syncArticleTools).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang"],
    });
  }

  /* ---------- back-to-top floating button ---------- */
  const topBtn = document.createElement("button");
  topBtn.type = "button";
  topBtn.className = "to-top";
  topBtn.textContent = "↑";
  topBtn.setAttribute("aria-label", t("العودة للأعلى", "Back to top"));
  topBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  document.body.appendChild(topBtn);
  window.addEventListener("scroll", () => {
    topBtn.classList.toggle("show", window.scrollY > 420);
  }, { passive: true });
})();
