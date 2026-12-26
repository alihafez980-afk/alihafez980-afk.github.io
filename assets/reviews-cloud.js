// Live shared user reviews powered by Firebase Firestore & Google Sign-In.
// Reads are public for all visitors; writing, editing, or deleting a review
// uses Google Sign-In (one review per Google account per app).
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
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
  doc,
  getDoc,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const VALID_APPS = new Set(["afyamate", "azkar", "radio", "iptvplayer"]);
const ADMIN_EMAIL = "alihafez980@gmail.com";

const OperationType = Object.freeze({
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write",
});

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

function handleFirestoreError(auth, error, operationType, path) {
  const u = auth ? auth.currentUser : null;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u ? u.uid : null,
      email: u ? u.email : null,
      emailVerified: u ? u.emailVerified : null,
      isAnonymous: u ? u.isAnonymous : null,
      tenantId: u ? u.tenantId : null,
      providerInfo:
        u && Array.isArray(u.providerData)
          ? u.providerData.map((p) => ({ providerId: p.providerId, email: p.email }))
          : [],
    },
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  return errInfo;
}

function getStandaloneUrl() {
  const u = new URL(window.location.href);
  if (u.hostname === "127.0.0.1") u.hostname = "localhost";
  return u;
}

async function initCloudReviews() {
  const lists = Array.from(document.querySelectorAll("[data-review-list]")).filter((el) =>
    VALID_APPS.has(el.dataset.reviewList)
  );
  const forms = Array.from(document.querySelectorAll("[data-review-form]")).filter((el) =>
    VALID_APPS.has(el.dataset.reviewForm)
  );
  if (!lists.length && !forms.length) return;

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

  const app = initializeApp(config);
  const db = getFirestore(app, config.firestoreDatabaseId);
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  let currentUser = null;
  const reviewsByApp = new Map();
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
    summary.hidden = false;
    summary.innerHTML =
      '<span class="review-summary-stars" aria-hidden="true">' +
      "★".repeat(fullStars) +
      "☆".repeat(5 - fullStars) +
      "</span>" +
      "<strong>" +
      esc(rounded.toLocaleString(lang() === "en" ? "en-US" : "ar-EG")) +
      " / 5</strong>" +
      '<span class="review-summary-count">(' +
      esc(items.length.toLocaleString(lang() === "en" ? "en-US" : "ar-EG")) +
      " " +
      esc(
        items.length === 1
          ? t("تقييم", "review")
          : t("تقييمات منشورة", "published reviews")
      ) +
      ")</span>";
  }

  function renderAppReviews(appId) {
    const items = reviewsByApp.get(appId) || [];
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
            const canDelete = Boolean(
              currentUser && (isMine || isAdminUser(currentUser))
            );
            const dateStr = formatDate(r.updatedAt || r.createdAt);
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
              (isMine || canDelete
                ? '<div class="review-card-actions">' +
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
              "</article>"
            );
          })
          .join("");

        list.querySelectorAll("[data-edit-review]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const targetApp = btn.dataset.editReview;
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
            if (textArea) {
              textArea.value = myReview.text || "";
              textArea.focus();
            }
            form.scrollIntoView({ behavior: "smooth", block: "center" });
          });
        });

        list.querySelectorAll("[data-delete-review]").forEach((btn) => {
          let confirmTimer = null;
          btn.addEventListener("click", async () => {
            const targetApp = btn.dataset.deleteReview;
            const targetUid = btn.dataset.deleteUid;
            if (!VALID_APPS.has(targetApp) || !targetUid) return;

            // Two-tap inline confirmation (never blocked in mobile in-app browsers)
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
                note.textContent = t(
                  "تم حذف التعليق بنجاح من الموقع.",
                  "The review has been deleted."
                );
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

  // Subscribe to live public reviews for each app on the page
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

  forms.forEach((form) => {
    renderAuthBar(form);
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const appId = form.dataset.reviewForm;
      if (!VALID_APPS.has(appId)) return;

      const note = form.querySelector("[data-review-note]");
      const submitBtn = form.querySelector('button[type="submit"]');
      const data = new FormData(form);
      const stars = Math.min(5, Math.max(1, parseInt(data.get("stars"), 10) || 5));
      const text = String(data.get("text") || "").trim().slice(0, 500);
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

        const rawName = String(data.get("name") || "").trim();
        const authorName = (rawName || user.displayName || t("مستخدم", "User"))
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

  // Re-render translated strings whenever the page language toggles (AR <-> EN)
  const langObserver = new MutationObserver(() => {
    activeAppIds.forEach((appId) => renderAppReviews(appId));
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
