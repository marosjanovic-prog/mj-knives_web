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
    lightboxOpen: false,
    lastFocusedEl: null,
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
    }

    document.title = PAGE_TYPE === "gallery" ? t("meta.galleryTitle") : t("meta.title");
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute("content", t("meta.description"));

    const fullGalleryLink = $("#open-full-gallery-btn");
    if (fullGalleryLink) {
      const urlLang = new URLSearchParams(window.location.search).get("lang");
      fullGalleryLink.href =
        urlLang === "sk" || urlLang === "en" ? `galeria.html?lang=${lang}` : "galeria.html";
    }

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
      applyFiltersAndRender(false);
      if (state.activeKnifeId) {
        renderModalContent();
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

      return `
        <article class="${cardClass}">
          <button type="button" class="available-media-btn" data-open-knife="${escapeHtml(knife.id)}" aria-label="${escapeHtml(title)}">
            ${featured ? '<span class="corner corner-tl" aria-hidden="true"></span><span class="corner corner-tr" aria-hidden="true"></span><span class="corner corner-bl" aria-hidden="true"></span><span class="corner corner-br" aria-hidden="true"></span>' : ""}
            <img src="${escapeHtml(photo)}" alt="${escapeHtml(`${label} — ${title}`)}" loading="lazy">
            <span class="available-photo-badge">${escapeHtml(t("available.photosCount")(photoCount))}</span>
          </button>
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
              <button type="button" class="btn btn-secondary" data-open-knife="${escapeHtml(knife.id)}">${escapeHtml(t("available.detailsBtn"))} (${photoCount})</button>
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

  function applyFiltersAndRender(resetPagination = true) {
    if (resetPagination) {
      state.visibleCount = PAGE_SIZE;
    }

    computeFilteredKnives();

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

    grid.innerHTML = shownList
      .map((knife) => {
        const cardTitle = getGalleryCardTitle(knife);
        const thumb = knife.images[0] ? knife.images[0].thumb : "";
        const year = String(knife.date || "").slice(0, 4);
        const handle = formatSpecValue("handle", knife.specs && knife.specs.handle);
        const steel = knife.specs && knife.specs.steel;
        const length = formatSpecValue("overall_length_cm", knife.specs && knife.specs.overall_length_cm);
        const isAvailable = knife.status === "available";
        const price = formatPrice(knife);
        const badgeText = price ? `${t("available.badge")} · ${price}` : t("available.badge");
        const photoCount = knife.images.length;

        let subtitleHtml = "";
        if (steel && handle) {
          subtitleHtml = `<span class="meta-steel">${escapeHtml(steel)}</span>, ${escapeHtml(handle)}`;
        } else if (steel) {
          subtitleHtml = `<span class="meta-steel">${escapeHtml(steel)}</span>`;
        } else if (handle) {
          subtitleHtml = escapeHtml(handle);
        }

        return `
          <button type="button" class="knife-card" data-open-knife="${escapeHtml(knife.id)}">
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
          </button>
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

  /* ---------- Modal & Lightbox ---------- */

  function openKnifeModal(knifeId, updateHash = true) {
    const knife = state.knivesById.get(knifeId);
    if (!knife) return;

    if (!state.activeKnifeId) {
      state.lastFocusedEl = document.activeElement;
    }

    state.activeKnifeId = knife.id;
    state.activePhotoIndex = 0;

    renderModalContent();

    const modal = $("#knife-modal");
    modal.hidden = false;
    document.body.classList.add("is-modal-open");
    $("#modal-close").focus();

    if (updateHash && window.location.hash !== `#knife-${knife.id}`) {
      history.replaceState(null, "", `#knife-${knife.id}`);
    }
  }

  function syncBodyModalLock() {
    const anyOpen = Boolean(state.activeKnifeId || state.inquiryOpen);
    document.body.classList.toggle("is-modal-open", anyOpen);
  }

  function closeKnifeModal() {
    if (state.lightboxOpen) {
      closeLightbox();
    }
    const modal = $("#knife-modal");
    modal.hidden = true;
    state.activeKnifeId = null;
    syncBodyModalLock();

    if (window.location.hash.startsWith("#knife-")) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }

    if (state.lastFocusedEl && typeof state.lastFocusedEl.focus === "function") {
      state.lastFocusedEl.focus();
    }
    state.lastFocusedEl = null;
  }

  function getNavigationPool() {
    const active = state.knivesById.get(state.activeKnifeId);
    if (active && active.status === "available") {
      return state.knives
        .filter((k) => k.status === "available")
        .sort((a, b) => b.number - a.number || b.id.localeCompare(a.id));
    }
    if (
      state.filteredKnives.length > 0 &&
      state.filteredKnives.some((k) => k.id === state.activeKnifeId)
    ) {
      return state.filteredKnives;
    }
    return getGalleryKnives().sort(
      (a, b) => b.number - a.number || b.id.localeCompare(a.id)
    );
  }

  function stepKnife(delta) {
    const pool = getNavigationPool();
    const idx = pool.findIndex((k) => k.id === state.activeKnifeId);
    if (idx === -1) return;
    const nextIdx = idx + delta;
    if (nextIdx >= 0 && nextIdx < pool.length) {
      openKnifeModal(pool[nextIdx].id, true);
    }
  }

  function renderModalContent() {
    const knife = state.knivesById.get(state.activeKnifeId);
    if (!knife) return;

    const label = formatNumberLabel(knife);
    const title = getKnifeTitle(knife);
    const isAvailable = knife.status === "available";

    $("#modal-number").textContent = label;
    const statusPill = $("#modal-status-pill");
    if (isAvailable) {
      statusPill.textContent = t("modal.available");
      statusPill.className = "status-pill";
      statusPill.hidden = false;
    } else {
      statusPill.hidden = true;
    }

    // Prev / Next knife button states
    const pool = getNavigationPool();
    const poolIdx = pool.findIndex((k) => k.id === knife.id);
    const prevBtn = $("#modal-prev-knife");
    const nextBtn = $("#modal-next-knife");
    prevBtn.disabled = poolIdx <= 0;
    nextBtn.disabled = poolIdx === -1 || poolIdx >= pool.length - 1;
    prevBtn.setAttribute("aria-label", t("a11y.prevKnife"));
    prevBtn.title = t("a11y.prevKnife");
    nextBtn.setAttribute("aria-label", t("a11y.nextKnife"));
    nextBtn.title = t("a11y.nextKnife");

    // Metadata, price & description
    const dateStr = formatDate(knife.date);
    $("#modal-meta").textContent = [getCategoryLabel(knife.category), dateStr]
      .filter(Boolean)
      .join(" · ");
    $("#modal-title").textContent = title;

    const price = formatPrice(knife);
    const priceEl = $("#modal-price");
    if (price) {
      priceEl.textContent = price;
      priceEl.setAttribute("aria-label", `${t("available.priceLabel")}: ${price}`);
      priceEl.hidden = false;
    } else {
      priceEl.textContent = "";
      priceEl.hidden = true;
    }

    const desc = localized(knife.description);
    const descEl = $("#modal-description");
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

    const specsWrap = $("#modal-specs-wrap");
    if (specRows.length > 0) {
      $("#modal-specs").innerHTML = specRows.join("");
      specsWrap.hidden = false;
    } else {
      specsWrap.hidden = true;
    }

    // Actions
    const inquireBtn = $("#modal-inquire-btn");
    if (isAvailable) {
      inquireBtn.dataset.inquireKnife = knife.id;
      inquireBtn.textContent = t("modal.inquire");
      inquireBtn.hidden = false;
    } else {
      delete inquireBtn.dataset.inquireKnife;
      inquireBtn.hidden = true;
    }

    const copyBtn = $("#modal-copy-link");
    copyBtn.textContent = t("modal.copyLink");

    // Photos & thumbnails
    renderModalPhoto();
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

  function renderModalPhoto() {
    const knife = state.knivesById.get(state.activeKnifeId);
    if (!knife || !knife.images.length) return;

    const total = knife.images.length;
    state.activePhotoIndex = ((state.activePhotoIndex % total) + total) % total;
    const imgObj = knife.images[state.activePhotoIndex];
    const label = formatNumberLabel(knife);
    const title = getKnifeTitle(knife);

    const viewerImg = $("#viewer-img");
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
    if (!state.activeKnifeId) return;
    state.lightboxOpen = true;
    renderLightboxPhoto();
    $("#lightbox").hidden = false;
    $("#lightbox-close").focus();
  }

  function closeLightbox() {
    state.lightboxOpen = false;
    $("#lightbox").hidden = true;
    if (state.activeKnifeId) {
      $("#viewer-expand").focus();
    }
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
    renderModalPhoto();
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

    $("#inquiry-modal").hidden = false;
    syncBodyModalLock();
    $("#inq-name").focus();
  }

  function closeInquiryModal() {
    if (!state.inquiryOpen) return;
    $("#inquiry-modal").hidden = true;
    state.inquiryOpen = false;
    state.inquiryKnifeId = null;
    state.inquirySubmitting = false;
    syncBodyModalLock();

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

    // Delegated open-knife & inquire-knife clicks (Available + Gallery + Modal)
    document.addEventListener("click", (e) => {
      const inquireTrigger = e.target.closest("[data-inquire-knife]");
      if (inquireTrigger) {
        openInquiryModal(inquireTrigger.dataset.inquireKnife || null);
        return;
      }
      const trigger = e.target.closest("[data-open-knife]");
      if (!trigger) return;
      openKnifeModal(trigger.dataset.openKnife);
    });

    // Contact section general inquiry form button
    const contactFormBtn = $("#contact-open-form-btn");
    if (contactFormBtn) {
      contactFormBtn.addEventListener("click", () => openInquiryModal(null));
    }

    // Inquiry modal controls
    $("#inquiry-close").addEventListener("click", closeInquiryModal);
    $("#inq-cancel").addEventListener("click", closeInquiryModal);
    $("#inquiry-success-close").addEventListener("click", closeInquiryModal);
    $("#inquiry-modal").addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeInquiryModal();
    });
    $("#inquiry-form").addEventListener("submit", handleInquirySubmit);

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

    // Modal controls
    $("#modal-close").addEventListener("click", closeKnifeModal);
    $("#knife-modal").addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeKnifeModal();
    });
    $("#modal-prev-knife").addEventListener("click", () => stepKnife(-1));
    $("#modal-next-knife").addEventListener("click", () => stepKnife(1));
    $("#viewer-prev").addEventListener("click", () => stepPhoto(-1));
    $("#viewer-next").addEventListener("click", () => stepPhoto(1));
    $("#viewer-expand").addEventListener("click", openLightbox);
    $("#viewer-img").addEventListener("click", openLightbox);

    $("#viewer-thumbs").addEventListener("click", (e) => {
      const btn = e.target.closest(".thumb-btn");
      if (!btn) return;
      state.activePhotoIndex = parseInt(btn.dataset.photoIndex, 10) || 0;
      renderModalPhoto();
    });

    $("#modal-copy-link").addEventListener("click", (e) => {
      if (!state.activeKnifeId) return;
      const url = `${window.location.origin}${window.location.pathname}#knife-${state.activeKnifeId}`;
      copyToClipboard(url, e.currentTarget, t("modal.copied"), t("modal.copyLink"));
    });

    // Lightbox controls
    $("#lightbox-close").addEventListener("click", closeLightbox);
    $("#lightbox").addEventListener("click", (e) => {
      if (e.target === e.currentTarget || e.target === $("#lightbox-stage")) {
        closeLightbox();
      }
    });
    $("#lightbox-prev").addEventListener("click", () => stepPhoto(-1));
    $("#lightbox-next").addEventListener("click", () => stepPhoto(1));

    // Swipe on viewer & lightbox
    bindSwipe(
      $("#viewer-stage"),
      () => stepPhoto(1),
      () => stepPhoto(-1)
    );
    bindSwipe(
      $("#lightbox-stage"),
      () => stepPhoto(1),
      () => stepPhoto(-1)
    );

    // Keyboard navigation
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (state.lightboxOpen) {
          closeLightbox();
          return;
        }
        if (state.inquiryOpen) {
          closeInquiryModal();
          return;
        }
        if (state.activeKnifeId) {
          closeKnifeModal();
        }
        return;
      }

      if (!state.activeKnifeId || state.inquiryOpen) return;
      if (e.key === "ArrowLeft") {
        stepPhoto(-1);
      } else if (e.key === "ArrowRight") {
        stepPhoto(1);
      }
    });

    // Deep-link hash navigation
    window.addEventListener("hashchange", checkHashForKnife);
  }

  function checkHashForKnife() {
    const match = window.location.hash.match(/^#knife-([a-zA-Z0-9]+)$/);
    if (match && state.knivesById.has(match[1])) {
      openKnifeModal(match[1], false);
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
      renderFilterOptions();
      applyFiltersAndRender(true);
      checkHashForKnife();
    } catch (err) {
      console.error("Failed to load data/noze.json:", err);
      $("#gallery-grid").innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <p>Nepodarilo sa načítať databázu nožov (<code>data/noze.json</code>). Ak otvárate stránku lokálne, spustite ju cez lokálny HTTP server (napr. <code>python -m http.server</code>).</p>
        </div>
      `;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
