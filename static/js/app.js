/**
 * CineSchedule Studio — Application Controller
 */

(() => {
  const cinemaCtx = window.__CINEMA_CONTEXT__ || null;
  let activeCinemaMeta = cinemaCtx;
  const scopeSuffix = cinemaCtx?.id ? `_${cinemaCtx.id}` : "";
  const STORAGE_KEY = `cineschedule_state_v1${scopeSuffix}`;
  const TMDB_LOCAL_KEY = "cineschedule_tmdb_key";
  const ACTIVE_TEMPLATE_KEY = `cineschedule_active_template${scopeSuffix}`;

  const QUICK_TIMES = ["10:00 AM", "1:15 PM", "4:30 PM", "7:30 PM", "10:15 PM"];

  function isFadeLayoutMode(layout) {
    return (
      layout === "poster_fade_rows" ||
      layout === "poster_fade_grid" ||
      layout === "poster_fade_grid_4" ||
      layout === "featured_wide_rows" ||
      layout === "wide_banner_rows" ||
      layout === "adaptive_audio_rows" ||
      layout === "split_two_col_strips" ||
      layout === "bento_hero_grid" ||
      layout === "diagonal_poster_cards" ||
      layout === "marquee_poster_wall"
    );
  }

  function svgSamplePoster(title, subtitle, c1, c2, accent) {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="500" height="750" viewBox="0 0 500 750">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${c1}"/>
            <stop offset="100%" stop-color="${c2}"/>
          </linearGradient>
          <radialGradient id="glow" cx="50%" cy="35%" r="55%">
            <stop offset="0%" stop-color="${accent}" stop-opacity="0.45"/>
            <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="500" height="750" fill="url(#g)"/>
        <rect width="500" height="750" fill="url(#glow)"/>
        <circle cx="250" cy="270" r="130" fill="none" stroke="${accent}" stroke-width="3" opacity="0.7"/>
        <circle cx="250" cy="270" r="88" fill="${accent}" opacity="0.18"/>
        <rect x="44" y="44" width="412" height="662" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>
        <text x="250" y="540" text-anchor="middle" fill="#ffffff" font-family="Georgia, serif" font-size="38" font-weight="bold">${title}</text>
        <text x="250" y="588" text-anchor="middle" fill="${accent}" font-family="Arial, sans-serif" font-size="18" letter-spacing="4">${subtitle}</text>
      </svg>
    `.trim();
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function getTodayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function defaultState() {
    return {
      header: {
        mode: "text",
        align: "center",
        theaterName: "GRAND CINEMA",
        subtitle: "DOWNTOWN • SCREEN 1, 2 & IMAX",
        fromDate: getTodayIso(),
        toDate: "",
        showUpdateDate: false,
        updateDate: getTodayIso(),
        scheduleTagLabel: "SCHEDULE",
        dateText: "",
        fontFamily: "Cinzel",
        fontSize: 42,
        letterSpacing: 1,
        subtitleFontFamily: "Plus Jakarta Sans",
        subtitleFontStyle: "600",
        subtitleFontSize: 16,
        subtitleLetterSpacing: 0,
        subtitleGap: 6,
        gapX: 16,
        gapY: 6,
        logoDataUrl: "",
        logoName: "",
        logoZoom: 100,
        logoOffsetX: 0,
        logoOffsetY: 0,
        pngDataUrl: "",
        pngName: "",
        pngHeight: 160,
        pngOpacity: 100,
      },
      footer: {
        mode: "text",
        showBookMyShow: true,
        showDistrict: false,
        showTicketNew: false,
        bookMyShowText: "Book your tickets now",
        showInstagram: true,
        instagramLabel: "Follow us on Instagram",
        instagramId: "@grandcinema",
        instagramFontSize: 17,
        instagramColor: "",
        note: "",
        pngDataUrl: "",
        pngName: "",
        pngHeight: 110,
        pngOpacity: 100,
      },
      fullOverlay: {
        pngDataUrl: "",
        pngName: "",
        opacity: 100,
        safePadding: 0,
      },
      design: {
        theme: "midnight",
        bgGradientMode: "auto",
        bgGradStart: "#1a243b",
        bgGradEnd: "#090b12",
        customColors: {
          bg: "#0b0e17",
          card: "#141928",
          accent: "#e8b85a",
          text: "#f5f7fa",
        },
        layoutMode: "auto",
        fontFamily: "Cinzel",
        timingSizeMode: "auto",
        timingScale: 105,
        movieTitleScale: 100,
        pillStyle: "filled",
        posterRadius: 14,
        highlightPoster: true,
        showMetaBadges: true,
        showCinemaGrain: true,
        showFormatTag: true,
        formatTagBgColor: "",
        formatTagTextColor: "",
        bgImageDataUrl: "",
        bgImageName: "",
        singleHeroTag: {
          enabled: false,
          text: "NOW SHOWING",
          textColor: "#ffffff",
          bgColor: "#e11d48",
          fontFamily: "Bebas Neue",
          fontSize: 22,
          position: "above_title",
          offsetX: 0,
          offsetY: 0,
        },
        singlePromoQuote: {
          enabled: false,
          text: "Best Single Screen Theater in Bengaluru to Experience",
          fontFamily: "Playfair Display",
          fontSize: 28,
          fontStyle: "italic 700",
          overlayStyle: "editorial_lines",
          textColor: "#f8fafc",
          accentColor: "#f5c451",
          textAlign: "center",
          position: "above_title",
          letterSpacing: 0.5,
          offsetX: 0,
          offsetY: 0,
        },
        singlePromoConfig: {
          headlineText: "ADDITIONAL\nSHOW",
          headlineFont: "Anton",
          headlineSize: 72,
          headlineColor: "#ffffff",
          headlineSpacing: 1.5,
          subheadlineText: "",
          subheadlineFont: "Oswald",
          subheadlineSize: 22,
          subheadlineColor: "#e2e8f0",
          showDateChip: true,
          dateOverrideText: "",
          dateChipBgColor: "#ffffff",
          dateChipTextColor: "#0f172a",
          pillBgColor: "#f97316",
          pillTextColor: "#ffffff",
          pillRadius: 24,
          pillIconType: "sunrise",
          offerLabelText: "TICKET PRICE SLASHED TO",
          offerLabelColor: "#f8fafc",
          offerPreText: "FROM",
          offerBoxBgColor: "#0ea5e9",
          offerBoxTextColor: "#ffffff",
          offerPriceText: "\u20b9150/-",
          offerPriceColor: "#22c55e",
          offerPriceSize: 108,
          showTimings: true,
          timingSizeScale: 120,
          artworkScale: 100,
          artworkAspect: "16_9",
          artworkRadius: 24,
          topWashOpacity: 36,
          bottomWashOpacity: 55,
          blockOffsetY: 0,
        },
      },
      exportOptions: {
        format: "png",
        scale: 2,
        jpgQuality: 94,
        filename: "movie-schedule-4x5",
      },
      movies: [],
    };
  }

  function createSampleMovies() {
    return [
      {
        uid: cryptoRandomId(),
        tmdbId: null,
        title: "Solaris Horizon",
        format: "2D",
        isDciFlat: true,
        certification: "PG-13",
        language: "English",
        runtime: "2h 28m",
        posterUrl: svgSamplePoster("SOLARIS", "BEYOND THE STARS", "#0c1428", "#1e2e52", "#f0b954"),
        customPosterDataUrl: "",
        posters: [],
        timings: ["10:30 AM", "1:45 PM", "5:15 PM", "8:45 PM"],
        visible: true,
      },
      {
        uid: cryptoRandomId(),
        tmdbId: null,
        title: "Midnight in Kyoto",
        format: "3D",
        isDciFlat: false,
        certification: "UA",
        language: "Tamil",
        runtime: "1h 58m",
        posterUrl: svgSamplePoster("KYOTO", "MIDNIGHT CHRONICLES", "#1f0d1c", "#3b1730", "#ff5e7e"),
        customPosterDataUrl: "",
        posters: [],
        timings: ["11:15 AM", "3:00 PM", "6:45 PM", "9:50 PM"],
        visible: true,
      },
      {
        uid: cryptoRandomId(),
        tmdbId: null,
        title: "The Velvet Alibi",
        format: "2D",
        isDciFlat: false,
        certification: "PG-13",
        language: "Telugu",
        runtime: "2h 12m",
        posterUrl: svgSamplePoster("ALIBI", "A NOIR MYSTERY", "#101816", "#233630", "#6ee7b7"),
        customPosterDataUrl: "",
        posters: [],
        timings: ["12:00 PM", "4:00 PM", "7:30 PM", "10:30 PM"],
        visible: true,
      },
    ];
  }

  function cryptoRandomId() {
    if (window.crypto && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return `id_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function deepMerge(target, source) {
    if (!source || typeof source !== "object") return target;
    const out = { ...target };
    for (const key of Object.keys(source)) {
      if (
        source[key] &&
        typeof source[key] === "object" &&
        !Array.isArray(source[key]) &&
        target[key] &&
        typeof target[key] === "object" &&
        !Array.isArray(target[key])
      ) {
        out[key] = deepMerge(target[key], source[key]);
      } else {
        out[key] = source[key];
      }
    }
    return out;
  }

  function loadInitialState() {
    const base = defaultState();
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return deepMerge(base, parsed);
      }
    } catch (_) {
      // Ignore corrupt storage
    }
    base.movies = createSampleMovies();
    return base;
  }

  let state = loadInitialState();
  let hasServerKey = false;
  let templateSyncEnabled = false;
  let encryptedPushEnabled = false;
  let activePosterModalUid = null;
  let activeReplaceModalUid = null;
  let renderRafId = null;
  let renderDirtyVersion = 0;
  let renderCompletedVersion = 0;
  let activeRenderLoopPromise = null;

  const els = {
    canvas: document.getElementById("scheduleCanvas"),
    tmdbStatusDot: document.getElementById("tmdbStatusDot"),
    tmdbStatusText: document.getElementById("tmdbStatusText"),
    tmdbSearchInput: document.getElementById("tmdbSearchInput"),
    tmdbResults: document.getElementById("tmdbResults"),
    tmdbNotice: document.getElementById("tmdbNotice"),
    scheduledMoviesList: document.getElementById("scheduledMoviesList"),
    emptyMoviesHint: document.getElementById("emptyMoviesHint"),
    movieCountBadge: document.getElementById("movieCountBadge"),
    previewResolutionLabel: document.getElementById("previewResolutionLabel"),
    previewMovieSummary: document.getElementById("previewMovieSummary"),
    safeGuidesOverlay: document.getElementById("safeGuidesOverlay"),
    toast: document.getElementById("toast"),
  };

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      els.toast.classList.add("hidden");
    }, 2800);
  }

  function saveStateToLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // If oversized custom base64 images exceed localStorage quota, skip silently
    }
  }

  async function flushRenderQueue() {
    if (activeRenderLoopPromise) {
      return activeRenderLoopPromise;
    }
    activeRenderLoopPromise = (async () => {
      try {
        while (renderCompletedVersion !== renderDirtyVersion) {
          const targetVer = renderDirtyVersion;
          if (els.canvas) {
            const baseScale = window.CineRenderer.BASE_SCALE || 2;
            await window.CineRenderer.renderScheduleCanvas(els.canvas, state, { scale: baseScale });
          }
          renderCompletedVersion = targetVer;
        }
      } finally {
        activeRenderLoopPromise = null;
      }
    })();
    return activeRenderLoopPromise;
  }

  function scheduleRender() {
    saveStateToLocal();
    updatePreviewSummary();
    if (els.canvas) {
      els.canvas.classList.toggle("fade-draggable", isFadeLayoutMode(state.design?.layoutMode));
    }
    renderDirtyVersion += 1;
    if (renderRafId) cancelAnimationFrame(renderRafId);
    renderRafId = requestAnimationFrame(() => {
      renderRafId = null;
      flushRenderQueue();
    });
  }

  async function ensureBaseCanvasReady() {
    if (renderRafId) {
      cancelAnimationFrame(renderRafId);
      renderRafId = null;
    }
    const baseScale = window.CineRenderer.BASE_SCALE || 2;
    const baseW = window.CineRenderer.BASE_WIDTH || 1080;
    const baseH = window.CineRenderer.BASE_HEIGHT || 1350;
    const expectedW = baseW * baseScale;
    const expectedH = baseH * baseScale;
    if (
      !els.canvas ||
      els.canvas.width !== expectedW ||
      els.canvas.height !== expectedH ||
      renderCompletedVersion !== renderDirtyVersion
    ) {
      if (renderCompletedVersion === renderDirtyVersion) {
        renderDirtyVersion += 1;
      }
      await flushRenderQueue();
    }
  }

  function updatePreviewSummary() {
    const activeCount = state.movies.filter((m) => m.visible !== false).length;
    const baseScale = window.CineRenderer?.BASE_SCALE || 2;
    const baseW = window.CineRenderer?.BASE_WIDTH || 1080;
    const baseH = window.CineRenderer?.BASE_HEIGHT || 1350;
    const exportScale = Number(state.exportOptions.scale) === 1 ? 1 : 2;
    const exportFmt = (state.exportOptions.format || "png") === "jpeg" ? "JPG" : "PNG";

    if (els.previewResolutionLabel) {
      els.previewResolutionLabel.textContent = `Base: ${baseW * baseScale} × ${baseH * baseScale} px (${baseScale}×)`;
    }
    const mainBtn = document.getElementById("btnExportMain");
    if (mainBtn) {
      mainBtn.textContent = `Download ${exportFmt} (${baseW * exportScale} × ${baseH * exportScale})`;
    }
    els.previewMovieSummary.textContent = `${activeCount} movie${activeCount === 1 ? "" : "s"}`;
    els.movieCountBadge.textContent = String(state.movies.length);
  }

  function getStoredTmdbKey() {
    return (localStorage.getItem(TMDB_LOCAL_KEY) || "").trim();
  }

  function getApiHeaders() {
    const headers = {};
    const localKey = getStoredTmdbKey();
    if (localKey) headers["X-TMDB-Key"] = localKey;
    if (cinemaCtx?.id) headers["X-Cinema-Scope"] = cinemaCtx.id;
    return headers;
  }

  async function apiFetch(url, options = {}) {
    const mergedHeaders = { ...getApiHeaders(), ...(options.headers || {}) };
    const resp = await fetch(url, { ...options, headers: mergedHeaders });
    if (resp.status === 402) {
      try {
        const cloned = resp.clone();
        const body = await cloned.json();
        if (body?.code === "SUBSCRIPTION_REQUIRED" && body.subscription) {
          renderSubscriptionGate(body.subscription, { lockedMode: true });
        }
      } catch (_) {}
    }
    return resp;
  }

  async function refreshConfigStatus() {
    try {
      const resp = await apiFetch("/api/config");
      const data = await resp.json();
      hasServerKey = Boolean(data.hasServerKey);
      templateSyncEnabled = Boolean(data.templateSyncEnabled);
      encryptedPushEnabled = Boolean(data.encryptedPushEnabled);
    } catch (_) {
      hasServerKey = false;
      templateSyncEnabled = false;
      encryptedPushEnabled = false;
    }
    const syncRemoteBtn = document.getElementById("btnPullRemoteTemplates");
    if (syncRemoteBtn) {
      syncRemoteBtn.classList.toggle("hidden", !templateSyncEnabled);
    }
    const pushRemoteBtn = document.getElementById("btnPushRemoteTemplates");
    if (pushRemoteBtn) {
      pushRemoteBtn.classList.toggle("hidden", !encryptedPushEnabled);
    }
    const configured = hasServerKey || Boolean(getStoredTmdbKey());
    const dotClass = `status-dot ${configured ? "online" : "offline"}`;
    els.tmdbStatusDot.className = dotClass;
    const menuDot = document.getElementById("tmdbMenuDot");
    if (menuDot) menuDot.className = dotClass;
    els.tmdbStatusText.textContent = configured ? "TMDB Key (Ready)" : "Set TMDB API Key";
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read file."));
      reader.readAsDataURL(file);
    });
  }

  // --- Tabs ---
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab;
      document.querySelectorAll(".tab-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-selected", b === btn ? "true" : "false");
      });
      document.querySelectorAll(".tab-panel").forEach((panel) => {
        panel.classList.toggle("active", panel.id === `tab-${tab}`);
      });
    });
  });

  // --- Modals ---
  function openModal(id) {
    document.getElementById(id).classList.remove("hidden");
  }

  function closeModal(id) {
    document.getElementById(id).classList.add("hidden");
  }

  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", () => closeModal(el.dataset.closeModal));
  });

  // --- TMDB Key Config ---
  document.getElementById("btnTmdbConfig").addEventListener("click", () => {
    document.getElementById("tmdbApiKeyInput").value = getStoredTmdbKey();
    document.getElementById("tmdbKeyFeedback").classList.add("hidden");
    openModal("tmdbModal");
  });

  document.getElementById("btnSaveTmdbKey").addEventListener("click", async () => {
    const keyInput = document.getElementById("tmdbApiKeyInput").value.trim();
    const persistToEnv = document.getElementById("persistKeyToEnv").checked;
    const feedback = document.getElementById("tmdbKeyFeedback");

    if (!keyInput) {
      feedback.textContent = "Please enter your TMDB API key or Read Access Token.";
      feedback.className = "feedback-msg error";
      return;
    }

    feedback.textContent = "Verifying with TMDB...";
    feedback.className = "feedback-msg";

    try {
      const resp = await apiFetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: keyInput, persistToEnv }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Verification failed");
      }
      localStorage.setItem(TMDB_LOCAL_KEY, keyInput);
      await refreshConfigStatus();
      feedback.textContent = "Verified and saved!";
      feedback.className = "feedback-msg success";
      setTimeout(() => {
        closeModal("tmdbModal");
        showToast("TMDB API key configured");
      }, 650);
    } catch (err) {
      feedback.textContent = err.message;
      feedback.className = "feedback-msg error";
    }
  });

  // --- TMDB Search & Now Playing ---
  function showNoticeBanner(noticeEl, message, withKeyButton = false) {
    noticeEl.innerHTML = "";
    const span = document.createElement("span");
    span.textContent = message;
    noticeEl.appendChild(span);
    if (withKeyButton) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-link";
      btn.style.marginLeft = "8px";
      btn.textContent = "Configure TMDB Key";
      btn.addEventListener("click", () => document.getElementById("btnTmdbConfig").click());
      noticeEl.appendChild(btn);
    }
    noticeEl.classList.remove("hidden");
  }

  function showTmdbNotice(message, withKeyButton = false) {
    showNoticeBanner(els.tmdbNotice, message, withKeyButton);
  }

  function renderTmdbResultRows(resultsEl, noticeEl, results, options = {}) {
    const {
      buttonText = "+ Add",
      emptyMessage = "No movies matched your search. You can still use '+ Custom Movie' and upload any poster.",
      onSelect = (item, btn) => addTmdbMovie(item, btn),
    } = options;
    resultsEl.innerHTML = "";
    if (!results.length) {
      resultsEl.classList.add("hidden");
      showNoticeBanner(noticeEl, emptyMessage);
      return;
    }
    noticeEl.classList.add("hidden");
    resultsEl.classList.remove("hidden");

    for (const item of results) {
      const row = document.createElement("div");
      row.className = "tmdb-result-item";

      if (item.posterThumbUrl) {
        const img = document.createElement("img");
        img.src = item.posterThumbUrl;
        img.alt = item.title;
        img.loading = "lazy";
        row.appendChild(img);
      } else {
        const ph = document.createElement("div");
        ph.className = "tmdb-result-placeholder";
        ph.textContent = "No Poster";
        row.appendChild(ph);
      }

      const info = document.createElement("div");
      info.className = "tmdb-result-info";
      const h4 = document.createElement("h4");
      h4.textContent = item.title;
      const p = document.createElement("p");
      const bits = [item.year, item.language, item.voteAverage ? `★ ${item.voteAverage}` : ""].filter(Boolean);
      p.textContent = bits.join(" • ") || "TMDB Movie";
      info.appendChild(h4);
      info.appendChild(p);
      row.appendChild(info);

      const actionBtn = document.createElement("button");
      actionBtn.type = "button";
      actionBtn.className = "btn btn-secondary btn-xs";
      actionBtn.textContent = buttonText;
      actionBtn.addEventListener("click", () => onSelect(item, actionBtn));
      row.appendChild(actionBtn);

      resultsEl.appendChild(row);
    }
  }

  function renderTmdbSearchResults(results) {
    renderTmdbResultRows(els.tmdbResults, els.tmdbNotice, results);
  }

  async function executeTmdbQuery(endpoint, noticeEl, resultsEl, loadingText, keyPromptText, renderOpts = {}) {
    showNoticeBanner(noticeEl, loadingText);
    try {
      const resp = await fetch(endpoint, { headers: getApiHeaders() });
      const data = await resp.json();
      if (!resp.ok) {
        if (data.code === "NO_API_KEY") {
          showNoticeBanner(noticeEl, keyPromptText, true);
          resultsEl.classList.add("hidden");
          return;
        }
        if (data.code === "INVALID_API_KEY" || /TMDB HTTP 401/i.test(data.error || "")) {
          showNoticeBanner(noticeEl, data.error || "TMDB API key is invalid.", true);
          resultsEl.classList.add("hidden");
          return;
        }
        throw new Error(data.error || "TMDB request failed");
      }
      renderTmdbResultRows(resultsEl, noticeEl, data.results || [], renderOpts);
    } catch (err) {
      showNoticeBanner(noticeEl, err.message);
    }
  }

  async function runTmdbSearch() {
    const q = els.tmdbSearchInput.value.trim();
    if (!q) {
      els.tmdbResults.classList.add("hidden");
      els.tmdbNotice.classList.add("hidden");
      return;
    }
    await executeTmdbQuery(
      `/api/tmdb/search?query=${encodeURIComponent(q)}`,
      els.tmdbNotice,
      els.tmdbResults,
      "Searching TMDB...",
      "TMDB API key is required for search."
    );
  }

  async function loadNowPlaying() {
    await executeTmdbQuery(
      "/api/tmdb/now-playing",
      els.tmdbNotice,
      els.tmdbResults,
      "Loading Now Playing movies from TMDB...",
      "TMDB API key is required to browse Now Playing."
    );
  }

  async function fetchTmdbMovieDetails(tmdbId) {
    try {
      const resp = await fetch(`/api/tmdb/movie/${tmdbId}`, { headers: getApiHeaders() });
      if (!resp.ok) return null;
      return await resp.json();
    } catch (_) {
      return null;
    }
  }

  function getNewMovieDefaults() {
    const formatEl = document.getElementById("defaultFormat");
    const langEl = document.getElementById("defaultLanguage");
    const flatEl = document.getElementById("defaultDciFlat");
    const showFmtEl = document.getElementById("defaultShowFormatTag");
    const showTagEl = document.getElementById("defaultShowTag");
    const showTag = showTagEl ? showTagEl.value : "";
    return {
      format: formatEl ? formatEl.value : "2D",
      languageChoice: langEl ? langEl.value : "auto",
      isDciFlat: flatEl ? flatEl.checked : false,
      showFormatTag: showFmtEl ? showFmtEl.checked : false,
      showTag,
      isPremiereShow: showTag === "premiere",
    };
  }

  async function addTmdbMovie(summary, triggerBtn) {
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = "Adding...";
    }
    const defaults = getNewMovieDefaults();
    const details = summary.id ? await fetchTmdbMovieDetails(summary.id) : null;
    const rawLang = details?.language || summary.language || "";
    const resolvedLang = window.CineRenderer.formatLanguageFull(rawLang);
    const language = defaults.languageChoice === "auto" ? resolvedLang : defaults.languageChoice;

    const movie = {
      uid: cryptoRandomId(),
      tmdbId: summary.id || null,
      title: details?.title || summary.title,
      format: defaults.format || "2D",
      isDciFlat: defaults.isDciFlat,
      showFormatTag: defaults.showFormatTag,
      showTag: defaults.showTag,
      isPremiereShow: defaults.isPremiereShow,
      certification: details?.certification || "",
      language,
      runtime: details?.runtime || "",
      posterUrl: summary.posterUrl || (details?.posters?.[0]?.url ?? ""),
      customPosterDataUrl: "",
      posters: details?.posters || [],
      backdrops: details?.backdrops || [],
      posterRatioMode: "poster",
      timings: ["11:00 AM", "2:30 PM", "6:00 PM", "9:30 PM"],
      audioShows: [],
      visible: true,
    };
    const { matched, movie: targetMovie } = mergeMoviesIntoCards(state.movies, [movie], {
      mutateBase: true,
    });
    renderMoviesList();
    scheduleRender();
    if (matched) {
      showToast(`Clubbed ${movie.language} (${movie.format}) into "${targetMovie.title}"`);
    } else {
      showToast(`Added "${movie.title}"`);
    }
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.textContent = "+ Add";
    }
  }

  document.getElementById("btnTmdbSearch").addEventListener("click", runTmdbSearch);
  document.getElementById("btnNowPlaying").addEventListener("click", loadNowPlaying);

  let searchDebounce = null;
  els.tmdbSearchInput.addEventListener("input", () => {
    clearTimeout(searchDebounce);
    if (!els.tmdbSearchInput.value.trim()) {
      els.tmdbResults.classList.add("hidden");
      els.tmdbNotice.classList.add("hidden");
      return;
    }
    searchDebounce = setTimeout(runTmdbSearch, 380);
  });
  els.tmdbSearchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      clearTimeout(searchDebounce);
      runTmdbSearch();
    }
  });

  // --- Add Custom Movie ---
  document.getElementById("btnAddCustomMovie").addEventListener("click", () => {
    const defaults = getNewMovieDefaults();
    const movie = {
      uid: cryptoRandomId(),
      tmdbId: null,
      title: "New Movie Title",
      format: defaults.format || "2D",
      isDciFlat: defaults.isDciFlat,
      showFormatTag: defaults.showFormatTag,
      showTag: defaults.showTag,
      isPremiereShow: defaults.isPremiereShow,
      certification: "",
      language: defaults.languageChoice === "auto" ? "Tamil" : defaults.languageChoice,
      runtime: "",
      posterUrl: "",
      customPosterDataUrl: "",
      posters: [],
      backdrops: [],
      posterRatioMode: "poster",
      timings: ["10:30 AM", "2:00 PM", "5:30 PM", "9:00 PM"],
      audioShows: [],
      visible: true,
    };
    state.movies.push(movie);
    renderMoviesList();
    scheduleRender();
    showToast("Custom movie added — upload a poster or edit title");
  });

  document.getElementById("btnClearMovies").addEventListener("click", () => {
    if (!state.movies.length) return;
    state.movies = [];
    renderMoviesList();
    scheduleRender();
    showToast("Cleared all movies");
  });

  async function ensureMovieTmdbArtwork(movie) {
    if (!movie?.tmdbId) return { posters: movie?.posters || [], backdrops: movie?.backdrops || [] };
    const missingPosters = !Array.isArray(movie.posters) || !movie.posters.length;
    const missingBackdrops = !Array.isArray(movie.backdrops);
    if (missingPosters || missingBackdrops) {
      const details = await fetchTmdbMovieDetails(movie.tmdbId);
      if (details) {
        if (Array.isArray(details.posters)) movie.posters = details.posters;
        movie.backdrops = Array.isArray(details.backdrops) ? details.backdrops : [];
      } else if (missingBackdrops) {
        movie.backdrops = [];
      }
    }
    return { posters: movie.posters || [], backdrops: movie.backdrops || [] };
  }

  function isMovieUsingWideRatio(movie) {
    if (!movie) return false;
    if (movie.posterRatioMode === "wide") return true;
    if (Array.isArray(movie.backdrops) && movie.backdrops.some((b) => b.url === movie.posterUrl) && !movie.customPosterDataUrl) {
      return true;
    }
    return false;
  }

  async function switchMovieTmdbRatio(movie, options = {}) {
    if (!movie?.tmdbId) return;
    const { toggleRatio = false, step = 0 } = options;
    const { posters, backdrops } = await ensureMovieTmdbArtwork(movie);
    let useWide = isMovieUsingWideRatio(movie);

    if (toggleRatio) {
      if (!useWide && !backdrops.length) {
        showToast("No 16:9 wide TMDB images found for this movie");
        return;
      }
      useWide = !useWide;
    } else if (step !== 0 && !useWide && posters.length <= 1 && backdrops.length > 0) {
      useWide = true;
    }

    const activeList = useWide && backdrops.length ? backdrops : posters;
    if (!activeList.length) {
      showToast("No TMDB images found for this movie");
      return;
    }

    let curIdx = activeList.findIndex((item) => item.url === movie.posterUrl);
    if (curIdx < 0) curIdx = 0;

    const nextIdx =
      step !== 0
        ? (curIdx + step + activeList.length) % activeList.length
        : curIdx;

    movie.posterRatioMode = useWide && backdrops.length ? "wide" : "poster";
    movie.posterUrl = activeList[nextIdx].url;
    movie.customPosterDataUrl = "";
    renderMoviesList();
    scheduleRender();

    if (toggleRatio) {
      showToast(
        movie.posterRatioMode === "wide"
          ? `Wide 16:9 ratio (${nextIdx + 1}/${activeList.length})`
          : `Portrait poster ratio (${nextIdx + 1}/${activeList.length})`
      );
    }
  }

  // --- Replace Movie Modal (Keep Existing Timings) ---
  async function replaceMovieWithTmdb(movieUid, summary, triggerBtn) {
    const movie = state.movies.find((m) => m.uid === movieUid);
    if (!movie) return;
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = "Replacing...";
    }
    const details = summary.id ? await fetchTmdbMovieDetails(summary.id) : null;
    const updateMeta = Boolean(document.getElementById("replaceUpdateMeta")?.checked);

    movie.tmdbId = summary.id || null;
    movie.title = details?.title || summary.title || movie.title;
    movie.posterUrl = summary.posterUrl || (details?.posters?.[0]?.url ?? "");
    movie.customPosterDataUrl = "";
    movie.posters = details?.posters || [];
    movie.backdrops = details?.backdrops || [];
    movie.posterRatioMode = "poster";
    delete movie.posterFocusX;
    delete movie.posterFocusY;
    delete movie.posterZoom;

    if (updateMeta) {
      const rawLang = details?.language || summary.language || "";
      const resolvedLang = window.CineRenderer.formatLanguageFull(rawLang);
      if (resolvedLang) movie.language = resolvedLang;
      movie.certification = details?.certification || "";
      movie.runtime = details?.runtime || "";
    }

    const keptCount =
      (Array.isArray(movie.timings) ? movie.timings.length : 0) +
      (Array.isArray(movie.audioShows)
        ? movie.audioShows.reduce((acc, s) => acc + (Array.isArray(s.timings) ? s.timings.length : 0), 0)
        : 0);

    renderMoviesList();
    scheduleRender();
    closeModal("replaceMovieModal");
    showToast(`Replaced with "${movie.title}" (kept ${keptCount} timing${keptCount === 1 ? "" : "s"})`);

    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.textContent = "Replace";
    }
  }

  function openReplaceMovieModal(movieUid) {
    const movie = state.movies.find((m) => m.uid === movieUid);
    if (!movie) return;
    activeReplaceModalUid = movieUid;
    document.getElementById("replaceMovieModalTitle").textContent = `Replace "${movie.title}"`;
    const keptTimingsCount = Array.isArray(movie.timings) ? movie.timings.length : 0;
    document.getElementById("replaceMovieSubtitle").textContent =
      `Swaps movie details & poster while keeping all ${keptTimingsCount} timing${keptTimingsCount === 1 ? "" : "s"} & audio tracks unchanged.`;
    const searchInput = document.getElementById("replaceTmdbSearchInput");
    const noticeEl = document.getElementById("replaceTmdbNotice");
    const resultsEl = document.getElementById("replaceTmdbResults");
    searchInput.value = "";
    noticeEl.classList.add("hidden");
    resultsEl.innerHTML = "";
    resultsEl.classList.add("hidden");
    openModal("replaceMovieModal");
    setTimeout(() => searchInput.focus(), 60);
  }

  async function runReplaceTmdbSearch() {
    const q = document.getElementById("replaceTmdbSearchInput").value.trim();
    const noticeEl = document.getElementById("replaceTmdbNotice");
    const resultsEl = document.getElementById("replaceTmdbResults");
    if (!q) {
      resultsEl.classList.add("hidden");
      noticeEl.classList.add("hidden");
      return;
    }
    await executeTmdbQuery(
      `/api/tmdb/search?query=${encodeURIComponent(q)}`,
      noticeEl,
      resultsEl,
      "Searching TMDB...",
      "TMDB API key is required for search.",
      {
        buttonText: "Replace",
        emptyMessage: "No movies matched your search.",
        onSelect: (item, btn) => replaceMovieWithTmdb(activeReplaceModalUid, item, btn),
      }
    );
  }

  async function loadReplaceNowPlaying() {
    const noticeEl = document.getElementById("replaceTmdbNotice");
    const resultsEl = document.getElementById("replaceTmdbResults");
    await executeTmdbQuery(
      "/api/tmdb/now-playing",
      noticeEl,
      resultsEl,
      "Loading Now Playing movies from TMDB...",
      "TMDB API key is required to browse Now Playing.",
      {
        buttonText: "Replace",
        emptyMessage: "No Now Playing movies available.",
        onSelect: (item, btn) => replaceMovieWithTmdb(activeReplaceModalUid, item, btn),
      }
    );
  }

  document.getElementById("btnReplaceTmdbSearch").addEventListener("click", runReplaceTmdbSearch);
  document.getElementById("btnReplaceNowPlaying").addEventListener("click", loadReplaceNowPlaying);
  document.getElementById("replaceTmdbSearchInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runReplaceTmdbSearch();
    }
  });

  // --- Poster Picker Modal ---
  async function openPosterModal(movieUid) {
    const movie = state.movies.find((m) => m.uid === movieUid);
    if (!movie) return;
    activePosterModalUid = movieUid;
    document.getElementById("posterModalTitle").textContent = `Poster for "${movie.title}"`;
    const grid = document.getElementById("modalPosterGrid");
    const countLabel = document.getElementById("modalPosterCount");
    grid.innerHTML = "";
    countLabel.textContent = "";
    openModal("posterModal");

    if (movie.tmdbId) {
      countLabel.textContent = "Fetching TMDB artwork...";
      await ensureMovieTmdbArtwork(movie);
    }

    const posters = movie.posters || [];
    const backdrops = movie.backdrops || [];
    const combined = [
      ...posters.map((p) => ({ ...p, ratioKind: "poster" })),
      ...backdrops.map((b) => ({ ...b, ratioKind: "wide" })),
    ];

    if (!combined.length) {
      countLabel.textContent = movie.tmdbId ? "No TMDB images found" : "Custom movie";
      grid.innerHTML = `<p class="muted small">No alternate TMDB images available. Use "Choose Image File" above to upload your own poster.</p>`;
      return;
    }

    countLabel.textContent = `${posters.length} posters • ${backdrops.length} wide 16:9`;
    for (const item of combined) {
      const btn = document.createElement("button");
      btn.type = "button";
      const isSelected = !movie.customPosterDataUrl && movie.posterUrl === item.url;
      btn.className = `poster-choice ${item.ratioKind === "wide" ? "is-wide" : ""} ${isSelected ? "selected" : ""}`;
      const img = document.createElement("img");
      img.src = item.thumbUrl;
      img.alt = item.ratioKind === "wide" ? "TMDB Wide 16:9 option" : "TMDB Poster option";
      btn.appendChild(img);
      if (item.ratioKind === "wide") {
        const tag = document.createElement("span");
        tag.className = "poster-choice-badge";
        tag.textContent = "16:9";
        btn.appendChild(tag);
      }
      btn.addEventListener("click", () => {
        movie.posterUrl = item.url;
        movie.posterRatioMode = item.ratioKind === "wide" ? "wide" : "poster";
        movie.customPosterDataUrl = "";
        renderMoviesList();
        scheduleRender();
        closeModal("posterModal");
        showToast(item.ratioKind === "wide" ? "Updated to TMDB 16:9 image" : "Updated TMDB poster");
      });
      grid.appendChild(btn);
    }
  }

  document.getElementById("btnModalUploadPoster").addEventListener("click", () => {
    document.getElementById("modalCustomPosterInput").click();
  });

  document.getElementById("modalCustomPosterInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activePosterModalUid) return;
    const movie = state.movies.find((m) => m.uid === activePosterModalUid);
    if (!movie) return;
    movie.customPosterDataUrl = await readFileAsDataUrl(file);
    renderMoviesList();
    scheduleRender();
    closeModal("posterModal");
    showToast(`Custom poster uploaded for "${movie.title}"`);
  });

  // --- Scheduled Movies List UI ---
  function renderMoviesList() {
    const container = els.scheduledMoviesList;
    container.innerHTML = "";
    els.emptyMoviesHint.classList.toggle("hidden", state.movies.length > 0);
    updatePreviewSummary();
    syncSingleMovieTagCardVisibility();

    state.movies.forEach((movie, index) => {
      const card = document.createElement("div");
      card.className = `movie-card ${movie.visible === false ? "is-hidden" : ""}`;

      const top = document.createElement("div");
      top.className = "movie-card-top";

      // Poster Thumbnail
      const posterWrap = document.createElement("div");
      posterWrap.className = "movie-poster-wrap";
      posterWrap.title = "Click to change or upload poster";
      const activeSrc = movie.customPosterDataUrl || movie.posterUrl;
      if (activeSrc) {
        const img = document.createElement("img");
        img.src = activeSrc;
        img.alt = movie.title;
        posterWrap.appendChild(img);
      } else {
        const empty = document.createElement("div");
        empty.className = "movie-poster-empty";
        empty.textContent = "Upload Poster";
        posterWrap.appendChild(empty);
      }
      const badgeOverlay = document.createElement("div");
      badgeOverlay.className = "movie-poster-overlay-btn";
      badgeOverlay.textContent = "Change";
      posterWrap.appendChild(badgeOverlay);
      posterWrap.addEventListener("click", () => openPosterModal(movie.uid));
      top.appendChild(posterWrap);

      // Right Fields
      const fields = document.createElement("div");
      fields.className = "movie-card-fields";

      const headerRow = document.createElement("div");
      headerRow.className = "movie-card-header-row";

      const titleInput = document.createElement("input");
      titleInput.type = "text";
      titleInput.className = "input input-sm";
      titleInput.value = movie.title;
      titleInput.placeholder = "Movie title";
      titleInput.addEventListener("input", (e) => {
        movie.title = e.target.value;
        scheduleRender();
      });
      headerRow.appendChild(titleInput);

      const actions = document.createElement("div");
      actions.className = "movie-card-actions";

      const btnUp = makeIconBtn("↑", "Move up", () => {
        if (index === 0) return;
        [state.movies[index - 1], state.movies[index]] = [state.movies[index], state.movies[index - 1]];
        renderMoviesList();
        scheduleRender();
      });
      const btnDown = makeIconBtn("↓", "Move down", () => {
        if (index === state.movies.length - 1) return;
        [state.movies[index + 1], state.movies[index]] = [state.movies[index], state.movies[index + 1]];
        renderMoviesList();
        scheduleRender();
      });
      const btnVis = makeIconBtn(movie.visible === false ? "○" : "●", "Toggle visibility", () => {
        movie.visible = movie.visible === false;
        renderMoviesList();
        scheduleRender();
      });
      const btnDel = makeIconBtn("✕", "Remove movie", () => {
        state.movies.splice(index, 1);
        renderMoviesList();
        scheduleRender();
      }, true);

      actions.append(btnUp, btnDown, btnVis, btnDel);
      headerRow.appendChild(actions);
      fields.appendChild(headerRow);

      // Meta inputs (Format 2D/3D select, Cert, Full Language)
      const metaRow = document.createElement("div");
      metaRow.className = "movie-meta-inputs";

      const formatSelect = document.createElement("select");
      formatSelect.className = "select select-xs";
      const formatOptions = ["2D", "3D", "MS INFVSN 2D", "MS INFVSN 3D", "IMAX 2D", "IMAX 3D", "4DX 2D", "4DX 3D"];
      const currentFormat = movie.format || "2D";
      if (!formatOptions.includes(currentFormat)) {
        formatOptions.unshift(currentFormat);
      }
      for (const optVal of formatOptions) {
        const opt = document.createElement("option");
        opt.value = optVal;
        opt.textContent = optVal;
        formatSelect.appendChild(opt);
      }
      formatSelect.value = currentFormat;
      formatSelect.addEventListener("change", (e) => {
        movie.format = e.target.value;
        scheduleRender();
      });

      const certInput = document.createElement("input");
      certInput.type = "text";
      certInput.className = "input input-sm";
      certInput.value = movie.certification || "";
      certInput.placeholder = "U/A";
      certInput.addEventListener("input", (e) => {
        movie.certification = e.target.value;
        scheduleRender();
      });

      const langListId = `lang-list-${movie.uid}`;
      const langInput = document.createElement("input");
      langInput.type = "text";
      langInput.className = "input input-sm";
      langInput.setAttribute("list", langListId);
      langInput.value = window.CineRenderer.formatLanguageFull(movie.language || "");
      langInput.placeholder = "Language (e.g. Tamil)";
      langInput.addEventListener("input", (e) => {
        movie.language = e.target.value;
        scheduleRender();
      });
      const langDatalist = document.createElement("datalist");
      langDatalist.id = langListId;
      for (const langName of ["Tamil", "Telugu", "Hindi", "Malayalam", "Kannada", "English", "Japanese", "Korean"]) {
        const opt = document.createElement("option");
        opt.value = langName;
        langDatalist.appendChild(opt);
      }

      metaRow.append(formatSelect, certInput, langInput, langDatalist);
      fields.appendChild(metaRow);

      // DCI-FLAT Ratio & Show Tag (Premiere / Special / Fans) toggle row
      const flagsRow = document.createElement("div");
      flagsRow.className = "movie-flags-row";

      const flatLabel = document.createElement("label");
      flatLabel.className = "flat-toggle";
      const flatCheckbox = document.createElement("input");
      flatCheckbox.type = "checkbox";
      flatCheckbox.checked = Boolean(movie.isDciFlat);
      flatCheckbox.addEventListener("change", (e) => {
        movie.isDciFlat = e.target.checked;
        scheduleRender();
      });
      const flatText = document.createElement("span");
      flatText.textContent = "FLAT RATIO";
      flatLabel.append(flatCheckbox, flatText);

      const showFmtLabel = document.createElement("label");
      showFmtLabel.className = "flat-toggle";
      showFmtLabel.title = "Show format badge (e.g. MS INFVSN 2D/3D, 3D, IMAX) on poster top-right corner";
      const showFmtCheckbox = document.createElement("input");
      showFmtCheckbox.type = "checkbox";
      showFmtCheckbox.checked = Boolean(movie.showFormatTag);
      showFmtCheckbox.addEventListener("change", (e) => {
        movie.showFormatTag = e.target.checked;
        scheduleRender();
      });
      const showFmtText = document.createElement("span");
      showFmtText.textContent = "FORMAT TAG";
      showFmtLabel.append(showFmtCheckbox, showFmtText);

      const currentShowTag = window.CineRenderer.resolveMovieShowTag(movie);
      const showTagSelect = document.createElement("select");
      showTagSelect.className = `select select-xs show-tag-select${currentShowTag ? " is-active" : ""}`;
      showTagSelect.title = "Select optional show badge (Premiere, Special, or Fans Show)";
      for (const [val, label] of [
        ["", "Show Tag: None"],
        ["new", "NEW"],
        ["premiere", "PREMIERE SHOW"],
        ["special", "SPECIAL SHOW"],
        ["fans", "FANS SHOW"],
      ]) {
        const opt = document.createElement("option");
        opt.value = val;
        opt.textContent = label;
        showTagSelect.appendChild(opt);
      }
      showTagSelect.value = currentShowTag;
      showTagSelect.addEventListener("change", (e) => {
        const nextTag = e.target.value;
        movie.showTag = nextTag;
        movie.isPremiereShow = nextTag === "premiere";
        showTagSelect.classList.toggle("is-active", Boolean(nextTag));
        scheduleRender();
      });

      const primaryNoteSelect = document.createElement("select");
      primaryNoteSelect.className = "select select-xs";
      primaryNoteSelect.title = "Audio / Caption note for the primary track (e.g. CC)";
      for (const [nv, nl] of [
        ["", "Audio Note: Standard"],
        ["CC", "CC"],
        ["Subtitled", "Subtitled"],
      ]) {
        const opt = document.createElement("option");
        opt.value = nv;
        opt.textContent = nl;
        primaryNoteSelect.appendChild(opt);
      }
      primaryNoteSelect.value = ["", "CC", "Subtitled"].includes(String(movie.audioNote || ""))
        ? String(movie.audioNote || "")
        : "";
      primaryNoteSelect.addEventListener("change", (e) => {
        movie.audioNote = e.target.value;
        scheduleRender();
      });

      flagsRow.append(flatLabel, showFmtLabel, primaryNoteSelect, showTagSelect);
      fields.appendChild(flagsRow);

      // Poster actions row
      const posterActions = document.createElement("div");
      posterActions.className = "movie-poster-actions";

      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "image/png,image/jpeg,image/webp";
      fileInput.className = "hidden-file";
      fileInput.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        movie.customPosterDataUrl = await readFileAsDataUrl(file);
        renderMoviesList();
        scheduleRender();
        showToast("Custom poster applied");
      });

      const uploadBtn = document.createElement("button");
      uploadBtn.type = "button";
      uploadBtn.className = "btn btn-ghost btn-xs";
      uploadBtn.textContent = "Upload Custom Poster";
      uploadBtn.addEventListener("click", () => fileInput.click());

      const replaceMovieBtn = document.createElement("button");
      replaceMovieBtn.type = "button";
      replaceMovieBtn.className = "btn btn-secondary btn-xs";
      replaceMovieBtn.textContent = "⇄ Replace Movie";
      replaceMovieBtn.title = "Replace this movie title & poster from TMDB without changing timings";
      replaceMovieBtn.addEventListener("click", () => openReplaceMovieModal(movie.uid));

      posterActions.append(fileInput, uploadBtn, replaceMovieBtn);

      if (movie.tmdbId) {
        const isWide = isMovieUsingWideRatio(movie);
        const activeList = isWide && Array.isArray(movie.backdrops) && movie.backdrops.length
          ? movie.backdrops
          : movie.posters || [];
        const activeIdx = activeList.findIndex((item) => item.url === movie.posterUrl);
        const countBadge = activeList.length > 0 ? `${Math.max(0, activeIdx) + 1}/${activeList.length}` : "";

        const tmdbBtn = document.createElement("button");
        tmdbBtn.type = "button";
        tmdbBtn.className = "btn btn-ghost btn-xs";
        tmdbBtn.textContent = "TMDB Posters";
        tmdbBtn.addEventListener("click", () => openPosterModal(movie.uid));
        posterActions.appendChild(tmdbBtn);

        const ratioGroup = document.createElement("div");
        ratioGroup.className = "tmdb-ratio-group";

        const ratioToggleBtn = document.createElement("button");
        ratioToggleBtn.type = "button";
        ratioToggleBtn.className = `btn btn-ghost btn-xs tmdb-ratio-toggle ${isWide ? "is-active" : ""}`;
        ratioToggleBtn.title = "Switch between Portrait Poster (2:3) and Wide Backdrop (16:9) from TMDB";
        ratioToggleBtn.textContent = isWide ? "16:9 Wide ✓" : "Alt Ratio (16:9)";
        ratioToggleBtn.addEventListener("click", async () => {
          ratioToggleBtn.disabled = true;
          await switchMovieTmdbRatio(movie, { toggleRatio: true });
          ratioToggleBtn.disabled = false;
        });

        const prevBtn = document.createElement("button");
        prevBtn.type = "button";
        prevBtn.className = "btn btn-ghost btn-xs tmdb-cycle-btn";
        prevBtn.title = "Previous TMDB image";
        prevBtn.textContent = "‹";
        prevBtn.addEventListener("click", async () => {
          prevBtn.disabled = true;
          await switchMovieTmdbRatio(movie, { step: -1 });
          prevBtn.disabled = false;
        });

        const nextBtn = document.createElement("button");
        nextBtn.type = "button";
        nextBtn.className = "btn btn-ghost btn-xs tmdb-cycle-btn";
        nextBtn.title = "Next TMDB image";
        nextBtn.textContent = countBadge ? `Next (${countBadge}) ›` : "Next ›";
        nextBtn.addEventListener("click", async () => {
          nextBtn.disabled = true;
          await switchMovieTmdbRatio(movie, { step: 1 });
          nextBtn.disabled = false;
        });

        ratioGroup.append(ratioToggleBtn, prevBtn, nextBtn);
        posterActions.appendChild(ratioGroup);
      }

      if (movie.customPosterDataUrl && movie.posterUrl) {
        const revertBtn = document.createElement("button");
        revertBtn.type = "button";
        revertBtn.className = "btn btn-ghost btn-xs";
        revertBtn.textContent = "Use TMDB";
        revertBtn.addEventListener("click", () => {
          movie.customPosterDataUrl = "";
          renderMoviesList();
          scheduleRender();
        });
        posterActions.appendChild(revertBtn);
      }

      fields.appendChild(posterActions);

      const currentLayout = state.design?.layoutMode;
      if (isFadeLayoutMode(currentLayout)) {
        const isGridFade =
          currentLayout === "poster_fade_grid" ||
          currentLayout === "poster_fade_grid_4" ||
          currentLayout === "diagonal_poster_cards" ||
          currentLayout === "marquee_poster_wall";
        const defaultFocusY = isGridFade ? 18 : 22;
        const focusBox = document.createElement("div");
        focusBox.className = "fade-focus-box";

        const focusHdr = document.createElement("div");
        focusHdr.className = "fade-focus-header";
        const focusTitle = document.createElement("span");
        focusTitle.textContent = "Image Position (Fade Frame)";
        const resetFocusBtn = document.createElement("button");
        resetFocusBtn.type = "button";
        resetFocusBtn.className = "btn-link";
        resetFocusBtn.textContent = "Center";
        resetFocusBtn.addEventListener("click", () => {
          delete movie.posterFocusX;
          delete movie.posterFocusY;
          delete movie.posterZoom;
          renderMoviesList();
          scheduleRender();
        });
        focusHdr.append(focusTitle, resetFocusBtn);

        const focusGrid = document.createElement("div");
        focusGrid.className = "fade-focus-sliders";

        const makeMiniSlider = (labelTxt, min, max, step, val, formatVal, onInput) => {
          const wrap = document.createElement("label");
          wrap.className = "fade-mini-slider";
          const topLbl = document.createElement("span");
          const valSpan = document.createElement("strong");
          valSpan.textContent = formatVal(val);
          topLbl.textContent = `${labelTxt} `;
          topLbl.appendChild(valSpan);
          const inp = document.createElement("input");
          inp.type = "range";
          inp.min = String(min);
          inp.max = String(max);
          inp.step = String(step);
          inp.value = String(val);
          inp.addEventListener("input", (e) => {
            const nextV = Number(e.target.value);
            valSpan.textContent = formatVal(nextV);
            onInput(nextV);
            scheduleRender();
          });
          wrap.append(topLbl, inp);
          return wrap;
        };

        const curX = Number.isFinite(Number(movie.posterFocusX)) ? Number(movie.posterFocusX) : 50;
        const curY = Number.isFinite(Number(movie.posterFocusY)) ? Number(movie.posterFocusY) : defaultFocusY;
        const curZ = Number.isFinite(Number(movie.posterZoom)) ? Number(movie.posterZoom) : 100;

        focusGrid.append(
          makeMiniSlider("Move X", 0, 100, 1, curX, (v) => `${Math.round(v)}%`, (v) => {
            movie.posterFocusX = v;
          }),
          makeMiniSlider("Move Y", 0, 100, 1, curY, (v) => `${Math.round(v)}%`, (v) => {
            movie.posterFocusY = v;
          }),
          makeMiniSlider("Zoom", 100, 220, 2, curZ, (v) => `${(v / 100).toFixed(2)}x`, (v) => {
            movie.posterZoom = v;
          })
        );

        focusBox.append(focusHdr, focusGrid);
        fields.appendChild(focusBox);
      }

      top.appendChild(fields);
      card.appendChild(top);

      if (!Array.isArray(movie.timings)) movie.timings = [];
      if (!Array.isArray(movie.audioShows)) movie.audioShows = [];

      const primaryLang = window.CineRenderer.formatLanguageFull(movie.language || "");
      const primaryTimingsTitle = movie.audioShows.length
        ? `${primaryLang || "Primary"} • ${movie.format || "2D"} Timings (${movie.timings.length})`
        : `Show Timings (${movie.timings.length})`;
      card.appendChild(
        buildTimingsEditor({
          title: primaryTimingsTitle,
          timings: movie.timings,
          onChange: (nextTimings) => {
            movie.timings = nextTimings;
            renderMoviesList();
            scheduleRender();
          },
        })
      );

      // Dubbed / Alternate Audio Shows section
      const dubbedSec = document.createElement("div");
      dubbedSec.className = "dubbed-shows-section";

      const dubbedBar = document.createElement("div");
      dubbedBar.className = "dubbed-actions-bar";

      const dubbedTitle = document.createElement("span");
      dubbedTitle.className = "dubbed-actions-title";
      dubbedTitle.textContent = movie.audioShows.length
        ? `Alternate Audio Shows (${movie.audioShows.length})`
        : "Multiple audio shows for this movie?";

      const dubbedBtns = document.createElement("div");
      dubbedBtns.className = "dubbed-actions-btns";

      if (movie.audioShows.length) {
        const audioLayoutSelect = document.createElement("select");
        audioLayoutSelect.className = "select select-xs";
        audioLayoutSelect.title = "Display audio shows side-by-side on the same row or stacked in new rows";
        for (const [lv, ll] of [
          ["new_row", "Audio: New Row"],
          ["same_row", "Audio: Same Row"],
          ["auto", "Audio: Auto Fit"],
        ]) {
          const opt = document.createElement("option");
          opt.value = lv;
          opt.textContent = ll;
          audioLayoutSelect.appendChild(opt);
        }
        audioLayoutSelect.value = movie.audioLayout || "new_row";
        audioLayoutSelect.addEventListener("change", (e) => {
          movie.audioLayout = e.target.value;
          scheduleRender();
        });
        dubbedBtns.appendChild(audioLayoutSelect);
      }

      const addDubbedBtn = document.createElement("button");
      addDubbedBtn.type = "button";
      addDubbedBtn.className = "btn btn-secondary btn-xs";
      addDubbedBtn.textContent = "+ Add Audio Show";
      addDubbedBtn.title = "Add another audio language showtime block inside this movie card";
      addDubbedBtn.addEventListener("click", () => {
        const usedLangs = new Set(
          [movie.language, ...movie.audioShows.map((s) => s.language)]
            .map((l) => window.CineRenderer.formatLanguageFull(l || "").toLowerCase())
            .filter(Boolean)
        );
        const langChoices = ["Tamil", "Telugu", "Hindi", "Kannada", "Malayalam", "English"];
        const nextLang = langChoices.find((l) => !usedLangs.has(l.toLowerCase())) || "Tamil";
        movie.audioShows.push({
          uid: cryptoRandomId(),
          language: nextLang,
          format: movie.format || "2D",
          audioNote: "",
          color: "",
          timings: [],
        });
        if (!movie.audioLayout || movie.audioLayout === "auto") movie.audioLayout = "new_row";
        renderMoviesList();
        scheduleRender();
        showToast(`Added ${nextLang} audio show to "${movie.title}"`);
      });

      const dupCardBtn = document.createElement("button");
      dupCardBtn.type = "button";
      dupCardBtn.className = "btn btn-ghost btn-xs";
      dupCardBtn.textContent = "+ Separate Card";
      dupCardBtn.title = "Duplicate this movie as a separate card for a dubbed release";
      dupCardBtn.addEventListener("click", () => {
        const clone = JSON.parse(JSON.stringify(movie));
        clone.uid = cryptoRandomId();
        clone.keepSeparate = true;
        clone.audioShows = [];
        clone.timings = [];
        state.movies.splice(index + 1, 0, clone);
        renderMoviesList();
        scheduleRender();
        showToast(`Duplicated "${movie.title}" as a separate card`);
      });

      dubbedBtns.append(addDubbedBtn, dupCardBtn);
      dubbedBar.append(dubbedTitle, dubbedBtns);
      dubbedSec.appendChild(dubbedBar);

      movie.audioShows.forEach((audioShow, aIdx) => {
        if (!Array.isArray(audioShow.timings)) audioShow.timings = [];
        const subCard = document.createElement("div");
        subCard.className = "dubbed-show-card";

        const subTop = document.createElement("div");
        subTop.className = "dubbed-show-top";

        const subLangListId = `dubbed-lang-${movie.uid}-${audioShow.uid || aIdx}`;
        const subLangInput = document.createElement("input");
        subLangInput.type = "text";
        subLangInput.className = "input input-sm";
        subLangInput.setAttribute("list", subLangListId);
        subLangInput.value = window.CineRenderer.formatLanguageFull(audioShow.language || "");
        subLangInput.placeholder = "Audio language (e.g. Tamil)";
        subLangInput.addEventListener("input", (e) => {
          audioShow.language = e.target.value;
          scheduleRender();
        });
        const subLangList = document.createElement("datalist");
        subLangList.id = subLangListId;
        for (const langName of ["Tamil", "Telugu", "Hindi", "Malayalam", "Kannada", "English", "Japanese", "Korean"]) {
          const opt = document.createElement("option");
          opt.value = langName;
          subLangList.appendChild(opt);
        }

        const subFmtSelect = document.createElement("select");
        subFmtSelect.className = "select select-xs";
        const subFmtOpts = ["2D", "3D", "MS INFVSN 2D", "MS INFVSN 3D", "IMAX 2D", "IMAX 3D", "4DX 2D", "4DX 3D"];
        const curSubFmt = audioShow.format || movie.format || "2D";
        if (!subFmtOpts.includes(curSubFmt)) subFmtOpts.unshift(curSubFmt);
        for (const fv of subFmtOpts) {
          const opt = document.createElement("option");
          opt.value = fv;
          opt.textContent = fv;
          subFmtSelect.appendChild(opt);
        }
        subFmtSelect.value = curSubFmt;
        subFmtSelect.addEventListener("change", (e) => {
          audioShow.format = e.target.value;
          scheduleRender();
        });

        const noteSelect = document.createElement("select");
        noteSelect.className = "select select-xs";
        for (const [nv, nl] of [
          ["", "Language Only"],
          ["CC", "CC"],
          ["Subtitled", "Subtitled"],
        ]) {
          const opt = document.createElement("option");
          opt.value = nv;
          opt.textContent = nl;
          noteSelect.appendChild(opt);
        }
        const rawNote = String(audioShow.audioNote || "");
        const normalizedNote = rawNote.toLowerCase() === "dubbed" ? "" : rawNote;
        noteSelect.value = ["", "CC", "Subtitled"].includes(normalizedNote) ? normalizedNote : "";
        noteSelect.addEventListener("change", (e) => {
          audioShow.audioNote = e.target.value;
          scheduleRender();
        });

        const colorInput = document.createElement("input");
        colorInput.type = "color";
        colorInput.className = "dubbed-color-input";
        colorInput.title = "Color code for this audio label & timing rectangle";
        const basePal = window.CineRenderer.resolvePalette(state.design || {});
        colorInput.value = window.CineRenderer.pickAltAudioTrackColor(audioShow.color, aIdx, basePal);
        colorInput.addEventListener("input", (e) => {
          audioShow.color = e.target.value;
          scheduleRender();
        });

        const rmSubBtn = makeIconBtn("✕", "Remove audio show", () => {
          movie.audioShows.splice(aIdx, 1);
          renderMoviesList();
          scheduleRender();
        }, true);

        subTop.append(subLangInput, subFmtSelect, noteSelect, colorInput, rmSubBtn, subLangList);
        subCard.appendChild(subTop);

        subCard.appendChild(
          buildTimingsEditor({
            title: `Show Timings (${audioShow.timings.length})`,
            timings: audioShow.timings,
            onChange: (nextTimings) => {
              audioShow.timings = nextTimings;
              renderMoviesList();
              scheduleRender();
            },
          })
        );

        dubbedSec.appendChild(subCard);
      });

      card.appendChild(dubbedSec);
      container.appendChild(card);
    });
  }

  function buildTimingsEditor({ title, timings, onChange }) {
    const timingsSec = document.createElement("div");
    timingsSec.className = "timings-section";

    const tHeader = document.createElement("div");
    tHeader.className = "timings-header";
    const titleSpan = document.createElement("span");
    titleSpan.textContent = title;
    tHeader.appendChild(titleSpan);
    if (timings.length) {
      const clrBtn = document.createElement("button");
      clrBtn.type = "button";
      clrBtn.className = "btn-link";
      clrBtn.textContent = "Clear times";
      clrBtn.addEventListener("click", () => onChange([]));
      tHeader.appendChild(clrBtn);
    }
    timingsSec.appendChild(tHeader);

    const chips = document.createElement("div");
    chips.className = "timing-chips";
    timings.forEach((timeStr, tIdx) => {
      const chip = document.createElement("span");
      chip.className = "timing-chip";
      const label = document.createElement("span");
      label.textContent = timeStr;
      const rm = document.createElement("button");
      rm.type = "button";
      rm.title = "Remove timing";
      rm.textContent = "✕";
      rm.addEventListener("click", () => {
        const next = timings.slice();
        next.splice(tIdx, 1);
        onChange(next);
      });
      chip.append(label, rm);
      chips.appendChild(chip);
    });
    timingsSec.appendChild(chips);

    const addRow = document.createElement("div");
    addRow.className = "add-timing-row";
    const timeInput = document.createElement("input");
    timeInput.type = "text";
    timeInput.className = "input input-sm";
    timeInput.placeholder = "Add timing (e.g., 7:30 PM or 19:30)";

    const addTime = (val) => {
      const cleaned = (val || "").trim();
      if (!cleaned) return;
      onChange([...timings, cleaned]);
    };

    timeInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addTime(timeInput.value);
      }
    });

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "btn btn-secondary btn-xs";
    addBtn.textContent = "+ Time";
    addBtn.addEventListener("click", () => addTime(timeInput.value));
    addRow.append(timeInput, addBtn);
    timingsSec.appendChild(addRow);

    const quickRow = document.createElement("div");
    quickRow.className = "quick-times";
    for (const qt of QUICK_TIMES) {
      const qBtn = document.createElement("button");
      qBtn.type = "button";
      qBtn.className = "quick-time-btn";
      qBtn.textContent = `+ ${qt}`;
      qBtn.addEventListener("click", () => addTime(qt));
      quickRow.appendChild(qBtn);
    }
    timingsSec.appendChild(quickRow);

    return timingsSec;
  }

  function makeIconBtn(label, title, onClick, isDanger = false) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `icon-btn ${isDanger ? "danger" : ""}`;
    btn.textContent = label;
    btn.title = title;
    btn.addEventListener("click", onClick);
    return btn;
  }

  function syncSingleMovieTagCardVisibility() {
    const activeCount = state.movies.filter((m) => m.visible !== false).length;
    const layoutMode = state.design?.layoutMode;
    const isSingleLayout =
      layoutMode === "single_hero_fill" ||
      layoutMode === "single_promo_poster" ||
      layoutMode === "single_additional_show" ||
      layoutMode === "single_price_drop" ||
      layoutMode === "single_morning_demand" ||
      layoutMode === "single_editorial_split" ||
      layoutMode === "single_marquee_frame" ||
      activeCount === 1;

    const tagCard = document.getElementById("singleMovieTagCard");
    if (tagCard) {
      tagCard.classList.toggle("hidden", !isSingleLayout);
      const controlsEl = document.getElementById("singleHeroTagControls");
      if (controlsEl) {
        controlsEl.classList.toggle("hidden", !Boolean(state.design?.singleHeroTag?.enabled));
      }
    }

    const promoCard = document.getElementById("singlePromoQuoteCard");
    if (promoCard) {
      promoCard.classList.toggle("hidden", !isSingleLayout);
      const promoControlsEl = document.getElementById("singlePromoQuoteControls");
      if (promoControlsEl) {
        promoControlsEl.classList.toggle("hidden", !Boolean(state.design?.singlePromoQuote?.enabled));
      }
    }
    const studioCard = document.getElementById("singlePromoStudioCard");
    if (studioCard) {
      studioCard.classList.toggle("hidden", !isSingleLayout);
    }
  }

  // --- Header, Footer, Overlay & Design Bindings ---
  function syncVisibilityControls() {
    const hMode = state.header.mode;
    document.getElementById("headerTextControls").classList.toggle("hidden", hMode !== "text" && hMode !== "text_and_png");
    document.getElementById("headerPngControls").classList.toggle("hidden", hMode !== "png" && hMode !== "text_and_png");

    const fMode = state.footer.mode;
    document.getElementById("footerTextControls").classList.toggle("hidden", fMode !== "text" && fMode !== "text_and_png");
    document.getElementById("footerPngControls").classList.toggle("hidden", fMode !== "png" && fMode !== "text_and_png");

    document.getElementById("customColorsGrid").classList.toggle("hidden", state.design.theme !== "custom");
    document.getElementById("customGradientGrid").classList.toggle("hidden", state.design.bgGradientMode !== "custom");
    document.getElementById("jpgQualityField").classList.toggle("hidden", state.exportOptions.format !== "jpeg");

    document.getElementById("btnClearHeaderLogo").classList.toggle("hidden", !state.header.logoDataUrl);
    document.getElementById("headerLogoControls").classList.toggle("hidden", !state.header.logoDataUrl);
    document.getElementById("headerLogoName").textContent = state.header.logoName || "No logo";

    document.getElementById("btnClearHeaderPng").classList.toggle("hidden", !state.header.pngDataUrl);
    document.getElementById("headerPngName").textContent = state.header.pngName || "Transparent PNG banner placed at the top";

    document.getElementById("btnClearFooterPng").classList.toggle("hidden", !state.footer.pngDataUrl);
    document.getElementById("footerPngName").textContent = state.footer.pngName || "Transparent PNG banner placed at the bottom";

    document.getElementById("btnClearFullOverlay").classList.toggle("hidden", !state.fullOverlay.pngDataUrl);
    document.getElementById("fullOverlaySliders").classList.toggle("hidden", !state.fullOverlay.pngDataUrl);
    document.getElementById("fullOverlayName").textContent = state.fullOverlay.pngName || "None";

    document.getElementById("btnClearBgImage").classList.toggle("hidden", !state.design.bgImageDataUrl);
    document.getElementById("bgImageName").textContent = state.design.bgImageName || "Default theme background";
    syncLayoutLockState();
    syncSingleMovieTagCardVisibility();
  }

  function setSelectValueWithFallback(selectId, desiredValue, fallbackValue) {
    const sel = document.getElementById(selectId);
    const hasOpt = Array.from(sel.options).some((opt) => opt.value === desiredValue);
    sel.value = hasOpt ? desiredValue : fallbackValue;
  }

  function syncHeaderLogoControls() {
    const logoZoom = Number.isFinite(Number(state.header.logoZoom)) ? Number(state.header.logoZoom) : 100;
    const logoOffsetX = Number.isFinite(Number(state.header.logoOffsetX)) ? Number(state.header.logoOffsetX) : 0;
    const logoOffsetY = Number.isFinite(Number(state.header.logoOffsetY)) ? Number(state.header.logoOffsetY) : 0;
    document.getElementById("headerLogoZoom").value = logoZoom;
    document.getElementById("headerLogoZoomVal").textContent = `${logoZoom}%`;
    document.getElementById("headerLogoOffsetX").value = logoOffsetX;
    document.getElementById("headerLogoOffsetXVal").textContent = `${logoOffsetX}px`;
    document.getElementById("headerLogoOffsetY").value = logoOffsetY;
    document.getElementById("headerLogoOffsetYVal").textContent = `${logoOffsetY}px`;
  }

  function populateFormFromState() {
    document.getElementById("headerMode").value = state.header.mode;
    document.getElementById("headerAlign").value = state.header.align || "center";
    document.getElementById("theaterName").value = state.header.theaterName;
    document.getElementById("theaterSubtitle").value = state.header.subtitle;
    document.getElementById("scheduleFromDate").value = state.header.fromDate || "";
    document.getElementById("scheduleToDate").value = state.header.toDate || "";
    const updateDateEl = document.getElementById("scheduleUpdateDate");
    if (updateDateEl) updateDateEl.value = state.header.updateDate || "";
    const showUpdateDateEl = document.getElementById("showUpdateDate");
    if (showUpdateDateEl) showUpdateDateEl.checked = Boolean(state.header.showUpdateDate);
    const schedTagEl = document.getElementById("scheduleTagLabel");
    if (schedTagEl) schedTagEl.value = state.header.scheduleTagLabel ?? "SCHEDULE";
    document.getElementById("scheduleDateText").value = state.header.dateText || "";
    setSelectValueWithFallback(
      "headerFontFamily",
      state.header.fontFamily || state.design.fontFamily || "Cinzel",
      "Cinzel"
    );
    document.getElementById("headerFontSize").value = state.header.fontSize ?? 42;
    document.getElementById("headerFontSizeVal").textContent = state.header.fontSize ?? 42;
    const rawHeaderSpacing = state.header.letterSpacing;
    const headerLetterSpacing =
      rawHeaderSpacing !== "" && rawHeaderSpacing !== null && rawHeaderSpacing !== undefined && Number.isFinite(Number(rawHeaderSpacing))
        ? Number(rawHeaderSpacing)
        : 1;
    document.getElementById("headerLetterSpacing").value = headerLetterSpacing;
    document.getElementById("headerLetterSpacingVal").textContent = headerLetterSpacing;
    setSelectValueWithFallback(
      "subtitleFontFamily",
      state.header.subtitleFontFamily || "Plus Jakarta Sans",
      "Plus Jakarta Sans"
    );
    setSelectValueWithFallback(
      "subtitleFontStyle",
      state.header.subtitleFontStyle || "600",
      "600"
    );
    document.getElementById("subtitleFontSize").value = state.header.subtitleFontSize ?? 16;
    document.getElementById("subtitleFontSizeVal").textContent = state.header.subtitleFontSize ?? 16;
    const rawSubSpacing = state.header.subtitleLetterSpacing;
    const subtitleLetterSpacing =
      rawSubSpacing !== "" && rawSubSpacing !== null && rawSubSpacing !== undefined && Number.isFinite(Number(rawSubSpacing))
        ? Number(rawSubSpacing)
        : 0;
    const subSpacingEl = document.getElementById("subtitleLetterSpacing");
    if (subSpacingEl) {
      subSpacingEl.value = subtitleLetterSpacing;
      document.getElementById("subtitleLetterSpacingVal").textContent = subtitleLetterSpacing;
    }
    const subGap = state.header.subtitleGap ?? state.header.gapY ?? 6;
    document.getElementById("headerSubtitleGap").value = subGap;
    document.getElementById("headerSubtitleGapVal").textContent = subGap;
    document.getElementById("headerGapX").value = state.header.gapX ?? 16;
    document.getElementById("headerGapXVal").textContent = state.header.gapX ?? 16;
    document.getElementById("headerGapY").value = state.header.gapY ?? 6;
    document.getElementById("headerGapYVal").textContent = state.header.gapY ?? 6;
    document.getElementById("headerPngHeight").value = state.header.pngHeight;
    document.getElementById("headerPngHeightVal").textContent = state.header.pngHeight;
    document.getElementById("headerPngOpacity").value = state.header.pngOpacity;
    document.getElementById("headerPngOpacityVal").textContent = state.header.pngOpacity;
    syncHeaderLogoControls();

    document.getElementById("footerMode").value = state.footer.mode;
    document.getElementById("showBookMyShow").checked = state.footer.showBookMyShow !== false;
    const showDistrictEl = document.getElementById("showDistrict");
    if (showDistrictEl) showDistrictEl.checked = Boolean(state.footer.showDistrict);
    const showTicketNewEl = document.getElementById("showTicketNew");
    if (showTicketNewEl) showTicketNewEl.checked = Boolean(state.footer.showTicketNew);
    document.getElementById("bookMyShowText").value = state.footer.bookMyShowText ?? "Book your tickets now";
    document.getElementById("showInstagram").checked = state.footer.showInstagram !== false;
    document.getElementById("instagramLabel").value = state.footer.instagramLabel ?? "Follow us on Instagram";
    document.getElementById("instagramId").value = state.footer.instagramId ?? "@grandcinema";
    document.getElementById("instagramFontSize").value = state.footer.instagramFontSize ?? 17;
    document.getElementById("instagramFontSizeVal").textContent = state.footer.instagramFontSize ?? 17;
    document.getElementById("instagramColor").value = state.footer.instagramColor || "#e8b85a";
    document.getElementById("footerNote").value = state.footer.note || "";
    document.getElementById("footerPngHeight").value = state.footer.pngHeight;
    document.getElementById("footerPngHeightVal").textContent = state.footer.pngHeight;
    document.getElementById("footerPngOpacity").value = state.footer.pngOpacity;
    document.getElementById("footerPngOpacityVal").textContent = state.footer.pngOpacity;

    document.getElementById("fullOverlayOpacity").value = state.fullOverlay.opacity;
    document.getElementById("fullOverlayOpacityVal").textContent = state.fullOverlay.opacity;
    document.getElementById("overlaySafePadding").value = state.fullOverlay.safePadding;
    document.getElementById("overlayPaddingVal").textContent = state.fullOverlay.safePadding;

    document.getElementById("themeSelect").value = state.design.theme;
    document.getElementById("bgGradientMode").value = state.design.bgGradientMode || "auto";
    document.getElementById("bgGradStart").value = state.design.bgGradStart || "#1a243b";
    document.getElementById("bgGradEnd").value = state.design.bgGradEnd || "#090b12";
    document.getElementById("colorBg").value = state.design.customColors.bg;
    document.getElementById("colorCard").value = state.design.customColors.card;
    document.getElementById("colorAccent").value = state.design.customColors.accent;
    document.getElementById("colorText").value = state.design.customColors.text;
    document.getElementById("layoutMode").value = state.design.layoutMode;
    document.getElementById("fontFamily").value = state.design.fontFamily;
    document.getElementById("timingSizeMode").value = state.design.timingSizeMode || "auto";
    document.getElementById("timingScale").value = state.design.timingScale ?? 105;
    document.getElementById("timingScaleVal").textContent = state.design.timingScale ?? 105;
    document.getElementById("movieTitleScale").value = state.design.movieTitleScale ?? 100;
    document.getElementById("movieTitleScaleVal").textContent = state.design.movieTitleScale ?? 100;
    document.getElementById("pillStyle").value = state.design.pillStyle;
    document.getElementById("posterRadius").value = state.design.posterRadius;
    document.getElementById("posterRadiusVal").textContent = state.design.posterRadius;
    document.getElementById("highlightPoster").checked = state.design.highlightPoster !== false;
    document.getElementById("showMetaBadges").checked = state.design.showMetaBadges;
    document.getElementById("showCinemaGrain").checked = state.design.showCinemaGrain;
    const showFmtCornerEl = document.getElementById("showFormatCornerTag");
    if (showFmtCornerEl) showFmtCornerEl.checked = state.design.showFormatTag !== false;
    const tagBgInput = document.getElementById("formatTagBgColor");
    const tagTxtInput = document.getElementById("formatTagTextColor");
    if (tagBgInput) tagBgInput.value = state.design.formatTagBgColor || "#0ea5e9";
    if (tagTxtInput) tagTxtInput.value = state.design.formatTagTextColor || "#ffffff";

    const heroTag = state.design.singleHeroTag || {};
    document.getElementById("singleHeroTagEnabled").checked = Boolean(heroTag.enabled);
    document.getElementById("singleHeroTagText").value = heroTag.text ?? "NOW SHOWING";
    setSelectValueWithFallback("singleHeroTagFont", heroTag.fontFamily || "Bebas Neue", "Bebas Neue");
    const tagSize = Number.isFinite(Number(heroTag.fontSize)) ? Number(heroTag.fontSize) : 22;
    document.getElementById("singleHeroTagSize").value = tagSize;
    document.getElementById("singleHeroTagSizeVal").textContent = tagSize;
    document.getElementById("singleHeroTagTextColor").value = heroTag.textColor || "#ffffff";
    document.getElementById("singleHeroTagBgColor").value = heroTag.bgColor || "#e11d48";
    setSelectValueWithFallback("singleHeroTagPosition", heroTag.position || "above_title", "above_title");
    const tagOffX = Number.isFinite(Number(heroTag.offsetX)) ? Number(heroTag.offsetX) : 0;
    const tagOffY = Number.isFinite(Number(heroTag.offsetY)) ? Number(heroTag.offsetY) : 0;
    document.getElementById("singleHeroTagOffsetX").value = tagOffX;
    document.getElementById("singleHeroTagOffsetXVal").textContent = tagOffX;
    document.getElementById("singleHeroTagOffsetY").value = tagOffY;
    document.getElementById("singleHeroTagOffsetYVal").textContent = tagOffY;

    const pq = state.design.singlePromoQuote || {};
    const pqEnabled = Boolean(pq.enabled);
    document.getElementById("singlePromoQuoteEnabled").checked = pqEnabled;
    document.getElementById("singlePromoQuoteText").value = pq.text ?? "Best Single Screen Theater in Bengaluru to Experience";
    setSelectValueWithFallback("singlePromoQuoteOverlayStyle", pq.overlayStyle || "editorial_lines", "editorial_lines");
    setSelectValueWithFallback("singlePromoQuoteFontStyle", pq.fontStyle || "italic 700", "italic 700");
    setSelectValueWithFallback("singlePromoQuoteFont", pq.fontFamily || "Playfair Display", "Playfair Display");
    const pqSize = Number.isFinite(Number(pq.fontSize)) ? Number(pq.fontSize) : 28;
    document.getElementById("singlePromoQuoteSize").value = pqSize;
    document.getElementById("singlePromoQuoteSizeVal").textContent = pqSize;
    document.getElementById("singlePromoQuoteTextColor").value = pq.textColor || "#f8fafc";
    document.getElementById("singlePromoQuoteAccentColor").value = pq.accentColor || "#f5c451";
    setSelectValueWithFallback("singlePromoQuoteAlign", pq.textAlign || "center", "center");
    setSelectValueWithFallback("singlePromoQuotePosition", pq.position || "above_title", "above_title");
    const pqSpacing = Number.isFinite(Number(pq.letterSpacing)) ? Number(pq.letterSpacing) : 0.5;
    document.getElementById("singlePromoQuoteSpacing").value = pqSpacing;
    document.getElementById("singlePromoQuoteSpacingVal").textContent = pqSpacing;
    const pqOffX = Number.isFinite(Number(pq.offsetX)) ? Number(pq.offsetX) : 0;
    const pqOffY = Number.isFinite(Number(pq.offsetY)) ? Number(pq.offsetY) : 0;
    document.getElementById("singlePromoQuoteOffsetX").value = pqOffX;
    document.getElementById("singlePromoQuoteOffsetXVal").textContent = pqOffX;
    document.getElementById("singlePromoQuoteOffsetY").value = pqOffY;
    document.getElementById("singlePromoQuoteOffsetYVal").textContent = pqOffY;

    const spc = state.design.singlePromoConfig || {};
    document.getElementById("spCfgHeadlineText").value = spc.headlineText ?? "ADDITIONAL\nSHOW";
    setSelectValueWithFallback("spCfgHeadlineFont", spc.headlineFont || "Anton", "Anton");
    const hSize = Number.isFinite(Number(spc.headlineSize)) ? Number(spc.headlineSize) : 72;
    document.getElementById("spCfgHeadlineSize").value = hSize;
    document.getElementById("spCfgHeadlineSizeVal").textContent = hSize;
    document.getElementById("spCfgHeadlineColor").value = spc.headlineColor || "#ffffff";
    const hSp = Number.isFinite(Number(spc.headlineSpacing)) ? Number(spc.headlineSpacing) : 1.5;
    document.getElementById("spCfgHeadlineSpacing").value = hSp;
    document.getElementById("spCfgHeadlineSpacingVal").textContent = hSp;
    document.getElementById("spCfgSubheadlineText").value = spc.subheadlineText ?? "";
    setSelectValueWithFallback("spCfgSubheadlineFont", spc.subheadlineFont || "Oswald", "Oswald");
    const shSize = Number.isFinite(Number(spc.subheadlineSize)) ? Number(spc.subheadlineSize) : 22;
    document.getElementById("spCfgSubheadlineSize").value = shSize;
    document.getElementById("spCfgSubheadlineSizeVal").textContent = shSize;
    document.getElementById("spCfgSubheadlineColor").value = spc.subheadlineColor || "#e2e8f0";
    const offY = Number.isFinite(Number(spc.blockOffsetY)) ? Number(spc.blockOffsetY) : 0;
    document.getElementById("spCfgBlockOffsetY").value = offY;
    document.getElementById("spCfgBlockOffsetYVal").textContent = offY;
    document.getElementById("spCfgShowDateChip").checked = spc.showDateChip !== false;
    document.getElementById("spCfgDateOverrideText").value = spc.dateOverrideText ?? "";
    document.getElementById("spCfgPillBgColor").value = spc.pillBgColor || "#f97316";
    document.getElementById("spCfgPillTextColor").value = spc.pillTextColor || "#ffffff";
    document.getElementById("spCfgDateChipBgColor").value = spc.dateChipBgColor || "#ffffff";
    document.getElementById("spCfgDateChipTextColor").value = spc.dateChipTextColor || "#0f172a";
    const pRad = Number.isFinite(Number(spc.pillRadius)) ? Number(spc.pillRadius) : 24;
    document.getElementById("spCfgPillRadius").value = pRad;
    document.getElementById("spCfgPillRadiusVal").textContent = pRad;
    setSelectValueWithFallback("spCfgPillIconType", spc.pillIconType || "sunrise", "sunrise");
    document.getElementById("spCfgOfferLabelText").value = spc.offerLabelText ?? "TICKET PRICE SLASHED TO";
    document.getElementById("spCfgOfferPreText").value = spc.offerPreText ?? "FROM";
    document.getElementById("spCfgOfferPriceText").value = spc.offerPriceText ?? "\u20b9150/-";
    const opSize = Number.isFinite(Number(spc.offerPriceSize)) ? Number(spc.offerPriceSize) : 108;
    document.getElementById("spCfgOfferPriceSize").value = opSize;
    document.getElementById("spCfgOfferPriceSizeVal").textContent = opSize;
    document.getElementById("spCfgOfferPriceColor").value = spc.offerPriceColor || "#22c55e";
    document.getElementById("spCfgOfferLabelColor").value = spc.offerLabelColor || "#f8fafc";
    document.getElementById("spCfgOfferBoxBgColor").value = spc.offerBoxBgColor || "#0ea5e9";
    document.getElementById("spCfgOfferBoxTextColor").value = spc.offerBoxTextColor || "#ffffff";
    document.getElementById("spCfgShowTimings").checked = spc.showTimings !== false;
    const tScale = Number.isFinite(Number(spc.timingSizeScale)) ? Number(spc.timingSizeScale) : 120;
    document.getElementById("spCfgTimingSizeScale").value = tScale;
    document.getElementById("spCfgTimingSizeScaleVal").textContent = tScale;
    const aScale = Number.isFinite(Number(spc.artworkScale)) ? Number(spc.artworkScale) : 100;
    document.getElementById("spCfgArtworkScale").value = aScale;
    document.getElementById("spCfgArtworkScaleVal").textContent = aScale;
    setSelectValueWithFallback("spCfgArtworkAspect", spc.artworkAspect || "16_9", "auto");
    const aRad = Number.isFinite(Number(spc.artworkRadius)) ? Number(spc.artworkRadius) : 24;
    document.getElementById("spCfgArtworkRadius").value = aRad;
    document.getElementById("spCfgArtworkRadiusVal").textContent = aRad;
    const tw = Number.isFinite(Number(spc.topWashOpacity)) ? Number(spc.topWashOpacity) : 36;
    document.getElementById("spCfgTopWashOpacity").value = tw;
    document.getElementById("spCfgTopWashOpacityVal").textContent = tw;
    const bw = Number.isFinite(Number(spc.bottomWashOpacity)) ? Number(spc.bottomWashOpacity) : 55;
    document.getElementById("spCfgBottomWashOpacity").value = bw;
    document.getElementById("spCfgBottomWashOpacityVal").textContent = bw;

    document.getElementById("exportFormat").value = state.exportOptions.format;
    document.getElementById("exportScale").value = String(Number(state.exportOptions.scale) === 1 ? 1 : 2);
    document.getElementById("jpgQuality").value = state.exportOptions.jpgQuality;
    document.getElementById("jpgQualityVal").textContent = state.exportOptions.jpgQuality;
    document.getElementById("exportFilename").value = state.exportOptions.filename;

    syncVisibilityControls();
  }

  function bindInput(id, eventName, updater) {
    document.getElementById(id).addEventListener(eventName, (e) => {
      updater(e.target);
      syncVisibilityControls();
      scheduleRender();
    });
  }

  bindInput("headerMode", "change", (el) => { state.header.mode = el.value; });
  bindInput("headerAlign", "change", (el) => { state.header.align = el.value; });
  bindInput("theaterName", "input", (el) => { state.header.theaterName = el.value; });
  bindInput("theaterSubtitle", "input", (el) => { state.header.subtitle = el.value; });
  bindInput("scheduleFromDate", "change", (el) => {
    state.header.fromDate = el.value;
    state.header.dateText = "";
    document.getElementById("scheduleDateText").value = "";
  });
  bindInput("scheduleToDate", "change", (el) => {
    state.header.toDate = el.value;
    state.header.dateText = "";
    document.getElementById("scheduleDateText").value = "";
  });
  bindInput("scheduleUpdateDate", "change", (el) => { state.header.updateDate = el.value; });
  bindInput("showUpdateDate", "change", (el) => { state.header.showUpdateDate = el.checked; });
  bindInput("scheduleTagLabel", "input", (el) => { state.header.scheduleTagLabel = el.value; });
  bindInput("scheduleDateText", "input", (el) => { state.header.dateText = el.value; });
  bindInput("headerFontFamily", "change", (el) => { state.header.fontFamily = el.value; });
  bindInput("headerFontSize", "input", (el) => {
    state.header.fontSize = Number(el.value);
    document.getElementById("headerFontSizeVal").textContent = el.value;
  });
  bindInput("headerLetterSpacing", "input", (el) => {
    state.header.letterSpacing = Number(el.value);
    document.getElementById("headerLetterSpacingVal").textContent = el.value;
  });
  bindInput("subtitleFontFamily", "change", (el) => { state.header.subtitleFontFamily = el.value; });
  bindInput("subtitleFontStyle", "change", (el) => { state.header.subtitleFontStyle = el.value; });
  bindInput("subtitleFontSize", "input", (el) => {
    state.header.subtitleFontSize = Number(el.value);
    document.getElementById("subtitleFontSizeVal").textContent = el.value;
  });
  bindInput("subtitleLetterSpacing", "input", (el) => {
    state.header.subtitleLetterSpacing = Number(el.value);
    document.getElementById("subtitleLetterSpacingVal").textContent = el.value;
  });
  bindInput("headerSubtitleGap", "input", (el) => {
    state.header.subtitleGap = Number(el.value);
    document.getElementById("headerSubtitleGapVal").textContent = el.value;
  });
  bindInput("headerGapX", "input", (el) => {
    state.header.gapX = Number(el.value);
    document.getElementById("headerGapXVal").textContent = el.value;
  });
  bindInput("headerGapY", "input", (el) => {
    state.header.gapY = Number(el.value);
    document.getElementById("headerGapYVal").textContent = el.value;
  });
  bindInput("headerPngHeight", "input", (el) => {
    state.header.pngHeight = Number(el.value);
    document.getElementById("headerPngHeightVal").textContent = el.value;
  });
  bindInput("headerPngOpacity", "input", (el) => {
    state.header.pngOpacity = Number(el.value);
    document.getElementById("headerPngOpacityVal").textContent = el.value;
  });
  bindInput("headerLogoZoom", "input", (el) => {
    state.header.logoZoom = Number(el.value);
    document.getElementById("headerLogoZoomVal").textContent = `${el.value}%`;
  });
  bindInput("headerLogoOffsetX", "input", (el) => {
    state.header.logoOffsetX = Number(el.value);
    document.getElementById("headerLogoOffsetXVal").textContent = `${el.value}px`;
  });
  bindInput("headerLogoOffsetY", "input", (el) => {
    state.header.logoOffsetY = Number(el.value);
    document.getElementById("headerLogoOffsetYVal").textContent = `${el.value}px`;
  });

  document.getElementById("btnResetHeaderLogo").addEventListener("click", () => {
    state.header.logoZoom = 100;
    state.header.logoOffsetX = 0;
    state.header.logoOffsetY = 0;
    syncHeaderLogoControls();
    scheduleRender();
  });

  document.getElementById("btnTodayDate").addEventListener("click", () => {
    const today = getTodayIso();
    state.header.fromDate = today;
    state.header.updateDate = today;
    state.header.dateText = "";
    document.getElementById("scheduleFromDate").value = today;
    const updateDateEl = document.getElementById("scheduleUpdateDate");
    if (updateDateEl) updateDateEl.value = today;
    document.getElementById("scheduleDateText").value = "";
    scheduleRender();
  });

  document.getElementById("btnClearEndDate").addEventListener("click", () => {
    state.header.toDate = "";
    state.header.dateText = "";
    document.getElementById("scheduleToDate").value = "";
    document.getElementById("scheduleDateText").value = "";
    scheduleRender();
  });

  bindInput("footerMode", "change", (el) => { state.footer.mode = el.value; });
  bindInput("showBookMyShow", "change", (el) => { state.footer.showBookMyShow = el.checked; });
  bindInput("showDistrict", "change", (el) => { state.footer.showDistrict = el.checked; });
  bindInput("showTicketNew", "change", (el) => { state.footer.showTicketNew = el.checked; });
  bindInput("bookMyShowText", "input", (el) => { state.footer.bookMyShowText = el.value; });
  bindInput("showInstagram", "change", (el) => { state.footer.showInstagram = el.checked; });
  bindInput("instagramLabel", "input", (el) => { state.footer.instagramLabel = el.value; });
  bindInput("instagramId", "input", (el) => { state.footer.instagramId = el.value; });
  bindInput("instagramFontSize", "input", (el) => {
    state.footer.instagramFontSize = Number(el.value);
    document.getElementById("instagramFontSizeVal").textContent = el.value;
  });
  bindInput("instagramColor", "input", (el) => { state.footer.instagramColor = el.value; });
  document.getElementById("btnResetIgColor").addEventListener("click", () => {
    state.footer.instagramColor = "";
    document.getElementById("instagramColor").value = state.design.customColors?.accent || "#e8b85a";
    scheduleRender();
    showToast("Instagram handle color reset to theme accent");
  });
  bindInput("footerNote", "input", (el) => { state.footer.note = el.value; });
  bindInput("footerPngHeight", "input", (el) => {
    state.footer.pngHeight = Number(el.value);
    document.getElementById("footerPngHeightVal").textContent = el.value;
  });
  bindInput("footerPngOpacity", "input", (el) => {
    state.footer.pngOpacity = Number(el.value);
    document.getElementById("footerPngOpacityVal").textContent = el.value;
  });

  bindInput("fullOverlayOpacity", "input", (el) => {
    state.fullOverlay.opacity = Number(el.value);
    document.getElementById("fullOverlayOpacityVal").textContent = el.value;
  });
  bindInput("overlaySafePadding", "input", (el) => {
    state.fullOverlay.safePadding = Number(el.value);
    document.getElementById("overlayPaddingVal").textContent = el.value;
  });

  bindInput("themeSelect", "change", (el) => { state.design.theme = el.value; });
  bindInput("bgGradientMode", "change", (el) => { state.design.bgGradientMode = el.value; });
  bindInput("bgGradStart", "input", (el) => { state.design.bgGradStart = el.value; });
  bindInput("bgGradEnd", "input", (el) => { state.design.bgGradEnd = el.value; });
  bindInput("colorBg", "input", (el) => { state.design.customColors.bg = el.value; });
  bindInput("colorCard", "input", (el) => { state.design.customColors.card = el.value; });
  bindInput("colorAccent", "input", (el) => { state.design.customColors.accent = el.value; });
  bindInput("colorText", "input", (el) => { state.design.customColors.text = el.value; });
  const SINGLE_BANNER_TEMPLATE_PRESETS = {
    single_additional_show: {
      headlineText: "ADDITIONAL\nSHOW",
      headlineFont: "Anton",
      headlineSize: 72,
      headlineColor: "#ffffff",
      headlineSpacing: 1.5,
      subheadlineText: "",
      pillBgColor: "#f97316",
      pillTextColor: "#ffffff",
      pillRadius: 24,
      artworkAspect: "16_9",
      artworkRadius: 24,
      topWashOpacity: 34,
    },
    single_price_drop: {
      headlineText: "SPECIAL OFFER",
      headlineFont: "Anton",
      headlineSize: 54,
      headlineColor: "#ffffff",
      subheadlineText: "",
      offerLabelText: "TICKET PRICE SLASHED TO",
      offerLabelColor: "#f8fafc",
      offerPreText: "FROM",
      offerBoxBgColor: "#0ea5e9",
      offerBoxTextColor: "#ffffff",
      offerPriceText: "\u20b9150/-",
      offerPriceColor: "#22c55e",
      offerPriceSize: 108,
      artworkAspect: "16_9",
      artworkRadius: 22,
    },
    single_morning_demand: {
      headlineText: "ROMANTIC BLOCKBUSTER",
      headlineFont: "Anton",
      headlineSize: 72,
      headlineColor: "#0f172a",
      headlineSpacing: 1.5,
      subheadlineText: "MASSIVE DEMAND - EARLY MORNING SHOWS",
      subheadlineFont: "Oswald",
      subheadlineSize: 23,
      subheadlineColor: "#0f172a",
      pillBgColor: "#1d4ed8",
      pillTextColor: "#ffffff",
      dateChipBgColor: "#ffffff",
      dateChipTextColor: "#0f172a",
      pillRadius: 24,
      pillIconType: "sunrise",
      artworkAspect: "auto",
      artworkRadius: 20,
      topWashOpacity: 26,
    },
    single_editorial_split: {
      headlineText: "NOW SHOWING",
      headlineFont: "Bebas Neue",
      headlineSize: 30,
      headlineColor: "#ffffff",
      subheadlineText: "",
      artworkAspect: "tall",
      artworkRadius: 18,
    },
    single_marquee_frame: {
      headlineText: "NOW IN CINEMAS",
      headlineFont: "Cinzel",
      headlineSize: 44,
      headlineColor: "#ffffff",
      headlineSpacing: 3,
      subheadlineText: "EXPERIENCE ON THE BIG SCREEN",
      subheadlineFont: "Plus Jakarta Sans",
      subheadlineSize: 15,
      subheadlineColor: "#cbd5e1",
      artworkAspect: "auto",
      artworkRadius: 20,
    },
  };

  function applySingleBannerDefaultsForMode(mode, forceReset = false) {
    const presetVals = SINGLE_BANNER_TEMPLATE_PRESETS[mode];
    if (!presetVals) return;
    const cfg = ensureSinglePromoConfigCfg();
    const knownHeadlines = new Set(["", "ADDITIONAL\nSHOW", "SPECIAL OFFER", "ROMANTIC BLOCKBUSTER", "NOW SHOWING", "NOW IN CINEMAS"]);
    if (forceReset || knownHeadlines.has(String(cfg.headlineText || ""))) {
      Object.assign(cfg, presetVals, { blockOffsetY: 0 });
      populateFormFromState();
    }
  }

  bindInput("layoutMode", "change", (el) => {
    if (el.disabled) return;
    state.design.layoutMode = el.value;
    if (el.value === "single_promo_poster") {
      ensureSinglePromoQuoteCfg().enabled = true;
      const pqChk = document.getElementById("singlePromoQuoteEnabled");
      if (pqChk) pqChk.checked = true;
    } else if (SINGLE_BANNER_TEMPLATE_PRESETS[el.value]) {
      applySingleBannerDefaultsForMode(el.value, false);
    }
    renderMoviesList();
  });
  bindInput("fontFamily", "change", (el) => { state.design.fontFamily = el.value; });
  bindInput("timingSizeMode", "change", (el) => { state.design.timingSizeMode = el.value; });
  bindInput("timingScale", "input", (el) => {
    state.design.timingScale = Number(el.value);
    document.getElementById("timingScaleVal").textContent = el.value;
  });
  bindInput("movieTitleScale", "input", (el) => {
    state.design.movieTitleScale = Number(el.value);
    document.getElementById("movieTitleScaleVal").textContent = el.value;
  });
  bindInput("pillStyle", "change", (el) => { state.design.pillStyle = el.value; });
  bindInput("posterRadius", "input", (el) => {
    state.design.posterRadius = Number(el.value);
    document.getElementById("posterRadiusVal").textContent = el.value;
  });
  function ensureSingleHeroTagCfg() {
    if (!state.design.singleHeroTag || typeof state.design.singleHeroTag !== "object") {
      state.design.singleHeroTag = {
        enabled: false,
        text: "NOW SHOWING",
        textColor: "#ffffff",
        bgColor: "#e11d48",
        fontFamily: "Bebas Neue",
        fontSize: 22,
        position: "above_title",
        offsetX: 0,
        offsetY: 0,
      };
    }
    return state.design.singleHeroTag;
  }
  bindInput("singleHeroTagEnabled", "change", (el) => { ensureSingleHeroTagCfg().enabled = el.checked; });
  bindInput("singleHeroTagText", "input", (el) => { ensureSingleHeroTagCfg().text = el.value; });
  bindInput("singleHeroTagFont", "change", (el) => { ensureSingleHeroTagCfg().fontFamily = el.value; });
  bindInput("singleHeroTagSize", "input", (el) => {
    ensureSingleHeroTagCfg().fontSize = Number(el.value);
    document.getElementById("singleHeroTagSizeVal").textContent = el.value;
  });
  bindInput("singleHeroTagTextColor", "input", (el) => { ensureSingleHeroTagCfg().textColor = el.value; });
  bindInput("singleHeroTagBgColor", "input", (el) => { ensureSingleHeroTagCfg().bgColor = el.value; });
  bindInput("singleHeroTagPosition", "change", (el) => { ensureSingleHeroTagCfg().position = el.value; });
  bindInput("singleHeroTagOffsetX", "input", (el) => {
    ensureSingleHeroTagCfg().offsetX = Number(el.value);
    document.getElementById("singleHeroTagOffsetXVal").textContent = el.value;
  });
  bindInput("singleHeroTagOffsetY", "input", (el) => {
    ensureSingleHeroTagCfg().offsetY = Number(el.value);
    document.getElementById("singleHeroTagOffsetYVal").textContent = el.value;
  });
  document.getElementById("btnResetSingleHeroTagPos")?.addEventListener("click", () => {
    const cfg = ensureSingleHeroTagCfg();
    cfg.offsetX = 0;
    cfg.offsetY = 0;
    document.getElementById("singleHeroTagOffsetX").value = 0;
    document.getElementById("singleHeroTagOffsetXVal").textContent = "0";
    document.getElementById("singleHeroTagOffsetY").value = 0;
    document.getElementById("singleHeroTagOffsetYVal").textContent = "0";
    scheduleRender();
  });
  function ensureSinglePromoQuoteCfg() {
    if (!state.design.singlePromoQuote || typeof state.design.singlePromoQuote !== "object") {
      state.design.singlePromoQuote = {
        enabled: false,
        text: "Best Single Screen Theater in Bengaluru to Experience",
        fontFamily: "Playfair Display",
        fontSize: 28,
        fontStyle: "italic 700",
        overlayStyle: "editorial_lines",
        textColor: "#f8fafc",
        accentColor: "#f5c451",
        textAlign: "center",
        position: "above_title",
        letterSpacing: 0.5,
        offsetX: 0,
        offsetY: 0,
      };
    }
    return state.design.singlePromoQuote;
  }
  bindInput("singlePromoQuoteEnabled", "change", (el) => { ensureSinglePromoQuoteCfg().enabled = el.checked; });
  bindInput("singlePromoQuoteText", "input", (el) => { ensureSinglePromoQuoteCfg().text = el.value; });
  bindInput("singlePromoQuoteOverlayStyle", "change", (el) => { ensureSinglePromoQuoteCfg().overlayStyle = el.value; });
  bindInput("singlePromoQuoteFontStyle", "change", (el) => { ensureSinglePromoQuoteCfg().fontStyle = el.value; });
  bindInput("singlePromoQuoteFont", "change", (el) => { ensureSinglePromoQuoteCfg().fontFamily = el.value; });
  bindInput("singlePromoQuoteSize", "input", (el) => {
    ensureSinglePromoQuoteCfg().fontSize = Number(el.value);
    document.getElementById("singlePromoQuoteSizeVal").textContent = el.value;
  });
  bindInput("singlePromoQuoteTextColor", "input", (el) => { ensureSinglePromoQuoteCfg().textColor = el.value; });
  bindInput("singlePromoQuoteAccentColor", "input", (el) => { ensureSinglePromoQuoteCfg().accentColor = el.value; });
  bindInput("singlePromoQuoteAlign", "change", (el) => { ensureSinglePromoQuoteCfg().textAlign = el.value; });
  bindInput("singlePromoQuotePosition", "change", (el) => { ensureSinglePromoQuoteCfg().position = el.value; });
  bindInput("singlePromoQuoteSpacing", "input", (el) => {
    ensureSinglePromoQuoteCfg().letterSpacing = Number(el.value);
    document.getElementById("singlePromoQuoteSpacingVal").textContent = el.value;
  });
  bindInput("singlePromoQuoteOffsetX", "input", (el) => {
    ensureSinglePromoQuoteCfg().offsetX = Number(el.value);
    document.getElementById("singlePromoQuoteOffsetXVal").textContent = el.value;
  });
  bindInput("singlePromoQuoteOffsetY", "input", (el) => {
    ensureSinglePromoQuoteCfg().offsetY = Number(el.value);
    document.getElementById("singlePromoQuoteOffsetYVal").textContent = el.value;
  });
  document.getElementById("btnResetSinglePromoQuotePos")?.addEventListener("click", () => {
    const cfg = ensureSinglePromoQuoteCfg();
    cfg.offsetX = 0;
    cfg.offsetY = 0;
    document.getElementById("singlePromoQuoteOffsetX").value = 0;
    document.getElementById("singlePromoQuoteOffsetXVal").textContent = "0";
    document.getElementById("singlePromoQuoteOffsetY").value = 0;
    document.getElementById("singlePromoQuoteOffsetYVal").textContent = "0";
    scheduleRender();
  });
  function ensureSinglePromoConfigCfg() {
    if (!state.design.singlePromoConfig || typeof state.design.singlePromoConfig !== "object") {
      state.design.singlePromoConfig = {
        headlineText: "ADDITIONAL\nSHOW",
        headlineFont: "Anton",
        headlineSize: 72,
        headlineColor: "#ffffff",
        headlineSpacing: 1.5,
        subheadlineText: "",
        subheadlineFont: "Oswald",
        subheadlineSize: 22,
        subheadlineColor: "#e2e8f0",
        showDateChip: true,
        dateOverrideText: "",
        dateChipBgColor: "#ffffff",
        dateChipTextColor: "#0f172a",
        pillBgColor: "#f97316",
        pillTextColor: "#ffffff",
        pillRadius: 24,
        pillIconType: "sunrise",
        offerLabelText: "TICKET PRICE SLASHED TO",
        offerLabelColor: "#f8fafc",
        offerPreText: "FROM",
        offerBoxBgColor: "#0ea5e9",
        offerBoxTextColor: "#ffffff",
        offerPriceText: "\u20b9150/-",
        offerPriceColor: "#22c55e",
        offerPriceSize: 108,
        showTimings: true,
        timingSizeScale: 120,
        artworkScale: 100,
        artworkAspect: "16_9",
        artworkRadius: 24,
        topWashOpacity: 36,
        bottomWashOpacity: 55,
        blockOffsetY: 0,
      };
    }
    return state.design.singlePromoConfig;
  }
  bindInput("spCfgHeadlineText", "input", (el) => { ensureSinglePromoConfigCfg().headlineText = el.value; });
  bindInput("spCfgHeadlineFont", "change", (el) => { ensureSinglePromoConfigCfg().headlineFont = el.value; });
  bindInput("spCfgHeadlineSize", "input", (el) => {
    ensureSinglePromoConfigCfg().headlineSize = Number(el.value);
    document.getElementById("spCfgHeadlineSizeVal").textContent = el.value;
  });
  bindInput("spCfgHeadlineColor", "input", (el) => { ensureSinglePromoConfigCfg().headlineColor = el.value; });
  bindInput("spCfgHeadlineSpacing", "input", (el) => {
    ensureSinglePromoConfigCfg().headlineSpacing = Number(el.value);
    document.getElementById("spCfgHeadlineSpacingVal").textContent = el.value;
  });
  bindInput("spCfgSubheadlineText", "input", (el) => { ensureSinglePromoConfigCfg().subheadlineText = el.value; });
  bindInput("spCfgSubheadlineFont", "change", (el) => { ensureSinglePromoConfigCfg().subheadlineFont = el.value; });
  bindInput("spCfgSubheadlineSize", "input", (el) => {
    ensureSinglePromoConfigCfg().subheadlineSize = Number(el.value);
    document.getElementById("spCfgSubheadlineSizeVal").textContent = el.value;
  });
  bindInput("spCfgSubheadlineColor", "input", (el) => { ensureSinglePromoConfigCfg().subheadlineColor = el.value; });
  bindInput("spCfgBlockOffsetY", "input", (el) => {
    ensureSinglePromoConfigCfg().blockOffsetY = Number(el.value);
    document.getElementById("spCfgBlockOffsetYVal").textContent = el.value;
  });
  bindInput("spCfgShowDateChip", "change", (el) => { ensureSinglePromoConfigCfg().showDateChip = el.checked; });
  bindInput("spCfgDateOverrideText", "input", (el) => { ensureSinglePromoConfigCfg().dateOverrideText = el.value; });
  bindInput("spCfgPillBgColor", "input", (el) => { ensureSinglePromoConfigCfg().pillBgColor = el.value; });
  bindInput("spCfgPillTextColor", "input", (el) => { ensureSinglePromoConfigCfg().pillTextColor = el.value; });
  bindInput("spCfgDateChipBgColor", "input", (el) => { ensureSinglePromoConfigCfg().dateChipBgColor = el.value; });
  bindInput("spCfgDateChipTextColor", "input", (el) => { ensureSinglePromoConfigCfg().dateChipTextColor = el.value; });
  bindInput("spCfgPillRadius", "input", (el) => {
    ensureSinglePromoConfigCfg().pillRadius = Number(el.value);
    document.getElementById("spCfgPillRadiusVal").textContent = el.value;
  });
  bindInput("spCfgPillIconType", "change", (el) => { ensureSinglePromoConfigCfg().pillIconType = el.value; });
  bindInput("spCfgOfferLabelText", "input", (el) => { ensureSinglePromoConfigCfg().offerLabelText = el.value; });
  bindInput("spCfgOfferPreText", "input", (el) => { ensureSinglePromoConfigCfg().offerPreText = el.value; });
  bindInput("spCfgOfferPriceText", "input", (el) => { ensureSinglePromoConfigCfg().offerPriceText = el.value; });
  bindInput("spCfgOfferPriceSize", "input", (el) => {
    ensureSinglePromoConfigCfg().offerPriceSize = Number(el.value);
    document.getElementById("spCfgOfferPriceSizeVal").textContent = el.value;
  });
  bindInput("spCfgOfferPriceColor", "input", (el) => { ensureSinglePromoConfigCfg().offerPriceColor = el.value; });
  bindInput("spCfgOfferLabelColor", "input", (el) => { ensureSinglePromoConfigCfg().offerLabelColor = el.value; });
  bindInput("spCfgOfferBoxBgColor", "input", (el) => { ensureSinglePromoConfigCfg().offerBoxBgColor = el.value; });
  bindInput("spCfgOfferBoxTextColor", "input", (el) => { ensureSinglePromoConfigCfg().offerBoxTextColor = el.value; });
  bindInput("spCfgShowTimings", "change", (el) => { ensureSinglePromoConfigCfg().showTimings = el.checked; });
  bindInput("spCfgTimingSizeScale", "input", (el) => {
    ensureSinglePromoConfigCfg().timingSizeScale = Number(el.value);
    document.getElementById("spCfgTimingSizeScaleVal").textContent = el.value;
  });
  bindInput("spCfgArtworkScale", "input", (el) => {
    ensureSinglePromoConfigCfg().artworkScale = Number(el.value);
    document.getElementById("spCfgArtworkScaleVal").textContent = el.value;
  });
  bindInput("spCfgArtworkAspect", "change", (el) => { ensureSinglePromoConfigCfg().artworkAspect = el.value; });
  bindInput("spCfgArtworkRadius", "input", (el) => {
    ensureSinglePromoConfigCfg().artworkRadius = Number(el.value);
    document.getElementById("spCfgArtworkRadiusVal").textContent = el.value;
  });
  bindInput("spCfgTopWashOpacity", "input", (el) => {
    ensureSinglePromoConfigCfg().topWashOpacity = Number(el.value);
    document.getElementById("spCfgTopWashOpacityVal").textContent = el.value;
  });
  bindInput("spCfgBottomWashOpacity", "input", (el) => {
    ensureSinglePromoConfigCfg().bottomWashOpacity = Number(el.value);
    document.getElementById("spCfgBottomWashOpacityVal").textContent = el.value;
  });
  document.getElementById("btnApplySingleTemplatePreset")?.addEventListener("click", () => {
    applySingleBannerDefaultsForMode(state.design.layoutMode, true);
    scheduleRender();
  });
  bindInput("highlightPoster", "change", (el) => { state.design.highlightPoster = el.checked; });
  bindInput("showMetaBadges", "change", (el) => { state.design.showMetaBadges = el.checked; });
  bindInput("showCinemaGrain", "change", (el) => { state.design.showCinemaGrain = el.checked; });
  bindInput("showFormatCornerTag", "change", (el) => { state.design.showFormatTag = el.checked; });
  bindInput("formatTagBgColor", "input", (el) => { state.design.formatTagBgColor = el.value; });
  bindInput("formatTagTextColor", "input", (el) => { state.design.formatTagTextColor = el.value; });
  document.getElementById("btnResetFormatTagColors")?.addEventListener("click", () => {
    state.design.formatTagBgColor = "";
    state.design.formatTagTextColor = "";
    const tagBgInput = document.getElementById("formatTagBgColor");
    const tagTxtInput = document.getElementById("formatTagTextColor");
    if (tagBgInput) tagBgInput.value = "#0ea5e9";
    if (tagTxtInput) tagTxtInput.value = "#ffffff";
    scheduleRender();
  });

  bindInput("exportFormat", "change", (el) => { state.exportOptions.format = el.value; });
  bindInput("exportScale", "change", (el) => { state.exportOptions.scale = Number(el.value); });
  bindInput("jpgQuality", "input", (el) => {
    state.exportOptions.jpgQuality = Number(el.value);
    document.getElementById("jpgQualityVal").textContent = el.value;
  });
  bindInput("exportFilename", "input", (el) => { state.exportOptions.filename = el.value; });

  document.getElementById("toggleSafeGuides").addEventListener("change", (e) => {
    els.safeGuidesOverlay.classList.toggle("hidden", !e.target.checked);
  });

  // --- Image Uploaders (Logos, Header/Footer PNG Overlays, Frame PNG, BG) ---
  function bindImageUpload(btnId, inputId, clearId, onLoad, onClear) {
    const input = document.getElementById(inputId);
    document.getElementById(btnId).addEventListener("click", () => input.click());
    input.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      const dataUrl = await readFileAsDataUrl(file);
      onLoad(dataUrl, file.name);
      syncVisibilityControls();
      scheduleRender();
    });
    document.getElementById(clearId).addEventListener("click", () => {
      onClear();
      syncVisibilityControls();
      scheduleRender();
    });
  }

  bindImageUpload(
    "btnUploadHeaderLogo",
    "headerLogoInput",
    "btnClearHeaderLogo",
    (dataUrl, name) => {
      state.header.logoDataUrl = dataUrl;
      state.header.logoName = name;
    },
    () => {
      state.header.logoDataUrl = "";
      state.header.logoName = "";
      state.header.logoZoom = 100;
      state.header.logoOffsetX = 0;
      state.header.logoOffsetY = 0;
      syncHeaderLogoControls();
    }
  );

  bindImageUpload(
    "btnUploadHeaderPng",
    "headerPngInput",
    "btnClearHeaderPng",
    (dataUrl, name) => {
      state.header.pngDataUrl = dataUrl;
      state.header.pngName = name;
    },
    () => {
      state.header.pngDataUrl = "";
      state.header.pngName = "";
    }
  );

  bindImageUpload(
    "btnUploadFooterPng",
    "footerPngInput",
    "btnClearFooterPng",
    (dataUrl, name) => {
      state.footer.pngDataUrl = dataUrl;
      state.footer.pngName = name;
    },
    () => {
      state.footer.pngDataUrl = "";
      state.footer.pngName = "";
    }
  );

  bindImageUpload(
    "btnUploadFullOverlay",
    "fullOverlayPngInput",
    "btnClearFullOverlay",
    (dataUrl, name) => {
      state.fullOverlay.pngDataUrl = dataUrl;
      state.fullOverlay.pngName = name;
    },
    () => {
      state.fullOverlay.pngDataUrl = "";
      state.fullOverlay.pngName = "";
    }
  );

  bindImageUpload(
    "btnUploadBgImage",
    "bgImageInput",
    "btnClearBgImage",
    (dataUrl, name) => {
      state.design.bgImageDataUrl = dataUrl;
      state.design.bgImageName = name;
    },
    () => {
      state.design.bgImageDataUrl = "";
      state.design.bgImageName = "";
    }
  );

  // --- Sample Loader ---
  document.getElementById("btnLoadSample").addEventListener("click", () => {
    state.movies = createSampleMovies();
    renderMoviesList();
    scheduleRender();
    showToast("Sample theater schedule loaded");
  });

  function saveBlobToUserDevice(blob, filename, mimeType = "application/octet-stream") {
    if (window.AndroidBridge && typeof window.AndroidBridge.saveBase64File === "function") {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        const commaIdx = dataUrl.indexOf(",");
        const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        window.AndroidBridge.saveBase64File(filename, blob.type || mimeType, base64Data);
      };
      reader.readAsDataURL(blob);
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // --- Export 4:5 PNG / JPG ---
  async function exportScheduleImage(formatOverride = null, scaleOverride = null) {
    const format = formatOverride || state.exportOptions.format || "png";
    const rawScale = scaleOverride ?? state.exportOptions.scale ?? 2;
    const scale = Number(rawScale) === 1 ? 1 : 2;
    const quality = Math.max(0.7, Math.min(1, (Number(state.exportOptions.jpgQuality) || 94) / 100));
    const baseName = (state.exportOptions.filename || "movie-schedule-4x5")
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "movie-schedule-4x5";
    const ext = format === "jpeg" ? "jpg" : "png";
    const mime = format === "jpeg" ? "image/jpeg" : "image/png";

    await ensureBaseCanvasReady();

    const baseW = window.CineRenderer.BASE_WIDTH || 1080;
    const baseH = window.CineRenderer.BASE_HEIGHT || 1350;
    const baseScale = window.CineRenderer.BASE_SCALE || 2;
    const targetW = baseW * scale;
    const targetH = baseH * scale;

    let exportCanvas = els.canvas;
    if (
      scale !== baseScale ||
      !exportCanvas ||
      exportCanvas.width !== targetW ||
      exportCanvas.height !== targetH
    ) {
      const offscreen = document.createElement("canvas");
      offscreen.width = targetW;
      offscreen.height = targetH;
      const octx = offscreen.getContext("2d");
      if (octx && exportCanvas && exportCanvas.width > 0 && exportCanvas.height > 0) {
        // Base preview canvas is already rendered at 2x (2160x2700); cleanly downscale for 1x export
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = "high";
        octx.drawImage(exportCanvas, 0, 0, targetW, targetH);
      } else {
        await window.CineRenderer.renderScheduleCanvas(offscreen, state, { scale });
      }
      exportCanvas = offscreen;
    }

    exportCanvas.toBlob(
      (blob) => {
        if (!blob) {
          showToast("Export failed — could not encode image");
          return;
        }
        saveBlobToUserDevice(blob, `${baseName}.${ext}`, mime);
        showToast(`Downloaded ${baseName}.${ext} (${targetW}×${targetH} 4:5)`);
      },
      mime,
      format === "jpeg" ? quality : undefined
    );
  }

  document.getElementById("btnQuickExportPng1x")?.addEventListener("click", () => exportScheduleImage("png", 1));
  document.getElementById("btnQuickExportPng2x")?.addEventListener("click", () => exportScheduleImage("png", 2));
  document.getElementById("btnQuickExportJpg1x")?.addEventListener("click", () => exportScheduleImage("jpeg", 1));
  document.getElementById("btnQuickExportJpg2x")?.addEventListener("click", () => exportScheduleImage("jpeg", 2));
  document.getElementById("btnExportPng1x")?.addEventListener("click", () => exportScheduleImage("png", 1));
  document.getElementById("btnExportPng2x")?.addEventListener("click", () => exportScheduleImage("png", 2));
  document.getElementById("btnExportJpg1x")?.addEventListener("click", () => exportScheduleImage("jpeg", 1));
  document.getElementById("btnExportJpg2x")?.addEventListener("click", () => exportScheduleImage("jpeg", 2));
  document.getElementById("btnExportMain").addEventListener("click", () => exportScheduleImage());

  // --- Presets & Templates Management ---
  let templatesCache = [];
  let presetsCache = [];
  let templatePayloadByFilename = {};
  let templatePayloadByOwner = {};
  let defaultTemplatePayload = null;

  function registerTemplatePayload(meta, data) {
    if (!data || typeof data !== "object") return;
    if (meta?.filename) templatePayloadByFilename[meta.filename] = data;
    const owner = String(meta?.owner || "").trim();
    if (owner) templatePayloadByOwner[owner] = data;
    if (!defaultTemplatePayload) defaultTemplatePayload = data;
  }

  async function ensureTemplatePayloadForOwner(owner, { forceFetch = false } = {}) {
    const cleanOwner = String(owner || cinemaCtx?.id || "").trim();
    if (!forceFetch && cleanOwner && templatePayloadByOwner[cleanOwner]) {
      return templatePayloadByOwner[cleanOwner];
    }
    const meta =
      (cleanOwner && templatesCache.find((t) => t.owner === cleanOwner)) ||
      templatesCache[0];
    if (meta?.filename) {
      if (!forceFetch && templatePayloadByFilename[meta.filename]) {
        registerTemplatePayload(meta, templatePayloadByFilename[meta.filename]);
        return templatePayloadByFilename[meta.filename];
      }
      try {
        const resp = await apiFetch(`/api/templates/${encodeURIComponent(meta.filename)}`, { cache: "no-store" });
        if (resp.ok) {
          const loaded = await resp.json();
          if (loaded?.data) {
            registerTemplatePayload(loaded, loaded.data);
            return loaded.data;
          }
        }
      } catch (_) {}
    }
    return defaultTemplatePayload;
  }

  function resolvePresetPayloadWithTemplateBranding(rawPreset, tplSource) {
    if (!rawPreset || typeof rawPreset !== "object") return rawPreset;
    if (!rawPreset.useTemplateHeaderFooter && !rawPreset.preserveCurrentMovies) {
      return rawPreset;
    }
    const resolved = JSON.parse(JSON.stringify(rawPreset));
    const hasCurrentMovies = Array.isArray(state?.movies) && state.movies.length > 0;

    if (rawPreset.useTemplateHeaderFooter && tplSource && typeof tplSource === "object") {
      if (tplSource.header) {
        const tplHeader = JSON.parse(JSON.stringify(tplSource.header));
        if (hasCurrentMovies && state.header) {
          for (const dateKey of ["fromDate", "toDate", "updateDate", "dateText"]) {
            if (state.header[dateKey] !== undefined && state.header[dateKey] !== "") {
              tplHeader[dateKey] = state.header[dateKey];
            }
          }
        }
        resolved.header = tplHeader;
      }
      if (tplSource.footer) {
        resolved.footer = JSON.parse(JSON.stringify(tplSource.footer));
      }
      if (!(resolved.fullOverlay && resolved.fullOverlay.pngDataUrl) && tplSource.fullOverlay) {
        resolved.fullOverlay = JSON.parse(JSON.stringify(tplSource.fullOverlay));
      }
    }

    if (rawPreset.preserveCurrentMovies) {
      if (hasCurrentMovies) {
        resolved.movies = JSON.parse(JSON.stringify(state.movies));
      } else if ((!Array.isArray(resolved.movies) || !resolved.movies.length) && Array.isArray(tplSource?.movies)) {
        resolved.movies = JSON.parse(JSON.stringify(tplSource.movies));
      }
    }
    return resolved;
  }

  function isDefaultSelectionKey(val) {
    return !val || val === "__default__" || val === "__user_default__";
  }

  function getSelectedPresetKey() {
    return document.getElementById("topTemplateSelect")?.value || localStorage.getItem(ACTIVE_TEMPLATE_KEY) || "";
  }

  function syncLayoutLockState() {
    const layoutEl = document.getElementById("layoutMode");
    if (!layoutEl) return;
    const selectedKey = getSelectedPresetKey();
    let locked = false;
    if (selectedKey.startsWith("preset:")) {
      const presetId = selectedKey.slice("preset:".length);
      const preset = presetsCache.find((p) => p.id === presetId);
      locked = Boolean(preset?.data?.useTemplateHeaderFooter || preset?.data?.preserveCurrentMovies);
    }
    layoutEl.disabled = locked;
    layoutEl.title = locked
      ? "Layout Mode is locked for this style preset. Select a template or another preset at the top to change layout."
      : "";
    const hintEl = document.getElementById("layoutModeLockHint");
    if (hintEl) hintEl.classList.toggle("hidden", !locked);
  }

  function updateSaveChangesButtonState() {
    const btn = document.getElementById("btnSaveChanges");
    const refreshBtn = document.getElementById("btnRefreshPreset");
    const sel = document.getElementById("topTemplateSelect");
    if (!btn || !sel) return;
    const selectedOpt = sel.options[sel.selectedIndex];
    if (!isDefaultSelectionKey(sel.value) && selectedOpt) {
      btn.title = `Save changes to "${selectedOpt.textContent}"`;
      if (refreshBtn) refreshBtn.title = `Reload "${selectedOpt.textContent}" from server`;
    } else {
      btn.title = "Save current setup as a new preset or template";
      if (refreshBtn) refreshBtn.title = "Reload presets and templates from server";
    }
    syncLayoutLockState();
  }

  function remoteSyncToastSuffix(data) {
    const rs = data?.remoteSync;
    if (!rs || !rs.attempted) return "";
    if (rs.ok) return " • Synced to server";
    const reason = rs.error ? `: ${rs.error}` : "";
    return ` (saved locally; queued for server sync${reason})`;
  }

  async function saveStateToTarget(targetKey) {
    if (targetKey.startsWith("preset:")) {
      const presetId = targetKey.slice("preset:".length);
      const preset = presetsCache.find((p) => p.id === presetId);
      if (!preset) {
        throw new Error("Selected preset could not be found");
      }
      const isStylePreset = Boolean(preset.data?.useTemplateHeaderFooter || preset.data?.preserveCurrentMovies);
      const uploadPayload = isStylePreset
        ? {
            useTemplateHeaderFooter: true,
            preserveCurrentMovies: true,
            design: (await compactStateImagesForUpload({ design: state.design })).design,
          }
        : await compactStateImagesForUpload(state);

      const resp = await apiFetch("/api/presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: preset.id, name: preset.name, data: uploadPayload }),
      });
      if (resp.status === 401) {
        showLockGate();
        showToast("Session locked — enter password to save preset");
        return false;
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not save preset");
      presetsCache = data.presets || [];
      localStorage.setItem(ACTIVE_TEMPLATE_KEY, targetKey);
      populateTopTemplateSelect(templatesCache, presetsCache, targetKey);
      renderPresetsList(presetsCache);
      showToast(
        (isStylePreset
          ? `Saved style "${preset.name}" (Header & Footer follow template)`
          : `Saved changes to "${preset.name}"`) + remoteSyncToastSuffix(data)
      );
      return true;
    }

    const uploadPayload = await compactStateImagesForUpload(state);

    if (!isDefaultSelectionKey(targetKey)) {
      const resp = await apiFetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: targetKey, data: uploadPayload }),
      });
      if (resp.status === 401) {
        showLockGate();
        showToast("Session locked — enter password to save template");
        return false;
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not save template");
      templatesCache = data.templates || [];
      const saved = data.template;
      registerTemplatePayload(saved, saved.data);
      localStorage.setItem(ACTIVE_TEMPLATE_KEY, saved.filename);
      populateTopTemplateSelect(templatesCache, presetsCache, saved.filename);
      renderTemplatesFolderList(templatesCache);
      showToast(`Saved changes to "${saved.name || saved.filename}"${remoteSyncToastSuffix(data)}`);
      return true;
    }

    return false;
  }

  async function loadPresetsList() {
    const listEl = document.getElementById("presetsList");
    listEl.innerHTML = `<p class="muted small">Loading presets...</p>`;
    try {
      const resp = await apiFetch("/api/presets");
      const data = await resp.json();
      presetsCache = data.presets || [];
      renderPresetsList(presetsCache);
      populateTopTemplateSelect(templatesCache, presetsCache, getSelectedPresetKey());
    } catch (_) {
      listEl.innerHTML = `<p class="muted small">Could not load presets.</p>`;
    }
  }

  function renderPresetsList(presets) {
    presetsCache = presets || [];
    const listEl = document.getElementById("presetsList");
    listEl.innerHTML = "";
    if (!presetsCache.length) {
      listEl.innerHTML = `<p class="muted small">No saved presets yet. Save your theater header, footer, and schedule above.</p>`;
      return;
    }
    const activeKey = getSelectedPresetKey();
    for (const preset of presetsCache) {
      const presetKey = `preset:${preset.id}`;
      const isActive = activeKey === presetKey;
      const row = document.createElement("div");
      row.className = "preset-row";
      const labelWrap = document.createElement("div");
      const label = document.createElement("strong");
      label.textContent = preset.name;
      labelWrap.appendChild(label);
      if (isActive) {
        const sub = document.createElement("div");
        sub.className = "muted small";
        sub.textContent = "Active preset";
        labelWrap.appendChild(sub);
      }
      const btns = document.createElement("div");
      btns.className = "inline-actions";

      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.className = "btn btn-secondary btn-xs";
      loadBtn.textContent = isActive ? "Reload" : "Load";
      loadBtn.addEventListener("click", async () => {
        await selectAndLoadTemplate(presetKey);
        closeModal("presetsModal");
      });

      const saveHereBtn = document.createElement("button");
      saveHereBtn.type = "button";
      saveHereBtn.className = "btn btn-primary btn-xs";
      saveHereBtn.textContent = "Save Here";
      saveHereBtn.addEventListener("click", async () => {
        try {
          await saveStateToTarget(presetKey);
        } catch (err) {
          showToast(err.message);
        }
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-ghost btn-xs";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", async () => {
        const resp = await apiFetch(`/api/presets/${encodeURIComponent(preset.id)}`, { method: "DELETE" });
        const data = await resp.json();
        presetsCache = data.presets || [];
        if (localStorage.getItem(ACTIVE_TEMPLATE_KEY) === presetKey) {
          const fallbackKey = templatesCache[0]?.filename || (presetsCache[0]?.id ? `preset:${presetsCache[0].id}` : "");
          if (fallbackKey) {
            localStorage.setItem(ACTIVE_TEMPLATE_KEY, fallbackKey);
            await selectAndLoadTemplate(fallbackKey, { silent: true });
          } else {
            localStorage.removeItem(ACTIVE_TEMPLATE_KEY);
          }
        }
        populateTopTemplateSelect(templatesCache, presetsCache, localStorage.getItem(ACTIVE_TEMPLATE_KEY));
        renderPresetsList(presetsCache);
      });

      btns.append(loadBtn, saveHereBtn, delBtn);
      row.append(labelWrap, btns);
      listEl.appendChild(row);
    }
  }

  document.getElementById("btnPresets").addEventListener("click", () => {
    loadPresetsList();
    refreshTemplatesFolderUI();
    openModal("presetsModal");
  });

  async function refreshSelectedPresetFromServer() {
    const btn = document.getElementById("btnRefreshPreset");
    const origText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "↻ ...";
    }
    try {
      if (templateSyncEnabled) {
        await syncTemplatesFromRemote({ silent: true, applyIfUpdated: false });
      }
      const currentKey = getSelectedPresetKey();
      const [tplResp, presetResp] = await Promise.all([
        apiFetch("/api/templates", { cache: "no-store" }),
        apiFetch("/api/presets", { cache: "no-store" }),
      ]);
      if (tplResp.status === 401 || presetResp.status === 401) {
        showLockGate();
        showToast("Session locked — enter password to refresh");
        return;
      }
      if (!tplResp.ok || !presetResp.ok) {
        throw new Error("Could not fetch latest preset from server");
      }

      const tplData = await tplResp.json();
      const presetData = await presetResp.json();
      templatesCache = tplData.templates || [];
      presetsCache = presetData.presets || [];
      templatePayloadByFilename = {};
      templatePayloadByOwner = {};
      defaultTemplatePayload = null;
      if (tplData.firstTemplate?.data) {
        registerTemplatePayload(tplData.firstTemplate, tplData.firstTemplate.data);
      }

      const matchesTemplate = currentKey && templatesCache.some((t) => t.filename === currentKey);
      const matchesPreset = currentKey && currentKey.startsWith("preset:") && presetsCache.some((p) => `preset:${p.id}` === currentKey);

      let targetKey = "";
      if (matchesTemplate || matchesPreset) {
        targetKey = currentKey;
      } else if (templatesCache.length) {
        targetKey = templatesCache[0].filename;
      } else if (presetsCache.length) {
        targetKey = `preset:${presetsCache[0].id}`;
      }

      if (!targetKey) {
        localStorage.removeItem(ACTIVE_TEMPLATE_KEY);
        populateTopTemplateSelect(templatesCache, presetsCache, "");
        showToast("No saved templates or presets found on server");
        return;
      }

      localStorage.setItem(ACTIVE_TEMPLATE_KEY, targetKey);
      populateTopTemplateSelect(templatesCache, presetsCache, targetKey);

      if (targetKey.startsWith("preset:")) {
        const presetId = targetKey.slice("preset:".length);
        const freshPreset = presetsCache.find((p) => p.id === presetId);
        if (freshPreset) {
          const tplSource = await ensureTemplatePayloadForOwner(freshPreset.owner, { forceFetch: true });
          applyTemplateData(resolvePresetPayloadWithTemplateBranding(freshPreset.data, tplSource));
          showToast(`Refreshed "${freshPreset.name}" from server`);
        }
      } else {
        const resp = await apiFetch(`/api/templates/${encodeURIComponent(targetKey)}`, { cache: "no-store" });
        const loaded = await resp.json();
        if (!resp.ok) throw new Error(loaded.error || "Could not load template");
        registerTemplatePayload(loaded, loaded.data);
        applyTemplateData(loaded.data);
        showToast(`Refreshed "${loaded.name || loaded.filename}" from server`);
      }
    } catch (err) {
      showToast(err.message || "Could not refresh preset");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
      updateSaveChangesButtonState();
    }
  }

  document.getElementById("btnRefreshPreset").addEventListener("click", refreshSelectedPresetFromServer);

  document.getElementById("btnSaveChanges").addEventListener("click", async () => {
    const selectedKey = getSelectedPresetKey();
    if (isDefaultSelectionKey(selectedKey)) {
      loadPresetsList();
      refreshTemplatesFolderUI();
      openModal("presetsModal");
      const nameInput = document.getElementById("presetNameInput");
      if (nameInput && !nameInput.value.trim() && state.header?.theaterName) {
        nameInput.value = state.header.theaterName.trim();
      }
      setTimeout(() => nameInput?.focus(), 40);
      showToast("Enter a preset name to save your changes");
      return;
    }

    const btn = document.getElementById("btnSaveChanges");
    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Saving...";
    try {
      await saveStateToTarget(selectedKey);
    } catch (err) {
      showToast(err.message || "Could not save changes");
    } finally {
      btn.disabled = false;
      btn.textContent = origText;
      updateSaveChangesButtonState();
    }
  });

  document.getElementById("btnSavePreset").addEventListener("click", async () => {
    const nameInput = document.getElementById("presetNameInput");
    const name = nameInput.value.trim();
    if (!name) {
      showToast("Enter a preset name first");
      return;
    }
    try {
      const uploadPayload = await compactStateImagesForUpload(state);
      const resp = await apiFetch("/api/presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, data: uploadPayload }),
      });
      if (resp.status === 401) {
        showLockGate();
        showToast("Session locked — enter password to save preset");
        return;
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not save preset");
      nameInput.value = "";
      presetsCache = data.presets || [];
      const newKey = data.preset?.id ? `preset:${data.preset.id}` : getSelectedPresetKey();
      if (data.preset?.id) {
        localStorage.setItem(ACTIVE_TEMPLATE_KEY, newKey);
      }
      populateTopTemplateSelect(templatesCache, presetsCache, newKey);
      renderPresetsList(presetsCache);
      showToast(`Saved preset "${name}"${remoteSyncToastSuffix(data)}`);
    } catch (err) {
      showToast(err.message);
    }
  });

  function mergePresetState(rawPreset) {
    const merged = deepMerge(defaultState(), rawPreset || {});
    if (!rawPreset?.header?.fontFamily && rawPreset?.design?.fontFamily) {
      const headerFontSelect = document.getElementById("headerFontFamily");
      const hasOption = Array.from(headerFontSelect.options).some((opt) => opt.value === rawPreset.design.fontFamily);
      if (hasOption) {
        merged.header.fontFamily = rawPreset.design.fontFamily;
      }
    }
    if (rawPreset?.header?.subtitleGap === undefined && rawPreset?.header?.gapY !== undefined) {
      merged.header.subtitleGap = rawPreset.header.gapY;
    }
    return merged;
  }

  // --- Template Folder (template/*.json) Management ---
  function applyTemplateData(rawPreset) {
    state = mergePresetState(rawPreset);
    if (Array.isArray(state.movies)) {
      state.movies = state.movies.map((m) => {
        const showTag = window.CineRenderer.resolveMovieShowTag(m);
        return {
          ...m,
          uid: m.uid || cryptoRandomId(),
          language: window.CineRenderer.formatLanguageFull(m.language || ""),
          isDciFlat: Boolean(m.isDciFlat),
          showTag,
          isPremiereShow: showTag === "premiere",
          posterRatioMode: m.posterRatioMode || "poster",
          posterFocusX: m.posterFocusX,
          posterFocusY: m.posterFocusY,
          posterZoom: m.posterZoom,
          keepSeparate: Boolean(m.keepSeparate),
          audioLayout: m.audioLayout || "new_row",
          audioShows: Array.isArray(m.audioShows)
            ? m.audioShows.map((s) => {
                const rawNote = s.audioNote !== undefined ? String(s.audioNote) : "";
                return {
                  uid: s.uid || cryptoRandomId(),
                  language: window.CineRenderer.formatLanguageFull(s.language || ""),
                  format: s.format || m.format || "2D",
                  audioNote: rawNote.toLowerCase() === "dubbed" ? "" : rawNote,
                  color: s.color || "",
                  timings: Array.isArray(s.timings) ? s.timings : [],
                };
              })
            : [],
        };
      });
    }
    populateFormFromState();
    renderMoviesList();
    scheduleRender();
  }

  function populateTopTemplateSelect(templates = templatesCache, presets = presetsCache, activeFilename = localStorage.getItem(ACTIVE_TEMPLATE_KEY)) {
    templatesCache = templates || [];
    presetsCache = presets || [];
    const sel = document.getElementById("topTemplateSelect");
    sel.innerHTML = "";

    const hasTemplates = templatesCache.length > 0;
    const hasPresets = presetsCache.length > 0;

    if (hasTemplates || hasPresets) {
      if (hasTemplates) {
        const tplContainer = hasPresets ? document.createElement("optgroup") : sel;
        if (hasPresets) tplContainer.label = "Templates (template/)";
        for (const tpl of templatesCache) {
          const opt = document.createElement("option");
          opt.value = tpl.filename;
          opt.textContent = tpl.name || tpl.filename;
          tplContainer.appendChild(opt);
        }
        if (hasPresets) sel.appendChild(tplContainer);
      }

      if (hasPresets) {
        const presetGroup = document.createElement("optgroup");
        presetGroup.label = "Saved Presets";
        for (const preset of presetsCache) {
          const opt = document.createElement("option");
          opt.value = `preset:${preset.id}`;
          opt.textContent = preset.name;
          presetGroup.appendChild(opt);
        }
        sel.appendChild(presetGroup);
      }

      const matchesTemplate = activeFilename && templatesCache.some((t) => t.filename === activeFilename);
      const matchesPreset = activeFilename && activeFilename.startsWith("preset:") && presetsCache.some((p) => `preset:${p.id}` === activeFilename);
      if (matchesTemplate || matchesPreset) {
        sel.value = activeFilename;
      } else if (hasTemplates) {
        sel.value = templatesCache[0].filename;
      } else if (hasPresets) {
        sel.value = `preset:${presetsCache[0].id}`;
      }
    } else {
      const emptyOpt = document.createElement("option");
      emptyOpt.value = "";
      emptyOpt.textContent = "No templates yet";
      sel.appendChild(emptyOpt);
      sel.value = "";
    }
    updateSaveChangesButtonState();
  }

  function renderTemplatesFolderList(templates) {
    templatesCache = templates || [];
    const listEl = document.getElementById("templatesFolderList");
    if (!listEl) return;
    listEl.innerHTML = "";
    if (!templatesCache.length) {
      listEl.innerHTML = `<p class="muted small">No <code>.json</code> files found in <code>template/</code>.</p>`;
      return;
    }
    const active = getSelectedPresetKey();
    for (const tpl of templatesCache) {
      const isActive = tpl.filename === active;
      const row = document.createElement("div");
      row.className = "preset-row";
      const labelWrap = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = tpl.name || tpl.filename;
      const sub = document.createElement("div");
      sub.className = "muted small";
      sub.textContent = `template/${tpl.filename}${isActive ? " • Active" : ""}`;
      labelWrap.append(strong, sub);

      const btns = document.createElement("div");
      btns.className = "inline-actions";

      const useBtn = document.createElement("button");
      useBtn.type = "button";
      useBtn.className = "btn btn-secondary btn-xs";
      useBtn.textContent = isActive ? "Reload" : "Use";
      useBtn.addEventListener("click", async () => {
        await selectAndLoadTemplate(tpl.filename);
        closeModal("presetsModal");
      });

      const saveHereBtn = document.createElement("button");
      saveHereBtn.type = "button";
      saveHereBtn.className = "btn btn-primary btn-xs";
      saveHereBtn.textContent = "Save Here";
      saveHereBtn.addEventListener("click", async () => {
        try {
          await saveStateToTarget(tpl.filename);
        } catch (err) {
          showToast(err.message);
        }
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-ghost btn-xs";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", async () => {
        const resp = await apiFetch(`/api/templates/${encodeURIComponent(tpl.filename)}`, { method: "DELETE" });
        const data = await resp.json();
        const remaining = data.templates || [];
        templatesCache = remaining;
        if (localStorage.getItem(ACTIVE_TEMPLATE_KEY) === tpl.filename) {
          const fallbackKey = remaining[0]?.filename || (presetsCache[0]?.id ? `preset:${presetsCache[0].id}` : "");
          if (fallbackKey) {
            localStorage.setItem(ACTIVE_TEMPLATE_KEY, fallbackKey);
            await selectAndLoadTemplate(fallbackKey, { silent: true });
          } else {
            localStorage.removeItem(ACTIVE_TEMPLATE_KEY);
          }
        }
        populateTopTemplateSelect(remaining, presetsCache, localStorage.getItem(ACTIVE_TEMPLATE_KEY));
        renderTemplatesFolderList(remaining);
        showToast(`Deleted "${tpl.filename}"`);
      });

      btns.append(useBtn, saveHereBtn, delBtn);
      row.append(labelWrap, btns);
      listEl.appendChild(row);
    }
  }

  async function refreshTemplatesFolderUI() {
    try {
      const resp = await apiFetch("/api/templates");
      const data = await resp.json();
      const templates = data.templates || [];
      populateTopTemplateSelect(templates, presetsCache, localStorage.getItem(ACTIVE_TEMPLATE_KEY));
      renderTemplatesFolderList(templates);
      return data;
    } catch (_) {
      return { templates: [], firstTemplate: null };
    }
  }

  async function selectAndLoadTemplate(filename, { silent = false, forceFetch = false } = {}) {
    if (isDefaultSelectionKey(filename)) {
      updateSaveChangesButtonState();
      return;
    }
    if (filename.startsWith("preset:")) {
      const presetId = filename.slice("preset:".length);
      let preset = forceFetch ? null : presetsCache.find((p) => p.id === presetId);
      if (!preset) {
        try {
          const resp = await apiFetch("/api/presets", { cache: "no-store" });
          if (resp.status === 401) {
            showLockGate();
            return;
          }
          const data = await resp.json();
          presetsCache = data.presets || [];
          preset = presetsCache.find((p) => p.id === presetId);
        } catch (_) {}
      }
      if (!preset) {
        if (!silent) showToast("Preset not found");
        return;
      }
      localStorage.setItem(ACTIVE_TEMPLATE_KEY, filename);
      const tplSource = await ensureTemplatePayloadForOwner(preset.owner, { forceFetch });
      applyTemplateData(resolvePresetPayloadWithTemplateBranding(preset.data, tplSource));
      document.getElementById("topTemplateSelect").value = filename;
      updateSaveChangesButtonState();
      if (!silent) showToast(`Loaded preset "${preset.name}"`);
      return;
    }
    try {
      const resp = await apiFetch(`/api/templates/${encodeURIComponent(filename)}`, { cache: "no-store" });
      if (resp.status === 401) {
        showLockGate();
        return;
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not load template");
      registerTemplatePayload(data, data.data);
      localStorage.setItem(ACTIVE_TEMPLATE_KEY, data.filename);
      applyTemplateData(data.data);
      document.getElementById("topTemplateSelect").value = data.filename;
      updateSaveChangesButtonState();
      if (!silent) showToast(`Loaded template "${data.name || data.filename}"`);
    } catch (err) {
      if (!silent) showToast(err.message);
    }
  }

  async function initTemplatesFromServer() {
    try {
      const [tplRes, presetRes] = await Promise.allSettled([
        apiFetch("/api/templates", { cache: "no-store" }).then((r) => r.json()),
        apiFetch("/api/presets", { cache: "no-store" }).then((r) => r.json()),
      ]);
      const data = tplRes.status === "fulfilled" ? tplRes.value : { templates: [], firstTemplate: null };
      const presetData = presetRes.status === "fulfilled" ? presetRes.value : { presets: [] };
      const templates = data.templates || [];
      const presets = presetData.presets || [];
      templatesCache = templates;
      presetsCache = presets;
      if (data.firstTemplate?.data) {
        registerTemplatePayload(data.firstTemplate, data.firstTemplate.data);
      }
      const storedActive = localStorage.getItem(ACTIVE_TEMPLATE_KEY);

      if (!templates.length && !presets.length) {
        localStorage.removeItem(ACTIVE_TEMPLATE_KEY);
        populateTopTemplateSelect([], [], "");
        return;
      }

      const storedTemplateMatch = storedActive && templates.some((t) => t.filename === storedActive);
      const storedPresetMatch = storedActive && storedActive.startsWith("preset:") && presets.some((p) => `preset:${p.id}` === storedActive);

      if (storedTemplateMatch || storedPresetMatch) {
        populateTopTemplateSelect(templates, presets, storedActive);
        await selectAndLoadTemplate(storedActive, { silent: true });
      } else if (data.firstTemplate?.data) {
        // Default: select and load the first template.json in template/ folder
        const firstFile = data.firstTemplate.filename;
        localStorage.setItem(ACTIVE_TEMPLATE_KEY, firstFile);
        populateTopTemplateSelect(templates, presets, firstFile);
        applyTemplateData(data.firstTemplate.data);
      } else if (presets.length) {
        const firstPresetKey = `preset:${presets[0].id}`;
        localStorage.setItem(ACTIVE_TEMPLATE_KEY, firstPresetKey);
        populateTopTemplateSelect(templates, presets, firstPresetKey);
        const tplSource = await ensureTemplatePayloadForOwner(presets[0].owner);
        applyTemplateData(resolvePresetPayloadWithTemplateBranding(presets[0].data, tplSource));
      } else {
        localStorage.removeItem(ACTIVE_TEMPLATE_KEY);
        populateTopTemplateSelect(templates, presets, "");
      }
    } catch (_) {
      // Keep built-in default on network error
    }
  }

  async function syncTemplatesFromRemote({ silent = false, applyIfUpdated = true } = {}) {
    const btn = document.getElementById("btnPullRemoteTemplates");
    const origText = btn ? btn.textContent : "";
    if (!silent && btn) {
      btn.disabled = true;
      btn.textContent = "Syncing...";
    }
    try {
      const resp = await apiFetch("/api/templates/pull-remote", { method: "POST" });
      if (resp.status === 401) {
        if (!silent) {
          showLockGate();
          showToast("Session locked — enter password to sync templates");
        }
        return null;
      }
      const data = await resp.json();
      if (!resp.ok || data.skipped) {
        if (!silent && data.error) showToast(data.error);
        return data;
      }
      templatesCache = data.templates || templatesCache;
      if (Array.isArray(data.presets)) {
        presetsCache = data.presets;
      }
      templatePayloadByFilename = {};
      templatePayloadByOwner = {};
      defaultTemplatePayload = null;
      const activeKey = getSelectedPresetKey();
      populateTopTemplateSelect(templatesCache, presetsCache, activeKey);
      renderTemplatesFolderList(templatesCache);
      renderPresetsList(presetsCache);

      const updatedTemplates = Number(data.updatedCount || 0);
      const updatedPresets = Number(data.updatedPresetsCount || 0);
      const updatedTotal = updatedTemplates + updatedPresets;
      if (updatedTotal > 0 && applyIfUpdated) {
        const keyToReload = getSelectedPresetKey();
        if (keyToReload && !isDefaultSelectionKey(keyToReload)) {
          await selectAndLoadTemplate(keyToReload, { silent: true, forceFetch: true });
        }
        showToast(`Synced ${updatedTotal} template/preset update(s) from server`);
      } else if (!silent) {
        showToast("Templates & presets are already up to date with server");
      }
      return data;
    } catch (err) {
      if (!silent) {
        showToast(err.message || "Could not sync templates from server");
      }
      return null;
    } finally {
      if (!silent && btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  }

  document.getElementById("btnPullRemoteTemplates")?.addEventListener("click", () => {
    syncTemplatesFromRemote({ silent: false, applyIfUpdated: true });
  });

  document.getElementById("btnPushRemoteTemplates")?.addEventListener("click", async () => {
    const btn = document.getElementById("btnPushRemoteTemplates");
    const origText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Pushing...";
    }
    try {
      const resp = await apiFetch("/api/templates/push-remote", { method: "POST" });
      if (resp.status === 401) {
        showLockGate();
        showToast("Session locked — enter password to push saves");
        return;
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not push saves to server");
      showToast(
        `Encrypted & synced ${data.appliedTemplates || 0} template(s), ${data.appliedPresets || 0} preset(s) to server`
      );
    } catch (err) {
      showToast(err.message || "Could not push saves to server");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  });

  async function shrinkDataUrlIfLarge(dataUrl, maxDim = 1500) {
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/") || dataUrl.length < 450000) {
      return dataUrl;
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h || (w <= maxDim && h <= maxDim && dataUrl.length < 1500000)) {
          resolve(dataUrl);
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const tw = Math.max(1, Math.round(w * scale));
        const th = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, tw, th);
        const keepPng = dataUrl.startsWith("data:image/png");
        try {
          resolve(keepPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.86));
        } catch (_) {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  async function compactStateImagesForUpload(presetObj) {
    let serialized = "";
    try {
      serialized = JSON.stringify(presetObj);
    } catch (_) {
      return presetObj;
    }
    if (serialized.length <= 4 * 1024 * 1024) {
      return presetObj;
    }
    const copy = JSON.parse(serialized);
    if (copy.header) {
      if (copy.header.logoDataUrl) copy.header.logoDataUrl = await shrinkDataUrlIfLarge(copy.header.logoDataUrl, 900);
      if (copy.header.pngDataUrl) copy.header.pngDataUrl = await shrinkDataUrlIfLarge(copy.header.pngDataUrl, 1400);
    }
    if (copy.footer?.pngDataUrl) {
      copy.footer.pngDataUrl = await shrinkDataUrlIfLarge(copy.footer.pngDataUrl, 1400);
    }
    if (copy.fullOverlay?.pngDataUrl) {
      copy.fullOverlay.pngDataUrl = await shrinkDataUrlIfLarge(copy.fullOverlay.pngDataUrl, 1400);
    }
    if (copy.design?.bgImageDataUrl) {
      copy.design.bgImageDataUrl = await shrinkDataUrlIfLarge(copy.design.bgImageDataUrl, 1500);
    }
    if (Array.isArray(copy.movies)) {
      for (const m of copy.movies) {
        if (m?.customPosterDataUrl) {
          m.customPosterDataUrl = await shrinkDataUrlIfLarge(m.customPosterDataUrl, 1200);
        }
      }
    }
    return copy;
  }

  async function uploadJsonFileToTemplateFolder(file) {
    let parsed;
    try {
      const text = await file.text();
      parsed = JSON.parse(text);
    } catch (_) {
      showToast("Invalid JSON file");
      return;
    }

    const templateData = parsed && typeof parsed.preset === "object" ? parsed.preset : parsed;
    const isValidTemplate =
      templateData &&
      typeof templateData === "object" &&
      ["header", "footer", "design", "movies"].some((k) => k in templateData);
    if (!isValidTemplate) {
      showToast("File does not look like a CineSchedule JSON template");
      return;
    }

    try {
      const uploadPayload = await compactStateImagesForUpload(templateData);
      const resp = await apiFetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, data: uploadPayload }),
      });
      if (resp.status === 401) {
        showLockGate();
        showToast("Session locked — enter password to save template");
        return;
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not save template");

      const saved = data.template;
      const templates = data.templates || [];
      registerTemplatePayload(saved, saved.data);
      localStorage.setItem(ACTIVE_TEMPLATE_KEY, saved.filename);
      populateTopTemplateSelect(templates, presetsCache, saved.filename);
      renderTemplatesFolderList(templates);
      applyTemplateData(saved.data);
      closeModal("presetsModal");
      showToast(`Saved "${saved.filename}" to template/ and loaded it${remoteSyncToastSuffix(data)}`);
    } catch (err) {
      // Fallback: apply valid template locally even if server upload failed (e.g., proxy size limit or offline)
      applyTemplateData(templateData);
      closeModal("presetsModal");
      const reason = err?.message && err.message !== "Failed to fetch" ? ` (${err.message})` : "";
      showToast(`Loaded "${file.name}" into studio${reason}`);
    }
  }

  document.getElementById("topTemplateSelect").addEventListener("change", (e) => {
    selectAndLoadTemplate(e.target.value, { forceFetch: true });
  });

  document.getElementById("btnTopUploadTemplate").addEventListener("click", () => {
    document.getElementById("topUploadTemplateInput").click();
  });

  document.getElementById("topUploadTemplateInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await uploadJsonFileToTemplateFolder(file);
  });

  document.getElementById("btnSaveToTemplateDir").addEventListener("click", async () => {
    const nameInput = document.getElementById("templateSaveNameInput");
    const rawName = (nameInput.value || state.header?.theaterName || "template").trim();
    try {
      const uploadPayload = await compactStateImagesForUpload(state);
      const resp = await apiFetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: rawName, data: uploadPayload }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not save template");
      nameInput.value = "";
      const saved = data.template;
      const templates = data.templates || [];
      registerTemplatePayload(saved, saved.data);
      localStorage.setItem(ACTIVE_TEMPLATE_KEY, saved.filename);
      populateTopTemplateSelect(templates, presetsCache, saved.filename);
      renderTemplatesFolderList(templates);
      showToast(`Saved to template/${saved.filename}${remoteSyncToastSuffix(data)}`);
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById("btnSyncMainHeaderFooter")?.addEventListener("click", async () => {
    const btn = document.getElementById("btnSyncMainHeaderFooter");
    const origText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Copying...";
    }
    try {
      const selectedKey = getSelectedPresetKey();
      const body = {};
      if (selectedKey && !selectedKey.startsWith("preset:") && !isDefaultSelectionKey(selectedKey)) {
        body.sourceFilename = selectedKey;
      }
      const resp = await apiFetch("/api/templates/sync-header-footer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (resp.status === 401) {
        showLockGate();
        showToast("Session locked — enter password to sync header & footer");
        return;
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not copy header & footer");
      templatesCache = data.templates || templatesCache;
      presetsCache = data.presets || presetsCache;
      templatePayloadByFilename = {};
      templatePayloadByOwner = {};
      defaultTemplatePayload = null;
      populateTopTemplateSelect(templatesCache, presetsCache, getSelectedPresetKey());
      renderTemplatesFolderList(templatesCache);
      renderPresetsList(presetsCache);
      if (selectedKey && !isDefaultSelectionKey(selectedKey)) {
        await selectAndLoadTemplate(selectedKey, { silent: true, forceFetch: true });
      }
      const updatedCount = (data.updatedTemplates || 0) + (data.updatedPresets || 0);
      const linkedCount = data.linkedStylePresets || 0;
      showToast(
        `Copied main Header & Footer (${updatedCount} updated, ${linkedCount} style presets synced)`
      );
    } catch (err) {
      showToast(err.message || "Could not sync header & footer");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  });

  // --- JSON Preset Export & Import ---
  function exportCurrentStateAsJson() {
    const theaterSlug = (state.header?.theaterName || "theater-preset")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "theater-preset";
    const payload = {
      app: "CineScheduleStudio",
      version: 1,
      exportedAt: new Date().toISOString(),
      preset: state,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    saveBlobToUserDevice(blob, `${theaterSlug}-preset.json`, "application/json");
    showToast(`Exported ${theaterSlug}-preset.json`);
  }

  document.getElementById("btnExportPresetJson").addEventListener("click", exportCurrentStateAsJson);
  document.getElementById("btnTopExportJson").addEventListener("click", exportCurrentStateAsJson);

  // --- Topbar Dropdowns & Mobile View Switcher ---
  function closeAllDropdowns() {
    document.getElementById("topMenuPanel").classList.add("hidden");
    document.getElementById("topExportPanel").classList.add("hidden");
    document.getElementById("btnTopMenu").setAttribute("aria-expanded", "false");
    document.getElementById("btnTopExport").setAttribute("aria-expanded", "false");
  }

  function wireDropdown(btnId, panelId, otherPanelId, otherBtnId) {
    const btn = document.getElementById(btnId);
    const panel = document.getElementById(panelId);
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = panel.classList.contains("hidden");
      document.getElementById(otherPanelId).classList.add("hidden");
      document.getElementById(otherBtnId).setAttribute("aria-expanded", "false");
      panel.classList.toggle("hidden", !willOpen);
      btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
    panel.addEventListener("click", () => {
      closeAllDropdowns();
    });
  }

  wireDropdown("btnTopMenu", "topMenuPanel", "topExportPanel", "btnTopExport");
  wireDropdown("btnTopExport", "topExportPanel", "topMenuPanel", "btnTopMenu");
  document.addEventListener("click", closeAllDropdowns);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAllDropdowns();
  });

  const workspaceMain = document.getElementById("workspaceMain");
  const btnMobileEdit = document.getElementById("btnMobileEdit");
  const btnMobilePreview = document.getElementById("btnMobilePreview");

  function setMobileView(mode) {
    const isPreview = mode === "preview";
    workspaceMain.classList.toggle("mobile-preview", isPreview);
    btnMobileEdit.classList.toggle("active", !isPreview);
    btnMobilePreview.classList.toggle("active", isPreview);
    btnMobileEdit.setAttribute("aria-selected", !isPreview ? "true" : "false");
    btnMobilePreview.setAttribute("aria-selected", isPreview ? "true" : "false");
    if (isPreview) {
      scheduleRender();
    }
  }

  btnMobileEdit.addEventListener("click", () => setMobileView("edit"));
  btnMobilePreview.addEventListener("click", () => setMobileView("preview"));

  document.getElementById("btnImportPresetJson").addEventListener("click", () => {
    document.getElementById("importPresetJsonInput").click();
  });

  document.getElementById("importPresetJsonInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await uploadJsonFileToTemplateFolder(file);
  });

  // --- Direct Mouse & Touch Drag inside Fade Poster Frames on Canvas Preview ---
  (() => {
    let activeDrag = null;

    function toLogicalPoint(clientX, clientY) {
      const rect = els.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return {
        x: ((clientX - rect.left) / rect.width) * window.CineRenderer.BASE_WIDTH,
        y: ((clientY - rect.top) / rect.height) * window.CineRenderer.BASE_HEIGHT,
        scaleX: window.CineRenderer.BASE_WIDTH / rect.width,
        scaleY: window.CineRenderer.BASE_HEIGHT / rect.height,
      };
    }

    function findFadeZoneAt(pt) {
      const layout = state.design?.layoutMode;
      if (!isFadeLayoutMode(layout)) return null;
      const zones = window.CineRenderer.getFadePosterZones ? window.CineRenderer.getFadePosterZones() : [];
      for (const z of zones) {
        if (pt.x >= z.x && pt.x <= z.x + z.w && pt.y >= z.y && pt.y <= z.y + z.h) {
          return z;
        }
      }
      return null;
    }

    els.canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (activeDrag) return;
      const pt = toLogicalPoint(e.clientX, e.clientY);
      if (!pt) return;
      const zone = findFadeZoneAt(pt);
      if (!zone) return;
      const movie = state.movies.find((m) => m.uid === zone.uid);
      if (!movie) return;

      const curX = Number.isFinite(Number(movie.posterFocusX)) ? Number(movie.posterFocusX) : 50;
      const curY = Number.isFinite(Number(movie.posterFocusY)) ? Number(movie.posterFocusY) : zone.defaultY;
      activeDrag = {
        pointerId: e.pointerId,
        movie,
        zone,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startFocusX: curX,
        startFocusY: curY,
      };
      els.canvas.style.cursor = "grabbing";
      if (els.canvas.setPointerCapture) {
        try { els.canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
      e.preventDefault();
    });

    els.canvas.addEventListener("pointermove", (e) => {
      if (!activeDrag) {
        if (e.pointerType === "mouse") {
          const pt = toLogicalPoint(e.clientX, e.clientY);
          els.canvas.style.cursor = pt && findFadeZoneAt(pt) ? "grab" : "";
        }
        return;
      }
      if (e.pointerId !== activeDrag.pointerId) return;
      e.preventDefault();

      const rect = els.canvas.getBoundingClientRect();
      const scaleX = rect.width ? window.CineRenderer.BASE_WIDTH / rect.width : 1;
      const scaleY = rect.height ? window.CineRenderer.BASE_HEIGHT / rect.height : 1;
      const dx = (e.clientX - activeDrag.startClientX) * scaleX;
      const dy = (e.clientY - activeDrag.startClientY) * scaleY;
      const spanX = Math.max(48, activeDrag.zone.overflowW || 0);
      const spanY = Math.max(48, activeDrag.zone.overflowH || 0);

      activeDrag.movie.posterFocusX = Math.round(
        Math.max(0, Math.min(100, activeDrag.startFocusX - (dx / spanX) * 100))
      );
      activeDrag.movie.posterFocusY = Math.round(
        Math.max(0, Math.min(100, activeDrag.startFocusY - (dy / spanY) * 100))
      );
      scheduleRender();
    });

    els.canvas.addEventListener("touchstart", (e) => {
      if (e.touches && e.touches.length === 1) {
        const t = e.touches[0];
        const pt = toLogicalPoint(t.clientX, t.clientY);
        if (pt && findFadeZoneAt(pt)) {
          e.preventDefault();
        }
      }
    }, { passive: false });

    function endCanvasDrag(e) {
      if (!activeDrag) return;
      if (e && typeof e.pointerId === "number" && e.pointerId !== activeDrag.pointerId) return;
      const capturedId = activeDrag.pointerId;
      activeDrag = null;
      els.canvas.style.cursor = "";
      if (els.canvas.releasePointerCapture) {
        try { els.canvas.releasePointerCapture(capturedId); } catch (_) {}
      }
      renderMoviesList();
      scheduleRender();
    }

    els.canvas.addEventListener("pointerup", endCanvasDrag);
    els.canvas.addEventListener("pointercancel", endCanvasDrag);
  })();

  // --- Password Access Gate ---
  const appShellEl = document.getElementById("appShell");
  const authOverlayEl = document.getElementById("authGateOverlay");
  const authCardEl = document.getElementById("authGateCard");
  const authGateTitleEl = document.getElementById("authGateTitle");
  const authSubtitleEl = document.querySelector("#authGateCard .auth-subtitle");
  const brandSubtitleEl = document.querySelector(".topbar-brand .brand-subtitle");
  const authFormEl = document.getElementById("authLoginForm");
  const authPassInput = document.getElementById("authPasswordInput");
  const authTogglePassBtn = document.getElementById("btnToggleAuthPass");
  const authErrorEl = document.getElementById("authErrorMsg");
  const authUnlockBtn = document.getElementById("btnAuthUnlock");
  const btnLockApp = document.getElementById("btnLockApp");
  let serverDataLoadedAfterAuth = false;

  function applyCinemaBranding(meta) {
    activeCinemaMeta = meta || cinemaCtx || null;
    const isGrand = activeCinemaMeta?.id === "grand-cinemas";
    const isRaghavendra = activeCinemaMeta?.id === "raghavendra-cinemas";
    const tnCard = document.getElementById("ticketNewSyncCard");
    if (tnCard) {
      tnCard.classList.toggle("hidden", !isGrand);
    }
    const bmsCard = document.getElementById("bookMyShowSyncCard");
    if (bmsCard) {
      bmsCard.classList.toggle("hidden", !isRaghavendra);
      const bmsDateEl = document.getElementById("bookMyShowDateInput");
      if (bmsDateEl && !bmsDateEl.value) {
        bmsDateEl.value = getTodayIso();
      }
      const openBtn = document.getElementById("btnBmsOpenImporter");
      if (openBtn) {
        openBtn.textContent = "Open & Import";
      }
    }
    if (activeCinemaMeta?.name) {
      document.title = `${activeCinemaMeta.name} — CineSchedule Studio`;
      if (authGateTitleEl) authGateTitleEl.textContent = activeCinemaMeta.name;
      if (authSubtitleEl) authSubtitleEl.textContent = "Enter your cinema password to continue";
      if (brandSubtitleEl) brandSubtitleEl.textContent = `${activeCinemaMeta.name} • 4:5 Showtime Studio`;
    } else {
      document.title = "CineSchedule Studio — 4:5 Theater Showtime Builder";
      if (authGateTitleEl) authGateTitleEl.textContent = "CineSchedule Studio";
      if (authSubtitleEl) authSubtitleEl.textContent = "Enter your access password to continue";
      if (brandSubtitleEl) brandSubtitleEl.textContent = "4:5 Theater Showtime Poster Builder";
    }
  }

  // --- TicketNew Live Sync (Grand Cinemas Only) ---
  function formatTicketNewDateLabel(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || "").trim());
    if (!m) return iso;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const label = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "2-digit" });
    return `${iso} (${label})`;
  }

  function populateTicketNewDates(dates = [], activeDate = "") {
    const sel = document.getElementById("ticketNewDateSelect");
    if (!sel) return;
    const currentVal = activeDate || sel.value || "";
    sel.innerHTML = "";
    if (!dates.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "Latest Available Date (Auto)";
      sel.appendChild(opt);
      return;
    }
    for (const d of dates) {
      const opt = document.createElement("option");
      opt.value = d;
      opt.textContent = formatTicketNewDateLabel(d);
      sel.appendChild(opt);
    }
    if (currentVal && dates.includes(currentVal)) {
      sel.value = currentVal;
    }
  }

  function showTicketNewNotice(message, isError = false) {
    const el = document.getElementById("ticketNewNotice");
    if (!el) return;
    el.textContent = message;
    el.classList.remove("hidden");
    el.style.borderColor = isError ? "rgba(240, 82, 82, 0.45)" : "";
  }

  function mergeMoviesIntoCards(baseList, incomingList, { mutateBase = false } = {}) {
    const normalizeClubTitle = (t) =>
      String(t || "")
        .replace(/\s*[\(\[].*?[\)\]]\s*/g, " ")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
    const mergeTimes = (dest, src) => {
      const seen = new Set(dest);
      for (const t of src || []) {
        if (t && !seen.has(t)) {
          seen.add(t);
          dest.push(t);
        }
      }
    };
    const out = mutateBase && Array.isArray(baseList) ? baseList : Array.isArray(baseList) ? baseList.slice() : [];
    let lastMatched = false;
    let lastTarget = null;
    for (const m of incomingList || []) {
      const mKey = normalizeClubTitle(m.title);
      const existing = !m.keepSeparate
        ? out.find(
            (ex) =>
              !ex.keepSeparate &&
              ((ex.tmdbId && m.tmdbId && Number(ex.tmdbId) === Number(m.tmdbId)) ||
                (mKey && normalizeClubTitle(ex.title) === mKey))
          )
        : null;
      if (!existing) {
        out.push(m);
        lastMatched = false;
        lastTarget = m;
        continue;
      }
      lastMatched = true;
      lastTarget = existing;
      if (!Array.isArray(existing.timings)) existing.timings = [];
      if (!Array.isArray(existing.audioShows)) existing.audioShows = [];
      const pLang = window.CineRenderer.formatLanguageFull(existing.language || "").toLowerCase();
      const pFmt = String(existing.format || "2D").trim().toLowerCase();
      const pNote = String(existing.audioNote || "").trim().toLowerCase();
      const mLang = window.CineRenderer.formatLanguageFull(m.language || "");
      const mFmt = String(m.format || existing.format || "2D").trim() || "2D";
      const mNote = String(m.audioNote || "").trim();

      const addTrack = (langVal, fmtVal, noteVal, timesVal, colorVal = "") => {
        if (
          (!langVal || !pLang || langVal.toLowerCase() === pLang) &&
          fmtVal.toLowerCase() === pFmt &&
          noteVal.toLowerCase() === pNote
        ) {
          mergeTimes(existing.timings, timesVal);
          return;
        }
        const hit = existing.audioShows.find(
          (s) =>
            window.CineRenderer.formatLanguageFull(s.language || "").toLowerCase() === langVal.toLowerCase() &&
            String(s.format || "2D").trim().toLowerCase() === fmtVal.toLowerCase() &&
            String(s.audioNote || "").trim().toLowerCase() === noteVal.toLowerCase()
        );
        if (hit) {
          if (!Array.isArray(hit.timings)) hit.timings = [];
          mergeTimes(hit.timings, timesVal);
        } else {
          existing.audioShows.push({
            uid: cryptoRandomId(),
            language: langVal || window.CineRenderer.formatLanguageFull(existing.language || "") || "Tamil",
            format: fmtVal,
            audioNote: noteVal,
            color: colorVal,
            timings: Array.isArray(timesVal) ? timesVal.slice() : [],
          });
        }
        if (!existing.audioLayout || existing.audioLayout === "auto") {
          existing.audioLayout = "new_row";
        }
      };

      addTrack(mLang, mFmt, mNote, m.timings);
      for (const s of m.audioShows || []) {
        addTrack(
          window.CineRenderer.formatLanguageFull(s.language || mLang),
          String(s.format || mFmt).trim() || "2D",
          String(s.audioNote || "").trim(),
          s.timings,
          s.color || ""
        );
      }
      if (!existing.tmdbId && m.tmdbId) {
        existing.tmdbId = m.tmdbId;
        if (m.posterUrl) existing.posterUrl = m.posterUrl;
        if (Array.isArray(m.posters) && m.posters.length) existing.posters = m.posters;
        if (Array.isArray(m.backdrops) && m.backdrops.length) existing.backdrops = m.backdrops;
      }
      if (!existing.runtime && m.runtime) existing.runtime = window.CineRenderer.formatRuntimeDisplay(m.runtime);
      if (!existing.certification && m.certification) existing.certification = m.certification;
    }
    return { movies: out, matched: lastMatched, movie: lastTarget };
  }

  function applyImportedSchedulePayload(
    data,
    { replaceMovies = true, syncHeaderDate = true, providerLabel = "TicketNew", noticeFn = showTicketNewNotice } = {}
  ) {
    const scrapedMovies = (data.movies || []).map((m) => ({
      uid: cryptoRandomId(),
      tmdbId: m.tmdbId || null,
      title: m.title || "Untitled",
      format: m.format || "2D",
      audioNote: m.audioNote || "",
      isDciFlat: false,
      showFormatTag: Boolean(m.showFormatTag),
      showTag: m.showTag || (m.isNew ? "new" : ""),
      isPremiereShow: false,
      certification: m.certification || "",
      language: window.CineRenderer.formatLanguageFull(m.language || ""),
      runtime: window.CineRenderer.formatRuntimeDisplay(m.runtime || ""),
      posterUrl: m.posterUrl || "",
      customPosterDataUrl: "",
      posters: Array.isArray(m.posters) ? m.posters : [],
      backdrops: Array.isArray(m.backdrops) ? m.backdrops : [],
      posterRatioMode: "poster",
      timings: Array.isArray(m.timings) ? m.timings : [],
      audioLayout: m.audioLayout || "new_row",
      audioShows: Array.isArray(m.audioShows)
        ? m.audioShows.map((s) => ({
            uid: cryptoRandomId(),
            language: window.CineRenderer.formatLanguageFull(s.language || ""),
            format: s.format || m.format || "2D",
            audioNote: s.audioNote || "",
            color: s.color || "",
            timings: Array.isArray(s.timings) ? s.timings.slice() : [],
          }))
        : [],
      visible: true,
    }));

    if (!scrapedMovies.length) {
      noticeFn(`No movies/showtimes found on ${providerLabel} for ${data.activeDate || "this date"}.`, true);
      showToast(`No ${providerLabel} showtimes found for selected date`);
      return false;
    }

    state.movies = mergeMoviesIntoCards(replaceMovies ? [] : state.movies, scrapedMovies).movies;

    if (syncHeaderDate) {
      const range = data.scheduleRange || {};
      const avail = Array.isArray(data.availableDates) ? data.availableDates : [];
      const rangeFrom = range.fromDate || avail[0] || data.activeDate || "";
      const rangeTo = range.toDate || (avail.length > 1 ? avail[avail.length - 1] : "");
      if (rangeFrom) state.header.fromDate = rangeFrom;
      state.header.toDate = rangeTo && rangeTo !== rangeFrom ? rangeTo : "";
      state.header.updateDate = getTodayIso();
      state.header.dateText = "";
    }

    populateFormFromState();
    renderMoviesList();
    scheduleRender();

    const tmdbCount = Number(data.tmdbMatchedCount || 0);
    const fallbackCount = Number(data.ticketNewFallbackCount || 0);
    const tmdbHint =
      data.tmdbStatus === "unconfigured"
        ? " (set TMDB key for TMDB posters)"
        : data.tmdbStatus === "invalid_key"
          ? " (TMDB key invalid — update TMDB Key)"
          : "";
    const sourceNote = tmdbCount
      ? ` • ${tmdbCount} TMDB${fallbackCount ? `, ${fallbackCount} ${providerLabel} fallback` : ""}`
      : fallbackCount
        ? ` • ${fallbackCount} ${providerLabel} fallback${tmdbHint}`
        : "";
    const summary = `Synced ${scrapedMovies.length} movies (${data.totalShowtimes || 0} showtimes${sourceNote}) for ${formatTicketNewDateLabel(data.activeDate)}`;
    noticeFn(summary, data.tmdbStatus === "invalid_key");
    showToast(summary);
    return true;
  }

  async function syncGrandCinemasFromTicketNew(selectedDate = "") {
    const btn = document.getElementById("btnTicketNewSync");
    const dateSel = document.getElementById("ticketNewDateSelect");
    const replaceMovies = document.getElementById("ticketNewReplaceMovies")?.checked !== false;
    const syncHeaderDate = document.getElementById("ticketNewSyncHeaderDate")?.checked !== false;
    const targetDate = selectedDate || (dateSel ? dateSel.value : "");

    if (btn) {
      btn.disabled = true;
      btn.textContent = "Syncing...";
    }
    showTicketNewNotice("Fetching live showtimes from TicketNew...");

    try {
      const url = targetDate
        ? `/api/ticketnew/schedule?date=${encodeURIComponent(targetDate)}`
        : "/api/ticketnew/schedule";
      const resp = await apiFetch(url, { cache: "no-store" });
      if (resp.status === 401) {
        showLockGate();
        return;
      }
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Could not scrape TicketNew schedule");
      }

      populateTicketNewDates(data.availableDates || [], data.activeDate || "");
      applyImportedSchedulePayload(data, {
        replaceMovies,
        syncHeaderDate,
        providerLabel: "TicketNew",
        noticeFn: showTicketNewNotice,
      });
    } catch (err) {
      showTicketNewNotice(err.message || "TicketNew sync failed", true);
      showToast(err.message || "TicketNew sync failed");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Sync Now";
      }
    }
  }

  document.getElementById("btnTicketNewSync")?.addEventListener("click", () => {
    syncGrandCinemasFromTicketNew();
  });

  document.getElementById("ticketNewDateSelect")?.addEventListener("change", (e) => {
    if (e.target.value) {
      syncGrandCinemasFromTicketNew(e.target.value);
    }
  });

  // --- BookMyShow Importer (Raghavendra Cinemas) ---
  function showBookMyShowNotice(message, isError = false) {
    const el = document.getElementById("bmsNotice");
    if (!el) return;
    el.textContent = message;
    el.classList.remove("hidden");
    el.style.borderColor = isError ? "rgba(240, 82, 82, 0.45)" : "";
  }

  function buildRaghavendraBmsUrl() {
    const dateVal = (document.getElementById("bookMyShowDateInput")?.value || getTodayIso()).trim();
    const ymd = /^\d{4}-\d{2}-\d{2}$/.test(dateVal) ? dateVal.replace(/-/g, "") : getTodayIso().replace(/-/g, "");
    return `https://in.bookmyshow.com/cinemas/BANG/sri-raghavendra-cinemas-hoskote/buytickets/RTHT/${ymd}`;
  }

  async function importBookMyShowPayload(captureOrText) {
    const pasteBtn = document.getElementById("btnBmsImportPaste");
    const openBtn = document.getElementById("btnBmsOpenImporter");
    const replaceMovies = document.getElementById("bmsReplaceMovies")?.checked !== false;
    const syncHeaderDate = document.getElementById("bmsSyncHeaderDate")?.checked !== false;
    const selectedDate = (document.getElementById("bookMyShowDateInput")?.value || "").trim();

    let payload = {};
    if (typeof captureOrText === "string") {
      const trimmed = captureOrText.trim();
      if (!trimmed) {
        showBookMyShowNotice("Paste BookMyShow page text/HTML first.", true);
        return;
      }
      if (trimmed.startsWith("{")) {
        try {
          const parsed = JSON.parse(trimmed);
          if (parsed && typeof parsed === "object") {
            payload = { ...parsed };
          } else {
            payload = { rawInput: trimmed };
          }
        } catch (_) {
          payload = { rawInput: trimmed };
        }
      } else {
        payload = { rawInput: trimmed };
      }
    } else if (captureOrText && typeof captureOrText === "object") {
      payload = { ...captureOrText };
    }
    if (!payload.date && selectedDate) {
      payload.date = selectedDate;
    }

    if (pasteBtn) pasteBtn.disabled = true;
    if (openBtn) openBtn.disabled = true;
    showBookMyShowNotice("Parsing BookMyShow schedule & looking up TMDB posters...");

    try {
      const resp = await apiFetch("/api/bookmyshow/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (resp.status === 401) {
        showLockGate();
        return;
      }
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Could not import BookMyShow schedule");
      }
      const imported = applyImportedSchedulePayload(data, {
        replaceMovies,
        syncHeaderDate,
        providerLabel: "BookMyShow",
        noticeFn: showBookMyShowNotice,
      });
      if (imported) {
        const pasteEl = document.getElementById("bookMyShowPasteInput");
        if (pasteEl) pasteEl.value = "";
      }
    } catch (err) {
      showBookMyShowNotice(err.message || "BookMyShow import failed", true);
      showToast(err.message || "BookMyShow import failed");
    } finally {
      if (pasteBtn) pasteBtn.disabled = false;
      if (openBtn) openBtn.disabled = false;
    }
  }

  window.__receiveBookMyShowCapture = (captureJson) => {
    importBookMyShowPayload(captureJson);
  };

  document.getElementById("btnBmsOpenImporter")?.addEventListener("click", () => {
    const url = buildRaghavendraBmsUrl();
    const selectedDate = document.getElementById("bookMyShowDateInput")?.value || "";
    if (window.AndroidBridge && typeof window.AndroidBridge.openBookMyShowImporter === "function") {
      showBookMyShowNotice("Opened BookMyShow — once movies appear on screen, tap 'Import Shown Schedule'.");
      window.AndroidBridge.openBookMyShowImporter(url);
    } else if (window.pywebview?.api && typeof window.pywebview.api.openBookMyShowImporter === "function") {
      showBookMyShowNotice("Opened BookMyShow inside Desktop App — wait until movies appear, then click 'Import Shown Schedule'.");
      window.pywebview.api.openBookMyShowImporter(url);
    } else {
      importBookMyShowPayload({ fetchUrl: true, url, date: selectedDate });
    }
  });

  document.getElementById("btnBmsOpenTab")?.addEventListener("click", () => {
    window.open(buildRaghavendraBmsUrl(), "_blank", "noopener");
  });

  document.getElementById("btnBmsImportPaste")?.addEventListener("click", () => {
    const raw = document.getElementById("bookMyShowPasteInput")?.value || "";
    importBookMyShowPayload(raw);
  });

  applyCinemaBranding(cinemaCtx);

  let latestAuthPayload = null;
  let latestSubscriptionState = null;
  let subGateLockedMode = false;

  const subGateOverlayEl = document.getElementById("subGateOverlay");
  const subStatusBannerEl = document.getElementById("subStatusBanner");
  const subStatusLabelEl = document.getElementById("subStatusLabel");
  const subTrialBadgeEl = document.getElementById("subTrialBadge");
  const subExpiryLineEl = document.getElementById("subExpiryLine");
  const subGateCinemaLabelEl = document.getElementById("subGateCinemaLabel");
  const subPlanPriceEl = document.getElementById("subPlanPrice");
  const subQrWrapEl = document.getElementById("subQrWrap");
  const subGateQrCanvasEl = document.getElementById("subGateQrCanvas");
  const subGateUpiVpaTextEl = document.getElementById("subGateUpiVpaText");
  const btnSubCopyVpaEl = document.getElementById("btnSubCopyVpa");
  const btnSubPayUpiAppEl = document.getElementById("btnSubPayUpiApp");
  const btnSubWhatsAppEl = document.getElementById("btnSubWhatsApp");
  const subGateNoticeEl = document.getElementById("subGateNotice");
  const btnCloseSubGateEl = document.getElementById("btnCloseSubGate");
  const btnRefreshSubGateEl = document.getElementById("btnRefreshSubGate");
  const btnSubLogoutEl = document.getElementById("btnSubLogout");
  const topSubPillEl = document.getElementById("topSubscriptionPill");
  const topSubPillTextEl = document.getElementById("topSubPillText");
  const btnSubscriptionStatusEl = document.getElementById("btnSubscriptionStatus");
  const subMenuTextEl = document.getElementById("subMenuText");
  const btnSubscriptionAdminEl = document.getElementById("btnSubscriptionAdmin");

  function showSubGateNotice(message, isError = false) {
    if (!subGateNoticeEl) return;
    subGateNoticeEl.textContent = message;
    subGateNoticeEl.className = `feedback-msg ${isError ? "error" : "success"}`;
    subGateNoticeEl.classList.remove("hidden");
  }

  function hideSubscriptionGate() {
    subGateLockedMode = false;
    if (subGateOverlayEl) subGateOverlayEl.classList.add("hidden");
  }

  function drawQrMatrixOnCanvas(canvasEl, matrix) {
    if (!canvasEl || !Array.isArray(matrix) || !matrix.length) return false;
    const ctx = canvasEl.getContext("2d");
    const sizePx = canvasEl.width;
    const n = matrix.length;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, sizePx, sizePx);
    const pad = 10;
    const modPx = Math.floor((sizePx - pad * 2) / n);
    const offset = Math.round((sizePx - modPx * n) / 2);
    ctx.fillStyle = "#0b0e17";
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        if (matrix[r][c]) {
          ctx.fillRect(offset + c * modPx, offset + r * modPx, modPx, modPx);
        }
      }
    }
    return true;
  }

  function updateSubscriptionMenuBadge(authData, sub) {
    if (btnSubscriptionAdminEl) {
      const canAdmin = authData?.scope === "*" && !authData?.isRemoteSubscriptionClient;
      btnSubscriptionAdminEl.classList.toggle("hidden", !canAdmin);
    }
    const hasCinemaSub = Boolean(authData?.scope && authData.scope !== "*" && sub);
    const days = Number(sub?.remainingDays || 0);
    const labelText = !sub
      ? "Subscription"
      : sub.unlocked
        ? sub.isTrial
          ? `Trial: ${days}d left`
          : `${days}d left`
        : "Locked";

    if (btnSubscriptionStatusEl) {
      btnSubscriptionStatusEl.classList.toggle("hidden", !hasCinemaSub);
      if (hasCinemaSub && subMenuTextEl) {
        subMenuTextEl.textContent = sub.unlocked
          ? `${sub.isTrial ? "Trial" : "Active"} (${days}d left)`
          : "Subscription (Locked)";
      }
    }
    if (topSubPillEl && topSubPillTextEl) {
      topSubPillEl.classList.toggle("hidden", !hasCinemaSub);
      if (hasCinemaSub) {
        topSubPillTextEl.textContent = sub.isTrial ? `🎁 ${labelText}` : `⏳ ${labelText}`;
        topSubPillEl.classList.remove("is-trial", "is-warn", "is-locked");
        if (!sub.unlocked) {
          topSubPillEl.classList.add("is-locked");
        } else if (days <= 5) {
          topSubPillEl.classList.add("is-warn");
        } else if (sub.isTrial) {
          topSubPillEl.classList.add("is-trial");
        }
      }
    }
  }

  function renderSubscriptionGate(sub, { lockedMode = false } = {}) {
    latestSubscriptionState = sub || null;
    subGateLockedMode = Boolean(lockedMode);
    if (!subGateOverlayEl || !sub) return;

    if (lockedMode) {
      appShellEl.classList.add("is-locked");
      authOverlayEl.classList.add("hidden");
    }
    if (btnCloseSubGateEl) {
      btnCloseSubGateEl.classList.toggle("hidden", lockedMode);
    }
    if (btnSubLogoutEl) {
      btnSubLogoutEl.classList.toggle("hidden", !lockedMode);
    }

    if (subGateCinemaLabelEl) {
      subGateCinemaLabelEl.textContent = `${sub.cinemaName || cinemaCtx?.name || "Cinema"} • Endpoint Access`;
    }
    if (subStatusLabelEl) {
      subStatusLabelEl.textContent = sub.statusLabel || (sub.unlocked ? "Active" : "Locked");
    }
    if (subTrialBadgeEl) {
      subTrialBadgeEl.classList.toggle("hidden", !sub.isTrial);
      if (sub.isTrial) {
        subTrialBadgeEl.textContent = `TRIAL (${sub.trialDays || 15} DAYS)`;
      }
    }
    if (subStatusBannerEl) {
      subStatusBannerEl.classList.toggle("is-active", Boolean(sub.unlocked));
      subStatusBannerEl.classList.toggle("is-locked", !sub.unlocked);
    }
    if (subExpiryLineEl) {
      if (sub.error) {
        subExpiryLineEl.textContent = sub.error;
      } else if (sub.expiresAt) {
        const expText = new Date(sub.expiresAt).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
        subExpiryLineEl.textContent = sub.unlocked
          ? `Valid until ${expText} (${sub.remainingDays} days remaining)`
          : `Expired / Disabled (last expiry: ${expText})`;
      } else {
        subExpiryLineEl.textContent = "Subscription not activated yet.";
      }
    }
    if (subPlanPriceEl) {
      subPlanPriceEl.textContent = `₹${sub.amountInr || 999} / ${sub.planDays || 28} days`;
    }
    if (subQrWrapEl) {
      const drew = drawQrMatrixOnCanvas(subGateQrCanvasEl, sub.qrMatrix);
      subQrWrapEl.classList.toggle("hidden", !drew && !sub.upiVpa);
    }
    if (subGateUpiVpaTextEl) {
      subGateUpiVpaTextEl.textContent = sub.upiVpa || "dhanushn21@ybl";
    }
    if (btnSubPayUpiAppEl) {
      btnSubPayUpiAppEl.href = sub.upiUri || "#";
      btnSubPayUpiAppEl.textContent = `Pay ₹${sub.amountInr || 999} via UPI App`;
      btnSubPayUpiAppEl.classList.toggle("hidden", !sub.upiUri);
    }
    if (btnSubWhatsAppEl) {
      btnSubWhatsAppEl.href = sub.whatsappUrl || "https://wa.me/918073291974";
    }
    subGateOverlayEl.classList.remove("hidden");
  }

  async function refreshActiveSubscriptionStatus({ showToastFeedback = false } = {}) {
    const targetCid = latestSubscriptionState?.cinemaId || latestAuthPayload?.scope || cinemaCtx?.id;
    if (!targetCid || targetCid === "*") return;
    if (btnRefreshSubGateEl) {
      btnRefreshSubGateEl.disabled = true;
      btnRefreshSubGateEl.textContent = "Checking...";
    }
    try {
      const resp = await apiFetch(`/api/subscription/status?cinema=${encodeURIComponent(targetCid)}&refresh=1`, {
        cache: "no-store",
      });
      const data = await resp.json();
      if (!resp.ok || !data.subscription) {
        throw new Error(data.error || "Could not verify subscription status.");
      }
      const sub = data.subscription;
      latestSubscriptionState = sub;
      updateSubscriptionMenuBadge(latestAuthPayload, sub);
      if (sub.unlocked || !sub.enforced) {
        if (subGateLockedMode) {
          hideSubscriptionGate();
          unlockStudio(Boolean(latestAuthPayload?.passwordRequired), latestAuthPayload?.cinema || cinemaCtx, {
            ...latestAuthPayload,
            subscription: sub,
          });
          showToast(`Subscription active (${sub.remainingDays} days remaining)!`);
        } else {
          renderSubscriptionGate(sub, { lockedMode: false });
          if (showToastFeedback) showToast(`Active — ${sub.remainingDays} days left`);
        }
      } else {
        renderSubscriptionGate(sub, { lockedMode: true });
        if (showToastFeedback) showToast(sub.statusLabel || "Subscription still inactive");
      }
    } catch (err) {
      showSubGateNotice(err.message || "Could not reach PythonAnywhere server.", true);
    } finally {
      if (btnRefreshSubGateEl) {
        btnRefreshSubGateEl.disabled = false;
        btnRefreshSubGateEl.textContent = "↻ Refresh Status";
      }
    }
  }

  if (btnCloseSubGateEl) {
    btnCloseSubGateEl.addEventListener("click", () => hideSubscriptionGate());
  }
  if (btnSubCopyVpaEl) {
    btnSubCopyVpaEl.addEventListener("click", async () => {
      const vpa = latestSubscriptionState?.upiVpa || "dhanushn21@ybl";
      try {
        await navigator.clipboard.writeText(vpa);
        showToast(`Copied UPI ID: ${vpa}`);
      } catch (_) {
        showSubGateNotice(`UPI ID: ${vpa}`);
      }
    });
  }
  if (btnRefreshSubGateEl) {
    btnRefreshSubGateEl.addEventListener("click", () => refreshActiveSubscriptionStatus({ showToastFeedback: true }));
  }
  if (btnSubLogoutEl) {
    btnSubLogoutEl.addEventListener("click", async () => {
      hideSubscriptionGate();
      try {
        await apiFetch("/api/auth/logout", { method: "POST" });
      } catch (_) {}
      serverDataLoadedAfterAuth = false;
      latestAuthPayload = null;
      latestSubscriptionState = null;
      updateSubscriptionMenuBadge(null, null);
      showLockGate();
    });
  }
  function openSubscriptionStatusDialog() {
    if (latestSubscriptionState) {
      renderSubscriptionGate(latestSubscriptionState, { lockedMode: false });
    }
    refreshActiveSubscriptionStatus({ showToastFeedback: false });
  }
  if (topSubPillEl) {
    topSubPillEl.addEventListener("click", openSubscriptionStatusDialog);
  }
  if (btnSubscriptionStatusEl) {
    btnSubscriptionStatusEl.addEventListener("click", openSubscriptionStatusDialog);
  }
  if (btnSubscriptionAdminEl) {
    btnSubscriptionAdminEl.addEventListener("click", () => {
      window.open("/admin/subscriptions", "_blank", "noopener") || (window.location.href = "/admin/subscriptions");
    });
  }

  function showLockGate() {
    hideSubscriptionGate();
    appShellEl.classList.add("is-locked");
    authOverlayEl.classList.remove("hidden");
    authErrorEl.classList.add("hidden");
    authErrorEl.textContent = "";
    setTimeout(() => authPassInput.focus(), 40);
  }

  function unlockStudio(passwordRequired, cinemaMeta = null, authData = null) {
    if (authData) {
      latestAuthPayload = authData;
    }
    if (cinemaMeta) {
      applyCinemaBranding(cinemaMeta);
    }
    const sub = authData?.subscription || latestSubscriptionState;
    if (sub) {
      latestSubscriptionState = sub;
    }
    updateSubscriptionMenuBadge(authData || latestAuthPayload, sub);

    if (sub && sub.enforced && !sub.unlocked) {
      authPassInput.value = "";
      authErrorEl.classList.add("hidden");
      renderSubscriptionGate(sub, { lockedMode: true });
      return;
    }

    hideSubscriptionGate();
    appShellEl.classList.remove("is-locked");
    authOverlayEl.classList.add("hidden");
    authPassInput.value = "";
    authErrorEl.classList.add("hidden");
    authErrorEl.textContent = "";
    if (btnLockApp) {
      btnLockApp.classList.toggle("hidden", !passwordRequired);
    }
    if (!serverDataLoadedAfterAuth) {
      serverDataLoadedAfterAuth = true;
      Promise.all([refreshConfigStatus(), initTemplatesFromServer()]).then(() => {
        if (templateSyncEnabled) {
          syncTemplatesFromRemote({ silent: true, applyIfUpdated: true });
        }
      });
    }
  }

  async function checkAuthAndBoot() {
    try {
      const statusUrl = cinemaCtx?.id
        ? `/api/auth/status?cinema=${encodeURIComponent(cinemaCtx.id)}`
        : "/api/auth/status";
      const resp = await apiFetch(statusUrl, { cache: "no-store" });
      if (!resp.ok) {
        unlockStudio(false);
        return;
      }
      const data = await resp.json();
      if (!data.passwordRequired || data.authenticated) {
        unlockStudio(Boolean(data.passwordRequired), data.cinema || null, data);
      } else {
        if (data.cinema) applyCinemaBranding(data.cinema);
        showLockGate();
      }
    } catch (_) {
      showLockGate();
    }
  }

  if (authTogglePassBtn) {
    authTogglePassBtn.addEventListener("click", () => {
      const show = authPassInput.type === "password";
      authPassInput.type = show ? "text" : "password";
      authTogglePassBtn.textContent = show ? "Hide" : "Show";
      authTogglePassBtn.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
  }

  if (authFormEl) {
    authFormEl.addEventListener("submit", async (e) => {
      e.preventDefault();
      const password = authPassInput.value;
      if (!password) return;
      authUnlockBtn.disabled = true;
      authUnlockBtn.textContent = "Verifying...";
      authErrorEl.classList.add("hidden");
      try {
        const loginPayload = cinemaCtx?.id ? { password, cinema: cinemaCtx.id } : { password };
        const resp = await apiFetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(loginPayload),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          authErrorEl.textContent = data.error || "Incorrect password.";
          authErrorEl.classList.remove("hidden");
          authCardEl.classList.remove("shake");
          void authCardEl.offsetWidth;
          authCardEl.classList.add("shake");
          authPassInput.select();
          return;
        }
        unlockStudio(Boolean(data.passwordRequired), data.cinema || null, data);
      } catch (_) {
        authErrorEl.textContent = "Connection failed. Please try again.";
        authErrorEl.classList.remove("hidden");
      } finally {
        authUnlockBtn.disabled = false;
        authUnlockBtn.textContent = "Unlock Studio →";
      }
    });
  }

  if (btnLockApp) {
    btnLockApp.addEventListener("click", async () => {
      closeAllDropdowns();
      try {
        await apiFetch("/api/auth/logout", { method: "POST" });
      } catch (_) {}
      serverDataLoadedAfterAuth = false;
      latestAuthPayload = null;
      latestSubscriptionState = null;
      updateSubscriptionMenuBadge(null, null);
      applyCinemaBranding(cinemaCtx);
      showLockGate();
    });
  }


  // --- Custom Dark Calendar Popover for all <input type="date"> ---
  function initUniversalDatePickers() {
    const inputs = Array.from(document.querySelectorAll('input[type="date"]'));
    if (!inputs.length) return;

    const MONTHS = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];

    const popover = document.createElement("div");
    popover.id = "csCalendarPopover";
    popover.className = "cs-calendar-popover hidden";
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-label", "Choose Date");
    popover.innerHTML = `
      <div class="cs-cal-head">
        <button type="button" class="cs-cal-nav" data-cal-nav="-1" aria-label="Previous month">&lsaquo;</button>
        <div class="cs-cal-title"></div>
        <button type="button" class="cs-cal-nav" data-cal-nav="1" aria-label="Next month">&rsaquo;</button>
      </div>
      <div class="cs-cal-weekdays">
        <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
      </div>
      <div class="cs-cal-grid"></div>
      <div class="cs-cal-foot">
        <button type="button" class="cs-cal-quick" data-cal-quick="today">Today</button>
        <button type="button" class="cs-cal-quick" data-cal-quick="tomorrow">Tomorrow</button>
        <button type="button" class="cs-cal-quick" data-cal-quick="clear">Clear</button>
      </div>
    `;
    document.body.appendChild(popover);

    const titleEl = popover.querySelector(".cs-cal-title");
    const gridEl = popover.querySelector(".cs-cal-grid");
    let activeInput = null;
    let activeAnchor = null;
    let viewYear = new Date().getFullYear();
    let viewMonth = new Date().getMonth();

    function toIso(dt) {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, "0");
      const d = String(dt.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }

    function parseIso(val) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((val || "").trim());
      if (!m) return null;
      const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      return Number.isNaN(dt.getTime()) ? null : dt;
    }

    function setInputValue(iso) {
      if (!activeInput) return;
      activeInput.value = iso;
      activeInput.dispatchEvent(new Event("input", { bubbles: true }));
      activeInput.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function closePopover() {
      popover.classList.add("hidden");
      activeInput = null;
      activeAnchor = null;
    }

    function positionPopover(anchor) {
      const rect = anchor.getBoundingClientRect();
      const popW = 266;
      const popH = 290;
      let left = rect.left;
      if (left + popW > window.innerWidth - 10) {
        left = Math.max(10, window.innerWidth - popW - 10);
      }
      let top = rect.bottom + 6;
      if (top + popH > window.innerHeight - 10 && rect.top - popH - 6 > 10) {
        top = rect.top - popH - 6;
      }
      popover.style.left = `${Math.max(8, left)}px`;
      popover.style.top = `${Math.max(8, top)}px`;
    }

    function renderGrid() {
      titleEl.textContent = `${MONTHS[viewMonth]} ${viewYear}`;
      gridEl.innerHTML = "";
      const firstDay = new Date(viewYear, viewMonth, 1);
      const startDow = firstDay.getDay();
      const startDate = new Date(viewYear, viewMonth, 1 - startDow);
      const todayIso = toIso(new Date());
      const selectedIso = activeInput ? activeInput.value : "";

      for (let i = 0; i < 42; i++) {
        const cellDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
        const iso = toIso(cellDate);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cs-cal-day";
        btn.textContent = String(cellDate.getDate());
        if (cellDate.getMonth() !== viewMonth) btn.classList.add("is-outside");
        if (iso === todayIso) btn.classList.add("is-today");
        if (iso === selectedIso) btn.classList.add("is-selected");
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          setInputValue(iso);
          closePopover();
        });
        gridEl.appendChild(btn);
      }
    }

    function openPopoverFor(input, anchor) {
      if (activeInput === input && !popover.classList.contains("hidden")) {
        closePopover();
        return;
      }
      activeInput = input;
      activeAnchor = anchor;
      const parsed = parseIso(input.value) || new Date();
      viewYear = parsed.getFullYear();
      viewMonth = parsed.getMonth();
      renderGrid();
      popover.classList.remove("hidden");
      positionPopover(anchor);
    }

    popover.addEventListener("click", (e) => {
      e.stopPropagation();
      const nav = e.target.closest("[data-cal-nav]");
      if (nav) {
        viewMonth += Number(nav.getAttribute("data-cal-nav"));
        if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
        if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
        renderGrid();
        return;
      }
      const quick = e.target.closest("[data-cal-quick]")?.getAttribute("data-cal-quick");
      if (quick === "today") {
        setInputValue(toIso(new Date()));
        closePopover();
      } else if (quick === "tomorrow") {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        setInputValue(toIso(d));
        closePopover();
      } else if (quick === "clear") {
        setInputValue("");
        closePopover();
      }
    });

    document.addEventListener("click", (e) => {
      if (popover.classList.contains("hidden")) return;
      if (!popover.contains(e.target) && (!activeAnchor || !activeAnchor.contains(e.target))) {
        closePopover();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !popover.classList.contains("hidden")) {
        closePopover();
      }
    });

    for (const input of inputs) {
      if (input.parentElement?.classList.contains("date-picker-wrap")) continue;
      const wrap = document.createElement("div");
      wrap.className = "date-picker-wrap";
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "date-picker-trigger";
      trigger.setAttribute("aria-label", "Open calendar");
      trigger.textContent = "\uD83D\uDCC5";
      trigger.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        openPopoverFor(input, wrap);
      });
      wrap.appendChild(trigger);

      input.addEventListener("click", (e) => {
        // On Desktop WebView2 (or clicking the calendar icon zone on right), open our dark popover cleanly
        const rect = input.getBoundingClientRect();
        const clickedIconZone = e.clientX >= rect.right - 36;
        if (clickedIconZone || window.pywebview) {
          e.preventDefault();
          openPopoverFor(input, wrap);
        }
      });
    }
  }

  // --- Initial Boot ---
  initUniversalDatePickers();
  populateFormFromState();
  renderMoviesList();
  scheduleRender();
  checkAuthAndBoot();
})();
