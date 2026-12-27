// روابط التحميل: استبدل القيم بروابط GitHub Releases أو Google Play بعد النشر.
// اتركها فارغة لتعطيل الزر مع رسالة «قريبًا».
const DOWNLOAD_URLS = {
  azkar: "https://github.com/alihafez980-afk/ali-apps/releases/download/azkar-3.8.1/azkar-3.8.1.apk",
  iptvplayer: "https://github.com/alihafez980-afk/ali-apps/releases/download/iptvplayer-1.2.0/iptvplayer-1.2.0.apk",
  radio: "https://github.com/alihafez980-afk/ali-apps/releases/download/radio-1.5.0/radio-1.5.0.apk",
  afyamate: "https://github.com/alihafez980-afk/ali-apps/releases/download/afyamate-1.1.0/afyamate-1.1.0.apk",
  // احتياطي فقط في حال كان الرابط فارغًا في الصفحة؛ المصدر الأساسي هو assets/apps-registry.json
};
const CONTACT_EMAIL = "alihafez@muse.ai"; // يظهر في صفحة التواصل والفوتر

document.querySelectorAll("[data-download]").forEach((el) => {
  const existing = (el.getAttribute("href") || "").trim();
  const url = /^https?:\/\//.test(existing) ? existing : (DOWNLOAD_URLS[el.dataset.download] || "");
  if (url && /^https?:\/\//.test(url)) {
    el.href = url;
    el.removeAttribute("aria-disabled");
  } else {
    el.setAttribute("aria-disabled", "true");
    el.title = "رابط التحميل هيتفعّل بعد النشر";
    if (!el.dataset.keepText) el.textContent = "التحميل قريبًا";
  }
});

document.querySelectorAll("[data-contact-email]").forEach((mail) => {
  if (CONTACT_EMAIL) {
    mail.innerHTML = '<a href="mailto:' + CONTACT_EMAIL + '" dir="ltr">' + CONTACT_EMAIL + "</a>";
  }
});

const menuBtn = document.querySelector(".menu-btn");
const nav = document.querySelector(".nav nav");
if (menuBtn && nav) {
  menuBtn.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", open);
  });
}

const revealEls = Array.from(document.querySelectorAll(".reveal"));
const revealInView = () => {
  const vh = window.innerHeight || 800;
  revealEls.forEach((el) => {
    if (el.classList.contains("in")) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < vh + 80) el.classList.add("in");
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
    { threshold: 0.01, rootMargin: "0px 0px 80px 0px" }
  );
  revealEls.forEach((el) => io.observe(el));
}
window.addEventListener("scroll", revealInView, { passive: true });
revealInView();

const year = document.querySelector("[data-year]");
if (year) year.textContent = new Date().getFullYear();
