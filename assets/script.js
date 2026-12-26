// روابط التحميل: استبدل القيم بروابط GitHub Releases أو Google Play بعد النشر.
// اتركها فارغة لتعطيل الزر مع رسالة «قريبًا».
const DOWNLOAD_URLS = {
  azkar: "https://github.com/alihafez980-afk/ali-apps/releases/download/azkar-3.8.1/azkar-3.8.1.apk",
  iptvplayer: "https://github.com/alihafez980-afk/ali-apps/releases/download/iptvplayer-1.1.1/iptvplayer-1.1.1.apk",
  radio: "https://github.com/alihafez980-afk/ali-apps/releases/download/radio-1.2.1/radio-1.2.1.apk",
  afyamate: "https://github.com/alihafez980-afk/ali-apps/releases/download/afyamate-1.0.1/afyamate-1.0.1.apk",
  // لإضافة تطبيق جديد: ضيف سطر هنا بمفتاحه ورابط تحميله
};
const CONTACT_EMAIL = "alihafez@muse.ai"; // يظهر في صفحة التواصل والفوتر

document.querySelectorAll("[data-download]").forEach((el) => {
  const url = DOWNLOAD_URLS[el.dataset.download] || (el.getAttribute("href") || "").trim();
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
