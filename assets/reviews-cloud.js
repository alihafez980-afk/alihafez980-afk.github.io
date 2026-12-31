// Live shared user reviews powered by Firebase Firestore & Google Sign-In.
// Features: public live reviews + average rating badges (app pages & homepage),
// interactive 5-star picker + live character counter, deferred/explicit Google Sign-In,
// 2-tap inline delete, reviewer edit, and official Developer Reply (admin-only).
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const ADMIN_EMAIL = "alihafez980@gmail.com";
const SLUG_RE = /^[a-z][a-z0-9-]{1,29}$/;
const DEFAULT_APPS = [
  { id: "smartpdf", nameAr: "ماسح PDF الذكي", nameEn: "Smart PDF Scanner", page: "apps/smart-pdf.html" },
  { id: "masarifi", nameAr: "مصاريفي", nameEn: "Masarifi", page: "apps/masarifi.html" },
  { id: "afyamate", nameAr: "صحتي ودوائي", nameEn: "AfyaMate", page: "apps/afyamate.html" },
  { id: "azkar", nameAr: "أذكاري", nameEn: "Azkari", page: "apps/azkar.html" },
  { id: "radio", nameAr: "راديو", nameEn: "Radio", page: "apps/radio.html" },
  { id: "iptvplayer", nameAr: "IPTV Player", nameEn: "IPTV Player", page: "apps/iptv-player.html" },
];

async function loadAppsCatalog() {
  try {
    const regUrl = new URL("./apps-registry.json", import.meta.url);
    const res = await fetch(regUrl.href);
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.apps) && data.apps.length) return data.apps;
    }
  } catch (e) {}
  return DEFAULT_APPS;
}

const OperationType = Object.freeze({
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write",
});

const STAR_LABELS = {
  1: ["ضعيف (نجمة واحدة)", "Poor (1 star)"],
  2: ["مقبول (نجمتين)", "Fair (2 stars)"],
  3: ["جيد (٣ نجوم)", "Good (3 stars)"],
  4: ["جيد جدًا (٤ نجوم)", "Very good (4 stars)"],
  5: ["ممتاز! (٥ نجوم)", "Excellent! (5 stars)"],
};

