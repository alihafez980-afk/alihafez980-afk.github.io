// روابط التحميل: استبدل القيم بروابط GitHub Releases أو Google Play بعد النشر.
// اتركها فارغة لتعطيل الزر مع رسالة «قريبًا».
const DOWNLOAD_URLS = {
  azkar: "https://github.com/alihafez980-afk/ali-apps/releases/download/azkar-3.7.3/azkar-3.7.3.apk",
  iptvplayer: "https://github.com/alihafez980-afk/ali-apps/releases/download/iptvplayer-1.0.2/iptvplayer-1.0.2.apk",
  radio: "https://github.com/alihafez980-afk/ali-apps/releases/download/radio-1.1.1/radio-1.1.1.apk",
  afyamate: "https://alihafez980-afk.github.io/ali-apps/downloads/afyamate-1.0.0.apk",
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

const io = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add("in")),
  { threshold: 0.12 }
);
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

const year = document.querySelector("[data-year]");
if (year) year.textContent = new Date().getFullYear();
