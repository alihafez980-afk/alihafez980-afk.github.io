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
  const SLUG_RE = /^[a-z][a-z0-9-]{1,29}$/;
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));
  const safeHref = (raw, allowRelative) => {
    const s = String(raw || "").trim();
    if (!s) return "";
    if (/^https:\/\//i.test(s)) return s;
    if (allowRelative && !/^[a-z][a-z0-9+.-]*:/i.test(s) && !s.startsWith("//")) return s;
    return "";
  };
  const isTrustedDownloadUrl = (raw) => {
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
  };
  const safeDownloadHref = (raw, fallback) =>
    isTrustedDownloadUrl(raw) ? String(raw).trim() : (safeHref(fallback, true) || "");

  /* ---------- dark mode (saved) ---------- */
  const THEME_KEY = "ali-apps-theme";
  let themeBtn;
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute("content", theme === "dark" ? "#0a1714" : "#07231f");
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
    ["راوتري: إدارة الراوتر والواي فاي وBROVI 5G وZTE H188A", "MyRouter: router & Wi-Fi manager for BROVI 5G & ZTE H188A", "apps/myrouter.html", "راوتري راوتر واي فاي DNS ZTE H188A BROVI 5G حظر ضيوف جدولة myrouter router wifi admin"],
    ["ماسح PDF الذكي: مسح المستندات والهويات بدون إنترنت", "Smart PDF Scanner: offline document scanner & PDF tools", "apps/smart-pdf.html", "ماسح PDF الذكي مستندات هوية جواز توقيع دمج ضغط smart pdf scanner document merge sign"],
    ["مصاريفي: إدارة المصاريف والميزانية بدون إنترنت", "Masarifi: offline expense & budget manager", "apps/masarifi.html", "مصاريفي مصاريف ميزانية راتب ادخار فواتير PDF Excel PIN masarifi budget expense savings"],
    ["أذكاري: مواقيت الصلاة والأذكار والمصحف", "Azkari: prayer times, azkar and mushaf", "apps/azkar.html", "صلاة أذان أذكار مصحف قبلة prayer adhan qibla"],
    ["IPTV Player: مشغّل قوائمك الخاصة", "IPTV Player: your own playlists", "apps/iptv-player.html", "قنوات أفلام مسلسلات M3U Xtream channels movies"],
    ["راديو: إذاعات قرآن وأخبار مصرية مباشرة", "Radio: live Quran and Egyptian news stations", "apps/radio.html", "راديو إذاعة قرآن أخبار مصر تسجيل منبه radio quran news"],
    ["صحتي ودوائي: متابعة الأدوية والصحة والساعة الذكية", "AfyaMate: medications, health & smartwatch tracker", "apps/afyamate.html", "صحتي دوائي صحة أدوية دواء ماء نوم ساعة صيام ضغط سكر PDF afyamate health medication water sleep"],
    ["دليل حماية وإعدادات راوتر WE وراوترات 5G بسهولة", "Guide to securing WE ZTE H188A & BROVI 5G routers", "articles/router-security-guide.html", "راوتر WE ZTE H188A BROVI 5G DNS إخفاء واي فاي حظر متطفلين router security"],
    ["إزاي تنظّم راتبك ومصاريفك بقاعدة 50/30/20 وتحسب زكاتك", "How to budget your salary with 50/30/20 & Zakat", "articles/salary-budget-50-30-20.html", "راتب مصاريف ميزانية 50 30 20 زكاة مصاريفي salary budget zakat"],
    ["تصوير المستندات والبطاقة الشخصية وتحويلها إلى PDF أوفلاين", "Scan documents & ID cards to PDF offline safely", "articles/scan-documents-pdf-offline.html", "مسح مستندات بطاقة هوية تحويل صور PDF توقيع أوفلاين scan pdf offline"],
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
    if (q.length < 2) { searchResults.textContent = ""; searchResults.hidden = true; return; }
    const hits = INDEX.filter((e) => (e[0] + " " + e[1] + " " + e[3]).toLowerCase().includes(q)).slice(0, 8);
    searchResults.hidden = false;
    searchResults.innerHTML = hits.length
      ? hits.map((e) => '<a href="' + esc(safeHref(base + e[2], true)) + '">' + esc(lang() === "en" ? e[1] : e[0]) + "</a>").join("")
      : '<span class="search-none">' + esc(t("مفيش نتائج مطابقة", "No matching results")) + "</span>";
  }

  /* ---------- dynamic apps registry + GitHub Releases stats & latest releases ---------- */
  let registryApps = [
    { id: "myrouter", nameAr: "راوتري", nameEn: "MyRouter", page: "apps/myrouter.html" },
    { id: "smartpdf", releasePrefix: "smart-pdf", nameAr: "ماسح PDF الذكي", nameEn: "Smart PDF Scanner", page: "apps/smart-pdf.html" },
    { id: "masarifi", nameAr: "مصاريفي", nameEn: "Masarifi", page: "apps/masarifi.html" },
    { id: "afyamate", nameAr: "صحتي ودوائي", nameEn: "AfyaMate", page: "apps/afyamate.html" },
    { id: "azkar", nameAr: "أذكاري", nameEn: "Azkari", page: "apps/azkar.html" },
    { id: "radio", nameAr: "راديو", nameEn: "Radio", page: "apps/radio.html" },
    { id: "iptvplayer", nameAr: "IPTV Player", nameEn: "IPTV Player", page: "apps/iptv-player.html" },
  ];
  let stats = null;
  let latestByApp = null;
  let rawReleases = null;

  function recomputeReleaseStats() {
    if (!rawReleases) return;
    stats = {};
    latestByApp = {};
    registryApps.forEach((a) => { stats[a.id] = 0; });
    rawReleases.forEach((rel) => {
      const tag = String(rel.tag_name || "");
      const match = registryApps.find((a) => tag.startsWith((a.releasePrefix || a.id) + "-"));
      if (match) {
        (rel.assets || []).forEach((asset) => { stats[match.id] += asset.download_count || 0; });
        if (!latestByApp[match.id]) latestByApp[match.id] = rel;
      }
    });
    window.__ALI_APP_DOWNLOADS = stats;
    renderStats();
    window.dispatchEvent(new CustomEvent("ali-downloads-ready", { detail: stats }));
  }

  function renderStats() {
    const loc = lang() === "en" ? "en-US" : "ar-EG";
    document.querySelectorAll("[data-apps-count]").forEach((el) => {
      el.textContent = String(registryApps.length);
    });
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
          heroDl.innerHTML = "<b>" + esc(total.toLocaleString(loc)) + "+</b><span>" +
            esc(t("عملية تحميل مباشرة من GitHub", "Direct downloads from GitHub")) + "</span>";
          heroDl.hidden = false;
        }
      }
    }
    const relWrap = document.querySelector("[data-latest-releases]");
    if (relWrap && registryApps.length) {
      const list = registryApps.filter((a) => (latestByApp && latestByApp[a.id]) || a.version).slice(0, 8);
      if (list.length) {
        relWrap.innerHTML = list.map((info) => {
          const rel = latestByApp && latestByApp[info.id];
          const dt = rel && rel.published_at
            ? new Date(rel.published_at).toLocaleDateString(loc, { year: "numeric", month: "short", day: "numeric" })
            : (lang() === "en" ? (info.updatedEn || "") : (info.updatedAr || ""));
          const apk = rel && (rel.assets || []).find((a) => a.name && a.name.endsWith(".apk"));
          const rawDl = apk ? apk.browser_download_url : (info.downloadUrl || (base + info.page));
          const dlUrl = safeDownloadHref(rawDl, base + info.page);
          const pageHref = safeHref(base + info.page, true);
          const ver = rel && rel.tag_name
            ? String(rel.tag_name).replace(/^[a-z0-9-]+?-/i, "")
            : String(info.version || "");
          return '<article class="card release-card">' +
            '<div class="review-card-head"><b>' + esc(lang() === "en" ? info.nameEn : info.nameAr) + '</b><span class="tag">v' + esc(ver) + '</span></div>' +
            '<small>' + (dt ? esc(t("نُشر في ", "Released ") + dt) : "") + '</small>' +
            '<div class="release-actions"><a class="btn btn-teal" href="' + esc(dlUrl) + '">' + esc(t("تحميل APK", "Download APK")) + '</a>' +
            '<a class="release-more" href="' + esc(pageHref) + '">' + esc(t("التفاصيل", "Details")) + '</a></div></article>';
        }).join("");
      }
    }
  }

  const registryReady = fetch(base + "assets/apps-registry.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && Array.isArray(data.apps) && data.apps.length) {
        registryApps = data.apps.filter((a) => a && SLUG_RE.test(a.id));
        registryApps.forEach((a) => {
          const safePage = safeHref(a.page, true);
          if (safePage && !INDEX.some((e) => e[2] === safePage)) {
            INDEX.unshift([String(a.nameAr || a.id), String(a.nameEn || a.id), safePage, String(a.keywords || "")]);
          }
          if (isTrustedDownloadUrl(a.downloadUrl)) {
            const safeDl = String(a.downloadUrl).trim();
            document.querySelectorAll('[data-download="' + a.id + '"]').forEach((el) => {
              el.href = safeDl;
            });
          }
        });
        recomputeReleaseStats();
        renderStats();
      }
      return registryApps;
    })
    .catch(() => registryApps);

  if (document.querySelector("[data-stats]") || document.querySelector("[data-latest-releases]") || document.querySelector("[data-apps-directory]")) {
    fetch("https://api.github.com/repos/alihafez980-afk/ali-apps/releases?per_page=100")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((rels) => {
        rawReleases = Array.isArray(rels) ? rels : [];
        recomputeReleaseStats();
      })
      .catch(() => {}); // offline / rate-limited: stats line simply stays hidden
  }

  /* ---------- reviews are handled live via assets/reviews-cloud.js (Firestore) ---------- */

  /* ---------- newsletter (honest: opens the mail app, nothing auto-sent) ---------- */
  document.querySelectorAll("[data-newsletter]").forEach((form) => {
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const email = String(new FormData(form).get("email") || "").replace(/[\r\n]/g, "").trim().slice(0, 120);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
      const subject = t("اشتراك في نشرة إصدارات تطبيقات علي حافظ", "Subscribe to Ali Hafez apps release updates");
      const body = t("عايز أعرف أول ما ينزل إصدار جديد. بريدي: ", "Please let me know when a new release is out. My email: ") + email;
      window.location.href = "mailto:alihafez@muse.ai?subject=" +
        encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    });
  });

  /* ---------- browser update notifications (local opt-in, honest limits) ---------- */
  // Bump CONTENT_VERSION whenever new articles/content ship; returning
  // opted-in visitors then get one local notification about the update.
  const CONTENT_VERSION = "2027-01-02-all-7-apps-v73";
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

  /* ---------- header controls (with compact mobile collapsible search) ---------- */
  const nav = document.querySelector(".nav");
  let searchToggleBtn = null;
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

    searchToggleBtn = document.createElement("button");
    searchToggleBtn.type = "button";
    searchToggleBtn.className = "search-toggle-btn";
    searchToggleBtn.setAttribute("aria-expanded", "false");
    searchToggleBtn.setAttribute("aria-label", t("فتح البحث", "Open search"));
    searchToggleBtn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/></svg>';
    searchToggleBtn.addEventListener("click", () => {
      const open = nav.classList.toggle("search-open");
      searchToggleBtn.setAttribute("aria-expanded", String(open));
      if (open) searchInput.focus();
      else searchResults.hidden = true;
    });

    document.addEventListener("click", (e) => {
      if (!box.contains(e.target) && e.target !== searchToggleBtn && !searchToggleBtn.contains(e.target)) {
        searchResults.hidden = true;
        if (nav.classList.contains("search-open") && !searchInput.value.trim()) {
          nav.classList.remove("search-open");
          searchToggleBtn.setAttribute("aria-expanded", "false");
        }
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("search-open")) {
        nav.classList.remove("search-open");
        searchToggleBtn.setAttribute("aria-expanded", "false");
        searchResults.hidden = true;
      }
    });

    themeBtn = document.createElement("button");
    themeBtn.type = "button";
    themeBtn.className = "theme-btn";
    themeBtn.addEventListener("click", () =>
      applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
    nav.append(searchToggleBtn, box, themeBtn);
  }

  /* ---------- shimmer skeletons until async GitHub / Firestore sections hydrate ---------- */
  const initReleasesWrap = document.querySelector("[data-latest-releases]");
  if (initReleasesWrap && !initReleasesWrap.children.length) {
    initReleasesWrap.innerHTML = '<div class="skel-card" aria-hidden="true"></div>'.repeat(4);
  }
  const initRecentWrap = document.querySelector("[data-recent-reviews]");
  if (initRecentWrap && !initRecentWrap.children.length) {
    initRecentWrap.innerHTML = '<div class="grid grid-3" aria-hidden="true">' + '<div class="skel-card"></div>'.repeat(3) + "</div>";
  }

  /* ---------- hero phone carousel (showcases all 7 apps gently) ---------- */
  const heroPhones = document.querySelector("[data-hero-phones]");
  if (heroPhones) {
    const pairs = [
      [
        { src: "assets/img/myrouter-home.webp?v=73", ar: "لقطة من تطبيق راوتري", en: "MyRouter screenshot" },
        { src: "assets/img/masarifi-home.webp?v=73", ar: "لقطة من تطبيق مصاريفي", en: "Masarifi screenshot" },
      ],
      [
        { src: "assets/img/smart-pdf-docs.webp?v=73", ar: "لقطة من تطبيق ماسح PDF الذكي", en: "Smart PDF Scanner screenshot" },
        { src: "assets/img/afyamate-home.webp?v=73", ar: "لقطة من تطبيق صحتي ودوائي", en: "AfyaMate screenshot" },
      ],
      [
        { src: "assets/img/azkar-qibla.webp?v=73", ar: "لقطة من تطبيق أذكاري", en: "Azkari screenshot" },
        { src: "assets/img/radio-home.webp?v=73", ar: "لقطة من تطبيق راديو", en: "Radio screenshot" },
      ],
      [
        { src: "assets/img/iptv-home.webp?v=73", ar: "لقطة من تطبيق IPTV Player", en: "IPTV Player screenshot" },
        { src: "assets/img/myrouter-console.webp?v=73", ar: "لوحة الراوتر في تطبيق راوتري", en: "MyRouter console screenshot" },
      ],
    ];
    const imgs = heroPhones.querySelectorAll("img");
    if (imgs.length === 2) {
      let pairIdx = 0;
      const dotsWrap = document.createElement("div");
      dotsWrap.className = "hero-phone-dots";
      const dots = pairs.map((_, i) => {
        const d = document.createElement("button");
        d.type = "button";
        d.className = "hero-phone-dot" + (i === 0 ? " active" : "");
        d.setAttribute("aria-label", String(i + 1));
        d.addEventListener("click", () => setPair(i));
        dotsWrap.appendChild(d);
        return d;
      });
      heroPhones.insertAdjacentElement("afterend", dotsWrap);
      function setPair(idx) {
        pairIdx = idx % pairs.length;
        dots.forEach((d, i) => d.classList.toggle("active", i === pairIdx));
        imgs.forEach((im) => { im.style.opacity = "0"; });
        setTimeout(() => {
          pairs[pairIdx].forEach((item, k) => {
            imgs[k].src = base + item.src;
            imgs[k].alt = lang() === "en" ? item.en : item.ar;
            imgs[k].style.opacity = "1";
          });
        }, 180);
      }
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        let paused = false;
        heroPhones.addEventListener("mouseenter", () => { paused = true; });
        heroPhones.addEventListener("mouseleave", () => { paused = false; });
        setInterval(() => { if (!paused) setPair(pairIdx + 1); }, 5500);
      }
    }
  }

  function syncLang() {
    if (searchInput) {
      searchInput.placeholder = t("ابحث في الموقع…", "Search the site…");
      searchInput.setAttribute("aria-label", t("بحث في الموقع", "Search the site"));
      renderSearch(searchInput.value);
    }
    if (searchToggleBtn) {
      searchToggleBtn.setAttribute("aria-label", t("فتح البحث", "Open search"));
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

  new MutationObserver(syncLang).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["lang"],
  });
  applyTheme(savedTheme);
  syncLang();

  /* ---------- app category filters, live search, live sort, dynamic directory & tabbed showcase ---------- */
  const filterBtns = document.querySelectorAll("[data-app-filter]");
  const appsGrid = document.querySelector("[data-apps-grid]");
  const appSearchInput = document.querySelector("[data-app-search]");
  const appSortSelect = document.querySelector("[data-app-sort]");
  let activeAppCat = "all";

  function applyAppsFilterAndSort() {
    if (!appsGrid) return;
    const q = (appSearchInput ? appSearchInput.value : "").trim().toLowerCase();
    const sortMode = appSortSelect ? appSortSelect.value : "default";
    const cards = Array.from(appsGrid.querySelectorAll("[data-category]"));
    cards.forEach((card, idx) => {
      if (!card.dataset.origIdx) card.dataset.origIdx = String(idx);
      const cats = (card.dataset.category || "").split(/\s+/);
      const matchCat = activeAppCat === "all" || cats.includes(activeAppCat);
      const matchQ = !q || card.textContent.toLowerCase().includes(q);
      card.hidden = !(matchCat && matchQ);
    });
    if (sortMode !== "default") {
      const downloadsMap = window.__ALI_APP_DOWNLOADS || {};
      const ratingsMap = window.__ALI_APP_RATINGS || {};
      cards.sort((a, b) => {
        const idA = a.dataset.appId || "";
        const idB = b.dataset.appId || "";
        if (sortMode === "downloads") return (downloadsMap[idB] || 0) - (downloadsMap[idA] || 0);
        if (sortMode === "rating") return (ratingsMap[idB] || 0) - (ratingsMap[idA] || 0);
        return Number(a.dataset.origIdx || 0) - Number(b.dataset.origIdx || 0);
      });
      cards.forEach((c) => appsGrid.appendChild(c));
    } else {
      cards.sort((a, b) => Number(a.dataset.origIdx || 0) - Number(b.dataset.origIdx || 0));
      cards.forEach((c) => appsGrid.appendChild(c));
    }
  }

  if (filterBtns.length && appsGrid) {
    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeAppCat = btn.dataset.appFilter || "all";
        filterBtns.forEach((b) => b.classList.toggle("active", b === btn));
        applyAppsFilterAndSort();
      });
    });
  }
  if (appSearchInput) appSearchInput.addEventListener("input", applyAppsFilterAndSort);
  if (appSortSelect) appSortSelect.addEventListener("change", applyAppsFilterAndSort);
  window.addEventListener("ali-downloads-ready", applyAppsFilterAndSort);
  window.addEventListener("ali-ratings-ready", applyAppsFilterAndSort);

  // Dynamic Apps Directory renderer (apps/index.html)
  const dirGrid = document.querySelector("[data-apps-directory]");
  function renderAppsDirectory() {
    if (!dirGrid || !registryApps.length) return;
    const isEn = lang() === "en";
    dirGrid.innerHTML = registryApps.map((a, idx) => {
      const name = isEn ? a.nameEn : a.nameAr;
      const tag = isEn ? a.taglineEn : a.taglineAr;
      const catLbl = isEn ? a.categoryLabelEn : a.categoryLabelAr;
      const verLbl = isEn ? ("Version " + a.version + " available") : ("إصدار " + a.version + " متاح للتحميل");
      const meta = isEn
        ? ("Size " + a.size + " · Android " + a.minAndroid + "+ · Updated " + a.updatedEn)
        : ("الحجم " + a.size + " · أندرويد " + a.minAndroid + " أو أحدث · آخر تحديث " + a.updatedAr);
      const iconHref = safeHref(base + a.icon, true);
      const pageHref = safeHref(base + a.page, true);
      const dlHref = safeDownloadHref(a.downloadUrl, pageHref);
      return '<article class="card" data-orig-idx="' + idx + '" data-app-id="' + esc(a.id) + '" data-category="' + esc((a.categories || []).join(" ")) + '">' +
        '<div class="app-head">' +
        '<img class="app-icon" src="' + esc(iconHref) + '" alt="' + esc(name) + '">' +
        '<div><h3>' + esc(name) + '</h3><div class="app-badges">' +
        '<span class="tag">' + esc(verLbl) + '</span>' +
        '<span class="tag cat">' + esc(catLbl) + '</span>' +
        '<a class="rating-badge" data-rating-badge="' + esc(a.id) + '" href="' + esc(pageHref) + '#reviews" hidden></a>' +
        '</div></div></div>' +
        '<p>' + esc(tag) + '</p>' +
        '<div class="app-actions"><a class="btn btn-teal" href="' + esc(dlHref) + '">' + esc(t("حمّل التطبيق", "Download app")) + '</a>' +
        '<a class="btn btn-outline-teal" href="' + esc(pageHref) + '">' + esc(t("تفاصيل التطبيق", "App details")) + '</a></div>' +
        '<p class="stat-line" data-stats="' + esc(a.id) + '" hidden></p>' +
        '<p class="dl-meta">' + esc(meta) + '</p></article>';
    }).join("");
    renderStats();
    applyAppsFilterAndSort();
    window.dispatchEvent(new CustomEvent("ali-directory-rendered"));
  }

  // Unified Tabbed App Showcase (index.html — scales cleanly to 10+ apps)
  const showcaseRoot = document.querySelector("[data-showcase]");
  let activeShowcaseId = null;
  function renderShowcase() {
    if (!showcaseRoot || !registryApps.length) return;
    const isEn = lang() === "en";
    if (!activeShowcaseId || !registryApps.some((a) => a.id === activeShowcaseId)) {
      activeShowcaseId = registryApps[0].id;
    }
    const appObj = registryApps.find((a) => a.id === activeShowcaseId) || registryApps[0];
    const name = isEn ? appObj.nameEn : appObj.nameAr;
    const tag = isEn ? appObj.taglineEn : appObj.taglineAr;
    const tabsHtml = registryApps.map((a) => {
      const aName = isEn ? a.nameEn : a.nameAr;
      const active = a.id === appObj.id;
      const aIcon = safeHref(base + a.icon, true);
      return '<button type="button" class="showcase-tab' + (active ? " active" : "") + '" role="tab" aria-selected="' + active + '" data-showcase-tab="' + esc(a.id) + '">' +
        '<img src="' + esc(aIcon) + '" alt="">' + esc(aName) + '</button>';
    }).join("");
    const shotsHtml = (appObj.shots || []).map((s) => {
      const sSrc = safeHref(base + s.src, true);
      const cap = isEn ? s.capEn : s.capAr;
      return '<figure><img src="' + esc(sSrc) + '" alt="' + esc(cap) + '" loading="lazy"><figcaption>' + esc(cap) + '</figcaption></figure>';
    }).join("");
    const videoSrc = appObj.video ? safeHref(base + appObj.video, true) : "";
    const posterSrc = appObj.videoPoster ? safeHref(base + appObj.videoPoster, true) : "";
    const videoHtml = videoSrc
      ? '<div class="showcase-video-row"><figure><video controls preload="metadata" poster="' + esc(posterSrc) + '" src="' + esc(videoSrc) + '"></video><figcaption>' +
        esc(isEn ? (name + " promo video") : ("فيديو " + name + " الترويجي")) + '</figcaption></figure></div>'
      : "";
    const pageHref = safeHref(base + appObj.page, true);
    const dlHref = safeDownloadHref(appObj.downloadUrl, pageHref);
    showcaseRoot.innerHTML =
      '<div class="showcase-tabs" role="tablist">' + tabsHtml + '</div>' +
      '<div class="showcase-panel">' +
      '<p class="sub" style="margin-bottom:1.2rem">' + esc(tag) + '</p>' +
      '<div class="shots shots-4">' + shotsHtml + '</div>' +
      videoHtml +
      '<div class="app-actions app-actions--center" style="margin-top:1.4rem">' +
      '<a class="btn btn-teal" href="' + esc(dlHref) + '">' + esc(t("حمّل التطبيق", "Download app")) + '</a>' +
      '<a class="btn btn-outline-teal" href="' + esc(pageHref) + '">' + esc(t("تفاصيل التطبيق", "App details")) + '</a>' +
      '</div></div>';

    showcaseRoot.querySelectorAll("[data-showcase-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeShowcaseId = btn.dataset.showcaseTab;
        renderShowcase();
      });
    });
    if (window.__aliBindLightbox) window.__aliBindLightbox(showcaseRoot);
  }

  /* ---------- full-screen screenshot lightbox ---------- */
  const hasLightboxTargets = Boolean(document.querySelector(".shots, .phones, [data-showcase]"));
  if (hasLightboxTargets) {
    const backdrop = document.createElement("div");
    backdrop.className = "lb-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-hidden", "true");
    backdrop.innerHTML =
      '<button class="lb-close" type="button" aria-label="إغلاق">✕</button>' +
      '<button class="lb-nav lb-prev" type="button" aria-label="السابق">‹</button>' +
      '<div class="lb-stage"></div>' +
      '<div class="lb-caption"></div>' +
      '<button class="lb-nav lb-next" type="button" aria-label="التالي">›</button>';
    document.body.appendChild(backdrop);

    const lbStage = backdrop.querySelector(".lb-stage");
    let lbImg = null;
    const lbCap = backdrop.querySelector(".lb-caption");
    const btnClose = backdrop.querySelector(".lb-close");
    const btnPrev = backdrop.querySelector(".lb-prev");
    const btnNext = backdrop.querySelector(".lb-next");
    let groupImgs = [];
    let currentIdx = 0;
    let lastFocused = null;

    function syncLbLabels() {
      btnClose.setAttribute("aria-label", t("إغلاق", "Close"));
      btnPrev.setAttribute("aria-label", t("السابق", "Previous"));
      btnNext.setAttribute("aria-label", t("التالي", "Next"));
    }
    syncLbLabels();
    new MutationObserver(syncLbLabels).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang"],
    });

    function showAt(idx) {
      if (!groupImgs.length) return;
      currentIdx = (idx + groupImgs.length) % groupImgs.length;
      const target = groupImgs[currentIdx];
      if (!lbImg) {
        lbImg = document.createElement("img");
        lbStage.appendChild(lbImg);
      }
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
      lastFocused = document.activeElement;
      groupImgs = imgs;
      showAt(idx);
      backdrop.classList.add("open");
      backdrop.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      btnClose.focus();
    }
    function closeLb() {
      backdrop.classList.remove("open");
      backdrop.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
      if (lbImg) {
        lbImg.remove();
        lbImg = null;
      }
      if (lastFocused && typeof lastFocused.focus === "function") {
        lastFocused.focus();
      }
      lastFocused = null;
    }

    function bindLightbox(root) {
      const scope = root || document;
      scope.querySelectorAll(".shots, .phones").forEach((group) => {
        const imgs = Array.from(group.querySelectorAll("img"));
        imgs.forEach((img, idx) => {
          if (img.dataset.lbBound) return;
          img.dataset.lbBound = "1";
          img.addEventListener("click", () => openLb(imgs, idx));
        });
      });
    }
    window.__aliBindLightbox = bindLightbox;
    bindLightbox(document);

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

  registryReady.then(() => {
    renderAppsDirectory();
    renderShowcase();
  });
  new MutationObserver(() => {
    renderAppsDirectory();
    renderShowcase();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  /* ---------- automatic Fresh/Updated badge on recently updated apps (<= 7 days) ---------- */
  function isRecentlyUpdated(updatedAtStr) {
    if (!updatedAtStr) return false;
    const ts = Date.parse(String(updatedAtStr) + "T00:00:00Z");
    if (!Number.isFinite(ts)) return false;
    const diffDays = (Date.now() - ts) / 86400000;
    return diffDays >= -2 && diffDays <= 7;
  }
  function renderFreshBadges() {
    registryApps.forEach((a) => {
      if (!a || !isRecentlyUpdated(a.updatedAt)) return;
      document.querySelectorAll('[data-app-id="' + a.id + '"] .app-badges').forEach((wrap) => {
        let badge = wrap.querySelector(".tag-fresh");
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "tag tag-fresh";
          wrap.prepend(badge);
        }
        badge.textContent = t("✨ محدّث", "✨ Updated");
      });
    });
  }
  registryReady.then(renderFreshBadges);
  new MutationObserver(renderFreshBadges).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["lang"],
  });

  /* ---------- offline QR quick-download card, SHA-256 verification, Related Apps & sticky bar on app pages ---------- */
  const appHero = document.querySelector(".app-hero");
  if (appHero) {
    const heroDl = appHero.querySelector("[data-download]");
    const dlInfo = appHero.querySelector(".dl-info");
    const appKey = heroDl && heroDl.dataset.download;
    const qrFiles = {
      myrouter: "assets/img/qr-myrouter.svg",
      smartpdf: "assets/img/qr-smart-pdf.svg",
      masarifi: "assets/img/qr-masarifi.svg",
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
      new MutationObserver(syncQr).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["lang"],
      });
    }
    if (dlInfo && appKey) {
      registryReady.then((appsList) => {
        const entry = (appsList || []).find((a) => a && a.id === appKey);
        const sha = entry && typeof entry.sha256 === "string" ? entry.sha256.trim() : "";
        if (!/^[a-f0-9]{64}$/i.test(sha)) return;
        const shaBox = document.createElement("div");
        shaBox.className = "dl-sha";
        const lbl = document.createElement("div");
        lbl.className = "dl-sha-label";
        const strong = document.createElement("b");
        const code = document.createElement("code");
        code.className = "dl-sha-code";
        code.title = sha;
        code.textContent = sha.slice(0, 16) + "…" + sha.slice(-12);
        lbl.append(strong, code);
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "dl-sha-copy";
        const syncSha = () => {
          strong.textContent = t("🔒 بصمة SHA-256:", "🔒 APK SHA-256:");
          copyBtn.textContent = t("نسخ البصمة", "Copy SHA-256");
        };
        syncSha();
        copyBtn.addEventListener("click", () => {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(sha).then(() => {
              copyBtn.textContent = t("تم النسخ ✓", "Copied ✓");
              setTimeout(syncSha, 2200);
            }).catch(() => {});
          }
        });
        new MutationObserver(syncSha).observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["lang"],
        });
        shaBox.append(lbl, copyBtn);
        dlInfo.appendChild(shaBox);
      });
    }
    // Related Apps discovery section ("More apps you may like")
    if (appKey) {
      const mainEl = document.querySelector("main");
      const bottomBandSection = mainEl ? mainEl.querySelector("section:last-of-type") : null;
      if (mainEl && bottomBandSection) {
        const relSec = document.createElement("section");
        relSec.className = "alt related-apps-section";
        relSec.hidden = true;
        bottomBandSection.insertAdjacentElement("beforebegin", relSec);
        const renderRelatedApps = () => {
          const others = registryApps.filter((a) => a && a.id !== appKey).slice(0, 3);
          if (!others.length) return;
          const isEn = lang() === "en";
          relSec.hidden = false;
          relSec.innerHTML =
            '<div class="wrap">' +
            '<h2 class="title">' + esc(t("تطبيقات أخرى قد تهمّك", "More apps you may like")) + '</h2>' +
            '<div class="related-apps-grid">' +
            others.map((a) => {
              const name = isEn ? a.nameEn : a.nameAr;
              const tag = isEn ? a.taglineEn : a.taglineAr;
              const href = safeHref(base + a.page, true);
              const icon = safeHref(base + a.icon, true);
              return '<a class="related-app-card" href="' + esc(href) + '">' +
                '<img src="' + esc(icon) + '" alt="' + esc(name) + '" loading="lazy">' +
                '<div><h3>' + esc(name) + '<span class="related-app-ver">v' + esc(a.version || "") + '</span></h3>' +
                '<p>' + esc(String(tag || "").slice(0, 110)) + (String(tag || "").length > 110 ? "…" : "") + '</p></div></a>';
            }).join("") +
            '</div></div>';
        };
        registryReady.then(renderRelatedApps);
        new MutationObserver(renderRelatedApps).observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["lang"],
        });
      }
    }
    if (heroDl && heroDl.href) {
      const iconEl = appHero.querySelector(".app-icon");
      const titleEl = appHero.querySelector("h1");
      const tagEl = appHero.querySelector(".tag");
      const safeIcon = iconEl ? safeHref(iconEl.getAttribute("src"), true) : "";
      const safeDlHref = isTrustedDownloadUrl(heroDl.href) ? String(heroDl.href).trim() : "";
      if (safeDlHref) {
        let dismissed = false;
        const bar = document.createElement("div");
        bar.className = "sticky-dl";
        bar.setAttribute("aria-hidden", "true");
        bar.inert = true;
        bar.innerHTML =
          (safeIcon ? '<img src="' + esc(safeIcon) + '" alt="">' : "") +
          '<div class="sticky-dl-meta"><b></b><small></small></div>' +
          '<a class="btn btn-teal" href="' + esc(safeDlHref) + '"></a>' +
          '<button type="button" class="sticky-dl-close" aria-label="إغلاق">✕</button>';
        document.body.appendChild(bar);
        const closeStickyBtn = bar.querySelector(".sticky-dl-close");
        const syncBar = () => {
          bar.querySelector("b").textContent = titleEl ? titleEl.textContent.trim() : "";
          bar.querySelector("small").textContent = tagEl ? tagEl.textContent.trim() : "";
          bar.querySelector("a").textContent = t("حمّل التطبيق", "Download APK");
          if (closeStickyBtn) closeStickyBtn.setAttribute("aria-label", t("إخفاء شريط التحميل", "Hide download bar"));
        };
        syncBar();
        new MutationObserver(syncBar).observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["lang"],
        });
        const updateBar = () => {
          const rect = appHero.getBoundingClientRect();
          const show = !dismissed && rect.bottom < 0;
          bar.classList.toggle("show", show);
          bar.setAttribute("aria-hidden", String(!show));
          bar.inert = !show;
          document.body.classList.toggle("has-sticky-dl", show);
        };
        if (closeStickyBtn) {
          closeStickyBtn.addEventListener("click", () => {
            dismissed = true;
            updateBar();
          });
        }
        window.addEventListener("scroll", updateBar, { passive: true });
        updateBar();
      }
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
        "<h3>" + esc(t("مقالات أخرى قد تهمّك", "More articles you may like")) + "</h3>" +
        '<div class="related-grid">' +
        picked.map((e) =>
          '<a class="card related-card" href="' + esc(safeHref(base + e[2], true)) + '">' +
          "<b>" + esc(lang() === "en" ? e[1] : e[0]) + "</b>" +
          "<span>" + esc(t("اقرأ المقال ←", "Read article →")) + "</span></a>"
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
  const syncTopBtnLabel = () => topBtn.setAttribute("aria-label", t("العودة للأعلى", "Back to top"));
  syncTopBtnLabel();
  new MutationObserver(syncTopBtnLabel).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["lang"],
  });
  topBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  document.body.appendChild(topBtn);
  window.addEventListener("scroll", () => {
    topBtn.classList.toggle("show", window.scrollY > 420);
  }, { passive: true });
})();