const lang = () => (document.documentElement.lang === "en" ? "en" : "ar");
const t = (ar, en) => (lang() === "en" ? en : ar);
const esc = (s) =>
  String(s || "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));

function formatDate(ts) {
  if (!ts) return "";
  const d = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleDateString(lang() === "en" ? "en-US" : "ar-EG", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch (e) {
    return d.toISOString().slice(0, 10);
  }
}

function toMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  const ms = new Date(ts).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

async function loadFirebaseConfig() {
  const cfgUrl = new URL("../firebase-applet-config.json", import.meta.url);
  const res = await fetch(cfgUrl.href);
  if (!res.ok) throw new Error("Failed to load firebase-applet-config.json (" + res.status + ")");
  return res.json();
}

const DOC_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

function handleFirestoreError(auth, error, operationType, path) {
  const errInfo = {
    code: error && error.code ? String(error.code) : "unknown",
    operationType,
    path,
    authenticated: Boolean(auth && auth.currentUser),
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  return errInfo;
}

function getStandaloneUrl() {
  const u = new URL(window.location.href);
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    return new URL("https://alihafezapps.com/");
  }
  if (u.hostname === "127.0.0.1") u.hostname = "localhost";
  return u;
}

function safeRelativePage(raw) {
  const s = String(raw || "").trim();
  if (!s || /^[a-z][a-z0-9+.-]*:/i.test(s) || s.startsWith("//") || s.includes("..")) return "";
  return s;
}

function enhanceFormWidgets(form) {
  // 1) Interactive 5-star picker synced with <select name="stars">
  const select = form.querySelector('select[name="stars"]');
  if (select && !form.querySelector(".star-picker")) {
    const picker = document.createElement("div");
    picker.className = "star-picker";
    picker.setAttribute("role", "radiogroup");
    picker.setAttribute("aria-label", t("تقييمك بالنجوم", "Your star rating"));

    const starsWrap = document.createElement("div");
    starsWrap.className = "star-picker-btns";
    const labelSpan = document.createElement("span");
    labelSpan.className = "star-picker-label";

    const buttons = [];
    for (let v = 1; v <= 5; v++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "star-pick-btn";
      btn.dataset.starVal = String(v);
      btn.setAttribute("role", "radio");
      btn.textContent = "★";
      btn.addEventListener("click", () => {
        select.value = String(v);
        syncPicker();
      });
      btn.addEventListener("mouseenter", () => paintPicker(v));
      starsWrap.appendChild(btn);
      buttons.push(btn);
    }
    starsWrap.addEventListener("mouseleave", () => syncPicker());

    function paintPicker(activeVal) {
      buttons.forEach((b) => {
        const val = Number(b.dataset.starVal);
        b.classList.toggle("active", val <= activeVal);
        b.setAttribute("aria-checked", val === Number(select.value) ? "true" : "false");
        b.setAttribute("aria-label", val + "/5");
      });
      const pair = STAR_LABELS[activeVal] || STAR_LABELS[5];
      labelSpan.textContent = t(pair[0], pair[1]);
    }

    function syncPicker() {
      picker.setAttribute("aria-label", t("تقييمك بالنجوم", "Your star rating"));
      const cur = Math.min(5, Math.max(1, parseInt(select.value, 10) || 5));
      paintPicker(cur);
    }

    picker.appendChild(starsWrap);
    picker.appendChild(labelSpan);
    select.classList.add("sr-select");
    select.insertAdjacentElement("afterend", picker);
    select.addEventListener("change", syncPicker);
    form.addEventListener("reset", () => setTimeout(syncPicker, 0));
    form.__syncStarPicker = syncPicker;
    syncPicker();
  }

  // 2) Live character counter (0 / 500) under <textarea name="text">
  const textarea = form.querySelector('textarea[name="text"]');
  if (textarea && !form.querySelector(".char-counter")) {
    const max = parseInt(textarea.getAttribute("maxlength"), 10) || 500;
    const counter = document.createElement("div");
    counter.className = "char-counter";
    const syncCounter = () => {
      const len = textarea.value.length;
      counter.textContent = len + " / " + max;
      counter.classList.toggle("near-limit", len >= max - 50);
    };
    textarea.insertAdjacentElement("afterend", counter);
    textarea.addEventListener("input", syncCounter);
    form.addEventListener("reset", () => setTimeout(syncCounter, 0));
    form.__syncCharCounter = syncCounter;
    syncCounter();
  }
}

async function initCloudReviews() {
  const catalog = await loadAppsCatalog();
  const VALID_APPS = catalog.map((a) => a.id).filter((id) => SLUG_RE.test(id) && id !== "general");
  const VALID_APPS_SET = new Set(VALID_APPS);
  const isAllowedApp = (id) => Boolean(id && SLUG_RE.test(id) && id !== "general");

  const lists = Array.from(document.querySelectorAll("[data-review-list]")).filter((el) =>
    isAllowedApp(el.dataset.reviewList)
  );
  const forms = Array.from(document.querySelectorAll("[data-review-form]")).filter((el) =>
    isAllowedApp(el.dataset.reviewForm)
  );
  const ratingBadges = Array.from(document.querySelectorAll("[data-rating-badge]")).filter((el) =>
    isAllowedApp(el.dataset.ratingBadge)
  );
  const hasAppsDirectory = Boolean(document.querySelector("[data-apps-directory]"));
  const heroRatingEl = document.querySelector("[data-hero-rating]");
  const recentReviewsEl = document.querySelector("[data-recent-reviews]");

  if (!lists.length && !forms.length && !ratingBadges.length && !hasAppsDirectory && !heroRatingEl && !recentReviewsEl) return;

  // Clean up any legacy browser-only reviews stored before Firestore v30
  try {
    VALID_APPS.forEach((id) => localStorage.removeItem("ali-reviews-" + id));
  } catch (e) {}

  let config;
  try {
    config = await loadFirebaseConfig();
  } catch (err) {
    console.error("Cloud reviews init failed:", err);
    return;
  }

  const app = getApps().length ? getApps()[0] : initializeApp(config);
  const db = getFirestore(app, config.firestoreDatabaseId);
  const auth = getAuth(app);

  const inSubdir = /\/(apps|articles)\//i.test(window.location.pathname);
  const prefix = inSubdir ? "../" : "";
  const APP_META = {};
  catalog.forEach((a) => {
    const cleanPage = safeRelativePage(a.page);
    if (!cleanPage || !isAllowedApp(a.id)) return;
    APP_META[a.id] = { ar: a.nameAr, en: a.nameEn, href: prefix + cleanPage + "#reviews" };
  });

  // Homepage live rating badges + overall hero rating stat + recent reviews feed
  const homeStatsByApp = new Map();
  let homeRecentReviews = [];
  let homeFetchDone = false;

  function renderHomepageRatings() {
    let totalCount = 0;
    let totalStars = 0;
    homeStatsByApp.forEach((st) => {
      if (st && st.count) {
        totalCount += st.count;
        totalStars += st.sum;
      }
    });
    const liveBadges = Array.from(document.querySelectorAll("[data-rating-badge]")).filter((el) =>
      isAllowedApp(el.dataset.ratingBadge)
    );
    liveBadges.forEach((el) => {
      const appId = el.dataset.ratingBadge;
      const st = homeStatsByApp.get(appId);
      if (!st || !st.count) {
        el.hidden = true;
        return;
      }
      const avg = Math.round((st.sum / st.count) * 10) / 10;
      const loc = lang() === "en" ? "en-US" : "ar-EG";
      el.hidden = false;
      el.innerHTML =
        '<span class="rating-star" aria-hidden="true">★</span> ' +
        esc(avg.toLocaleString(loc)) +
        " · " +
        esc(st.count.toLocaleString(loc)) +
        " " +
        esc(st.count === 1 ? t("تقييم", "review") : t("تقييمات", "reviews"));
    });

    if (heroRatingEl) {
      if (totalCount > 0) {
        const avgAll = Math.round((totalStars / totalCount) * 10) / 10;
        const loc = lang() === "en" ? "en-US" : "ar-EG";
        heroRatingEl.innerHTML =
          "<b>★ " +
          esc(avgAll.toLocaleString(loc)) +
          " / 5</b><span>" +
          esc(
            t(
              "تقييم حقيقي من " + totalCount.toLocaleString(loc) + " مراجعة",
              "Live rating from " + totalCount.toLocaleString(loc) + " reviews"
            )
          ) +
          "</span>";
        heroRatingEl.hidden = false;
      } else {
        heroRatingEl.hidden = true;
      }
    }

    if (recentReviewsEl && homeFetchDone) {
      if (!homeRecentReviews.length) {
        recentReviewsEl.innerHTML =
          '<div class="card recent-empty">' +
          "<p>" +
          esc(
            t(
              "كن أول من يشارك تجربته مع تطبيقات علي حافظ! افتح صفحة أي تطبيق واكتب تقييمك ليظهر هنا لجميع الزوار.",
              "Be the first to share your experience with Ali Hafez's apps! Open any app page and post your review to appear live here."
            )
          ) +
          "</p>" +
          '<div class="hero-apps">' +
          VALID_APPS.map((id) => {
            const m = APP_META[id];
            return (
              '<a class="filter-chip" href="' +
              esc(m.href) +
              '">★ ' +
              esc(lang() === "en" ? m.en : m.ar) +
              "</a>"
            );
          }).join("") +
          "</div></div>";
        return;
      }

      recentReviewsEl.innerHTML =
        '<div class="grid grid-3">' +
        homeRecentReviews
          .slice(0, 6)
          .map((r) => {
            const m = APP_META[r.app] || APP_META.afyamate;
            const stars = Math.min(5, Math.max(1, parseInt(r.stars, 10) || 5));
            const dateStr = formatDate(r.updatedAt || r.createdAt);
            return (
              '<article class="card review-card">' +
              '<div class="review-card-head">' +
              '<div class="stars" aria-label="' +
              stars +
              '/5">' +
              "★".repeat(stars) +
              "☆".repeat(5 - stars) +
              "</div>" +
              '<a class="tag" href="' +
              esc(m.href) +
              '">' +
              esc(lang() === "en" ? m.en : m.ar) +
              "</a>" +
              "</div>" +
              "<p>" +
              esc(r.text) +
              "</p>" +
              "<small>" +
              esc(r.authorName || t("مستخدم", "User")) +
              (dateStr ? " · " + esc(dateStr) : "") +
              "</small>" +
              (r.adminReply
                ? '<div class="dev-reply"><div class="dev-reply-badge">✓ ' +
                  esc(t("رد المطور — علي حافظ", "Developer reply — Ali Hafez")) +
                  "</div><p>" +
                  esc(r.adminReply) +
                  "</p></div>"
                : "") +
              "</article>"
            );
          })
          .join("") +
        "</div>";
    }
  }

  window.addEventListener("ali-directory-rendered", renderHomepageRatings);

  if (ratingBadges.length || hasAppsDirectory || heroRatingEl || recentReviewsEl) {
    Promise.all(
      VALID_APPS.map(async (appId) => {
        try {
          const snap = await getDocs(query(collection(db, "apps", appId, "reviews"), limit(100)));
          let count = 0;
          let sum = 0;
          const docs = [];
          snap.forEach((d) => {
            const row = d.data();
            const s = Number(row.stars || 0);
            if (s >= 1 && s <= 5) {
              count += 1;
              sum += s;
              docs.push(row);
            }
          });
          homeStatsByApp.set(appId, { count, sum });
          return docs;
        } catch (err) {
          handleFirestoreError(auth, err, OperationType.LIST, "apps/" + appId + "/reviews");
          return [];
        }
      })
    ).then((allGroups) => {
      const ratingsObj = {};
      homeStatsByApp.forEach((v, k) => {
        ratingsObj[k] = v.count ? v.sum / v.count : 0;
      });
      window.__ALI_APP_RATINGS = ratingsObj;
      window.dispatchEvent(new CustomEvent("ali-ratings-ready", { detail: ratingsObj }));
      homeRecentReviews = allGroups
        .flat()
        .sort((a, b) => toMillis(b.updatedAt || b.createdAt) - toMillis(a.updatedAt || a.createdAt));
      homeFetchDone = true;
      renderHomepageRatings();
    });
  }

  if (!lists.length && !forms.length) {
    const langObs = new MutationObserver(renderHomepageRatings);
    langObs.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    window.addEventListener("beforeunload", () => langObs.disconnect());
    return;
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  let currentUser = null;
  const reviewsByApp = new Map();
  const openReplyBoxFor = new Set();
  const unsubscribers = [];

  const isAdminUser = (u) =>
    Boolean(u && u.email === ADMIN_EMAIL && u.emailVerified === true);

  function showOpenInBrowserFallback(noteEl) {
    if (!noteEl) return;
    const standalone = getStandaloneUrl().toString();
    noteEl.innerHTML =
      esc(
        t(
          "المتصفح حجب نافذة تسجيل الدخول أو الصفحة مفتوحة داخل تطبيق داخلي. ",
          "Sign-in popup was blocked or opened inside an embedded view. "
        )
      ) +
      '<a href="' +
      esc(standalone) +
      '" target="_blank" rel="noopener noreferrer">' +
      esc(t("افتح في المتصفح لتسجيل الدخول", "Open in Browser to Sign In")) +
      "</a>";
  }

  async function signInWithGoogle(noteEl) {
    if (window.location.hostname === "127.0.0.1") {
      window.location.replace(getStandaloneUrl().toString());
      return null;
    }
    if (window.self !== window.top && noteEl) {
      showOpenInBrowserFallback(noteEl);
    }
    if (noteEl) noteEl.textContent = t("جارٍ تسجيل الدخول بحساب Google…", "Signing in with Google…");
    const cred = await signInWithPopup(auth, provider);
    currentUser = cred.user;
    return cred.user;
  }

  function renderAuthBar(form) {
    let bar = form.querySelector("[data-review-auth]");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "review-auth-bar";
      bar.setAttribute("data-review-auth", "");
      form.prepend(bar);
    }
    const appId = form.dataset.reviewForm;
    const note = form.querySelector("[data-review-note]");
    const submitBtn = form.querySelector('button[type="submit"]');
    const items = reviewsByApp.get(appId) || [];
    const myReview = currentUser ? items.find((r) => r.authorUid === currentUser.uid) : null;

    if (currentUser) {
      const displayName = currentUser.displayName || t("مستخدم Google", "Google user");
      bar.innerHTML =
        '<span class="review-user-badge">✓ ' +
        esc(t("مسجّل باسم: ", "Signed in as: ") + displayName) +
        (isAdminUser(currentUser) ? " (" + esc(t("مدير الموقع", "Site admin")) + ")" : "") +
        '</span><button type="button" class="review-signout-btn" data-review-signout>' +
        esc(t("تسجيل الخروج", "Sign out")) +
        "</button>";
      const signOutBtn = bar.querySelector("[data-review-signout]");
      if (signOutBtn) {
        signOutBtn.addEventListener("click", () => {
          signOut(auth).catch(() => {});
        });
      }
      const nameInput = form.querySelector('input[name="name"]');
      if (nameInput && !nameInput.value && currentUser.displayName) {
        nameInput.placeholder = currentUser.displayName;
      }
      if (submitBtn) {
        submitBtn.textContent = myReview
          ? t("حدّث رأيي المنشور", "Update my published review")
          : t("انشر رأيي الآن", "Publish my review");
      }
    } else {
      bar.innerHTML =
        '<span class="review-auth-hint">' +
        esc(
          t(
            "سجّل دخولك بحساب Google لنشر رأيك أو تعديله أو حذفه.",
            "Sign in with Google to publish, edit, or delete your review."
          )
        ) +
        '</span><button type="button" class="review-signin-btn" data-review-signin>' +
        esc(t("تسجيل الدخول بحساب Google", "Sign in with Google")) +
        "</button>";
      const signInBtn = bar.querySelector("[data-review-signin]");
      if (signInBtn) {
        signInBtn.addEventListener("click", async () => {
          signInBtn.disabled = true;
          try {
            await signInWithGoogle(note);
            if (note) note.textContent = t("تم تسجيل الدخول بنجاح.", "Signed in successfully.");
          } catch (err) {
            const code = err && err.code ? String(err.code) : "";
            if (
              code === "auth/popup-blocked" ||
              code === "auth/popup-closed-by-user" ||
              code === "auth/cancelled-popup-request" ||
              code === "auth/unauthorized-domain"
            ) {
              showOpenInBrowserFallback(note);
            } else if (note) {
              note.textContent = t(
                "تعذّر تسجيل الدخول الآن. حاول مرة أخرى.",
                "Could not sign in right now. Please try again."
              );
            }
          } finally {
            signInBtn.disabled = false;
          }
        });
      }
      if (submitBtn) {
        submitBtn.textContent = t("انشر رأيي بحساب Google", "Publish with Google");
      }
    }
    if (form.__syncStarPicker) form.__syncStarPicker();
  }

  function renderSummary(list, items) {
    let summary = list.previousElementSibling;
    if (!summary || !summary.matches("[data-review-summary]")) {
      summary = document.createElement("div");
      summary.className = "review-summary";
      summary.setAttribute("data-review-summary", list.dataset.reviewList);
      list.parentNode.insertBefore(summary, list);
    }
    if (!items.length) {
      summary.hidden = true;
      summary.innerHTML = "";
      return;
    }
    const avg = items.reduce((acc, r) => acc + Number(r.stars || 0), 0) / items.length;
    const rounded = Math.round(avg * 10) / 10;
    const fullStars = Math.round(avg);
    const loc = lang() === "en" ? "en-US" : "ar-EG";
    summary.hidden = false;
    summary.innerHTML =
      '<span class="review-summary-stars" aria-hidden="true">' +
      "★".repeat(fullStars) +
      "☆".repeat(5 - fullStars) +
      "</span>" +
      "<strong>" +
      esc(rounded.toLocaleString(loc)) +
      " / 5</strong>" +
      '<span class="review-summary-count">(' +
      esc(items.length.toLocaleString(loc)) +
      " " +
      esc(items.length === 1 ? t("تقييم", "review") : t("تقييمات منشورة", "published reviews")) +
      ")</span>";
  }

  function renderAppReviews(appId) {
    const items = reviewsByApp.get(appId) || [];
    const adminSignedIn = isAdminUser(currentUser);
    lists
      .filter((el) => el.dataset.reviewList === appId)
      .forEach((list) => {
        renderSummary(list, items);
        if (!items.length) {
          list.innerHTML =
            '<p class="sub">' +
            esc(
              t(
                "لسه مفيش آراء منشورة للتطبيق ده. كن أول واحد يجرّبه ويشارك رأيه مع الكل!",
                "No published reviews for this app yet. Be the first to try it and share your review with everyone!"
              )
            ) +
            "</p>";
          return;
        }
        list.innerHTML = items
          .map((r) => {
            const stars = Math.min(5, Math.max(1, parseInt(r.stars, 10) || 5));
            const isMine = Boolean(currentUser && r.authorUid === currentUser.uid);
            const canDelete = Boolean(currentUser && (isMine || adminSignedIn));
            const dateStr = formatDate(r.updatedAt || r.createdAt);
            const replyDateStr = formatDate(r.adminReplyAt);
            const replyKey = appId + ":" + r.authorUid;
            const showReplyForm = adminSignedIn && openReplyBoxFor.has(replyKey);
            return (
              '<article class="card review-card' +
              (isMine ? " review-card--mine" : "") +
              '">' +
              '<div class="review-card-head">' +
              '<div class="stars" aria-label="' +
              stars +
              '/5">' +
              "★".repeat(stars) +
              "☆".repeat(5 - stars) +
              "</div>" +
              (isMine || canDelete || adminSignedIn
                ? '<div class="review-card-actions">' +
                  (adminSignedIn
                    ? '<button type="button" class="review-reply-btn" data-toggle-reply="' +
                      esc(appId) +
                      '" data-reply-uid="' +
                      esc(r.authorUid) +
                      '">' +
                      esc(r.adminReply ? t("تعديل الرد", "Edit reply") : t("رد", "Reply")) +
                      "</button>"
                    : "") +
                  (isMine
                    ? '<button type="button" class="review-edit-btn" data-edit-review="' +
                      esc(appId) +
                      '">' +
                      esc(t("تعديل", "Edit")) +
                      "</button>"
                    : "") +
                  (canDelete
                    ? '<button type="button" class="review-del-btn" data-delete-review="' +
                      esc(appId) +
                      '" data-delete-uid="' +
                      esc(r.authorUid) +
                      '">' +
                      esc(t("حذف", "Delete")) +
                      "</button>"
                    : "") +
                  "</div>"
                : "") +
              "</div>" +
              "<p>" +
              esc(r.text) +
              "</p>" +
              "<small>" +
              esc(r.authorName || t("مستخدم", "User")) +
              (dateStr ? " · " + esc(dateStr) : "") +
              "</small>" +
              (r.adminReply
                ? '<div class="dev-reply">' +
                  '<div class="dev-reply-badge">✓ ' +
                  esc(t("رد المطور — علي حافظ", "Developer reply — Ali Hafez")) +
                  (replyDateStr ? ' <span class="dev-reply-date">· ' + esc(replyDateStr) + "</span>" : "") +
                  "</div>" +
                  "<p>" +
                  esc(r.adminReply) +
                  "</p>" +
                  "</div>"
                : "") +
              (showReplyForm
                ? '<form class="dev-reply-form" data-reply-form="' +
                  esc(appId) +
                  '" data-reply-uid="' +
                  esc(r.authorUid) +
                  '">' +
                  '<textarea name="reply" rows="2" maxlength="500" required placeholder="' +
                  esc(t("اكتب رد المطور هنا…", "Write developer reply here…")) +
                  '">' +
                  esc(r.adminReply || "") +
                  "</textarea>" +
                  '<div class="dev-reply-actions">' +
                  '<button type="submit" class="review-signin-btn">' +
                  esc(t("حفظ الرد", "Save reply")) +
                  "</button>" +
                  (r.adminReply
                    ? '<button type="button" class="review-del-btn" data-remove-reply="' +
                      esc(appId) +
                      '" data-reply-uid="' +
                      esc(r.authorUid) +
                      '">' +
                      esc(t("حذف الرد", "Remove reply")) +
                      "</button>"
                    : "") +
                  "</div>" +
                  "</form>"
                : "") +
              "</article>"
            );
          })
          .join("");

        // Toggle developer reply form (admin only)
        list.querySelectorAll("[data-toggle-reply]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const targetApp = String(btn.dataset.toggleReply || "");
            const targetUid = String(btn.dataset.replyUid || "");
            if (!VALID_APPS_SET.has(targetApp) || !DOC_ID_RE.test(targetUid)) return;
            const key = targetApp + ":" + targetUid;
            if (openReplyBoxFor.has(key)) openReplyBoxFor.delete(key);
            else openReplyBoxFor.add(key);
            renderAppReviews(appId);
          });
        });

        // Submit developer reply (admin only)
        list.querySelectorAll("[data-reply-form]").forEach((rForm) => {
          rForm.addEventListener("submit", async (ev) => {
            ev.preventDefault();
            const targetApp = rForm.dataset.replyForm;
            const targetUid = String(rForm.dataset.replyUid || "");
            const replyText = String(new FormData(rForm).get("reply") || "")
              .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
              .trim()
              .slice(0, 500);
            if (!VALID_APPS_SET.has(targetApp) || !DOC_ID_RE.test(targetUid) || !replyText) return;
            const btn = rForm.querySelector('button[type="submit"]');
            if (btn) btn.disabled = true;
            try {
              await updateDoc(doc(db, "apps", targetApp, "reviews", targetUid), {
                adminReply: replyText,
                adminReplyAt: serverTimestamp(),
              });
              openReplyBoxFor.delete(targetApp + ":" + targetUid);
            } catch (err) {
              handleFirestoreError(auth, err, OperationType.UPDATE, "apps/" + targetApp + "/reviews/" + targetUid);
              if (btn) btn.disabled = false;
            }
          });
        });

        // Remove developer reply (admin only)
        list.querySelectorAll("[data-remove-reply]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const targetApp = btn.dataset.removeReply;
            const targetUid = String(btn.dataset.replyUid || "");
            if (!VALID_APPS_SET.has(targetApp) || !DOC_ID_RE.test(targetUid)) return;
            btn.disabled = true;
            try {
              await updateDoc(doc(db, "apps", targetApp, "reviews", targetUid), {
                adminReply: deleteField(),
                adminReplyAt: deleteField(),
              });
              openReplyBoxFor.delete(targetApp + ":" + targetUid);
            } catch (err) {
              handleFirestoreError(auth, err, OperationType.UPDATE, "apps/" + targetApp + "/reviews/" + targetUid);
              btn.disabled = false;
            }
          });
        });

        // Reviewer edit button
        list.querySelectorAll("[data-edit-review]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const targetApp = btn.dataset.editReview;
            if (!VALID_APPS_SET.has(targetApp)) return;
            const form = document.querySelector('[data-review-form="' + targetApp + '"]');
            const myReview = currentUser
              ? (reviewsByApp.get(targetApp) || []).find((r) => r.authorUid === currentUser.uid)
              : null;
            if (!form || !myReview) return;
            const nameInput = form.querySelector('input[name="name"]');
            const starsSelect = form.querySelector('select[name="stars"]');
            const textArea = form.querySelector('textarea[name="text"]');
            if (nameInput) nameInput.value = myReview.authorName || "";
            if (starsSelect) starsSelect.value = String(myReview.stars || 5);
            if (form.__syncStarPicker) form.__syncStarPicker();
            if (textArea) {
              textArea.value = myReview.text || "";
              if (form.__syncCharCounter) form.__syncCharCounter();
              textArea.focus();
            }
            form.scrollIntoView({ behavior: "smooth", block: "center" });
          });
        });

        // 2-tap inline delete confirmation
        list.querySelectorAll("[data-delete-review]").forEach((btn) => {
          let confirmTimer = null;
          btn.addEventListener("click", async () => {
            const targetApp = btn.dataset.deleteReview;
            const targetUid = String(btn.dataset.deleteUid || "");
            if (!VALID_APPS_SET.has(targetApp) || !DOC_ID_RE.test(targetUid)) return;

            if (btn.dataset.confirming !== "1") {
              btn.dataset.confirming = "1";
              btn.classList.add("review-del-btn--confirm");
              btn.textContent = t("تأكيد الحذف؟", "Confirm delete?");
              confirmTimer = setTimeout(() => {
                btn.dataset.confirming = "0";
                btn.classList.remove("review-del-btn--confirm");
                btn.textContent = t("حذف", "Delete");
              }, 4500);
              return;
            }

            if (confirmTimer) clearTimeout(confirmTimer);
            const docPath = "apps/" + targetApp + "/reviews/" + targetUid;
            const form = document.querySelector('[data-review-form="' + targetApp + '"]');
            const note = form ? form.querySelector("[data-review-note]") : null;
            btn.disabled = true;
            btn.textContent = t("جارٍ الحذف…", "Deleting…");
            try {
              await deleteDoc(doc(db, "apps", targetApp, "reviews", targetUid));
              if (note) {
                note.textContent = t("تم حذف التعليق بنجاح من الموقع.", "The review has been deleted.");
              }
            } catch (err) {
              handleFirestoreError(auth, err, OperationType.DELETE, docPath);
              btn.disabled = false;
              btn.dataset.confirming = "0";
              btn.classList.remove("review-del-btn--confirm");
              btn.textContent = t("حذف", "Delete");
              if (note) {
                note.textContent = t(
                  "تعذّر حذف الرأي. تأكد من اتصالك بالإنترنت وحاول تاني.",
                  "Could not delete the review. Please check your connection and try again."
                );
              }
            }
          });
        });
      });

    forms
      .filter((f) => f.dataset.reviewForm === appId)
      .forEach((f) => renderAuthBar(f));
  }

  const activeAppIds = Array.from(
    new Set([
      ...lists.map((el) => el.dataset.reviewList),
      ...forms.map((el) => el.dataset.reviewForm),
    ])
  );

  activeAppIds.forEach((appId) => {
    const colPath = "apps/" + appId + "/reviews";
    lists
      .filter((el) => el.dataset.reviewList === appId)
      .forEach((list) => {
        list.innerHTML =
          '<p class="sub">' +
          esc(t("جارٍ تحميل آراء المستخدمين…", "Loading user reviews…")) +
          "</p>";
      });
    const q = query(collection(db, "apps", appId, "reviews"), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = [];
        snap.forEach((d) => docs.push(d.data()));
        docs.sort((a, b) => toMillis(b.updatedAt || b.createdAt) - toMillis(a.updatedAt || a.createdAt));
        reviewsByApp.set(appId, docs);
        renderAppReviews(appId);
      },
      (err) => {
        handleFirestoreError(auth, err, OperationType.LIST, colPath);
        lists
          .filter((el) => el.dataset.reviewList === appId)
          .forEach((list) => {
            list.innerHTML =
              '<p class="sub">' +
              esc(
                t(
                  "تعذّر تحميل الآراء دلوقتي. تأكد من اتصالك بالإنترنت وحدّث الصفحة.",
                  "Could not load reviews right now. Check your connection and refresh."
                )
              ) +
              "</p>";
          });
      }
    );
    unsubscribers.push(unsub);
  });

  onAuthStateChanged(auth, (user) => {
    currentUser = user;
    activeAppIds.forEach((appId) => renderAppReviews(appId));
  });

  const stripCtrl = (s) => String(s || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");

  forms.forEach((form) => {
    enhanceFormWidgets(form);
    renderAuthBar(form);
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const appId = form.dataset.reviewForm;
      if (!VALID_APPS_SET.has(appId)) return;

      const note = form.querySelector("[data-review-note]");
      const submitBtn = form.querySelector('button[type="submit"]');
      const data = new FormData(form);
      const stars = Math.min(5, Math.max(1, parseInt(data.get("stars"), 10) || 5));
      const text = stripCtrl(data.get("text")).trim().slice(0, 500);
      if (!text) {
        if (note) note.textContent = t("اكتب رأيك أولًا قبل النشر.", "Please write your review first.");
        return;
      }

      if (submitBtn) submitBtn.disabled = true;

      try {
        let user = auth.currentUser;
        if (!user) {
          user = await signInWithGoogle(note);
          if (!user) return;
        }

        const rawName = stripCtrl(data.get("name")).trim();
        const authorName = (rawName || stripCtrl(user.displayName).trim() || t("مستخدم", "User"))
          .trim()
          .slice(0, 60);

        const reviewRef = doc(db, "apps", appId, "reviews", user.uid);

        if (note) note.textContent = t("جارٍ حفظ ونشر رأيك…", "Publishing your review…");

        const existingSnap = await getDoc(reviewRef);
        if (existingSnap.exists()) {
          await updateDoc(reviewRef, {
            authorName,
            stars,
            text,
            updatedAt: serverTimestamp(),
          });
          if (note) {
            note.textContent = t(
              "تم تحديث رأيك بنجاح وظهر الآن لجميع الزوار!",
              "Your review has been updated and is now live for everyone!"
            );
          }
        } else {
          await setDoc(reviewRef, {
            app: appId,
            authorUid: user.uid,
            authorName,
            stars,
            text,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (note) {
            note.textContent = t(
              "شكرًا لك! تم نشر رأيك بنجاح وهيظهر الآن لجميع زوار الموقع.",
              "Thank you! Your review is now published and visible to all visitors."
            );
          }
        }
        form.reset();
        renderAuthBar(form);
      } catch (err) {
        const code = err && err.code ? String(err.code) : "";
        if (
          code === "auth/popup-blocked" ||
          code === "auth/popup-closed-by-user" ||
          code === "auth/cancelled-popup-request" ||
          code === "auth/unauthorized-domain"
        ) {
          showOpenInBrowserFallback(note);
        } else {
          handleFirestoreError(auth, err, OperationType.WRITE, "apps/" + appId + "/reviews");
          if (note) {
            note.textContent = t(
              "حصل خطأ أثناء حفظ الرأي. تأكد من اتصالك بالإنترنت وحاول مرة تانية.",
              "Something went wrong while saving your review. Please try again."
            );
          }
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  });

  const langObserver = new MutationObserver(() => {
    activeAppIds.forEach((appId) => renderAppReviews(appId));
    renderHomepageRatings();
  });
  langObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["lang"],
  });

  window.addEventListener("beforeunload", () => {
    langObserver.disconnect();
    unsubscribers.forEach((fn) => fn());
  });
}

initCloudReviews();
