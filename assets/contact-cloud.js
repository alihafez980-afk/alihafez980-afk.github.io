// Cloud Contact Form & Private Admin Inbox powered by Firebase Firestore + Google Sign-In.
// Any signed-in visitor can submit a bug report, feature request, or inquiry.
// Only the verified site admin (alihafez980@gmail.com) can view, mark read/unread, or delete messages.
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const ADMIN_EMAIL = "alihafez980@gmail.com";
const SLUG_RE = /^[a-z][a-z0-9-]{1,29}$/;
const VALID_CATS = new Set(["bug", "suggestion", "question"]);

const APP_LABELS = {
  general: ["عام / الموقع", "General / Website"],
  masarifi: ["مصاريفي", "Masarifi"],
  afyamate: ["صحتي ودوائي", "AfyaMate"],
  azkar: ["أذكاري", "Azkari"],
  radio: ["راديو", "Radio"],
  iptvplayer: ["IPTV Player", "IPTV Player"],
};

const CAT_LABELS = {
  bug: ["بلاغ خطأ", "Bug report"],
  suggestion: ["اقتراح ميزة", "Feature suggestion"],
  question: ["استفسار عام", "General question"],
};

const OperationType = Object.freeze({
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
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

function toMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  const ms = new Date(ts).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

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

async function initContactCloud() {
  const form = document.querySelector("[data-contact-form]");
  const inboxWrap = document.querySelector("[data-admin-inbox]");
  if (!form && !inboxWrap) return;

  // Load dynamic apps list from apps-registry.json so any new app appears automatically
  try {
    const regUrl = new URL("./apps-registry.json", import.meta.url);
    const regRes = await fetch(regUrl.href);
    if (regRes.ok) {
      const reg = await regRes.json();
      if (reg && Array.isArray(reg.apps)) {
        const appSelect = form ? form.querySelector('select[name="app"]') : null;
        reg.apps.forEach((a) => {
          if (!a || !SLUG_RE.test(a.id)) return;
          APP_LABELS[a.id] = [a.nameAr || a.id, a.nameEn || a.nameAr || a.id];
          if (appSelect && !appSelect.querySelector('option[value="' + a.id + '"]')) {
            const opt = document.createElement("option");
            opt.value = a.id;
            opt.textContent = lang() === "en" ? APP_LABELS[a.id][1] : APP_LABELS[a.id][0];
            appSelect.appendChild(opt);
          }
        });
      }
    }
  } catch (e) {}

  let config;
  try {
    const cfgUrl = new URL("../firebase-applet-config.json", import.meta.url);
    const res = await fetch(cfgUrl.href);
    if (!res.ok) throw new Error("Config HTTP " + res.status);
    config = await res.json();
  } catch (err) {
    console.error("Contact cloud init failed:", err);
    return;
  }

  const app = getApps().length ? getApps()[0] : initializeApp(config);
  const db = getFirestore(app, config.firestoreDatabaseId);
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  let currentUser = null;
  let inboxMessages = [];
  let inboxUnsub = null;

  const isAdminUser = (u) =>
    Boolean(u && u.email === ADMIN_EMAIL && u.emailVerified === true);

  function showOpenInBrowserFallback(noteEl) {
    if (!noteEl) return;
    const standalone = getStandaloneUrl().toString();
    noteEl.innerHTML =
      esc(
        t(
          "المتصفح حجب نافذة تسجيل الدخول أو الصفحة مفتوحة داخل عرض مدمج. ",
          "Sign-in popup was blocked or opened inside an embedded view. "
        )
      ) +
      '<a href="' +
      esc(standalone) +
      '" target="_blank" rel="noopener noreferrer">' +
      esc(t("افتح في المتصفح لتسجيل الدخول", "Open in Browser to Sign In")) +
      "</a>";
  }

  async function signInGoogle(noteEl) {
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

  function renderAuthBar() {
    if (!form) return;
    let bar = form.querySelector("[data-contact-auth]");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "review-auth-bar";
      bar.setAttribute("data-contact-auth", "");
      form.prepend(bar);
    }
    const note = form.querySelector("[data-contact-note]");
    const submitBtn = form.querySelector('button[type="submit"]');

    if (currentUser) {
      const displayName = currentUser.displayName || t("مستخدم Google", "Google user");
      bar.innerHTML =
        '<span class="review-user-badge">✓ ' +
        esc(t("مسجّل باسم: ", "Signed in as: ") + displayName) +
        (isAdminUser(currentUser) ? " (" + esc(t("مدير الموقع", "Site admin")) + ")" : "") +
        '</span><button type="button" class="review-signout-btn" data-contact-signout>' +
        esc(t("تسجيل الخروج", "Sign out")) +
        "</button>";
      const signOutBtn = bar.querySelector("[data-contact-signout]");
      if (signOutBtn) {
        signOutBtn.addEventListener("click", () => signOut(auth).catch(() => {}));
      }
      const nameInput = form.querySelector('input[name="name"]');
      if (nameInput && !nameInput.value && currentUser.displayName) {
        nameInput.placeholder = currentUser.displayName;
      }
      if (submitBtn) submitBtn.textContent = t("إرسال الرسالة الآن", "Send message now");
    } else {
      bar.innerHTML =
        '<span class="review-auth-hint">' +
        esc(
          t(
            "الإرسال يتطلب تسجيل دخول سريع بحساب Google لحماية صندوق الرسائل من السبام.",
            "Sending asks for a quick Google Sign-In to protect the inbox from spam."
          )
        ) +
        '</span><button type="button" class="review-signin-btn" data-contact-signin>' +
        esc(t("تسجيل الدخول بحساب Google", "Sign in with Google")) +
        "</button>";
      const signInBtn = bar.querySelector("[data-contact-signin]");
      if (signInBtn) {
        signInBtn.addEventListener("click", async () => {
          signInBtn.disabled = true;
          try {
            await signInGoogle(note);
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
              note.textContent = t("تعذّر تسجيل الدخول الآن.", "Could not sign in right now.");
            }
          } finally {
            signInBtn.disabled = false;
          }
        });
      }
      if (submitBtn) submitBtn.textContent = t("إرسال بحساب Google", "Send with Google");
    }
  }

  function renderAdminInbox() {
    if (!inboxWrap) return;
    if (!isAdminUser(currentUser)) {
      inboxWrap.hidden = true;
      inboxWrap.innerHTML = "";
      return;
    }
    inboxWrap.hidden = false;
    const unreadCount = inboxMessages.filter((m) => m.status === "new").length;
    inboxWrap.innerHTML =
      '<div class="inbox-head">' +
      "<h2>" +
      esc(t("صندوق الرسائل الواردة (خاص بالمدير)", "Incoming Messages Inbox (Admin Only)")) +
      "</h2>" +
      '<span class="tag">' +
      esc(
        unreadCount +
          " " +
          t("جديدة", "unread") +
          " · " +
          inboxMessages.length +
          " " +
          t("إجمالي", "total")
      ) +
      "</span>" +
      "</div>" +
      (inboxMessages.length
        ? '<div class="grid grid-2">' +
          inboxMessages
            .map((m) => {
              const appPair = APP_LABELS[m.app] || APP_LABELS.general;
              const catPair = CAT_LABELS[m.category] || CAT_LABELS.question;
              const isNew = m.status === "new";
              return (
                '<article class="card inbox-card' +
                (isNew ? " inbox-card--new" : "") +
                '">' +
                '<div class="review-card-head">' +
                '<div class="app-badges">' +
                '<span class="tag">' +
                esc(t(appPair[0], appPair[1])) +
                "</span>" +
                '<span class="tag cat">' +
                esc(t(catPair[0], catPair[1])) +
                "</span>" +
                (isNew
                  ? '<span class="tag warn">' + esc(t("جديدة", "New")) + "</span>"
                  : "") +
                "</div>" +
                '<div class="review-card-actions">' +
                '<button type="button" class="review-edit-btn" data-toggle-read="' +
                esc(m.id) +
                '" data-next-status="' +
                (isNew ? "read" : "new") +
                '">' +
                esc(isNew ? t("تمت القراءة", "Mark read") : t("كغير مقروءة", "Mark unread")) +
                "</button>" +
                '<button type="button" class="review-del-btn" data-del-msg="' +
                esc(m.id) +
                '">' +
                esc(t("حذف", "Delete")) +
                "</button>" +
                "</div>" +
                "</div>" +
                "<p>" +
                esc(m.message) +
                "</p>" +
                "<small>" +
                esc(m.name) +
                " · " +
                esc(formatDate(m.createdAt)) +
                "</small>" +
                "</article>"
              );
            })
            .join("") +
          "</div>"
        : '<p class="sub">' +
          esc(t("لا توجد رسائل واردة حتى الآن.", "No incoming messages yet.")) +
          "</p>");

    inboxWrap.querySelectorAll("[data-toggle-read]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = String(btn.dataset.toggleRead || "");
        const nextStatus = btn.dataset.nextStatus === "read" ? "read" : btn.dataset.nextStatus === "new" ? "new" : "";
        if (!DOC_ID_RE.test(id) || !nextStatus) return;
        btn.disabled = true;
        try {
          await updateDoc(doc(db, "contact_messages", id), { status: nextStatus });
        } catch (err) {
          handleFirestoreError(auth, err, OperationType.UPDATE, "contact_messages/" + id);
          btn.disabled = false;
        }
      });
    });

    inboxWrap.querySelectorAll("[data-del-msg]").forEach((btn) => {
      let timer = null;
      btn.addEventListener("click", async () => {
        const id = String(btn.dataset.delMsg || "");
        if (!DOC_ID_RE.test(id)) return;
        if (btn.dataset.confirming !== "1") {
          btn.dataset.confirming = "1";
          btn.classList.add("review-del-btn--confirm");
          btn.textContent = t("تأكيد الحذف؟", "Confirm delete?");
          timer = setTimeout(() => {
            btn.dataset.confirming = "0";
            btn.classList.remove("review-del-btn--confirm");
            btn.textContent = t("حذف", "Delete");
          }, 4500);
          return;
        }
        if (timer) clearTimeout(timer);
        btn.disabled = true;
        try {
          await deleteDoc(doc(db, "contact_messages", id));
        } catch (err) {
          handleFirestoreError(auth, err, OperationType.DELETE, "contact_messages/" + id);
          btn.disabled = false;
        }
      });
    });
  }

  onAuthStateChanged(auth, (user) => {
    currentUser = user;
    renderAuthBar();
    if (inboxUnsub) {
      inboxUnsub();
      inboxUnsub = null;
    }
    inboxMessages = [];
    if (isAdminUser(user) && inboxWrap) {
      const q = query(collection(db, "contact_messages"), limit(50));
      inboxUnsub = onSnapshot(
        q,
        (snap) => {
          const list = [];
          snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
          list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
          inboxMessages = list;
          renderAdminInbox();
        },
        (err) => handleFirestoreError(auth, err, OperationType.LIST, "contact_messages")
      );
    } else {
      renderAdminInbox();
    }
  });

  if (form) {
    let lastSubmittedAt = 0;
    const stripCtrl = (s) => String(s || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
    const textarea = form.querySelector('textarea[name="message"]');
    if (textarea && !form.querySelector(".char-counter")) {
      const max = parseInt(textarea.getAttribute("maxlength"), 10) || 1000;
      const counter = document.createElement("div");
      counter.className = "char-counter";
      const syncCounter = () => {
        const len = textarea.value.length;
        counter.textContent = len + " / " + max;
        counter.classList.toggle("near-limit", len >= max - 80);
      };
      textarea.insertAdjacentElement("afterend", counter);
      textarea.addEventListener("input", syncCounter);
      form.addEventListener("reset", () => setTimeout(syncCounter, 0));
      syncCounter();
    }

    renderAuthBar();
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const note = form.querySelector("[data-contact-note]");
      const submitBtn = form.querySelector('button[type="submit"]');
      const now = Date.now();
      if (now - lastSubmittedAt < 20000) {
        if (note) {
          note.textContent = t(
            "تم استلام رسالتك للتو؛ انتظر 20 ثانية قبل إرسال رسالة أخرى.",
            "Your message was just sent; please wait 20 seconds before sending another."
          );
        }
        return;
      }
      const data = new FormData(form);
      const appVal = String(data.get("app") || "general");
      const catVal = String(data.get("category") || "question");
      const message = stripCtrl(data.get("message")).trim().slice(0, 1000);

      if (message.length < 5) {
        if (note) {
          note.textContent = t(
            "من فضلك اكتب رسالة واضحة لا تقل عن 5 أحرف.",
            "Please write a clear message of at least 5 characters."
          );
        }
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      try {
        let user = auth.currentUser;
        if (!user) {
          user = await signInGoogle(note);
          if (!user) return;
        }
        const rawName = stripCtrl(data.get("name")).trim();
        const senderName = (rawName || stripCtrl(user.displayName).trim() || t("مستخدم", "User")).slice(0, 60);

        if (note) note.textContent = t("جارٍ إرسال رسالتك…", "Sending your message…");
        await addDoc(collection(db, "contact_messages"), {
          authorUid: user.uid,
          name: senderName,
          app: SLUG_RE.test(appVal) ? appVal : "general",
          category: VALID_CATS.has(catVal) ? catVal : "question",
          message,
          status: "new",
          createdAt: serverTimestamp(),
        });
        lastSubmittedAt = Date.now();
        form.reset();
        if (note) {
          note.textContent = t(
            "شكرًا لك! وصلت رسالتك لعلي بنجاح وسيتم مراجعتها قريبًا.",
            "Thank you! Your message has been sent to Ali and will be reviewed soon."
          );
        }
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
          handleFirestoreError(auth, err, OperationType.CREATE, "contact_messages");
          if (note) {
            note.textContent = t(
              "تعذّر إرسال الرسالة الآن. جرّب مرة أخرى أو راسلنا بالبريد المباشر.",
              "Could not send your message right now. Please try again or email us directly."
            );
          }
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  const langObs = new MutationObserver(() => {
    renderAuthBar();
    renderAdminInbox();
  });
  langObs.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  window.addEventListener("beforeunload", () => {
    langObs.disconnect();
    if (inboxUnsub) inboxUnsub();
  });
}

initContactCloud();
