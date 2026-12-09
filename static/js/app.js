/**
 * CineSchedule Studio — Application Controller
 */

(() => {
  const STORAGE_KEY = "cineschedule_state_v1";
  const TMDB_LOCAL_KEY = "cineschedule_tmdb_key";
  const ACTIVE_TEMPLATE_KEY = "cineschedule_active_template";

  const QUICK_TIMES = ["10:00 AM", "1:15 PM", "4:30 PM", "7:30 PM", "10:15 PM"];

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
        dateText: "",
        fontFamily: "Cinzel",
        fontSize: 42,
        letterSpacing: 1,
        subtitleFontFamily: "Plus Jakarta Sans",
        subtitleFontStyle: "600",
        subtitleFontSize: 16,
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
        bgImageDataUrl: "",
        bgImageName: "",
      },
      exportOptions: {
        format: "png",
        scale: 1,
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
  let activePosterModalUid = null;
  let renderRafId = null;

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

  function scheduleRender() {
    saveStateToLocal();
    updatePreviewSummary();
    if (renderRafId) cancelAnimationFrame(renderRafId);
    renderRafId = requestAnimationFrame(async () => {
      await window.CineRenderer.renderScheduleCanvas(els.canvas, state, { scale: 1 });
    });
  }

  function updatePreviewSummary() {
    const activeCount = state.movies.filter((m) => m.visible !== false).length;
    const scale = Number(state.exportOptions.scale) || 1;
    els.previewResolutionLabel.textContent = `${1080 * scale} × ${1350 * scale} px`;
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
    return headers;
  }

  async function refreshConfigStatus() {
    try {
      const resp = await fetch("/api/config");
      const data = await resp.json();
      hasServerKey = Boolean(data.hasServerKey);
    } catch (_) {
      hasServerKey = false;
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
      const resp = await fetch("/api/config", {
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
  function showTmdbNotice(message, withKeyButton = false) {
    els.tmdbNotice.innerHTML = "";
    const span = document.createElement("span");
    span.textContent = message;
    els.tmdbNotice.appendChild(span);
    if (withKeyButton) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-link";
      btn.style.marginLeft = "8px";
      btn.textContent = "Configure TMDB Key";
      btn.addEventListener("click", () => document.getElementById("btnTmdbConfig").click());
      els.tmdbNotice.appendChild(btn);
    }
    els.tmdbNotice.classList.remove("hidden");
  }

  function renderTmdbSearchResults(results) {
    els.tmdbResults.innerHTML = "";
    if (!results.length) {
      els.tmdbResults.classList.add("hidden");
      showTmdbNotice("No movies matched your search. You can still use '+ Custom Movie' and upload any poster.");
      return;
    }
    els.tmdbNotice.classList.add("hidden");
    els.tmdbResults.classList.remove("hidden");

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

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "btn btn-secondary btn-xs";
      addBtn.textContent = "+ Add";
      addBtn.addEventListener("click", () => addTmdbMovie(item, addBtn));
      row.appendChild(addBtn);

      els.tmdbResults.appendChild(row);
    }
  }

  async function runTmdbSearch() {
    const q = els.tmdbSearchInput.value.trim();
    if (!q) {
      els.tmdbResults.classList.add("hidden");
      els.tmdbNotice.classList.add("hidden");
      return;
    }
    showTmdbNotice("Searching TMDB...");
    try {
      const resp = await fetch(`/api/tmdb/search?query=${encodeURIComponent(q)}`, {
        headers: getApiHeaders(),
      });
      const data = await resp.json();
      if (!resp.ok) {
        if (data.code === "NO_API_KEY") {
          showTmdbNotice("TMDB API key is required for search.", true);
          els.tmdbResults.classList.add("hidden");
          return;
        }
        throw new Error(data.error || "Search failed");
      }
      renderTmdbSearchResults(data.results || []);
    } catch (err) {
      showTmdbNotice(err.message);
    }
  }

  async function loadNowPlaying() {
    showTmdbNotice("Loading Now Playing movies from TMDB...");
    try {
      const resp = await fetch("/api/tmdb/now-playing", { headers: getApiHeaders() });
      const data = await resp.json();
      if (!resp.ok) {
        if (data.code === "NO_API_KEY") {
          showTmdbNotice("TMDB API key is required to browse Now Playing.", true);
          return;
        }
        throw new Error(data.error || "Could not load Now Playing");
      }
      renderTmdbSearchResults(data.results || []);
    } catch (err) {
      showTmdbNotice(err.message);
    }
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
    const showTagEl = document.getElementById("defaultShowTag");
    const showTag = showTagEl ? showTagEl.value : "";
    return {
      format: formatEl ? formatEl.value : "2D",
      languageChoice: langEl ? langEl.value : "auto",
      isDciFlat: flatEl ? flatEl.checked : false,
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
      visible: true,
    };
    state.movies.push(movie);
    renderMoviesList();
    scheduleRender();
    showToast(`Added "${movie.title}"`);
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
      const formatOptions = ["2D", "3D", "IMAX 2D", "IMAX 3D", "4DX 2D", "4DX 3D"];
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

      const currentShowTag = window.CineRenderer.resolveMovieShowTag(movie);
      const showTagSelect = document.createElement("select");
      showTagSelect.className = `select select-xs show-tag-select${currentShowTag ? " is-active" : ""}`;
      showTagSelect.title = "Select optional show badge (Premiere, Special, or Fans Show)";
      for (const [val, label] of [
        ["", "Show Tag: None"],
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

      flagsRow.append(flatLabel, showTagSelect);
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

      posterActions.append(fileInput, uploadBtn);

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
      if (currentLayout === "poster_fade_rows" || currentLayout === "poster_fade_grid") {
        const defaultFocusY = currentLayout === "poster_fade_grid" ? 18 : 22;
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

      // Show Timings Section
      const timingsSec = document.createElement("div");
      timingsSec.className = "timings-section";

      const tHeader = document.createElement("div");
      tHeader.className = "timings-header";
      tHeader.innerHTML = `<span>Show Timings (${movie.timings.length})</span>`;
      if (movie.timings.length) {
        const clrBtn = document.createElement("button");
        clrBtn.type = "button";
        clrBtn.className = "btn-link";
        clrBtn.textContent = "Clear times";
        clrBtn.addEventListener("click", () => {
          movie.timings = [];
          renderMoviesList();
          scheduleRender();
        });
        tHeader.appendChild(clrBtn);
      }
      timingsSec.appendChild(tHeader);

      const chips = document.createElement("div");
      chips.className = "timing-chips";
      movie.timings.forEach((timeStr, tIdx) => {
        const chip = document.createElement("span");
        chip.className = "timing-chip";
        const label = document.createElement("span");
        label.textContent = timeStr;
        const rm = document.createElement("button");
        rm.type = "button";
        rm.title = "Remove timing";
        rm.textContent = "✕";
        rm.addEventListener("click", () => {
          movie.timings.splice(tIdx, 1);
          renderMoviesList();
          scheduleRender();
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
        movie.timings.push(cleaned);
        renderMoviesList();
        scheduleRender();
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

      card.appendChild(timingsSec);
      container.appendChild(card);
    });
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
    document.getElementById("scheduleDateText").value = state.header.dateText || "";
    setSelectValueWithFallback(
      "headerFontFamily",
      state.header.fontFamily || state.design.fontFamily || "Cinzel",
      "Cinzel"
    );
    document.getElementById("headerFontSize").value = state.header.fontSize ?? 42;
    document.getElementById("headerFontSizeVal").textContent = state.header.fontSize ?? 42;
    document.getElementById("headerLetterSpacing").value = state.header.letterSpacing ?? 1;
    document.getElementById("headerLetterSpacingVal").textContent = state.header.letterSpacing ?? 1;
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

    document.getElementById("exportFormat").value = state.exportOptions.format;
    document.getElementById("exportScale").value = String(state.exportOptions.scale);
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
    state.header.dateText = "";
    document.getElementById("scheduleFromDate").value = today;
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
  bindInput("layoutMode", "change", (el) => {
    state.design.layoutMode = el.value;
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
  bindInput("highlightPoster", "change", (el) => { state.design.highlightPoster = el.checked; });
  bindInput("showMetaBadges", "change", (el) => { state.design.showMetaBadges = el.checked; });
  bindInput("showCinemaGrain", "change", (el) => { state.design.showCinemaGrain = el.checked; });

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

  // --- Export 4:5 PNG / JPG ---
  async function exportScheduleImage(formatOverride = null) {
    const format = formatOverride || state.exportOptions.format || "png";
    const scale = Number(state.exportOptions.scale) || 1;
    const quality = Math.max(0.7, Math.min(1, (Number(state.exportOptions.jpgQuality) || 94) / 100));
    const baseName = (state.exportOptions.filename || "movie-schedule-4x5")
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "movie-schedule-4x5";
    const ext = format === "jpeg" ? "jpg" : "png";
    const mime = format === "jpeg" ? "image/jpeg" : "image/png";

    const offscreen = document.createElement("canvas");
    await window.CineRenderer.renderScheduleCanvas(offscreen, state, { scale });

    offscreen.toBlob(
      (blob) => {
        if (!blob) {
          showToast("Export failed — could not encode image");
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${baseName}.${ext}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast(`Downloaded ${baseName}.${ext} (${1080 * scale}×${1350 * scale} 4:5)`);
      },
      mime,
      format === "jpeg" ? quality : undefined
    );
  }

  document.getElementById("btnQuickExportPng").addEventListener("click", () => exportScheduleImage("png"));
  document.getElementById("btnQuickExportJpg").addEventListener("click", () => exportScheduleImage("jpeg"));
  document.getElementById("btnExportMain").addEventListener("click", () => exportScheduleImage());

  // --- Presets & Templates Management ---
  let templatesCache = [];
  let presetsCache = [];

  function isDefaultSelectionKey(val) {
    return !val || val === "__default__" || val === "__user_default__";
  }

  function getSelectedPresetKey() {
    return document.getElementById("topTemplateSelect")?.value || localStorage.getItem(ACTIVE_TEMPLATE_KEY) || "";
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
  }

  async function saveStateToTarget(targetKey) {
    const uploadPayload = await compactStateImagesForUpload(state);

    if (targetKey.startsWith("preset:")) {
      const presetId = targetKey.slice("preset:".length);
      const preset = presetsCache.find((p) => p.id === presetId);
      if (!preset) {
        throw new Error("Selected preset could not be found");
      }
      const resp = await fetch("/api/presets", {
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
      showToast(`Saved changes to "${preset.name}"`);
      return true;
    }

    if (!isDefaultSelectionKey(targetKey)) {
      const resp = await fetch("/api/templates", {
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
      localStorage.setItem(ACTIVE_TEMPLATE_KEY, saved.filename);
      populateTopTemplateSelect(templatesCache, presetsCache, saved.filename);
      renderTemplatesFolderList(templatesCache);
      showToast(`Saved changes to "${saved.name || saved.filename}"`);
      return true;
    }

    return false;
  }

  async function loadPresetsList() {
    const listEl = document.getElementById("presetsList");
    listEl.innerHTML = `<p class="muted small">Loading presets...</p>`;
    try {
      const resp = await fetch("/api/presets");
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
      loadBtn.addEventListener("click", () => {
        localStorage.setItem(ACTIVE_TEMPLATE_KEY, presetKey);
        applyTemplateData(preset.data);
        populateTopTemplateSelect(templatesCache, presetsCache, presetKey);
        closeModal("presetsModal");
        showToast(`Loaded preset "${preset.name}"`);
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
        const resp = await fetch(`/api/presets/${encodeURIComponent(preset.id)}`, { method: "DELETE" });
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
      const currentKey = getSelectedPresetKey();
      const [tplResp, presetResp] = await Promise.all([
        fetch("/api/templates", { cache: "no-store" }),
        fetch("/api/presets", { cache: "no-store" }),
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
          applyTemplateData(freshPreset.data);
          showToast(`Refreshed "${freshPreset.name}" from server`);
        }
      } else {
        const resp = await fetch(`/api/templates/${encodeURIComponent(targetKey)}`, { cache: "no-store" });
        const loaded = await resp.json();
        if (!resp.ok) throw new Error(loaded.error || "Could not load template");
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
      const resp = await fetch("/api/presets", {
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
      showToast(`Saved preset "${name}"`);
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
        const resp = await fetch(`/api/templates/${encodeURIComponent(tpl.filename)}`, { method: "DELETE" });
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
      const resp = await fetch("/api/templates");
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
          const resp = await fetch("/api/presets", { cache: "no-store" });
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
      applyTemplateData(preset.data);
      document.getElementById("topTemplateSelect").value = filename;
      updateSaveChangesButtonState();
      if (!silent) showToast(`Loaded preset "${preset.name}"`);
      return;
    }
    try {
      const resp = await fetch(`/api/templates/${encodeURIComponent(filename)}`, { cache: "no-store" });
      if (resp.status === 401) {
        showLockGate();
        return;
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not load template");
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
        fetch("/api/templates").then((r) => r.json()),
        fetch("/api/presets").then((r) => r.json()),
      ]);
      const data = tplRes.status === "fulfilled" ? tplRes.value : { templates: [], firstTemplate: null };
      const presetData = presetRes.status === "fulfilled" ? presetRes.value : { presets: [] };
      const templates = data.templates || [];
      const presets = presetData.presets || [];
      templatesCache = templates;
      presetsCache = presets;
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
        applyTemplateData(presets[0].data);
      } else {
        localStorage.removeItem(ACTIVE_TEMPLATE_KEY);
        populateTopTemplateSelect(templates, presets, "");
      }
    } catch (_) {
      // Keep built-in default on network error
    }
  }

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
      const resp = await fetch("/api/templates", {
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
      localStorage.setItem(ACTIVE_TEMPLATE_KEY, saved.filename);
      populateTopTemplateSelect(templates, presetsCache, saved.filename);
      renderTemplatesFolderList(templates);
      applyTemplateData(saved.data);
      closeModal("presetsModal");
      showToast(`Saved "${saved.filename}" to template/ and loaded it`);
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
      const resp = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: rawName, data: uploadPayload }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not save template");
      nameInput.value = "";
      const saved = data.template;
      const templates = data.templates || [];
      localStorage.setItem(ACTIVE_TEMPLATE_KEY, saved.filename);
      populateTopTemplateSelect(templates, presetsCache, saved.filename);
      renderTemplatesFolderList(templates);
      showToast(`Saved to template/${saved.filename}`);
    } catch (err) {
      showToast(err.message);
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
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${theaterSlug}-preset.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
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

  // --- Direct Mouse Drag inside Fade Poster Frames on Canvas Preview ---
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
      if (layout !== "poster_fade_rows" && layout !== "poster_fade_grid") return null;
      const zones = window.CineRenderer.getFadePosterZones ? window.CineRenderer.getFadePosterZones() : [];
      for (const z of zones) {
        if (pt.x >= z.x && pt.x <= z.x + z.w && pt.y >= z.y && pt.y <= z.y + z.h) {
          return z;
        }
      }
      return null;
    }

    els.canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const pt = toLogicalPoint(e.clientX, e.clientY);
      if (!pt) return;
      const zone = findFadeZoneAt(pt);
      if (!zone) return;
      const movie = state.movies.find((m) => m.uid === zone.uid);
      if (!movie) return;

      const curX = Number.isFinite(Number(movie.posterFocusX)) ? Number(movie.posterFocusX) : 50;
      const curY = Number.isFinite(Number(movie.posterFocusY)) ? Number(movie.posterFocusY) : zone.defaultY;
      activeDrag = {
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
      if (e.pointerType !== "mouse") return;
      if (!activeDrag) {
        const pt = toLogicalPoint(e.clientX, e.clientY);
        els.canvas.style.cursor = pt && findFadeZoneAt(pt) ? "grab" : "";
        return;
      }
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

    function endCanvasDrag(e) {
      if (!activeDrag) return;
      activeDrag = null;
      els.canvas.style.cursor = "";
      if (els.canvas.releasePointerCapture) {
        try { els.canvas.releasePointerCapture(e.pointerId); } catch (_) {}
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
  const authFormEl = document.getElementById("authLoginForm");
  const authPassInput = document.getElementById("authPasswordInput");
  const authTogglePassBtn = document.getElementById("btnToggleAuthPass");
  const authErrorEl = document.getElementById("authErrorMsg");
  const authUnlockBtn = document.getElementById("btnAuthUnlock");
  const btnLockApp = document.getElementById("btnLockApp");
  let serverDataLoadedAfterAuth = false;

  function showLockGate() {
    appShellEl.classList.add("is-locked");
    authOverlayEl.classList.remove("hidden");
    authErrorEl.classList.add("hidden");
    authErrorEl.textContent = "";
    setTimeout(() => authPassInput.focus(), 40);
  }

  function unlockStudio(passwordRequired) {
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
      refreshConfigStatus();
      initTemplatesFromServer();
    }
  }

  async function checkAuthAndBoot() {
    try {
      const resp = await fetch("/api/auth/status");
      if (!resp.ok) {
        unlockStudio(false);
        return;
      }
      const data = await resp.json();
      if (!data.passwordRequired || data.authenticated) {
        unlockStudio(Boolean(data.passwordRequired));
      } else {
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
        const resp = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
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
        unlockStudio(Boolean(data.passwordRequired));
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
        await fetch("/api/auth/logout", { method: "POST" });
      } catch (_) {}
      serverDataLoadedAfterAuth = false;
      showLockGate();
    });
  }

  // --- Initial Boot ---
  populateFormFromState();
  renderMoviesList();
  scheduleRender();
  checkAuthAndBoot();
})();
