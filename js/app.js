/* Main application logic for Nože Janovič / Janovic knives */

(() => {
  "use strict";

  const CONTACT_EMAIL = "maros.janovic@gmail.com";
  const CONTACT_FB = "https://www.facebook.com/nozejanovic";
  const CONTACT_IG = "https://www.instagram.com/janovic.knives/";
  const HOME_GALLERY_LIMIT = 9;
  const PAGE_SIZE = 24;
  const PAGE_TYPE = (document.body && document.body.dataset.page) || "home";

  // Web3Forms (https://web3forms.com/) — verejný access_key pre maros.janovic@gmail.com
  const WEB3FORMS_ENDPOINT = "https://api.web3forms.com/submit";
  const WEB3FORMS_ACCESS_KEY = "2ec7f0b0-376b-49ac-bc4a-d52b262736a2";

  // IP geolokácia pre automatický jazyk (SK/CZ -> SK, ostatné krajiny -> EN)
  const GEO_COUNTRY_URLS = [
    "https://api.country.is/",
    "https://get.geojs.io/v1/ip/country.json"
  ];
  const SK_COUNTRIES = new Set(["SK", "CZ"]);
  const HERO_INTERVAL_MS = 5500;

  const SPEC_ORDER = [
    "steel",
    "hardness_hrc",
    "construction",
    "blade_finish",
    "grind",
    "blade_thickness_mm",
    "overall_length_cm",
    "blade_length_cm",
    "weight_g",
    "handle",
    "hardware",
    "sheath"
  ];

  const state = {
    lang: "sk",
    langManuallySet: false,
    meta: null,
    knives: [],
    knivesById: new Map(),
    filteredKnives: [],
    category: "all",
    steel: "all",
    sort: "newest",
    query: "",
    visibleCount: PAGE_SIZE,
    activeKnifeId: null,
    activePhotoIndex: 0,
    detailFrom: "",
    lightboxOpen: false,
    inquiryOpen: false,
    inquiryKnifeId: null,
    inquiryLastFocusedEl: null,
    inquirySubmitting: false,
    heroIndex: 0,
    heroTimer: null,
    heroPaused: false
  };

  /* ---------- Helpers ---------- */

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function t(path) {
    const dict = window.MJ_I18N[state.lang] || window.MJ_I18N.sk;
    return path.split(".").reduce((acc, part) => (acc ? acc[part] : undefined), dict);
  }

  function localized(value) {
    if (value == null) return "";
    if (typeof value === "string") return value;
    if (typeof value === "object") {
      return value[state.lang] || value.sk || value.en || "";
    }
    return String(value);
  }

  function formatHashNumber(knife) {
    const clean = String(knife.id).replace(/^0+/, "") || String(knife.number);
    return `#${clean}`;
  }

  function formatNumberLabel(knife) {
    const clean = String(knife.id).replace(/^0+/, "") || String(knife.number);
    return `No. ${clean}`;
  }

  function getGalleryCardTitle(knife) {
    const hashNum = formatHashNumber(knife);
    const name = localized(knife.name);
    return name ? `${hashNum} ${name}` : hashNum;
  }

  function getKnifeTitle(knife) {
    const name = localized(knife.name);
    return name || t("gallery.untitled")(formatNumberLabel(knife));
  }

  function getCategoryLabel(code) {
    const cats = state.meta && state.meta.categories;
    if (cats && cats[code]) {
      return cats[code][state.lang] || cats[code].sk || code;
    }
    return code;
  }

  function formatDecimal(num) {
    if (num == null) return "";
    const str = String(num);
    return state.lang === "sk" ? str.replace(".", ",") : str;
  }

  function formatSpecValue(key, val) {
    if (val == null || val === "") return "";
    switch (key) {
      case "hardness_hrc": {
        const s = String(val).trim();
        return /hrc/i.test(s) ? s : `${s} HRC`;
      }
      case "blade_thickness_mm":
        return `${formatDecimal(val)} mm`;
      case "overall_length_cm":
      case "blade_length_cm":
        return `${formatDecimal(val)} cm`;
      case "weight_g":
        return `${formatDecimal(val)} g`;
      default:
        return localized(val);
    }
  }

  function formatDate(isoDate) {
    if (!isoDate) return "";
    const parts = isoDate.split("-");
    const year = parts[0];
    const monthIdx = parseInt(parts[1], 10) - 1;
    const months = t("months");
    if (!Number.isNaN(monthIdx) && months && months[monthIdx]) {
      return `${months[monthIdx]} ${year}`;
    }
    return year || "";
  }

  function formatPrice(knife) {
    if (!knife || knife.status !== "available") return "";
    const raw = knife.price_eur;
    if (raw == null || raw === "") return "";
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return "";
    const formatted = Number.isInteger(num)
      ? String(num)
      : formatDecimal(num.toFixed(2));
    return state.lang === "sk" ? `${formatted}\u00A0€` : `€${formatted}`;
  }

  function buildInquiryHref(knife, customMessage = "") {
    if (!knife) {
      const subject = encodeURIComponent(t("inquiry.generalSubject"));
      const body = customMessage ? `&body=${encodeURIComponent(customMessage)}` : "";
      return `mailto:${CONTACT_EMAIL}?subject=${subject}${body}`;
    }
    const label = formatNumberLabel(knife);
    const name = localized(knife.name);
    const subject = encodeURIComponent(t("available.inquirySubject")(label, name));
    const body = encodeURIComponent(customMessage || t("available.inquiryBody")(label, name));
    return `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
  }

  function normalizeText(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function hasExplicitUrlLang() {
    const urlLang = new URLSearchParams(window.location.search).get("lang");
    return urlLang === "sk" || urlLang === "en";
  }

  function withOptionalLang(href) {
    if (!hasExplicitUrlLang()) return href;
    const hashIdx = href.indexOf("#");
    const base = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
    const hash = hashIdx >= 0 ? href.slice(hashIdx) : "";
    const qIdx = base.indexOf("?");
    const path = qIdx >= 0 ? base.slice(0, qIdx) : base;
    const params = new URLSearchParams(qIdx >= 0 ? base.slice(qIdx + 1) : "");
    params.set("lang", state.lang);
    return `${path}?${params.toString()}${hash}`;
  }

  function buildKnifeUrl(knifeId, from = "") {
    const params = new URLSearchParams();
    params.set("id", knifeId);
    if (from) params.set("from", from);
    if (hasExplicitUrlLang()) params.set("lang", state.lang);
    return `noz.html?${params.toString()}`;
  }

  function syncInternalLinks() {
    $$("[data-gallery-link]").forEach((el) => {
      el.setAttribute("href", withOptionalLang("galeria.html"));
    });
    $$("[data-internal-link]").forEach((el) => {
      const raw = el.dataset.baseHref || el.getAttribute("href") || "";
      if (!el.dataset.baseHref) el.dataset.baseHref = raw;
      if (raw) {
        el.setAttribute("href", withOptionalLang(raw));
      }
    });
  }

  /* ---------- Language Handling (SK/CZ -> SK, others -> EN) ---------- */

  function detectLocalLangEstimate() {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (tz === "Europe/Bratislava" || tz === "Europe/Prague") {
        return "sk";
      }
    } catch (_) {
      // ignore Intl restrictions
    }

    const langs = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language || ""];
    for (const entry of langs) {
      const parts = String(entry || "").toLowerCase().split(/[-_]/);
      const langCode = parts[0];
      const regionCode = parts[1];
      if (langCode === "sk" || langCode === "cs" || regionCode === "sk" || regionCode === "cz") {
        return "sk";
      }
    }
    return "en";
  }

  function detectInitialLang() {
    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get("lang");
    if (urlLang === "sk" || urlLang === "en") {
      return { lang: urlLang, locked: true, fromGeoCache: true };
    }
    try {
      const saved = localStorage.getItem("mj_lang");
      if (saved === "sk" || saved === "en") {
        return { lang: saved, locked: true, fromGeoCache: true };
      }
    } catch (_) {
      // ignore storage restrictions
    }
    try {
      const cachedGeo = sessionStorage.getItem("mj_geo_lang");
      if (cachedGeo === "sk" || cachedGeo === "en") {
        return { lang: cachedGeo, locked: false, fromGeoCache: true };
      }
    } catch (_) {
      // ignore storage restrictions
    }
    return {
      lang: detectLocalLangEstimate(),
      locked: false,
      fromGeoCache: false
    };
  }

  async function fetchCountryCode(url, timeoutMs = 2500) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        signal: controller ? controller.signal : undefined,
        headers: { Accept: "application/json" }
      });
      if (!res.ok) return "";
      const data = await res.json();
      const country = typeof data.country === "string" ? data.country.trim().toUpperCase() : "";
      return country.length === 2 ? country : "";
    } catch (_) {
      return "";
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }

  async function refineLanguageByCountry() {
    if (state.langManuallySet) return;
    let country = "";
    for (const url of GEO_COUNTRY_URLS) {
      country = await fetchCountryCode(url);
      if (country) break;
    }
    if (!country) return;

    const geoLang = SK_COUNTRIES.has(country) ? "sk" : "en";
    try {
      sessionStorage.setItem("mj_geo_lang", geoLang);
    } catch (_) {
      // ignore
    }
    if (!state.langManuallySet && geoLang !== state.lang) {
      setLanguage(geoLang, { persist: false });
    }
  }

  function setLanguage(lang, { persist = false } = {}) {
    if (lang !== "sk" && lang !== "en") return;
    state.lang = lang;
    document.documentElement.lang = lang;
    if (persist) {
      state.langManuallySet = true;
      try {
        localStorage.setItem("mj_lang", lang);
      } catch (_) {
        // ignore
      }
      if (hasExplicitUrlLang()) {
        const params = new URLSearchParams(window.location.search);
        params.set("lang", lang);
        const qs = params.toString();
        history.replaceState(
          history.state,
          "",
          `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`
        );
      }
    }

    if (PAGE_TYPE === "gallery") {
      document.title = t("meta.galleryTitle");
    } else if (PAGE_TYPE === "knife") {
      document.title = t("meta.knifeTitle");
    } else {
      document.title = t("meta.title");
    }
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute("content", t("meta.description"));

    syncInternalLinks();

    $$(".lang-btn").forEach((btn) => {
      const active = btn.dataset.lang === lang;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    $$("[data-i18n]").forEach((el) => {
      const val = t(el.dataset.i18n);
      if (typeof val === "string") el.textContent = val;
    });

    $$("[data-i18n-placeholder]").forEach((el) => {
      const val = t(el.dataset.i18nPlaceholder);
      if (typeof val === "string") el.setAttribute("placeholder", val);
    });

    $$("[data-i18n-aria]").forEach((el) => {
      const val = t(el.dataset.i18nAria);
      if (typeof val === "string") el.setAttribute("aria-label", val);
    });

    $$("[data-i18n-alt]").forEach((el) => {
      const val = t(el.dataset.i18nAlt);
      if (typeof val === "string") el.setAttribute("alt", val);
    });

    if (state.knives.length > 0) {
      renderStats();
      renderAvailable();
      renderFilterOptions();
      applyFiltersAndRender(false, false);
      if (PAGE_TYPE === "knife") {
        renderKnifeDetailPage();
      }
      if (state.inquiryOpen) {
        renderInquiryContext(false);
      }
    }
  }

  /* ---------- Hero Carousel ---------- */

  function initHeroCarousel() {
    const carousel = $("#hero-carousel");
    if (!carousel) return;
    const slides = $$("#hero-slides .hero-slide");
    const dots = $$("#hero-dots .hero-dot");
    if (slides.length <= 1) return;

    const prefersReduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const showSlide = (idx) => {
      const total = slides.length;
      state.heroIndex = ((idx % total) + total) % total;
      slides.forEach((img, i) => {
        img.classList.toggle("is-active", i === state.heroIndex);
      });
      dots.forEach((dot, i) => {
        const active = i === state.heroIndex;
        dot.classList.toggle("is-active", active);
        dot.setAttribute("aria-selected", String(active));
      });
    };

    const stopTimer = () => {
      if (state.heroTimer) {
        window.clearInterval(state.heroTimer);
        state.heroTimer = null;
      }
    };

    const startTimer = () => {
      stopTimer();
      if (prefersReduced || state.heroPaused || document.hidden) return;
      state.heroTimer = window.setInterval(() => {
        showSlide(state.heroIndex + 1);
      }, HERO_INTERVAL_MS);
    };

    dots.forEach((dot) => {
      dot.addEventListener("click", () => {
        const targetIdx = parseInt(dot.dataset.heroIndex, 10);
        if (!Number.isNaN(targetIdx)) {
          showSlide(targetIdx);
          startTimer();
        }
      });
    });

    carousel.addEventListener("mouseenter", () => {
      state.heroPaused = true;
      stopTimer();
    });
    carousel.addEventListener("mouseleave", () => {
      state.heroPaused = false;
      startTimer();
    });
    carousel.addEventListener("focusin", () => {
      state.heroPaused = true;
      stopTimer();
    });
    carousel.addEventListener("focusout", () => {
      state.heroPaused = false;
      startTimer();
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopTimer();
      else startTimer();
    });

    bindSwipe(
      carousel,
      () => {
        showSlide(state.heroIndex + 1);
        startTimer();
      },
      () => {
        showSlide(state.heroIndex - 1);
        startTimer();
      }
    );

    // Jemne prednačítať zvyšné slidy po načítaní stránky pre plynulý crossfade
    window.addEventListener(
      "load",
      () => {
        slides.slice(1).forEach((img) => {
          img.loading = "eager";
        });
      },
      { once: true }
    );

    showSlide(0);
    startTimer();
  }

  /* ---------- Stats ---------- */

  function getGalleryKnives() {
    return state.knives.filter((k) => k.status === "sold");
  }

  function renderStats() {
    const soldCount = getGalleryKnives().length;
    const availableCount = state.knives.filter((k) => k.status === "available").length;

    const fullGalleryCount = $("#open-full-gallery-count");
    if (fullGalleryCount) fullGalleryCount.textContent = String(soldCount);

    ["#nav-available-count", "#mobile-available-count", "#hero-available-count"].forEach(
      (sel) => {
        const el = $(sel);
        if (!el) return;
        if (availableCount > 0) {
          el.textContent = String(availableCount);
          el.hidden = false;
        } else {
          el.hidden = true;
        }
      }
    );
  }

  /* ---------- Available Section ---------- */

  function renderAvailable() {
    const container = $("#available-container");
    if (!container) return;
    const available = state.knives
      .filter((k) => k.status === "available")
      .sort((a, b) => b.number - a.number || b.id.localeCompare(a.id));

    if (available.length === 0) {
      container.innerHTML = `
        <div class="available-empty">
          <h3>${escapeHtml(t("available.emptyTitle"))}</h3>
          <p>${escapeHtml(t("available.emptyText"))}</p>
          <div class="available-empty-links">
            <button type="button" class="btn btn-primary btn-sm" data-inquire-knife="">${escapeHtml(t("available.emptyEmail"))}</button>
            <a href="${CONTACT_FB}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Facebook</a>
            <a href="${CONTACT_IG}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Instagram</a>
          </div>
        </div>
      `;
      return;
    }

    const renderCard = (knife, featured) => {
      const label = formatNumberLabel(knife);
      const title = getKnifeTitle(knife);
      const price = formatPrice(knife);
      const desc = localized(knife.description);
      const photo = knife.images[0] ? (featured ? knife.images[0].full : knife.images[0].thumb) : "";
      const photoCount = knife.images.length;
      const specKeys = ["steel", "overall_length_cm", "blade_length_cm", "blade_thickness_mm", "handle", "sheath"];
      const specsHtml = specKeys
        .map((key) => {
          const formatted = formatSpecValue(key, knife.specs && knife.specs[key]);
          if (!formatted) return "";
          return `
            <div class="available-spec">
              <dt>${escapeHtml(t(`modal.specs.${key}`))}</dt>
              <dd>${escapeHtml(formatted)}</dd>
            </div>
          `;
        })
        .filter(Boolean)
        .slice(0, featured ? 6 : 4)
        .join("");

      const cardClass = featured ? "available-featured" : "available-card";
      const detailHref = buildKnifeUrl(knife.id, "available");

      return `
        <article class="${cardClass}">
          <a href="${escapeHtml(detailHref)}" class="available-media-btn" aria-label="${escapeHtml(title)}">
            ${featured ? '<span class="corner corner-tl" aria-hidden="true"></span><span class="corner corner-tr" aria-hidden="true"></span><span class="corner corner-bl" aria-hidden="true"></span><span class="corner corner-br" aria-hidden="true"></span>' : ""}
            <img src="${escapeHtml(photo)}" alt="${escapeHtml(`${label} — ${title}`)}" loading="lazy">
            <span class="available-photo-badge">${escapeHtml(t("available.photosCount")(photoCount))}</span>
          </a>
          <div class="available-content">
            <div>
              <div class="available-top">
                <span class="status-pill">${escapeHtml(t("available.badge"))}</span>
                <span class="available-num mono">${escapeHtml(label)} · ${escapeHtml(getCategoryLabel(knife.category))}</span>
              </div>
              <div class="available-heading-row">
                <h3 class="available-title">${escapeHtml(title)}</h3>
                ${price ? `<span class="available-price mono" aria-label="${escapeHtml(`${t("available.priceLabel")}: ${price}`)}">${escapeHtml(price)}</span>` : ""}
              </div>
              ${desc ? `<p class="available-desc">${escapeHtml(desc)}</p>` : ""}
              ${specsHtml ? `<dl class="available-specs">${specsHtml}</dl>` : ""}
            </div>
            <div class="available-actions">
              <button type="button" class="btn btn-primary" data-inquire-knife="${escapeHtml(knife.id)}">${escapeHtml(t("available.inquire"))}</button>
              <a href="${escapeHtml(detailHref)}" class="btn btn-secondary">${escapeHtml(t("available.detailsBtn"))} (${photoCount})</a>
            </div>
          </div>
        </article>
      `;
    };

    if (available.length === 1) {
      container.innerHTML = renderCard(available[0], true);
    } else {
      container.innerHTML = `<div class="available-grid">${available.map((k) => renderCard(k, false)).join("")}</div>`;
    }
  }

  /* ---------- Filters & Gallery ---------- */

  function renderFilterOptions() {
    const pillsWrap = $("#category-pills");
    const steelSelect = $("#steel-select");
    if (!pillsWrap || !steelSelect) return;

    const galleryKnives = getGalleryKnives();

    // Category counts
    const catCounts = new Map();
    galleryKnives.forEach((k) => {
      catCounts.set(k.category, (catCounts.get(k.category) || 0) + 1);
    });

    const catOrder = Object.keys((state.meta && state.meta.categories) || {});
    const activeCats = catOrder.filter((c) => (catCounts.get(c) || 0) > 0);

    const pills = [
      { code: "all", label: t("gallery.allCategories"), count: galleryKnives.length },
      ...activeCats.map((code) => ({
        code,
        label: getCategoryLabel(code),
        count: catCounts.get(code)
      }))
    ];

    pillsWrap.innerHTML = pills
      .map(
        (p) => `
          <button
            type="button"
            class="pill-btn ${state.category === p.code ? "is-active" : ""}"
            data-category="${escapeHtml(p.code)}"
            aria-pressed="${state.category === p.code}"
          >
            <span>${escapeHtml(p.label)}</span>
            <span class="pill-count">${p.count}</span>
          </button>
        `
      )
      .join("");

    // Steel options
    const steelCounts = new Map();
    galleryKnives.forEach((k) => {
      const s = k.specs && k.specs.steel;
      if (s) steelCounts.set(s, (steelCounts.get(s) || 0) + 1);
    });
    const sortedSteels = Array.from(steelCounts.entries()).sort((a, b) => b[1] - a[1]);

    steelSelect.innerHTML = [
      `<option value="all">${escapeHtml(t("gallery.allSteels"))}</option>`,
      ...sortedSteels.map(
        ([steel, count]) =>
          `<option value="${escapeHtml(steel)}">${escapeHtml(steel)} (${count})</option>`
      )
    ].join("");
    steelSelect.value = state.steel;
  }

  function computeFilteredKnives() {
    const q = normalizeText(state.query.trim());

    const list = getGalleryKnives().filter((k) => {
      if (state.category !== "all" && k.category !== state.category) return false;
      if (state.steel !== "all" && (!k.specs || k.specs.steel !== state.steel)) return false;

      if (q) {
        const haystack = normalizeText(
          [
            k.id,
            k.number,
            formatHashNumber(k),
            formatNumberLabel(k),
            localized(k.name),
            k.name && k.name.sk,
            k.name && k.name.en,
            k.specs && k.specs.steel,
            k.specs && k.specs.handle && k.specs.handle.sk,
            k.specs && k.specs.handle && k.specs.handle.en,
            k.specs && k.specs.sheath && k.specs.sheath.sk,
            k.specs && k.specs.sheath && k.specs.sheath.en,
            k.description && k.description.sk,
            k.description && k.description.en,
            getCategoryLabel(k.category),
            String(k.date || "").slice(0, 4)
          ]
            .filter(Boolean)
            .join(" ")
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const diff = a.number - b.number || a.id.localeCompare(b.id);
      return state.sort === "newest" ? -diff : diff;
    });

    state.filteredKnives = list;
  }

  function readGalleryFiltersFromUrl() {
    if (PAGE_TYPE !== "gallery") return;
    const params = new URLSearchParams(window.location.search);
    const cat = params.get("category");
    const steel = params.get("steel");
    const sort = params.get("sort");
    const q = params.get("q");

    const galleryKnives = getGalleryKnives();
    const validCats = new Set(galleryKnives.map((k) => k.category));
    const validSteels = new Set(galleryKnives.map((k) => k.specs && k.specs.steel).filter(Boolean));

    state.category = cat && validCats.has(cat) ? cat : "all";
    state.steel = steel && validSteels.has(steel) ? steel : "all";
    state.sort = sort === "oldest" ? "oldest" : "newest";
    state.query = q || "";

    const searchInput = $("#search-input");
    const sortSelect = $("#sort-select");
    if (searchInput) searchInput.value = state.query;
    if (sortSelect) sortSelect.value = state.sort;
  }

  function writeGalleryFiltersToUrl() {
    if (PAGE_TYPE !== "gallery") return;
    const params = new URLSearchParams();
    if (hasExplicitUrlLang()) params.set("lang", state.lang);
    if (state.category !== "all") params.set("category", state.category);
    if (state.steel !== "all") params.set("steel", state.steel);
    if (state.sort !== "newest") params.set("sort", state.sort);
    if (state.query.trim() !== "") params.set("q", state.query.trim());

    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
    try {
      history.replaceState(history.state, "", nextUrl);
    } catch (_) {
      // ignore
    }
    try {
      sessionStorage.setItem("mj_gallery_return_url", nextUrl);
    } catch (_) {
      // ignore
    }
  }

  function applyFiltersAndRender(resetPagination = true, syncUrl = true) {
    if (resetPagination) {
      state.visibleCount = PAGE_SIZE;
    }

    computeFilteredKnives();

    if (syncUrl) {
      writeGalleryFiltersToUrl();
    }

    const hasFilters =
      state.category !== "all" ||
      state.steel !== "all" ||
      state.query.trim() !== "" ||
      state.sort !== "newest";
    const resetBtn = $("#reset-filters");
    const clearBtn = $("#search-clear");
    if (resetBtn) resetBtn.hidden = !hasFilters;
    if (clearBtn) clearBtn.hidden = state.query === "";

    renderGalleryGrid();
  }

  function renderGalleryGrid() {
    const grid = $("#gallery-grid");
    if (!grid) return;
    const emptyEl = $("#gallery-empty");
    const moreWrap = $("#gallery-more");
    const counter = $("#gallery-counter");
    const isHome = PAGE_TYPE === "home";

    const total = state.filteredKnives.length;
    const shownList = isHome
      ? state.filteredKnives.slice(0, HOME_GALLERY_LIMIT)
      : state.filteredKnives;
    const shown = shownList.length;

    if (counter) {
      if (!isHome && total > 0) {
        counter.textContent = t("gallery.counter")(shown, total);
      } else {
        counter.textContent = "";
      }
    }

    if (total === 0) {
      grid.innerHTML = "";
      if (emptyEl) emptyEl.hidden = false;
      if (moreWrap && !isHome) moreWrap.hidden = true;
      return;
    }

    if (emptyEl) emptyEl.hidden = true;

    if (!isHome) {
      try {
        sessionStorage.setItem(
          "mj_gallery_pool",
          JSON.stringify(state.filteredKnives.map((k) => k.id))
        );
        sessionStorage.setItem(
          "mj_gallery_return_url",
          window.location.pathname + window.location.search
        );
      } catch (_) {
        // ignore
      }
    }

    grid.innerHTML = shownList
      .map((knife) => {
        const cardTitle = getGalleryCardTitle(knife);
        const thumb = knife.cover || (knife.images[0] ? knife.images[0].thumb : "");
        const year = String(knife.date || "").slice(0, 4);
        const handle = formatSpecValue("handle", knife.specs && knife.specs.handle);
        const steel = knife.specs && knife.specs.steel;
        const length = formatSpecValue("overall_length_cm", knife.specs && knife.specs.overall_length_cm);
        const isAvailable = knife.status === "available";
        const price = formatPrice(knife);
        const badgeText = price ? `${t("available.badge")} · ${price}` : t("available.badge");
        const photoCount = knife.images.length;
        const detailHref = buildKnifeUrl(knife.id, isHome ? "home" : "gallery");

        let subtitleHtml = "";
        if (steel && handle) {
          subtitleHtml = `<span class="meta-steel">${escapeHtml(steel)}</span>, ${escapeHtml(handle)}`;
        } else if (steel) {
          subtitleHtml = `<span class="meta-steel">${escapeHtml(steel)}</span>`;
        } else if (handle) {
          subtitleHtml = escapeHtml(handle);
        }

        return `
          <a href="${escapeHtml(detailHref)}" class="knife-card">
            <div class="knife-card-media">
              <img src="${escapeHtml(thumb)}" alt="${escapeHtml(cardTitle)}" class="knife-card-img" loading="lazy" decoding="async">
              ${isAvailable ? `<span class="status-pill knife-card-status">${escapeHtml(badgeText)}</span>` : ""}
              ${
                photoCount > 1
                  ? `<span class="knife-card-photos" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/></svg>
                      ${photoCount}
                    </span>`
                  : ""
              }
            </div>
            <div class="knife-card-body">
              <div class="knife-card-top">
                <h3 class="knife-card-title">${escapeHtml(cardTitle)}</h3>
                ${year ? `<span class="knife-card-year">${escapeHtml(year)}</span>` : ""}
              </div>
              ${subtitleHtml ? `<p class="knife-card-meta">${subtitleHtml}</p>` : ""}
              <div class="knife-card-tags">
                ${length ? `<span class="tag tag-muted">${escapeHtml(length)}</span>` : ""}
                <span class="tag tag-muted">${escapeHtml(getCategoryLabel(knife.category))}</span>
              </div>
            </div>
          </a>
        `;
      })
      .join("");

    if (moreWrap) {
      if (isHome) {
        moreWrap.hidden = total <= HOME_GALLERY_LIMIT;
      } else {
        moreWrap.hidden = true;
      }
    }
  }

  /* ---------- Knife Detail Page (noz.html) & Lightbox ---------- */

  function syncBodyModalLock() {
    const anyOpen = Boolean(state.lightboxOpen || state.inquiryOpen);
    document.body.classList.toggle("is-modal-open", anyOpen);
  }

  function pushOverlayHistory(overlayName) {
    try {
      const current = history.state && typeof history.state === "object" ? history.state : {};
      history.pushState({ ...current, mjOverlay: overlayName }, "");
    } catch (_) {
      // ignore
    }
  }

  function getDetailNavigationPool(knife) {
    if (!knife) return [];
    if (knife.status === "available") {
      return state.knives
        .filter((k) => k.status === "available")
        .sort((a, b) => b.number - a.number || b.id.localeCompare(a.id));
    }
    if (state.detailFrom === "gallery") {
      try {
        const raw = sessionStorage.getItem("mj_gallery_pool");
        if (raw) {
          const ids = JSON.parse(raw);
          if (Array.isArray(ids) && ids.includes(knife.id)) {
            const list = ids.map((id) => state.knivesById.get(id)).filter(Boolean);
            if (list.length > 0) return list;
          }
        }
      } catch (_) {
        // ignore
      }
    }
    return getGalleryKnives().sort(
      (a, b) => b.number - a.number || b.id.localeCompare(a.id)
    );
  }

  function resolveDetailBackTarget(knife) {
    if (state.detailFrom === "available") {
      return {
        href: withOptionalLang("index.html#available"),
        label: t("detail.backToAvailable")
      };
    }
    if (state.detailFrom === "home") {
      return {
        href: withOptionalLang("index.html#gallery"),
        label: t("detail.backToHome")
      };
    }
    if (state.detailFrom === "gallery") {
      let returnUrl = withOptionalLang("galeria.html");
      try {
        const saved = sessionStorage.getItem("mj_gallery_return_url");
        if (saved && saved.includes("galeria.html")) {
          returnUrl = saved;
        }
      } catch (_) {
        // ignore
      }
      return {
        href: returnUrl,
        label: t("detail.backToGallery")
      };
    }
    if (knife && knife.status === "available") {
      return {
        href: withOptionalLang("index.html#available"),
        label: t("detail.backToAvailable")
      };
    }
    return {
      href: withOptionalLang("galeria.html"),
      label: t("detail.backToGallery")
    };
  }

  function getRequestedKnifeId() {
    const params = new URLSearchParams(window.location.search);
    const idParam = (params.get("id") || "").trim();
    if (idParam) return idParam;
    const hashMatch = window.location.hash.match(/^#knife-([a-zA-Z0-9]+)$/);
    return hashMatch ? hashMatch[1] : "";
  }

  function renderKnifeDetailPage() {
    if (PAGE_TYPE !== "knife") return;

    const params = new URLSearchParams(window.location.search);
    const fromParam = (params.get("from") || "").trim();
    state.detailFrom =
      fromParam === "available" || fromParam === "gallery" || fromParam === "home"
        ? fromParam
        : "";

    const reqId = getRequestedKnifeId();
    const knife = reqId ? state.knivesById.get(reqId) : null;

    const layoutEl = $("#detail-layout");
    const notFoundEl = $("#detail-not-found");
    const knifeNavEl = $("#detail-knife-nav");
    const bottomNavEl = $("#detail-bottom-nav");
    const backLinkEl = $("#detail-back-link");

    const backTarget = resolveDetailBackTarget(knife);
    if (backLinkEl) {
      backLinkEl.setAttribute("href", backTarget.href);
      backLinkEl.textContent = backTarget.label;
    }

    if (!knife) {
      state.activeKnifeId = null;
      if (layoutEl) layoutEl.hidden = true;
      if (knifeNavEl) knifeNavEl.hidden = true;
      if (bottomNavEl) bottomNavEl.hidden = true;
      if (notFoundEl) notFoundEl.hidden = false;
      document.title = t("meta.knifeTitle");
      return;
    }

    if (state.activeKnifeId !== knife.id) {
      state.activeKnifeId = knife.id;
      state.activePhotoIndex = 0;
    }

    if (notFoundEl) notFoundEl.hidden = true;
    if (layoutEl) layoutEl.hidden = false;

    const label = formatNumberLabel(knife);
    const title = getKnifeTitle(knife);
    const isAvailable = knife.status === "available";
    const namedTitle = localized(knife.name);

    document.title = namedTitle
      ? `${label} — ${namedTitle} | ${t("meta.brandSuffix")}`
      : `${title} | ${t("meta.brandSuffix")}`;

    const navAvail = $("#nav-available-link");
    const navGallery = $("#nav-gallery-link");
    if (navAvail) navAvail.classList.toggle("is-active", isAvailable);
    if (navGallery) navGallery.classList.toggle("is-active", !isAvailable);

    $("#detail-number").textContent = label;
    const statusPill = $("#detail-status-pill");
    if (isAvailable) {
      statusPill.textContent = t("modal.available");
      statusPill.className = "status-pill";
      statusPill.hidden = false;
    } else {
      statusPill.hidden = true;
    }

    // Prev / Next knife links (top + bottom)
    const pool = getDetailNavigationPool(knife);
    const poolIdx = pool.findIndex((k) => k.id === knife.id);
    const prevKnife = poolIdx > 0 ? pool[poolIdx - 1] : null;
    const nextKnife = poolIdx >= 0 && poolIdx < pool.length - 1 ? pool[poolIdx + 1] : null;

    if (pool.length > 1) {
      if (knifeNavEl) knifeNavEl.hidden = false;
      const prevTop = $("#detail-prev-knife");
      const nextTop = $("#detail-next-knife");
      const prevTopLabel = $("#detail-prev-label");
      const nextTopLabel = $("#detail-next-label");

      if (prevTop && prevTopLabel) {
        if (prevKnife) {
          prevTop.href = buildKnifeUrl(prevKnife.id, state.detailFrom);
          prevTop.classList.remove("is-disabled");
          prevTop.removeAttribute("aria-disabled");
          prevTop.removeAttribute("tabindex");
          prevTopLabel.textContent = formatHashNumber(prevKnife);
          prevTop.title = `${t("a11y.prevKnife")}: ${getGalleryCardTitle(prevKnife)}`;
        } else {
          prevTop.href = "#";
          prevTop.classList.add("is-disabled");
          prevTop.setAttribute("aria-disabled", "true");
          prevTop.setAttribute("tabindex", "-1");
          prevTopLabel.textContent = "";
          prevTop.title = t("a11y.prevKnife");
        }
        prevTop.setAttribute("aria-label", t("a11y.prevKnife"));
      }

      if (nextTop && nextTopLabel) {
        if (nextKnife) {
          nextTop.href = buildKnifeUrl(nextKnife.id, state.detailFrom);
          nextTop.classList.remove("is-disabled");
          nextTop.removeAttribute("aria-disabled");
          nextTop.removeAttribute("tabindex");
          nextTopLabel.textContent = formatHashNumber(nextKnife);
          nextTop.title = `${t("a11y.nextKnife")}: ${getGalleryCardTitle(nextKnife)}`;
        } else {
          nextTop.href = "#";
          nextTop.classList.add("is-disabled");
          nextTop.setAttribute("aria-disabled", "true");
          nextTop.setAttribute("tabindex", "-1");
          nextTopLabel.textContent = "";
          nextTop.title = t("a11y.nextKnife");
        }
        nextTop.setAttribute("aria-label", t("a11y.nextKnife"));
      }

      if (bottomNavEl) {
        bottomNavEl.hidden = false;
        const bottomPrev = $("#detail-bottom-prev");
        const bottomNext = $("#detail-bottom-next");
        const bottomPrevName = $("#detail-bottom-prev-name");
        const bottomNextName = $("#detail-bottom-next-name");

        if (prevKnife) {
          bottomPrev.href = buildKnifeUrl(prevKnife.id, state.detailFrom);
          bottomPrev.classList.remove("is-empty");
          bottomPrevName.textContent = getGalleryCardTitle(prevKnife);
        } else {
          bottomPrev.href = "#";
          bottomPrev.classList.add("is-empty");
          bottomPrevName.textContent = "";
        }

        if (nextKnife) {
          bottomNext.href = buildKnifeUrl(nextKnife.id, state.detailFrom);
          bottomNext.classList.remove("is-empty");
          bottomNextName.textContent = getGalleryCardTitle(nextKnife);
        } else {
          bottomNext.href = "#";
          bottomNext.classList.add("is-empty");
          bottomNextName.textContent = "";
        }
      }
    } else {
      if (knifeNavEl) knifeNavEl.hidden = true;
      if (bottomNavEl) bottomNavEl.hidden = true;
    }

    // Metadata, price & description
    const dateStr = formatDate(knife.date);
    $("#detail-meta").textContent = [getCategoryLabel(knife.category), dateStr]
      .filter(Boolean)
      .join(" · ");
    $("#detail-title").textContent = title;

    const price = formatPrice(knife);
    const priceEl = $("#detail-price");
    if (price) {
      priceEl.textContent = price;
      priceEl.setAttribute("aria-label", `${t("available.priceLabel")}: ${price}`);
      priceEl.hidden = false;
    } else {
      priceEl.textContent = "";
      priceEl.hidden = true;
    }

    const desc = localized(knife.description);
    const descEl = $("#detail-description");
    descEl.textContent = desc;
    descEl.hidden = !desc;

    // Specs (omit null/empty cleanly)
    const specRows = SPEC_ORDER.map((key) => {
      const val = formatSpecValue(key, knife.specs && knife.specs[key]);
      if (!val) return "";
      return `
        <div class="spec-row">
          <dt>${escapeHtml(t(`modal.specs.${key}`))}</dt>
          <dd>${escapeHtml(val)}</dd>
        </div>
      `;
    }).filter(Boolean);

    const specsWrap = $("#detail-specs-wrap");
    if (specRows.length > 0) {
      $("#detail-specs").innerHTML = specRows.join("");
      specsWrap.hidden = false;
    } else {
      specsWrap.hidden = true;
    }

    // Actions
    const inquireBtn = $("#detail-inquire-btn");
    if (isAvailable) {
      inquireBtn.dataset.inquireKnife = knife.id;
      inquireBtn.textContent = t("modal.inquire");
      inquireBtn.hidden = false;
    } else {
      delete inquireBtn.dataset.inquireKnife;
      inquireBtn.hidden = true;
    }

    const copyBtn = $("#detail-copy-link");
    copyBtn.textContent = t("modal.copyLink");

    // Photos & thumbnails
    renderDetailPhoto();
    const thumbsWrap = $("#viewer-thumbs");
    if (knife.images.length > 1) {
      thumbsWrap.hidden = false;
      thumbsWrap.innerHTML = knife.images
        .map(
          (img, idx) => `
            <button type="button" class="thumb-btn ${idx === state.activePhotoIndex ? "is-active" : ""}" data-photo-index="${idx}" aria-label="${escapeHtml(`${label} (${idx + 1}/${knife.images.length})`)}" role="listitem">
              <img src="${escapeHtml(img.thumb)}" alt="" loading="lazy">
            </button>
          `
        )
        .join("");
    } else {
      thumbsWrap.hidden = true;
      thumbsWrap.innerHTML = "";
    }
  }

  function renderDetailPhoto() {
    const knife = state.knivesById.get(state.activeKnifeId);
    if (!knife || !knife.images.length) return;

    const total = knife.images.length;
    state.activePhotoIndex = ((state.activePhotoIndex % total) + total) % total;
    const imgObj = knife.images[state.activePhotoIndex];
    const label = formatNumberLabel(knife);
    const title = getKnifeTitle(knife);

    const viewerImg = $("#viewer-img");
    if (!viewerImg) return;
    viewerImg.src = imgObj.full;
    viewerImg.alt = `${label} — ${title} (${state.activePhotoIndex + 1}/${total})`;

    $("#viewer-counter").textContent = `${state.activePhotoIndex + 1} / ${total}`;
    $("#viewer-prev").hidden = total <= 1;
    $("#viewer-next").hidden = total <= 1;

    $$("#viewer-thumbs .thumb-btn").forEach((btn, idx) => {
      const active = idx === state.activePhotoIndex;
      btn.classList.toggle("is-active", active);
      if (active) {
        btn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
      }
    });

    if (state.lightboxOpen) {
      renderLightboxPhoto();
    }
  }

  function openLightbox() {
    const lb = $("#lightbox");
    if (!lb || !state.activeKnifeId || state.lightboxOpen) return;
    state.lightboxOpen = true;
    renderLightboxPhoto();
    lb.hidden = false;
    syncBodyModalLock();
    pushOverlayHistory("lightbox");
    $("#lightbox-close").focus();
  }

  function closeLightbox({ fromPopstate = false } = {}) {
    const lb = $("#lightbox");
    if (!lb || !state.lightboxOpen) return;
    state.lightboxOpen = false;
    lb.hidden = true;
    syncBodyModalLock();
    if (!fromPopstate && history.state && history.state.mjOverlay === "lightbox") {
      history.back();
    }
    const expandBtn = $("#viewer-expand");
    if (expandBtn) expandBtn.focus();
  }

  function renderLightboxPhoto() {
    const knife = state.knivesById.get(state.activeKnifeId);
    if (!knife || !knife.images.length) return;
    const total = knife.images.length;
    const imgObj = knife.images[state.activePhotoIndex];
    const label = formatNumberLabel(knife);
    const title = getKnifeTitle(knife);

    const lbImg = $("#lightbox-img");
    lbImg.src = imgObj.full;
    lbImg.alt = `${label} — ${title}`;

    $("#lightbox-caption").textContent = `${label} · ${title} — ${state.activePhotoIndex + 1} / ${total}`;
    $("#lightbox-prev").hidden = total <= 1;
    $("#lightbox-next").hidden = total <= 1;
  }

  function stepPhoto(delta) {
    const knife = state.knivesById.get(state.activeKnifeId);
    if (!knife || knife.images.length <= 1) return;
    state.activePhotoIndex += delta;
    renderDetailPhoto();
  }

  /* ---------- Inquiry Contact Form Modal ---------- */

  function setInquiryAlert(message, fallbackHref = "") {
    const alertEl = $("#inquiry-alert");
    if (!message) {
      alertEl.hidden = true;
      alertEl.innerHTML = "";
      return;
    }
    const linkHtml = fallbackHref
      ? ` <a href="${escapeHtml(fallbackHref)}" class="inquiry-alert-link">${escapeHtml(t("inquiry.openEmailClient"))}</a>`
      : "";
    alertEl.innerHTML = `<span>${escapeHtml(message)}</span>${linkHtml}`;
    alertEl.hidden = false;
  }

  function renderInquiryContext(prefillMessage = true) {
    const knife = state.inquiryKnifeId ? state.knivesById.get(state.inquiryKnifeId) : null;
    const preview = $("#inquiry-knife-preview");
    const titleEl = $("#inquiry-title");
    const mailtoLink = $("#inquiry-mailto-link");

    if (knife) {
      const label = formatNumberLabel(knife);
      const name = getKnifeTitle(knife);
      const price = formatPrice(knife);
      const thumb = knife.images && knife.images[0] ? knife.images[0].thumb : "";

      titleEl.textContent = t("inquiry.title");
      $("#inquiry-knife-img").src = thumb;
      $("#inquiry-knife-img").alt = `${label} — ${name}`;
      $("#inquiry-knife-num").textContent = label;
      $("#inquiry-knife-name").textContent = name;

      const priceEl = $("#inquiry-knife-price");
      if (price) {
        priceEl.textContent = price;
        priceEl.hidden = false;
      } else {
        priceEl.textContent = "";
        priceEl.hidden = true;
      }
      preview.hidden = false;
      mailtoLink.href = buildInquiryHref(knife);

      if (prefillMessage) {
        $("#inq-message").value = t("available.inquiryBody")(label, localized(knife.name));
      }
    } else {
      titleEl.textContent = t("inquiry.generalTitle");
      preview.hidden = true;
      mailtoLink.href = buildInquiryHref(null);
      if (prefillMessage) {
        $("#inq-message").value = "";
      }
    }
  }

  function openInquiryModal(knifeId = null) {
    const modal = $("#inquiry-modal");
    if (!modal || state.inquiryOpen) return;
    state.inquiryLastFocusedEl = document.activeElement;
    state.inquiryKnifeId = knifeId && state.knivesById.has(knifeId) ? knifeId : null;
    state.inquiryOpen = true;
    state.inquirySubmitting = false;

    const form = $("#inquiry-form");
    form.reset();
    form.hidden = false;
    $("#inquiry-success").hidden = true;
    $("#inquiry-fallback").hidden = false;
    $("#inq-submit").disabled = false;
    $("#inq-submit").textContent = t("inquiry.submit");
    setInquiryAlert("");

    renderInquiryContext(true);

    modal.hidden = false;
    syncBodyModalLock();
    pushOverlayHistory("inquiry");
    $("#inq-name").focus();
  }

  function closeInquiryModal({ fromPopstate = false } = {}) {
    const modal = $("#inquiry-modal");
    if (!modal || !state.inquiryOpen) return;
    modal.hidden = true;
    state.inquiryOpen = false;
    state.inquiryKnifeId = null;
    state.inquirySubmitting = false;
    syncBodyModalLock();

    if (!fromPopstate && history.state && history.state.mjOverlay === "inquiry") {
      history.back();
    }

    if (state.inquiryLastFocusedEl && typeof state.inquiryLastFocusedEl.focus === "function") {
      state.inquiryLastFocusedEl.focus();
    }
    state.inquiryLastFocusedEl = null;
  }

  async function handleInquirySubmit(e) {
    e.preventDefault();
    if (state.inquirySubmitting) return;

    setInquiryAlert("");

    // Anti-spam honeypot: ticho predstierame úspech
    if ($("#inq-botcheck").checked) {
      $("#inquiry-form").hidden = true;
      $("#inquiry-success").hidden = false;
      $("#inquiry-fallback").hidden = true;
      return;
    }

    const name = $("#inq-name").value.trim();
    const email = $("#inq-email").value.trim();
    const phone = $("#inq-phone").value.trim();
    const message = $("#inq-message").value.trim();

    if (!name) {
      setInquiryAlert(t("inquiry.errName"));
      $("#inq-name").focus();
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setInquiryAlert(t("inquiry.errEmail"));
      $("#inq-email").focus();
      return;
    }
    if (!message) {
      setInquiryAlert(t("inquiry.errMessage"));
      $("#inq-message").focus();
      return;
    }

    const knife = state.inquiryKnifeId ? state.knivesById.get(state.inquiryKnifeId) : null;
    const knifeLabel = knife ? formatNumberLabel(knife) : "";
    const knifeName = knife ? localized(knife.name) : "";
    const knifePrice = knife ? formatPrice(knife) : "";

    const fullMessageLines = [
      message,
      "",
      "---",
      `${t("inquiry.nameLabel")}: ${name}`,
      `${t("inquiry.emailLabel")}: ${email}`,
      phone ? `${t("inquiry.phoneLabel")}: ${phone}` : "",
      knife ? `Nôž: ${knifeLabel}${knifeName ? ` — ${knifeName}` : ""}${knifePrice ? ` (${knifePrice})` : ""}` : ""
    ].filter((line, idx, arr) => line !== "" || (idx > 0 && arr[idx - 1] !== ""));
    const mailtoFallback = buildInquiryHref(knife, fullMessageLines.join("\n"));

    if (!WEB3FORMS_ACCESS_KEY) {
      setInquiryAlert(t("inquiry.errNotConfigured"), mailtoFallback);
      return;
    }

    const submitBtn = $("#inq-submit");
    state.inquirySubmitting = true;
    submitBtn.disabled = true;
    submitBtn.textContent = t("inquiry.submitting");

    const subject = knife
      ? t("available.inquirySubject")(knifeLabel, knifeName)
      : t("inquiry.generalSubject");

    try {
      const resp = await fetch(WEB3FORMS_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          access_key: WEB3FORMS_ACCESS_KEY,
          subject,
          from_name: `Nože Janovič Web — ${name}`,
          replyto: email,
          name,
          email,
          phone: phone || "—",
          knife: knife ? `${knifeLabel}${knifeName ? ` (${knifeName})` : ""}` : "Všeobecný dopyt",
          price: knifePrice || "—",
          language: state.lang.toUpperCase(),
          message,
          botcheck: ""
        })
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.success) {
        throw new Error(data.message || `HTTP ${resp.status}`);
      }

      $("#inquiry-form").hidden = true;
      $("#inquiry-fallback").hidden = true;
      $("#inquiry-success").hidden = false;
      $("#inquiry-success-close").focus();
    } catch (err) {
      console.error("Inquiry form submit failed:", err);
      setInquiryAlert(t("inquiry.errSend"), mailtoFallback);
    } finally {
      state.inquirySubmitting = false;
      submitBtn.disabled = false;
      submitBtn.textContent = t("inquiry.submit");
    }
  }

  /* ---------- Clipboard Utility ---------- */

  async function copyToClipboard(text, btn, copiedLabel, defaultLabel) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const tmp = document.createElement("textarea");
      tmp.value = text;
      tmp.style.position = "fixed";
      tmp.style.opacity = "0";
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand("copy");
      document.body.removeChild(tmp);
    }
    btn.textContent = copiedLabel;
    window.setTimeout(() => {
      btn.textContent = defaultLabel;
    }, 2000);
  }

  /* ---------- Touch Swipe Helper ---------- */

  function bindSwipe(el, onLeft, onRight) {
    let startX = 0;
    let startY = 0;
    el.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      },
      { passive: true }
    );
    el.addEventListener(
      "touchend",
      (e) => {
        if (!e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          if (dx < 0) onLeft();
          else onRight();
        }
      },
      { passive: true }
    );
  }

  /* ---------- Event Wiring ---------- */

  function bindEvents() {
    // Language switcher (manual choice persisted to localStorage)
    $$(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => setLanguage(btn.dataset.lang, { persist: true }));
    });

    // Mobile menu
    const menuToggle = $("#menu-toggle");
    const mobileNav = $("#mobile-nav");
    menuToggle.addEventListener("click", () => {
      const open = menuToggle.getAttribute("aria-expanded") === "true";
      menuToggle.setAttribute("aria-expanded", String(!open));
      mobileNav.hidden = open;
    });
    $$(".mobile-nav-link").forEach((link) => {
      link.addEventListener("click", () => {
        menuToggle.setAttribute("aria-expanded", "false");
        mobileNav.hidden = true;
      });
    });

    // Delegated inquire-knife clicks (Available + Detail page)
    document.addEventListener("click", (e) => {
      const inquireTrigger = e.target.closest("[data-inquire-knife]");
      if (inquireTrigger) {
        openInquiryModal(inquireTrigger.dataset.inquireKnife || null);
      }
    });

    // Contact section general inquiry form button
    const contactFormBtn = $("#contact-open-form-btn");
    if (contactFormBtn) {
      contactFormBtn.addEventListener("click", () => openInquiryModal(null));
    }

    // Inquiry modal controls (present on index.html & noz.html)
    const inquiryModal = $("#inquiry-modal");
    if (inquiryModal) {
      $("#inquiry-close").addEventListener("click", () => closeInquiryModal());
      $("#inq-cancel").addEventListener("click", () => closeInquiryModal());
      $("#inquiry-success-close").addEventListener("click", () => closeInquiryModal());
      inquiryModal.addEventListener("click", (e) => {
        if (e.target === e.currentTarget) closeInquiryModal();
      });
      $("#inquiry-form").addEventListener("submit", handleInquirySubmit);
    }

    // Category pills (len na stránke galérie)
    const pillsWrap = $("#category-pills");
    if (pillsWrap) {
      pillsWrap.addEventListener("click", (e) => {
        const btn = e.target.closest(".pill-btn");
        if (!btn) return;
        state.category = btn.dataset.category;
        $$("#category-pills .pill-btn").forEach((p) => {
          const active = p.dataset.category === state.category;
          p.classList.toggle("is-active", active);
          p.setAttribute("aria-pressed", String(active));
        });
        applyFiltersAndRender(true);
      });
    }

    // Steel select & sort select
    const steelSelect = $("#steel-select");
    if (steelSelect) {
      steelSelect.addEventListener("change", (e) => {
        state.steel = e.target.value;
        applyFiltersAndRender(true);
      });
    }

    const sortSelect = $("#sort-select");
    if (sortSelect) {
      sortSelect.addEventListener("change", (e) => {
        state.sort = e.target.value;
        applyFiltersAndRender(true);
      });
    }

    // Search input
    const searchInput = $("#search-input");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        state.query = searchInput.value;
        applyFiltersAndRender(true);
      });
    }

    const searchClear = $("#search-clear");
    if (searchClear && searchInput) {
      searchClear.addEventListener("click", () => {
        searchInput.value = "";
        state.query = "";
        applyFiltersAndRender(true);
        searchInput.focus();
      });
    }

    // Reset filters
    const doReset = () => {
      state.category = "all";
      state.steel = "all";
      state.sort = "newest";
      state.query = "";
      if (searchInput) searchInput.value = "";
      if (steelSelect) steelSelect.value = "all";
      if (sortSelect) sortSelect.value = "newest";
      renderFilterOptions();
      applyFiltersAndRender(true);
    };
    const resetFiltersBtn = $("#reset-filters");
    const emptyResetBtn = $("#empty-reset-btn");
    if (resetFiltersBtn) resetFiltersBtn.addEventListener("click", doReset);
    if (emptyResetBtn) emptyResetBtn.addEventListener("click", doReset);

    // Copy email
    const copyEmailBtn = $("#copy-email-btn");
    if (copyEmailBtn) {
      copyEmailBtn.addEventListener("click", (e) => {
        copyToClipboard(
          CONTACT_EMAIL,
          e.currentTarget,
          t("contact.emailCopied"),
          t("contact.copyEmail")
        );
      });
    }

    // Knife detail viewer & lightbox controls (present on noz.html)
    const viewerStage = $("#viewer-stage");
    if (viewerStage) {
      $("#viewer-prev").addEventListener("click", () => stepPhoto(-1));
      $("#viewer-next").addEventListener("click", () => stepPhoto(1));
      $("#viewer-expand").addEventListener("click", openLightbox);
      $("#viewer-img").addEventListener("click", openLightbox);

      $("#viewer-thumbs").addEventListener("click", (e) => {
        const btn = e.target.closest(".thumb-btn");
        if (!btn) return;
        state.activePhotoIndex = parseInt(btn.dataset.photoIndex, 10) || 0;
        renderDetailPhoto();
      });

      bindSwipe(
        viewerStage,
        () => stepPhoto(1),
        () => stepPhoto(-1)
      );
    }

    const copyKnifeLinkBtn = $("#detail-copy-link");
    if (copyKnifeLinkBtn) {
      copyKnifeLinkBtn.addEventListener("click", (e) => {
        if (!state.activeKnifeId) return;
        const url = `${window.location.origin}${window.location.pathname}?id=${encodeURIComponent(state.activeKnifeId)}`;
        copyToClipboard(url, e.currentTarget, t("modal.copied"), t("modal.copyLink"));
      });
    }

    const lightbox = $("#lightbox");
    if (lightbox) {
      $("#lightbox-close").addEventListener("click", () => closeLightbox());
      lightbox.addEventListener("click", (e) => {
        if (e.target === e.currentTarget || e.target === $("#lightbox-stage")) {
          closeLightbox();
        }
      });
      $("#lightbox-prev").addEventListener("click", () => stepPhoto(-1));
      $("#lightbox-next").addEventListener("click", () => stepPhoto(1));

      bindSwipe(
        $("#lightbox-stage"),
        () => stepPhoto(1),
        () => stepPhoto(-1)
      );
    }

    // Keyboard navigation
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (state.lightboxOpen) {
          closeLightbox();
          return;
        }
        if (state.inquiryOpen) {
          closeInquiryModal();
        }
        return;
      }

      if (PAGE_TYPE !== "knife" || !state.activeKnifeId || state.inquiryOpen) return;
      if (e.key === "ArrowLeft") {
        stepPhoto(-1);
      } else if (e.key === "ArrowRight") {
        stepPhoto(1);
      }
    });

    // Browser Back button closes open mobile overlays (lightbox / inquiry modal)
    window.addEventListener("popstate", () => {
      const overlay = history.state && history.state.mjOverlay;
      if (state.lightboxOpen && overlay !== "lightbox") {
        closeLightbox({ fromPopstate: true });
      }
      if (state.inquiryOpen && overlay !== "inquiry") {
        closeInquiryModal({ fromPopstate: true });
      }
    });

    // Backward-compatible redirect for old #knife-XXX deep links
    window.addEventListener("hashchange", checkHashForKnife);
  }

  function checkHashForKnife() {
    if (PAGE_TYPE === "knife") return;
    const match = window.location.hash.match(/^#knife-([a-zA-Z0-9]+)$/);
    if (match && state.knivesById.has(match[1])) {
      const target = buildKnifeUrl(match[1], PAGE_TYPE === "gallery" ? "gallery" : "home");
      window.location.replace(target);
    }
  }

  /* ---------- Bootstrap ---------- */

  async function init() {
    bindEvents();
    initHeroCarousel();

    const initialLang = detectInitialLang();
    state.langManuallySet = initialLang.locked;
    setLanguage(initialLang.lang, { persist: false });
    if (!initialLang.locked && !initialLang.fromGeoCache) {
      refineLanguageByCountry();
    }

    try {
      const res = await fetch("data/noze.json", { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      state.meta = data.meta || {};
      state.knives = Array.isArray(data.knives) ? data.knives : [];
      state.knivesById = new Map(state.knives.map((k) => [k.id, k]));

      renderStats();
      renderAvailable();

      if (PAGE_TYPE === "gallery") {
        readGalleryFiltersFromUrl();
        renderFilterOptions();
        applyFiltersAndRender(true, false);
      } else if (PAGE_TYPE === "home") {
        applyFiltersAndRender(true, false);
      } else if (PAGE_TYPE === "knife") {
        renderKnifeDetailPage();
      }

      checkHashForKnife();
    } catch (err) {
      console.error("Failed to load data/noze.json:", err);
      const grid = $("#gallery-grid");
      if (grid) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column: 1 / -1;">
            <p>Nepodarilo sa načítať databázu nožov (<code>data/noze.json</code>). Ak otvárate stránku lokálne, spustite ju cez lokálny HTTP server (napr. <code>python -m http.server</code>).</p>
          </div>
        `;
      } else {
        const notFound = $("#detail-not-found");
        if (notFound) notFound.hidden = false;
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
