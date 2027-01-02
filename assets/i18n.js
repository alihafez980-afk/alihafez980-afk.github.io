// Ultra-light lazy i18n loader (v73):
// Arabic visitors download 0 KB of English dictionary; assets/i18n-en.json is fetched ONLY when English is selected.
(function () {
  const LANG_KEY = "ali-apps-lang";
  const scriptEl = document.querySelector('script[src*="assets/i18n.js"]');
  const rawSrc = scriptEl ? scriptEl.getAttribute("src") : "assets/i18n.js";
  const base = rawSrc.split("?")[0].replace("assets/i18n.js", "");
  const verQuery = rawSrc.includes("?") ? "?" + rawSrc.split("?")[1] : "";

  let EN = null;
  let loadingPromise = null;
  const originalText = new WeakMap();
  const originalAttrs = new WeakMap();
  const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();

  function loadDict() {
    if (EN) return Promise.resolve(EN);
    if (!loadingPromise) {
      loadingPromise = fetch(base + "assets/i18n-en.json" + verQuery)
        .then((r) => (r.ok ? r.json() : {}))
        .then((d) => { EN = d || {}; return EN; })
        .catch(() => { EN = {}; return EN; });
    }
    return loadingPromise;
  }

  function translateNode(node, lang, dict) {
    if (!originalText.has(node)) originalText.set(node, node.nodeValue);
    const original = originalText.get(node);
    const key = norm(original);
    if (lang === "en" && dict && dict[key]) {
      const lead = original.match(/^\s*/)[0];
      const tail = original.match(/\s*$/)[0];
      node.nodeValue = lead + dict[key] + tail;
    } else {
      node.nodeValue = original;
    }
  }

  function applyDom(lang, dict) {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
    const walker = document.createTreeWalker(document, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) =>
        n.parentElement && !["SCRIPT", "STYLE"].includes(n.parentElement.tagName)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT,
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((n) => translateNode(n, lang, dict));
    document.querySelectorAll("[alt],[aria-label],[title],[placeholder],meta[content]").forEach((el) => {
      if (!originalAttrs.has(el)) originalAttrs.set(el, {});
      const saved = originalAttrs.get(el);
      ["alt", "aria-label", "title", "content", "placeholder"].forEach((attr) => {
        if (!el.hasAttribute(attr)) return;
        if (!(attr in saved)) saved[attr] = el.getAttribute(attr);
        const key = norm(saved[attr]);
        el.setAttribute(attr, lang === "en" && dict && dict[key] ? dict[key] : saved[attr]);
      });
    });
    const btn = document.querySelector(".lang-btn");
    if (btn) {
      btn.textContent = lang === "en" ? "العربية" : "English";
      btn.setAttribute("aria-label", lang === "en" ? "التبديل إلى العربية" : "Switch to English");
    }
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
  }

  function applyLang(lang) {
    if (lang === "en") {
      loadDict().then((dict) => applyDom("en", dict));
    } else {
      applyDom("ar", EN);
    }
  }

  const nav = document.querySelector(".nav");
  if (nav && !nav.querySelector(".lang-btn")) {
    const btn = document.createElement("button");
    btn.className = "lang-btn";
    btn.type = "button";
    btn.textContent = "English";
    btn.setAttribute("aria-label", "Switch to English");
    btn.addEventListener("click", () =>
      applyLang(document.documentElement.lang === "en" ? "ar" : "en")
    );
    nav.appendChild(btn);
  }
  let saved = "ar";
  try { saved = localStorage.getItem(LANG_KEY) || "ar"; } catch (e) {}
  if (saved === "en") {
    applyLang("en");
  }
})();
