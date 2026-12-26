/**
 * CineSchedule 4:5 Canvas Renderer
 * Draws the complete theater movie schedule at exact 4:5 aspect ratio (1080 x 1350 logical px, 2160 x 2700 2x base canvas).
 */

window.CineRenderer = (() => {
  const BASE_WIDTH = 1080;
  const BASE_HEIGHT = 1350;
  const BASE_SCALE = 2;

  const LANGUAGE_NAMES = {
    EN: "English",
    TA: "Tamil",
    TE: "Telugu",
    HI: "Hindi",
    ML: "Malayalam",
    KN: "Kannada",
    MR: "Marathi",
    BN: "Bengali",
    PA: "Punjabi",
    GU: "Gujarati",
    OR: "Odia",
    UR: "Urdu",
    JA: "Japanese",
    JP: "Japanese",
    KO: "Korean",
    ZH: "Chinese",
    CN: "Cantonese",
    ES: "Spanish",
    FR: "French",
    DE: "German",
    IT: "Italian",
    PT: "Portuguese",
    RU: "Russian",
    AR: "Arabic",
    TH: "Thai",
    ID: "Indonesian",
  };

  const THEMES = {
    midnight: {
      bg: "#0b0e17",
      bgSecondary: "#141a2b",
      card: "#131926",
      cardBorder: "rgba(255, 255, 255, 0.10)",
      accent: "#e8b85a",
      accentInk: "#151107",
      text: "#f5f7fb",
      muted: "#a5b0c4",
      pillSoftBg: "rgba(232, 184, 90, 0.16)",
      pillSoftBorder: "rgba(232, 184, 90, 0.44)",
      divider: "rgba(255, 255, 255, 0.12)",
      isLight: false,
    },
    editorial: {
      bg: "#f5f2eb",
      bgSecondary: "#ebe5d8",
      card: "#ffffff",
      cardBorder: "rgba(20, 20, 20, 0.11)",
      accent: "#b8432e",
      accentInk: "#ffffff",
      text: "#161616",
      muted: "#575550",
      pillSoftBg: "rgba(184, 67, 46, 0.11)",
      pillSoftBorder: "rgba(184, 67, 46, 0.34)",
      divider: "rgba(20, 20, 20, 0.14)",
      isLight: true,
    },
    neon: {
      bg: "#090c18",
      bgSecondary: "#131833",
      card: "#101528",
      cardBorder: "rgba(56, 189, 248, 0.20)",
      accent: "#ff3b6b",
      accentInk: "#ffffff",
      text: "#f8fafc",
      muted: "#94a3b8",
      pillSoftBg: "rgba(255, 59, 107, 0.17)",
      pillSoftBorder: "rgba(255, 59, 107, 0.48)",
      divider: "rgba(148, 163, 184, 0.18)",
      isLight: false,
    },
    velvet: {
      bg: "#16080f",
      bgSecondary: "#2a0e1b",
      card: "#210c16",
      cardBorder: "rgba(242, 213, 155, 0.18)",
      accent: "#f2d59b",
      accentInk: "#1d0912",
      text: "#fcf7ee",
      muted: "#ccb0bc",
      pillSoftBg: "rgba(242, 213, 155, 0.15)",
      pillSoftBorder: "rgba(242, 213, 155, 0.40)",
      divider: "rgba(242, 213, 155, 0.16)",
      isLight: false,
    },
    crimson_marquee: {
      bg: "#36070a",
      bgSecondary: "#610f15",
      card: "#0a0b0e",
      cardBorder: "rgba(255, 255, 255, 0.14)",
      accent: "#f5c451",
      accentInk: "#170506",
      text: "#ffffff",
      muted: "#e2cfd1",
      pillSoftBg: "rgba(255, 255, 255, 0.08)",
      pillSoftBorder: "rgba(255, 255, 255, 0.24)",
      divider: "rgba(255, 255, 255, 0.14)",
      isLight: false,
    },
    grand_navy: {
      bg: "#090d1a",
      bgSecondary: "#141f3d",
      card: "#11182b",
      cardBorder: "rgba(56, 189, 248, 0.20)",
      accent: "#38bdf8",
      accentInk: "#07111f",
      text: "#ffffff",
      muted: "#cbd5e1",
      pillSoftBg: "rgba(56, 189, 248, 0.14)",
      pillSoftBorder: "rgba(56, 189, 248, 0.42)",
      divider: "rgba(255, 255, 255, 0.14)",
      isLight: false,
    },
    royal_violet: {
      bg: "#260959",
      bgSecondary: "#451396",
      card: "#4a1b96",
      cardBorder: "rgba(255, 255, 255, 0.16)",
      accent: "#facc15",
      accentInk: "#1b073b",
      text: "#ffffff",
      muted: "#e2d4f8",
      pillSoftBg: "rgba(250, 204, 21, 0.16)",
      pillSoftBorder: "rgba(250, 204, 21, 0.44)",
      divider: "rgba(255, 255, 255, 0.16)",
      isLight: false,
    },
  };

  const imagePromiseCache = new Map();

  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    if (imagePromiseCache.has(src)) {
      return imagePromiseCache.get(src);
    }
    const promise = new Promise((resolve) => {
      const img = new Image();
      if (!src.startsWith("data:") && !src.startsWith("blob:")) {
        img.crossOrigin = "anonymous";
      }
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    imagePromiseCache.set(src, promise);
    if (imagePromiseCache.size > 150) {
      const firstKey = imagePromiseCache.keys().next().value;
      imagePromiseCache.delete(firstKey);
    }
    return promise;
  }

  function formatLanguageFull(raw) {
    const cleaned = String(raw || "").trim();
    if (!cleaned) return "";
    return cleaned
      .split("/")
      .map((part) => {
        const p = part.trim();
        const upper = p.toUpperCase();
        return LANGUAGE_NAMES[upper] || p;
      })
      .join(" / ");
  }

  function hexToRgb(hex) {
    const clean = (hex || "#000000").replace("#", "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    const num = parseInt(full, 16);
    if (Number.isNaN(num)) return { r: 0, g: 0, b: 0 };
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function isColorLight(hex) {
    const { r, g, b } = hexToRgb(hex);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.56;
  }

  function rgba(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function resolvePalette(design) {
    if (design.theme !== "custom" && THEMES[design.theme]) {
      return THEMES[design.theme];
    }
    const colors = design.customColors || {};
    const bg = colors.bg || "#0b0e17";
    const card = colors.card || "#141928";
    const accent = colors.accent || "#e8b85a";
    const text = colors.text || "#f5f7fa";
    const lightBg = isColorLight(bg);
    return {
      bg,
      bgSecondary: rgba(accent, 0.14),
      card,
      cardBorder: rgba(text, 0.12),
      accent,
      accentInk: isColorLight(accent) ? "#111111" : "#ffffff",
      text,
      muted: rgba(text, 0.72),
      pillSoftBg: rgba(accent, 0.16),
      pillSoftBorder: rgba(accent, 0.42),
      divider: rgba(text, 0.14),
      isLight: lightBg,
    };
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawImageCover(ctx, img, x, y, w, h, radius = 0) {
    ctx.save();
    if (radius > 0) {
      roundedRectPath(ctx, x, y, w, h, radius);
      ctx.clip();
    } else {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
    }

    const imgRatio = img.width / img.height;
    const boxRatio = w / h;
    let drawW = w;
    let drawH = h;
    let drawX = x;
    let drawY = y;

    if (imgRatio > boxRatio) {
      drawH = h;
      drawW = h * imgRatio;
      drawX = x - (drawW - w) / 2;
    } else {
      drawW = w;
      drawH = w / imgRatio;
      drawY = y - (drawH - h) / 2;
    }
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  function drawImageContain(ctx, img, x, y, w, h) {
    const imgRatio = img.width / img.height;
    const boxRatio = w / h;
    let drawW = w;
    let drawH = h;
    if (imgRatio > boxRatio) {
      drawH = w / imgRatio;
    } else {
      drawW = h * imgRatio;
    }
    const drawX = x + (w - drawW) / 2;
    const drawY = y + (h - drawH) / 2;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  }

  function drawPosterPlaceholder(ctx, x, y, w, h, radius, palette, title) {
    ctx.save();
    roundedRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
    ctx.fillStyle = palette.isLight ? "#e5e0d5" : "#1a2030";
    ctx.fill();
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const labelFont = Math.min(16, Math.max(8, Math.round(w * 0.14)));
    ctx.fillStyle = palette.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${labelFont}px "Plus Jakarta Sans", sans-serif`;
    const maxW = Math.max(12, w - 8);
    ctx.fillText("NO POSTER", x + w / 2, title ? y + h / 2 - Math.round(labelFont * 0.75) : y + h / 2, maxW);
    if (title && w >= 72) {
      ctx.font = `500 ${Math.min(12, Math.max(8, Math.round(labelFont * 0.75)))}px "Inter", sans-serif`;
      const shortTitle = (title || "").slice(0, 20);
      ctx.fillText(shortTitle, x + w / 2, y + h / 2 + Math.round(labelFont * 0.75), maxW);
    }
    ctx.restore();
  }

  const POSTER_BADGE_STYLES = {
    premiere: {
      label: "PREMIERE SHOW",
      topColor: "#ef1818",
      bottomColor: "#b80000",
      glowColor: "rgba(239, 24, 24, 0.55)",
      textColor: "#ffffff",
      borderWidth: 1.5,
      borderColor: "rgba(255, 255, 255, 0.85)",
    },
    special: {
      label: "SPECIAL SHOW",
      topColor: "#9333ea",
      bottomColor: "#6b21a8",
      glowColor: "rgba(147, 51, 234, 0.55)",
      textColor: "#ffffff",
      borderWidth: 1.5,
      borderColor: "rgba(255, 255, 255, 0.85)",
    },
    fans: {
      label: "FANS SHOW",
      topColor: "#ff6b00",
      bottomColor: "#c83200",
      glowColor: "rgba(255, 107, 0, 0.55)",
      textColor: "#ffffff",
      borderWidth: 1.5,
      borderColor: "rgba(255, 255, 255, 0.85)",
    },
    new: {
      label: "NEW",
      topColor: "#ff1f2d",
      bottomColor: "#b8000c",
      glowColor: "rgba(255, 31, 45, 0.6)",
      textColor: "#ffffff",
      borderWidth: 1.5,
      borderColor: "rgba(255, 255, 255, 0.88)",
    },
    flatRatio: {
      label: "FLAT RATIO",
      topColor: "#fff033",
      bottomColor: "#ffca00",
      glowColor: "rgba(255, 224, 0, 0.55)",
      textColor: "#111111",
      borderWidth: 1.6,
      borderColor: "rgba(255, 255, 255, 0.88)",
    },
    threeD: {
      label: "3D",
      topColor: "#0ea5e9",
      bottomColor: "#0369a1",
      glowColor: "rgba(14, 165, 233, 0.55)",
      textColor: "#ffffff",
      borderWidth: 1.6,
      borderColor: "rgba(255, 255, 255, 0.88)",
    },
    ms_infvsn_2d: {
      label: "MS INFVSN 2D",
      topColor: "#14b8a6",
      bottomColor: "#0f766e",
      glowColor: "rgba(20, 184, 166, 0.58)",
      textColor: "#ffffff",
      borderWidth: 1.5,
      borderColor: "rgba(255, 255, 255, 0.88)",
    },
    ms_infvsn_3d: {
      label: "MS INFVSN 3D",
      topColor: "#06b6d4",
      bottomColor: "#0369a1",
      glowColor: "rgba(6, 182, 212, 0.58)",
      textColor: "#ffffff",
      borderWidth: 1.5,
      borderColor: "rgba(255, 255, 255, 0.88)",
    },
  };

  let activeRenderDesign = null;

  function resolveMovieShowTag(movie) {
    const tag = String(movie?.showTag || "").trim().toLowerCase();
    if (tag === "new" || tag === "premiere" || tag === "special" || tag === "fans") {
      return tag;
    }
    if (tag === "ms_infvsn_3d") {
      const fmtUpper = String(movie?.format || "").trim().toUpperCase();
      return fmtUpper.includes("INFVSN") ? "" : tag;
    }
    return movie?.isPremiereShow ? "premiere" : "";
  }

  function isMovie3D(movie) {
    return /\b3D\b/i.test(String(movie?.format || ""));
  }

  function lightenHexColor(hex, ratio = 0.24) {
    const { r, g, b } = hexToRgb(hex || "#0ea5e9");
    const lr = Math.min(255, Math.round(r + (255 - r) * ratio));
    const lg = Math.min(255, Math.round(g + (255 - g) * ratio));
    const lb = Math.min(255, Math.round(b + (255 - b) * ratio));
    return `rgb(${lr}, ${lg}, ${lb})`;
  }

  function buildTopRightFormatStyle(label, design) {
    const upper = String(label || "").trim().toUpperCase();
    const customBg = String(design?.formatTagBgColor || "").trim();
    const customText = String(design?.formatTagTextColor || "").trim();
    if (customBg) {
      return {
        label: upper,
        topColor: lightenHexColor(customBg, 0.22),
        bottomColor: customBg,
        glowColor: rgba(customBg, 0.56),
        textColor: customText || "#ffffff",
        borderWidth: 1.5,
        borderColor: "rgba(255, 255, 255, 0.88)",
      };
    }
    let preset;
    if (upper === "DCI-FLAT" || upper === "FLAT RATIO") {
      preset = { ...POSTER_BADGE_STYLES.flatRatio, label: "DCI-FLAT" };
    } else if (upper === "MS INFVSN 2D") {
      preset = { ...POSTER_BADGE_STYLES.ms_infvsn_2d };
    } else if (upper === "MS INFVSN 3D") {
      preset = { ...POSTER_BADGE_STYLES.ms_infvsn_3d };
    } else if (upper === "3D") {
      preset = { ...POSTER_BADGE_STYLES.threeD };
    } else {
      preset = {
        label: upper,
        topColor: "#6366f1",
        bottomColor: "#4338ca",
        glowColor: "rgba(99, 102, 241, 0.55)",
        textColor: "#ffffff",
        borderWidth: 1.5,
        borderColor: "rgba(255, 255, 255, 0.88)",
      };
    }
    if (customText) {
      preset.textColor = customText;
    }
    return preset;
  }

  function measurePosterBadge(ctx, label, fontSize) {
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "Inter", sans-serif`;
    const textW = ctx.measureText(label).width;
    const padX = Math.max(8, Math.round(fontSize * 0.72));
    return {
      width: textW + padX * 2,
      height: Math.round(fontSize * 1.75),
    };
  }

  function drawPosterBadgeAt(ctx, bx, by, badgeW, badgeH, style, fontSize) {
    ctx.save();
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "Inter", sans-serif`;

    ctx.shadowColor = style.glowColor;
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 2;

    const badgeGrad = ctx.createLinearGradient(bx, by, bx, by + badgeH);
    badgeGrad.addColorStop(0, style.topColor);
    badgeGrad.addColorStop(1, style.bottomColor);

    roundedRectPath(ctx, bx, by, badgeW, badgeH, Math.min(8, badgeH * 0.35));
    ctx.fillStyle = badgeGrad;
    ctx.fill();

    ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.lineWidth = style.borderWidth;
    ctx.strokeStyle = style.borderColor;
    ctx.stroke();

    ctx.shadowColor = "transparent";
    ctx.fillStyle = style.textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(style.label, bx + badgeW / 2, by + badgeH / 2 + 0.5);
    ctx.restore();
  }

  function drawShowTagBadge(ctx, movie, x, y, w, h) {
    const tag = resolveMovieShowTag(movie);
    const style = tag ? POSTER_BADGE_STYLES[tag] : null;
    if (!style) return null;
    const fontSize = Math.max(10, Math.min(15.5, Math.round(w * 0.052)));
    const margin = Math.max(7, Math.round(w * 0.038));

    ctx.save();
    const { width: badgeW, height: badgeH } = measurePosterBadge(ctx, style.label, fontSize);
    ctx.restore();

    const bx = x + margin;
    const by = y + margin;
    drawPosterBadgeAt(ctx, bx, by, badgeW, badgeH, style, fontSize);
    return { rightX: bx + badgeW, bottomY: by + badgeH };
  }

  function drawTopRightPosterBadges(ctx, movie, x, y, w, h, leftOccupied = null, designOverride = null) {
    const design = designOverride || activeRenderDesign || {};
    const fmtRaw = String(movie?.format || "2D").trim();
    const fmtUpper = fmtRaw.toUpperCase();
    const styles = [];

    // When 2D is selected, show no special format tag; any other format renders if enabled.
    const allowFormatTag = design?.showFormatTag !== false && Boolean(movie?.showFormatTag);
    if (allowFormatTag && fmtRaw && fmtUpper !== "2D") {
      styles.push(buildTopRightFormatStyle(fmtUpper, design));
    }
    if (movie?.isDciFlat || movie?.isFlatRatio) {
      styles.push(POSTER_BADGE_STYLES.flatRatio);
    }
    if (!styles.length) return;

    const fontSize = Math.max(10.5, Math.min(16, Math.round(w * 0.056)));
    const margin = Math.max(7, Math.round(w * 0.038));
    const gap = Math.max(5, Math.round(fontSize * 0.4));

    ctx.save();
    const measured = styles.map((style) => ({
      style,
      ...measurePosterBadge(ctx, style.label, fontSize),
    }));
    ctx.restore();

    const totalRowW = measured.reduce((sum, item) => sum + item.width, 0) + gap * (measured.length - 1);
    const maxRowW = Math.max(0, w - margin * 2);
    let rowY = y + margin;

    if (leftOccupied && x + w - margin - totalRowW < leftOccupied.rightX + gap) {
      rowY = leftOccupied.bottomY + gap;
    }

    if (totalRowW <= maxRowW || measured.length === 1) {
      let curRight = x + w - margin;
      for (let i = measured.length - 1; i >= 0; i -= 1) {
        const item = measured[i];
        const bx = curRight - item.width;
        drawPosterBadgeAt(ctx, bx, rowY, item.width, item.height, item.style, fontSize);
        curRight = bx - gap;
      }
      return;
    }

    // Fallback for ultra-narrow posters: stack right-aligned so badges never clip outside poster bounds
    let curY = rowY;
    for (let i = measured.length - 1; i >= 0; i -= 1) {
      const item = measured[i];
      const bx = x + w - margin - item.width;
      drawPosterBadgeAt(ctx, bx, curY, item.width, item.height, item.style, fontSize);
      curY += item.height + gap;
    }
  }

  function drawPosterCornerBadges(ctx, movie, x, y, w, h) {
    const leftOccupied = drawShowTagBadge(ctx, movie, x, y, w, h);
    drawTopRightPosterBadges(ctx, movie, x, y, w, h, leftOccupied);
  }

  function drawMoviePoster(ctx, img, movie, x, y, w, h, radius, state, palette) {
    const highlight = state.design?.highlightPoster !== false;

    if (highlight) {
      ctx.save();
      // Subtle ambient accent halo + deep elevation shadow
      ctx.shadowColor = palette.isLight ? "rgba(0, 0, 0, 0.28)" : "rgba(0, 0, 0, 0.78)";
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 10;
      roundedRectPath(ctx, x, y, w, h, radius);
      ctx.fillStyle = palette.bg;
      ctx.fill();
      ctx.restore();
    }

    if (img) {
      drawImageCover(ctx, img, x, y, w, h, radius);
    } else {
      drawPosterPlaceholder(ctx, x, y, w, h, radius, palette, movie.title);
    }

    if (highlight) {
      ctx.save();
      roundedRectPath(ctx, x, y, w, h, radius);
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(palette.accent, palette.isLight ? 0.55 : 0.45);
      ctx.stroke();
      ctx.restore();
    }

    drawPosterCornerBadges(ctx, movie, x, y, w, h);
  }

  function drawCardBackdrop(ctx, img, cardX, cardY, cardW, cardH, radius, palette) {
    if (!img) return;
    ctx.save();
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.clip();
    ctx.globalAlpha = palette.isLight ? 0.08 : 0.14;
    drawImageCover(ctx, img, cardX, cardY, cardW, cardH, 0);
    ctx.globalAlpha = 1;
    const grad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    grad.addColorStop(0, rgba(palette.card, 0.55));
    grad.addColorStop(0.65, rgba(palette.card, 0.85));
    grad.addColorStop(1, rgba(palette.card, 0.96));
    ctx.fillStyle = grad;
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.restore();
  }

  function wrapLines(ctx, text, maxWidth, maxLines = 2) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [""];
    const lines = [];
    let current = words[0];

    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length === maxLines) break;
      }
    }
    if (lines.length < maxLines) {
      lines.push(current);
    } else if (words.length > 0) {
      let last = lines[maxLines - 1];
      while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      if (words.join(" ") !== lines.join(" ")) {
        lines[maxLines - 1] = `${last.trimEnd()}…`;
      }
    }
    return lines;
  }

  const HEADER_FONT_META = {
    "Anton": { weight: 400, condensed: true, serif: false },
    "Bebas Neue": { weight: 400, condensed: true, serif: false },
    "Oswald": { weight: 700, condensed: true, serif: false },
    "Barlow Condensed": { weight: 800, condensed: true, serif: false },
    "Big Shoulders Display": { weight: 800, condensed: true, serif: false },
    "Passion One": { weight: 900, condensed: true, serif: false },
    "Teko": { weight: 700, condensed: true, serif: false },
    "Staatliches": { weight: 400, condensed: true, serif: false },
    "Archivo Black": { weight: 400, condensed: false, serif: false },
    "Montserrat": { weight: 900, condensed: false, serif: false },
    "Poppins": { weight: 800, condensed: false, serif: false },
    "Kanit": { weight: 800, condensed: false, serif: false },
    "Rubik": { weight: 800, condensed: false, serif: false },
    "Unbounded": { weight: 800, condensed: false, serif: false },
    "Syne": { weight: 800, condensed: false, serif: false },
    "Russo One": { weight: 400, condensed: false, serif: false },
    "Black Ops One": { weight: 400, condensed: false, serif: false },
    "Bungee": { weight: 400, condensed: false, serif: false },
    "Cinzel": { weight: 800, condensed: false, serif: true },
    "Alfa Slab One": { weight: 400, condensed: false, serif: true },
  };

  function resolveHeaderFontName(header, design) {
    return header?.fontFamily || design?.fontFamily || "Cinzel";
  }

  function isCondensedFont(fontName) {
    const meta = HEADER_FONT_META[fontName];
    if (meta) return meta.condensed;
    return fontName === "Bebas Neue" || fontName === "Oswald" || fontName === "Anton";
  }

  function getDisplayFont(fontName, size, weight = 700, style = "normal") {
    const meta = HEADER_FONT_META[fontName];
    const condensed = isCondensedFont(fontName);
    const serif = meta ? meta.serif : (fontName === "Cinzel" || fontName === "Playfair Display" || fontName === "Cormorant Garamond");
    const fallback = condensed
      ? "Impact, sans-serif"
      : serif
        ? 'Georgia, "Times New Roman", serif'
        : '"Plus Jakarta Sans", "Inter", sans-serif';
    const stylePrefix = style === "italic" ? `italic ${weight}` : `${weight}`;
    return `${stylePrefix} ${size}px "${fontName}", ${fallback}`;
  }

  function getHeaderFont(fontName, size) {
    const meta = HEADER_FONT_META[fontName];
    const weight = meta ? meta.weight : 800;
    return getDisplayFont(fontName, size, weight);
  }

  function getSubtitleSize(header) {
    return Math.max(10, Math.min(40, Number(header?.subtitleFontSize) || 16));
  }

  function getSubtitleFont(header) {
    const fontName = header?.subtitleFontFamily || "Plus Jakarta Sans";
    const rawStyle = String(header?.subtitleFontStyle || "600").trim();
    const isItalic = rawStyle.startsWith("italic");
    const weightMatch = rawStyle.match(/(400|500|600|700|800)/);
    const weight = weightMatch ? Number(weightMatch[1]) : 600;
    const size = getSubtitleSize(header);
    return getDisplayFont(fontName, size, weight, isItalic ? "italic" : "normal");
  }

  function measureSpacedTextWidth(ctx, text, letterSpacing = 0) {
    const str = String(text || "");
    if (!str) return 0;
    if (!letterSpacing || str.length <= 1) return ctx.measureText(str).width;
    let base = 0;
    for (let i = 0; i < str.length; i += 1) {
      base += ctx.measureText(str[i]).width;
    }
    return Math.max(0, base + letterSpacing * (str.length - 1));
  }

  function drawSpacedText(ctx, text, x, y, letterSpacing = 0, maxWidth = Infinity, align = "left") {
    const str = String(text || "");
    if (!str) return;
    if (!letterSpacing) {
      ctx.textAlign = align;
      ctx.fillText(str, x, y, maxWidth);
      return;
    }

    const totalW = measureSpacedTextWidth(ctx, str, letterSpacing);
    const scaleX = totalW > maxWidth && maxWidth > 0 ? maxWidth / totalW : 1;

    ctx.save();
    ctx.translate(x, y);
    if (scaleX < 1) ctx.scale(scaleX, 1);

    let cursorX = 0;
    if (align === "center") cursorX = -totalW / 2;
    else if (align === "right") cursorX = -totalW;

    ctx.textAlign = "left";
    for (let i = 0; i < str.length; i += 1) {
      const ch = str[i];
      ctx.fillText(ch, cursorX, 0);
      cursorX += ctx.measureText(ch).width + letterSpacing;
    }
    ctx.restore();
  }

  function measurePillRows(ctx, timings, maxWidth, fontSize, pillHeight, gapX, gapY, maxPerRow = Infinity) {
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "Inter", sans-serif`;
    const padX = fontSize <= 11 ? Math.max(6, Math.round(pillHeight * 0.34)) : Math.max(11, Math.round(pillHeight * 0.42));
    let items = timings.map((t) => {
      const label = String(t).trim();
      const textW = ctx.measureText(label).width;
      return { label, w: Math.min(maxWidth, textW + padX * 2) };
    });

    if (maxPerRow === 2 && items.length > 1) {
      const maxPairPillW = (maxWidth - gapX) / 2;
      const widest = Math.min(maxPairPillW, Math.max(...items.map((it) => it.w)));
      items = items.map((it) => ({ ...it, w: widest }));
    }

    const rows = [];
    let currentRow = [];
    let rowW = 0;

    for (const item of items) {
      const needed = currentRow.length ? gapX + item.w : item.w;
      if (currentRow.length < maxPerRow && rowW + needed <= maxWidth) {
        currentRow.push(item);
        rowW += needed;
      } else {
        if (currentRow.length) rows.push({ items: currentRow, width: rowW });
        currentRow = [item];
        rowW = item.w;
      }
    }
    if (currentRow.length) {
      rows.push({ items: currentRow, width: rowW });
    }
    const totalH = rows.length * pillHeight + Math.max(0, rows.length - 1) * gapY;
    return { rows, totalH, fontSize, pillHeight, gapX, gapY };
  }

  function computeSmartTimingLayout(ctx, timings, maxWidth, availHeight, design, maxPerRow = Infinity, maxFontOverride = Infinity) {
    const mode = design?.timingSizeMode || "auto";
    const scaleMult = Math.max(0.5, Math.min(1.9, (Number(design?.timingScale) || 105) / 100));

    let maxFont = 23;
    let minFont = 13;
    if (mode === "medium") {
      maxFont = 18;
      minFont = 12;
    } else if (mode === "large") {
      maxFont = 23;
      minFont = 15;
    } else if (mode === "xlarge") {
      maxFont = 27;
      minFont = 16;
    }

    const capFont = Number.isFinite(maxFontOverride) ? maxFontOverride : Infinity;
    const targetMaxFont = Math.min(capFont, Math.round(maxFont * scaleMult));
    const adaptiveMin = (maxWidth < 145 || availHeight < 42) ? 9 : Math.round(minFont * scaleMult);
    const targetMinFont = Math.min(targetMaxFont, adaptiveMin);
    const maxAllowedRows = maxPerRow === 2 ? Math.max(3, Math.ceil(timings.length / 2)) : maxPerRow === 1 ? Math.max(4, timings.length) : 3;

    ctx.save();
    let best = null;
    for (let f = targetMaxFont; f >= targetMinFont; f -= 1) {
      const pillH = Math.round(f * 2.05);
      const gapX = Math.max(4, Math.round(f * 0.42));
      const gapY = Math.max(4, Math.round(f * 0.38));
      const layout = measurePillRows(ctx, timings, maxWidth, f, pillH, gapX, gapY, maxPerRow);
      if (layout.totalH <= availHeight && layout.rows.length <= maxAllowedRows) {
        best = layout;
        break;
      }
    }
    if (!best) {
      const f = Math.min(capFont, Math.max(7, targetMinFont - 1));
      const pillH = Math.max(15, Math.round(f * 1.95));
      best = measurePillRows(ctx, timings, maxWidth, f, pillH, 4, 4, maxPerRow);
    }
    ctx.restore();
    return best;
  }

  function computePipeTimingLayout(ctx, timings, maxWidth, availHeight, design, maxPerRow = Infinity, maxFontOverride = Infinity) {
    const mode = design?.timingSizeMode || "auto";
    const scaleMult = Math.max(0.5, Math.min(1.9, (Number(design?.timingScale) || 105) / 100));

    let maxFont = 25;
    let minFont = 13;
    if (mode === "medium") {
      maxFont = 19;
      minFont = 12;
    } else if (mode === "large") {
      maxFont = 25;
      minFont = 15;
    } else if (mode === "xlarge") {
      maxFont = 29;
      minFont = 16;
    }

    const capFont = Number.isFinite(maxFontOverride) ? maxFontOverride : Infinity;
    const startFont = Math.min(capFont, Math.round(maxFont * scaleMult));
    const adaptiveStop = (maxWidth < 145 || availHeight < 36) ? 9 : Math.round(minFont * scaleMult);
    const stopFont = Math.min(startFont, adaptiveStop);
    const sepText = "  |  ";

    function measurePipeRows(fontSize) {
      ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "Inter", sans-serif`;
      const sepW = ctx.measureText(sepText).width;
      const lineH = Math.round(fontSize * 1.48);
      const rows = [];
      let curItems = [];
      let curW = 0;

      for (const raw of timings) {
        const label = String(raw || "").trim();
        if (!label) continue;
        const labelW = ctx.measureText(label).width;
        const needed = curItems.length ? sepW + labelW : labelW;
        if (curItems.length < maxPerRow && curW + needed <= maxWidth) {
          curItems.push({ label, w: labelW });
          curW += needed;
        } else {
          if (curItems.length) rows.push({ items: curItems, width: curW });
          curItems = [{ label, w: labelW }];
          curW = labelW;
        }
      }
      if (curItems.length) rows.push({ items: curItems, width: curW });
      const totalH = rows.length * lineH;
      return { rows, totalH, fontSize, lineH, sepW };
    }

    ctx.save();
    let best = null;
    for (let f = startFont; f >= stopFont; f -= 1) {
      const m = measurePipeRows(f);
      if (m.totalH <= availHeight + 4) {
        best = m;
        break;
      }
    }
    if (!best) {
      best = measurePipeRows(Math.min(capFont, Math.max(11, stopFont - 1)));
    }
    ctx.restore();
    return best;
  }

  function drawPipeTextTimings(ctx, timings, x, y, maxWidth, availHeight, options, design, palette) {
    const { centerAlign = false, maxPerRow = Infinity, maxFontSize = Infinity, dryRun = false } = options;
    const sepText = "  |  ";
    const best = computePipeTimingLayout(ctx, timings, maxWidth, availHeight, design, maxPerRow, maxFontSize);
    const { rows, fontSize, lineH, sepW } = best;
    if (dryRun) {
      return Math.min(availHeight, best.totalH);
    }

    ctx.save();
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "Inter", sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    let curY = y;
    for (const row of rows) {
      if (curY + Math.round(lineH * 0.7) > y + availHeight + 6) break;
      let curX = centerAlign ? x + Math.max(0, (maxWidth - row.width) / 2) : x;
      const centerY = curY + lineH / 2;
      for (let i = 0; i < row.items.length; i += 1) {
        const item = row.items[i];
        ctx.globalAlpha = 1;
        ctx.fillStyle = palette.text;
        ctx.fillText(item.label, curX, centerY);
        curX += item.w;
        if (i < row.items.length - 1) {
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = palette.muted;
          ctx.fillText(sepText, curX, centerY);
          curX += sepW;
        }
      }
      curY += lineH;
    }

    ctx.restore();
    return best.totalH;
  }

  function drawTimingPills(ctx, timings, x, y, maxWidth, availHeight, options, design, palette) {
    const { centerAlign = false, pillStyle = "filled", maxPerRow = Infinity, maxFontSize = Infinity, dryRun = false } = options;

    if (!timings || !timings.length) {
      if (dryRun) return 28;
      ctx.save();
      ctx.fillStyle = palette.muted;
      ctx.font = '600 16px "Inter", sans-serif';
      ctx.textAlign = centerAlign ? "center" : "left";
      ctx.textBaseline = "top";
      ctx.fillText("Showtimes TBA", centerAlign ? x + maxWidth / 2 : x, y + 6);
      ctx.restore();
      return 32;
    }

    if (pillStyle === "pipe_text") {
      return drawPipeTextTimings(ctx, timings, x, y, maxWidth, availHeight, options, design, palette);
    }

    const layout = computeSmartTimingLayout(ctx, timings, maxWidth, availHeight, design, maxPerRow, maxFontSize);
    if (dryRun) {
      return layout.totalH;
    }
    const { rows, pillHeight, fontSize, gapX, gapY } = layout;

    ctx.save();
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "Inter", sans-serif`;

    let curY = y;
    const radius = Math.min(11, Math.round(pillHeight * 0.28));

    for (const row of rows) {
      if (curY + pillHeight > y + availHeight + 6) break;
      let curX = centerAlign ? x + (maxWidth - row.width) / 2 : x;
      for (const pill of row.items) {
        roundedRectPath(ctx, curX, curY, pill.w, pillHeight, radius);
        if (pillStyle === "filled") {
          ctx.fillStyle = palette.accent;
          ctx.fill();
          ctx.fillStyle = palette.accentInk;
        } else if (pillStyle === "outlined") {
          ctx.fillStyle = palette.isLight ? "rgba(0,0,0,0.03)" : "rgba(255,255,255,0.04)";
          ctx.fill();
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = palette.accent;
          ctx.stroke();
          ctx.fillStyle = palette.text;
        } else {
          ctx.fillStyle = palette.pillSoftBg;
          ctx.fill();
          ctx.lineWidth = 1.3;
          ctx.strokeStyle = palette.pillSoftBorder;
          ctx.stroke();
          ctx.fillStyle = palette.text;
        }

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(pill.label, curX + pill.w / 2, curY + pillHeight / 2 + 0.5, Math.max(16, pill.w - 4));
        curX += pill.w + gapX;
      }
      curY += pillHeight + gapY;
    }

    ctx.restore();
    return layout.totalH;
  }

  function hasDubbedShows(movie) {
    return Array.isArray(movie?.audioShows) && movie.audioShows.length > 0;
  }

  function formatAudioTrackHeader(langRaw, formatRaw, audioNoteRaw) {
    const lang = formatLanguageFull(langRaw || "").trim();
    const fmt = String(formatRaw || "").trim();
    const rawNote = String(audioNoteRaw || "").trim();
    const note = rawNote.toLowerCase() === "dubbed" ? "" : rawNote;
    let label = lang ? lang.toUpperCase() : "AUDIO";
    if (note) {
      label += note.toUpperCase() === "CC" ? " | CC" : ` (${note.toUpperCase()})`;
    }
    if (fmt) {
      label += ` • ${fmt.toUpperCase()}`;
    }
    return label;
  }

  const ALT_AUDIO_COLORS_DARK = ["#38bdf8", "#fb7185", "#34d399", "#c084fc", "#fb923c"];
  const ALT_AUDIO_COLORS_LIGHT = ["#0284c7", "#be123c", "#059669", "#7e22ce", "#c2410c"];

  function pickAltAudioTrackColor(customColor, altIndex, basePalette) {
    const cleaned = String(customColor || "").trim();
    if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
      return cleaned;
    }
    const isLight = Boolean(basePalette?.isLight);
    const pool = isLight ? ALT_AUDIO_COLORS_LIGHT : ALT_AUDIO_COLORS_DARK;
    const primaryRgb = hexToRgb(basePalette?.accent || (isLight ? "#b8432e" : "#e8b85a"));
    const distinct = pool.filter((hex) => {
      const rgb = hexToRgb(hex);
      const dist =
        Math.abs(rgb.r - primaryRgb.r) +
        Math.abs(rgb.g - primaryRgb.g) +
        Math.abs(rgb.b - primaryRgb.b);
      return dist >= 115;
    });
    const choices = distinct.length ? distinct : pool;
    return choices[Math.max(0, altIndex) % choices.length];
  }

  function resolveAudioTrackPalette(basePalette, track, altIndex, pillStyle) {
    const primaryAccent = basePalette?.accent || (basePalette?.isLight ? "#b8432e" : "#f5c451");
    if (!track?.isAlternate) {
      return {
        ...basePalette,
        accent: primaryAccent,
        text: pillStyle === "filled" ? basePalette.text : primaryAccent,
      };
    }
    const trackColor = pickAltAudioTrackColor(track.color, altIndex, basePalette);
    const trackInk = isColorLight(trackColor) ? "#0b0e17" : "#ffffff";
    return {
      ...basePalette,
      accent: trackColor,
      accentInk: trackInk,
      pillSoftBg: rgba(trackColor, basePalette.isLight ? 0.14 : 0.2),
      pillSoftBorder: rgba(trackColor, basePalette.isLight ? 0.52 : 0.65),
      text: pillStyle === "filled" ? basePalette.text : trackColor,
    };
  }

  function getMovieAudioTracks(movie) {
    const primaryTimings = Array.isArray(movie?.timings) ? movie.timings : [];
    const extras = Array.isArray(movie?.audioShows) ? movie.audioShows : [];
    if (!extras.length) {
      if (movie?.audioNote) {
        return [
          {
            label: formatAudioTrackHeader(movie?.language || "Original", movie?.format || "2D", movie.audioNote),
            timings: primaryTimings,
            isAlternate: false,
            color: "",
          },
        ];
      }
      return [{ label: "", timings: primaryTimings, isAlternate: false, color: "" }];
    }
    const tracks = [];
    if (primaryTimings.length || movie?.language || movie?.format) {
      tracks.push({
        label: formatAudioTrackHeader(movie?.language || "Original", movie?.format || "2D", movie?.audioNote || ""),
        timings: primaryTimings,
        isAlternate: false,
        color: "",
      });
    }
    for (const s of extras) {
      tracks.push({
        label: formatAudioTrackHeader(
          s?.language || "",
          s?.format || movie?.format || "2D",
          s?.audioNote !== undefined ? s.audioNote : ""
        ),
        timings: Array.isArray(s?.timings) ? s.timings : [],
        isAlternate: true,
        color: s?.color || "",
      });
    }
    return tracks;
  }

  function drawMovieShowtimeGroups(ctx, movie, x, y, maxWidth, availHeight, options, design, palette) {
    const tracks = getMovieAudioTracks(movie);
    if (tracks.length <= 1 && !tracks[0]?.label) {
      return drawTimingPills(ctx, tracks[0]?.timings || [], x, y, maxWidth, availHeight, options, design, palette);
    }

    const {
      centerAlign = false,
      pillStyle = "filled",
      maxPerRow = Infinity,
      dryRun = false,
      unclamped = false,
    } = options || {};
    const count = tracks.length;
    const pref = String(movie?.audioLayout || "new_row");
    let cols = 1;
    if (count > 1) {
      if (pref === "same_row") {
        if (maxWidth >= 560 && (count >= 7 || (count >= 5 && !unclamped && availHeight < 215))) {
          cols = 3;
        } else if (maxWidth >= 280) {
          cols = 2;
        }
      } else if (pref === "new_row") {
        cols = 1;
      } else {
        if (maxWidth >= 560 && count >= 7) {
          cols = 3;
        } else {
          const useTwoCols =
            maxWidth >= 230 &&
            (count >= 3 || (count === 2 && (availHeight < 175 || maxWidth >= 360)));
          cols = useTwoCols ? 2 : 1;
        }
      }
    }
    const rows = Math.ceil(count / cols);
    const colGap = cols >= 3 ? 14 : cols === 2 ? (maxWidth >= 540 ? 22 : maxWidth >= 420 ? 16 : 10) : 0;
    const baseRowGap = rows >= 3 ? 8 : cols === 1 ? 10 : 12;
    const colW = cols >= 2 ? (maxWidth - colGap * (cols - 1)) / cols : maxWidth;
    const maxSlotH = Math.max(32, (availHeight - baseRowGap * (rows - 1)) / rows);

    const compactDesign = !unclamped && (maxSlotH < 78 || rows >= 3)
      ? {
          ...design,
          timingScale: Math.min(Number(design?.timingScale) || 105, rows >= 3 ? 78 : colW < 140 ? 78 : 90),
        }
      : design;

    const labelFontSize =
      cols >= 3
        ? 10.5
        : rows >= 3
          ? (colW >= 220 ? 11.5 : 10)
          : (maxSlotH >= 85 && colW >= 220 ? 12.5 : colW >= 150 ? 10.5 : 9.5);
    const labelH = Math.round(labelFontSize * 1.42);
    const trackMaxPerRow = colW < 140 ? 1 : colW < 230 ? 2 : maxPerRow;

    function measureGridPass(fontCapOverride, rowGapPx) {
      let uniformCap = Infinity;
      for (const tr of tracks) {
        if (!tr.timings || !tr.timings.length) continue;
        const measured = pillStyle === "pipe_text"
          ? computePipeTimingLayout(ctx, tr.timings, colW, Math.max(24, maxSlotH - labelH), compactDesign, trackMaxPerRow, fontCapOverride)
          : computeSmartTimingLayout(ctx, tr.timings, colW, Math.max(24, maxSlotH - labelH), compactDesign, trackMaxPerRow, fontCapOverride);
        if (measured && measured.fontSize) {
          uniformCap = Math.min(uniformCap, measured.fontSize);
        }
      }
      if (!Number.isFinite(uniformCap)) {
        uniformCap = fontCapOverride;
      }

      const rowHeights = [];
      let totalH = 0;
      for (let r = 0; r < rows; r += 1) {
        const rowItems = Math.min(cols, count - r * cols);
        let rowMaxPills = 0;
        for (let c = 0; c < rowItems; c += 1) {
          const tr = tracks[r * cols + c];
          const pillH = drawTimingPills(
            ctx,
            tr.timings,
            0,
            0,
            colW,
            unclamped ? 420 : Math.max(22, maxSlotH * 1.6 - labelH),
            {
              centerAlign,
              pillStyle,
              maxPerRow: trackMaxPerRow,
              maxFontSize: uniformCap,
              dryRun: true,
            },
            compactDesign,
            palette
          );
          rowMaxPills = Math.max(rowMaxPills, pillH);
        }
        const rowH = labelH + rowMaxPills;
        rowHeights.push({ rowH, rowMaxPills });
        totalH += rowH + (r < rows - 1 ? rowGapPx : 0);
      }
      return { uniformCap, rowHeights, totalH, rowGapPx };
    }

    let chosen = measureGridPass(Infinity, baseRowGap);
    if (!unclamped && chosen.totalH > availHeight) {
      let gapTry = Math.max(5, baseRowGap - 3);
      for (let cap = Math.max(8, Math.floor(chosen.uniformCap) - 1); cap >= 8; cap -= 1) {
        const attempt = measureGridPass(cap, gapTry);
        chosen = attempt;
        if (attempt.totalH <= availHeight) {
          break;
        }
      }
    }

    if (dryRun) {
      return unclamped ? chosen.totalH : Math.min(availHeight, chosen.totalH);
    }

    let curRowY = y;
    let altCounter = 0;
    for (let r = 0; r < rows; r += 1) {
      const rowItems = Math.min(cols, count - r * cols);
      const { rowH, rowMaxPills } = chosen.rowHeights[r];
      const remSpace = y + availHeight - curRowY;
      if (r > 0 && remSpace < Math.min(28, rowH * 0.55)) {
        break;
      }

      for (let c = 0; c < rowItems; c += 1) {
        const track = tracks[r * cols + c];
        const trackPalette = resolveAudioTrackPalette(
          palette,
          track,
          track.isAlternate ? altCounter++ : 0,
          pillStyle
        );
        const labelColor = trackPalette.accent || "#f5c451";
        const rowSpanW = rowItems * colW + (rowItems - 1) * colGap;
        const rowStartX = cols >= 2 && rowItems < cols && centerAlign
          ? x + (maxWidth - rowSpanW) / 2
          : x;
        const slotX = rowStartX + c * (colW + colGap);

        ctx.save();
        ctx.fillStyle = labelColor;
        ctx.font = `700 ${labelFontSize}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.textAlign = centerAlign ? "center" : "left";
        ctx.textBaseline = "top";
        ctx.fillText(track.label, centerAlign ? slotX + colW / 2 : slotX, curRowY, colW);
        ctx.restore();

        drawTimingPills(
          ctx,
          track.timings,
          slotX,
          curRowY + labelH,
          colW,
          Math.max(20, Math.min(rowMaxPills + 4, y + availHeight - (curRowY + labelH))),
          {
            centerAlign,
            pillStyle,
            maxPerRow: trackMaxPerRow,
            maxFontSize: chosen.uniformCap,
            dryRun: false,
          },
          compactDesign,
          trackPalette
        );
      }

      if (cols === 2 && rows === 1 && rowItems === 2) {
        const divX = x + colW + colGap / 2;
        ctx.save();
        ctx.strokeStyle = palette.divider || "rgba(255,255,255,0.16)";
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(divX, curRowY + 2);
        ctx.lineTo(divX, Math.min(y + availHeight, curRowY + rowH - 2));
        ctx.stroke();
        ctx.restore();
      }

      curRowY += rowH + chosen.rowGapPx;
    }

    return Math.min(availHeight, Math.max(0, curRowY - y - chosen.rowGapPx));
  }

  function parseLocalIsoDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || "").trim());
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function formatSingleDateLabel(iso) {
    const d = parseLocalIsoDate(iso);
    if (!d) return (iso || "").trim();
    const shortPart = d
      .toLocaleDateString("en-US", { weekday: "short", month: "short", day: "2-digit" })
      .toUpperCase();
    return `${shortPart}, ${d.getFullYear()}`;
  }

  function formatScheduleDateRange(header) {
    const manual = (header.dateText || "").trim();
    if (manual) return manual;

    const fromD = parseLocalIsoDate(header.fromDate);
    const toD = parseLocalIsoDate(header.toDate);
    const fmtShort = (d) =>
      d
        .toLocaleDateString("en-US", { weekday: "short", month: "short", day: "2-digit" })
        .toUpperCase();

    if (fromD && toD && toD.getTime() !== fromD.getTime()) {
      const sameYear = fromD.getFullYear() === toD.getFullYear();
      if (sameYear) {
        return `${fmtShort(fromD)}  –  ${fmtShort(toD)}, ${toD.getFullYear()}`;
      }
      return `${fmtShort(fromD)}, ${fromD.getFullYear()}  –  ${fmtShort(toD)}, ${toD.getFullYear()}`;
    }
    if (fromD) {
      return `${fmtShort(fromD)}, ${fromD.getFullYear()}`;
    }
    return "";
  }

  function drawInstagramIcon(ctx, x, y, size) {
    ctx.save();
    const grad = ctx.createLinearGradient(x, y + size, x + size, y);
    grad.addColorStop(0, "#feda75");
    grad.addColorStop(0.28, "#fa7e1e");
    grad.addColorStop(0.55, "#d62976");
    grad.addColorStop(0.82, "#962fbf");
    grad.addColorStop(1, "#4f5bd5");

    roundedRectPath(ctx, x, y, size, size, size * 0.28);
    ctx.fillStyle = grad;
    ctx.fill();

    // Inner white camera outline
    const pad = size * 0.18;
    const inner = size - pad * 2;
    roundedRectPath(ctx, x + pad, y + pad, inner, inner, inner * 0.28);
    ctx.lineWidth = Math.max(1.5, size * 0.085);
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    // Lens circle
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size * 0.165, 0, Math.PI * 2);
    ctx.stroke();

    // Flash dot
    ctx.beginPath();
    ctx.arc(x + size * 0.72, y + size * 0.28, size * 0.055, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
  }

  function drawBookMyShowLogo(ctx, x, y, palette, bmsLogoImg) {
    if (bmsLogoImg) {
      const targetH = 30;
      const targetW = Math.round(targetH * (bmsLogoImg.width / Math.max(1, bmsLogoImg.height)));
      ctx.drawImage(bmsLogoImg, x, y, targetW, targetH);
      return;
    }
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = '800 18px "Plus Jakarta Sans", "Inter", sans-serif';
    ctx.fillStyle = palette.text;
    ctx.fillText("bookmyshow", x, y + 14);
    ctx.restore();
  }

  function getEffectiveHeaderFontSize(header, design) {
    const isCondensed = isCondensedFont(resolveHeaderFontName(header, design));
    const base = Number(header?.fontSize) || 42;
    return isCondensed ? Math.round(base * 1.18) : base;
  }

  function getMovieTitleFontSize(baseSize, state) {
    const scaleMult = Math.max(0.6, Math.min(1.25, (Number(state.design?.movieTitleScale) || 100) / 100));
    const headerSize = getEffectiveHeaderFontSize(state.header, state.design);
    const desired = Math.round(baseSize * scaleMult);
    // Keep movie card titles noticeably smaller than the theater header title
    return Math.max(14, Math.min(desired, Math.max(15, headerSize - 6)));
  }

  function drawUpdateDateBadge(ctx, updateDateStr, rightX, topY, palette) {
    const label = formatSingleDateLabel(updateDateStr);
    if (!label) return 0;

    ctx.save();
    const tagText = "UPDATE";
    ctx.font = '800 10.5px "Plus Jakarta Sans", sans-serif';
    const tagTextW = ctx.measureText(tagText).width;
    const tagW = tagTextW + 14;
    const tagH = 22;

    ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
    const dateW = ctx.measureText(label).width;

    const padL = 7;
    const padR = 13;
    const gap = 9;
    const badgeH = 34;
    const badgeW = Math.min(390, padL + tagW + gap + dateW + padR);
    const bx = rightX - badgeW;
    const by = topY;

    roundedRectPath(ctx, bx, by, badgeW, badgeH, 8);
    ctx.fillStyle = palette.pillSoftBg;
    ctx.fill();
    ctx.strokeStyle = palette.pillSoftBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const tagX = bx + padL;
    const tagY = by + (badgeH - tagH) / 2;
    roundedRectPath(ctx, tagX, tagY, tagW, tagH, 5);
    ctx.fillStyle = palette.accent;
    ctx.fill();

    ctx.fillStyle = palette.accentInk;
    ctx.font = '800 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tagText, tagX + tagW / 2, tagY + tagH / 2 + 0.5);

    ctx.fillStyle = palette.text;
    ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const maxDateW = badgeW - (padL + tagW + gap + padR);
    ctx.fillText(label, tagX + tagW + gap, by + badgeH / 2 + 0.5, maxDateW);
    ctx.restore();
    return badgeW;
  }

  function drawScheduleRangeBelowHeader(ctx, scheduleText, startY, padX, palette, header = null) {
    if (!scheduleText) return startY;
    ctx.save();
    const customLabel =
      header && header.scheduleTagLabel !== undefined && header.scheduleTagLabel !== null
        ? String(header.scheduleTagLabel).trim()
        : "";
    const prefix = customLabel || "SCHEDULE";
    ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
    const prefixW = ctx.measureText(prefix).width;

    ctx.font = '700 14.5px "Plus Jakarta Sans", sans-serif';
    const dateW = ctx.measureText(scheduleText).width;

    const tagW = prefixW + 16;
    const tagH = 22;
    const gap = 11;
    const padL = 7;
    const padR = 15;
    const pillH = 34;
    const pillW = Math.min(BASE_WIDTH - padX * 2, padL + tagW + gap + dateW + padR);
    const bx = (BASE_WIDTH - pillW) / 2;
    const by = startY;

    roundedRectPath(ctx, bx, by, pillW, pillH, 8);
    ctx.fillStyle = palette.pillSoftBg;
    ctx.fill();
    ctx.strokeStyle = palette.pillSoftBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const tagX = bx + padL;
    const tagY = by + (pillH - tagH) / 2;
    roundedRectPath(ctx, tagX, tagY, tagW, tagH, 5);
    ctx.fillStyle = palette.accent;
    ctx.fill();

    ctx.fillStyle = palette.accentInk;
    ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(prefix, tagX + tagW / 2, tagY + tagH / 2 + 0.5);

    ctx.fillStyle = palette.text;
    ctx.font = '700 14.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const maxTextW = pillW - (padL + tagW + gap + padR);
    ctx.fillText(scheduleText, tagX + tagW + gap, by + pillH / 2 + 0.5, maxTextW);
    ctx.restore();
    return by + pillH + 12;
  }

  function drawHeader(ctx, state, palette, images) {
    const { header, design } = state;
    const mode = header.mode || "text";
    if (mode === "none") {
      return 34;
    }

    const padX = 52;
    let headerBottom = 34;

    if (mode === "text" || mode === "text_and_png") {
      const align = header.align || "center";
      const logoImg = images.headerLogo;
      const theaterName = (header.theaterName || "THEATER SHOWTIMES").trim();
      const subtitle = (header.subtitle || "").trim();
      const scheduleRangeText = formatScheduleDateRange(header);
      const showUpdateDate = Boolean(header.showUpdateDate);
      const updateDateVal = showUpdateDate ? (header.updateDate || "").trim() : "";
      const rawLetterSpacing = header.letterSpacing;
      const letterSpacing =
        rawLetterSpacing !== "" && rawLetterSpacing !== null && rawLetterSpacing !== undefined && Number.isFinite(Number(rawLetterSpacing))
          ? Number(rawLetterSpacing)
          : 1;
      const rawSubSpacing = header.subtitleLetterSpacing;
      const subtitleLetterSpacing =
        rawSubSpacing !== "" && rawSubSpacing !== null && rawSubSpacing !== undefined && Number.isFinite(Number(rawSubSpacing))
          ? Number(rawSubSpacing)
          : 0;
      const gapX = Math.max(0, Number(header.gapX ?? 16));
      const gapY = Math.max(0, Number(header.gapY ?? 6));
      const subtitleGap = header.subtitleGap !== undefined && header.subtitleGap !== ""
        ? Number(header.subtitleGap)
        : gapY;
      const subtitleSize = getSubtitleSize(header);
      const subtitleFont = getSubtitleFont(header);
      const headerFontName = resolveHeaderFontName(header, design);
      const rawLogoZoom = Number(header.logoZoom);
      const logoZoom = Number.isFinite(rawLogoZoom) ? Math.max(0.5, Math.min(2.5, rawLogoZoom / 100)) : 1;
      const logoOffsetX = Number.isFinite(Number(header.logoOffsetX)) ? Number(header.logoOffsetX) : 0;
      const logoOffsetY = Number.isFinite(Number(header.logoOffsetY)) ? Number(header.logoOffsetY) : 0;

      if (align === "center" || align === "center_stacked") {
        let curY = align === "center_stacked" ? 26 : 32;
        const fontSize = getEffectiveHeaderFontSize(header, design);

        if (updateDateVal) {
          drawUpdateDateBadge(ctx, updateDateVal, BASE_WIDTH - padX, 26, palette);
        }

        if (align === "center_stacked") {
          if (logoImg) {
            const logoH = Math.round(74 * logoZoom);
            const maxLogoW = Math.min(BASE_WIDTH - padX * 2, Math.round(280 * logoZoom));
            const logoW = Math.min(maxLogoW, Math.round(logoH * (logoImg.width / Math.max(1, logoImg.height))));
            drawImageContain(
              ctx,
              logoImg,
              (BASE_WIDTH - logoW) / 2 + logoOffsetX,
              curY + logoOffsetY,
              logoW,
              logoH
            );
            curY += logoH + gapY;
          }
          if (theaterName) {
            ctx.save();
            ctx.fillStyle = palette.text;
            ctx.font = getHeaderFont(headerFontName, fontSize);
            ctx.textBaseline = "top";
            drawSpacedText(ctx, theaterName, BASE_WIDTH / 2, curY, letterSpacing, BASE_WIDTH - padX * 2, "center");
            ctx.restore();
            curY += fontSize + 4 + (subtitle ? subtitleGap : gapY);
          }
        } else {
          ctx.save();
          ctx.font = getHeaderFont(headerFontName, fontSize);
          const rawTitleW = measureSpacedTextWidth(ctx, theaterName, letterSpacing);
          const logoH = logoImg ? Math.round(58 * logoZoom) : 0;
          const maxLogoW = Math.round(96 * logoZoom);
          const logoW = logoImg ? Math.min(maxLogoW, Math.round(logoH * (logoImg.width / Math.max(1, logoImg.height)))) : 0;
          const logoGap = logoImg && theaterName ? gapX : 0;
          const titleMaxW = Math.max(240, Math.min(780, BASE_WIDTH - padX * 2 - logoW - logoGap));
          const titleW = Math.min(titleMaxW, rawTitleW);
          const groupW = logoW + logoGap + titleW;
          const groupStartX = (BASE_WIDTH - groupW) / 2;
          const rowH = Math.max(logoH, fontSize + 4);

          if (logoImg) {
            const logoY = curY - 2 + (rowH - logoH) / 2 + logoOffsetY;
            drawImageContain(ctx, logoImg, groupStartX + logoOffsetX, logoY, logoW, logoH);
          }
          if (theaterName) {
            ctx.fillStyle = palette.text;
            ctx.textBaseline = "middle";
            const titleMidY = curY + (logoImg ? rowH / 2 - 2 : fontSize * 0.52);
            drawSpacedText(ctx, theaterName, groupStartX + logoW + logoGap, titleMidY, letterSpacing, titleMaxW, "left");
          }
          ctx.restore();

          curY += rowH + (subtitle ? subtitleGap : gapY);
        }

        if (subtitle) {
          ctx.save();
          ctx.fillStyle = palette.muted;
          ctx.font = subtitleFont;
          ctx.textBaseline = "top";
          drawSpacedText(ctx, subtitle, BASE_WIDTH / 2, curY, subtitleLetterSpacing, BASE_WIDTH - padX * 2, "center");
          ctx.restore();
          curY += Math.round(subtitleSize * 1.25) + gapY;
        }

        const lineY = curY + 4;
        ctx.save();
        ctx.strokeStyle = palette.divider;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(padX, lineY);
        ctx.lineTo(BASE_WIDTH - padX, lineY);
        ctx.stroke();

        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(BASE_WIDTH / 2 - 70, lineY);
        ctx.lineTo(BASE_WIDTH / 2 + 70, lineY);
        ctx.stroke();
        ctx.restore();

        const afterLineY = lineY + 12 + Math.round(gapY * 0.3);
        headerBottom = scheduleRangeText
          ? drawScheduleRangeBelowHeader(ctx, scheduleRangeText, afterLineY, padX, palette, header)
          : afterLineY + 2;
      } else {
        const topY = 38;
        let textX = padX;
        const logoSize = logoImg ? Math.round(70 * logoZoom) : 0;
        if (logoImg) {
          drawImageContain(ctx, logoImg, padX + logoOffsetX, topY + logoOffsetY, logoSize, logoSize);
          textX += logoSize + gapX;
        }

        const dateBadgeW = updateDateVal
          ? drawUpdateDateBadge(ctx, updateDateVal, BASE_WIDTH - padX, topY + 8, palette)
          : 0;

        const titleMaxW = BASE_WIDTH - padX - textX - (dateBadgeW ? dateBadgeW + Math.max(16, gapX) : 0);
        ctx.save();
        ctx.fillStyle = palette.text;
        const fontSize = getEffectiveHeaderFontSize(header, design);
        ctx.font = getHeaderFont(headerFontName, fontSize);
        ctx.textBaseline = "top";
        drawSpacedText(ctx, theaterName, textX, topY, letterSpacing, Math.max(200, titleMaxW), "left");

        const titleVisualBottom = topY + Math.round(fontSize * 0.96);
        let subtitleY = titleVisualBottom;
        if (subtitle) {
          subtitleY = titleVisualBottom + subtitleGap;
          ctx.fillStyle = palette.muted;
          ctx.font = subtitleFont;
          drawSpacedText(
            ctx,
            subtitle,
            textX,
            subtitleY,
            subtitleLetterSpacing,
            BASE_WIDTH - padX - textX,
            "left"
          );
        }
        ctx.restore();

        const contentBottomY = subtitle
          ? subtitleY + Math.round(subtitleSize * 1.25)
          : titleVisualBottom;
        const logoBottomY = logoImg ? topY + logoSize : topY;
        const lineY = Math.max(logoBottomY, contentBottomY) + 10 + gapY;
        ctx.save();
        ctx.strokeStyle = palette.divider;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(padX, lineY);
        ctx.lineTo(BASE_WIDTH - padX, lineY);
        ctx.stroke();

        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(padX, lineY);
        ctx.lineTo(padX + 110, lineY);
        ctx.stroke();
        ctx.restore();

        const afterLineY = lineY + 12 + Math.round(gapY * 0.3);
        headerBottom = scheduleRangeText
          ? drawScheduleRangeBelowHeader(ctx, scheduleRangeText, afterLineY, padX, palette, header)
          : afterLineY + 2;
      }
    }

    if ((mode === "png" || mode === "text_and_png") && images.headerPng) {
      const h = Number(header.pngHeight) || 160;
      ctx.save();
      ctx.globalAlpha = Math.max(0.05, Math.min(1, (Number(header.pngOpacity) || 100) / 100));
      drawImageContain(ctx, images.headerPng, 0, 0, BASE_WIDTH, h);
      ctx.restore();
      headerBottom = Math.max(headerBottom, h + 14);
    } else if (mode === "png") {
      headerBottom = Number(header.pngHeight) || 160;
    }

    return headerBottom;
  }

  function drawFooter(ctx, state, palette, images) {
    const { footer } = state;
    const mode = footer.mode || "text";
    if (mode === "none") {
      return BASE_HEIGHT - 28;
    }

    const padX = 52;
    let footerTop = BASE_HEIGHT - 28;

    if (mode === "text" || mode === "text_and_png") {
      const igFontSize = Math.max(12, Math.min(30, Number(footer.instagramFontSize) || 17));
      const extraIgH = Math.max(0, igFontSize - 17);
      const hasNote = Boolean((footer.note || "").trim());
      const footerH = (hasNote ? 104 : 84) + extraIgH;
      const lineY = BASE_HEIGHT - footerH;

      ctx.save();
      ctx.strokeStyle = palette.divider;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX, lineY);
      ctx.lineTo(BASE_WIDTH - padX, lineY);
      ctx.stroke();
      ctx.restore();

      const contentY = lineY + 14;

      // Bottom Left: Ticketing Partner Logos (BookMyShow / District / TicketNew) + Ticket Callout
      const partnerItems = [];
      if (footer.showBookMyShow !== false) {
        partnerItems.push({ img: images.bmsLogo, fallback: "bookmyshow", targetH: 29 });
      }
      if (footer.showDistrict) {
        partnerItems.push({ img: images.districtLogo, fallback: "district", targetH: 26 });
      }
      if (footer.showTicketNew) {
        partnerItems.push({ img: images.ticketNewLogo, fallback: "ticketnew", targetH: 27 });
      }

      if (partnerItems.length) {
        const maxRowW = 450;
        const baseGap = partnerItems.length >= 3 ? 14 : 18;
        const measured = partnerItems.map((item) => {
          if (item.img && item.img.width && item.img.height) {
            const w = Math.round(item.targetH * (item.img.width / item.img.height));
            return { ...item, w, h: item.targetH };
          }
          ctx.save();
          ctx.font = '800 18px "Plus Jakarta Sans", "Inter", sans-serif';
          const tw = Math.ceil(ctx.measureText(item.fallback).width);
          ctx.restore();
          return { ...item, w: tw, h: 24 };
        });

        const rawTotalW = measured.reduce((acc, it) => acc + it.w, 0) + baseGap * (measured.length - 1);
        const fitScale = rawTotalW > maxRowW ? maxRowW / rawTotalW : 1;
        let curPartnerX = padX;
        const rowMidY = contentY + 13;

        for (const it of measured) {
          const drawW = Math.round(it.w * fitScale);
          const drawH = Math.round(it.h * fitScale);
          const drawY = Math.round(rowMidY - drawH / 2);
          if (it.img) {
            ctx.drawImage(it.img, curPartnerX, drawY, drawW, drawH);
          } else {
            ctx.save();
            ctx.textBaseline = "middle";
            ctx.textAlign = "left";
            ctx.font = `800 ${Math.round(18 * fitScale)}px "Plus Jakarta Sans", "Inter", sans-serif`;
            ctx.fillStyle = palette.text;
            ctx.fillText(it.fallback, curPartnerX, rowMidY);
            ctx.restore();
          }
          curPartnerX += drawW + Math.round(baseGap * fitScale);
        }

        const bmsText = (footer.bookMyShowText || "Book your tickets now").trim();
        if (bmsText) {
          ctx.save();
          ctx.fillStyle = palette.text;
          ctx.globalAlpha = 0.88;
          ctx.font = '600 15px "Plus Jakarta Sans", "Inter", sans-serif';
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          ctx.fillText(bmsText, padX, contentY + 32, 460);
          ctx.restore();
        }
      }

      // Bottom Right: "Follow us on Instagram" + Instagram Logo + @handle
      if (footer.showInstagram !== false) {
        const igLabel = (footer.instagramLabel || "Follow us on Instagram").trim();
        const igId = (footer.instagramId || "@yourtheater").trim();
        const rightX = BASE_WIDTH - padX;

        ctx.save();
        if (igLabel) {
          ctx.fillStyle = palette.muted;
          ctx.font = '600 13px "Plus Jakarta Sans", "Inter", sans-serif';
          ctx.textAlign = "right";
          ctx.textBaseline = "top";
          ctx.fillText(igLabel, rightX, contentY + 1, 420);
        }

        if (igId) {
          const igFontSize = Math.max(12, Math.min(30, Number(footer.instagramFontSize) || 17));
          const igColor = (footer.instagramColor || "").trim() || palette.accent;
          ctx.font = `700 ${igFontSize}px "Plus Jakarta Sans", "Inter", sans-serif`;
          const idW = Math.min(420, ctx.measureText(igId).width);
          const iconSize = Math.max(18, Math.round(igFontSize * 1.25));
          const iconGap = 8;
          const iconX = rightX - idW - iconGap - iconSize;
          const iconY = contentY + 22;
          drawInstagramIcon(ctx, iconX, iconY, iconSize);

          ctx.fillStyle = igColor;
          ctx.textAlign = "right";
          ctx.textBaseline = "middle";
          ctx.fillText(igId, rightX, iconY + iconSize / 2 + 0.5, 420);
        }
        ctx.restore();
      }

      const noteText = (footer.note || "").trim();
      if (noteText) {
        const extraIgH = Math.max(0, Math.max(12, Math.min(30, Number(footer.instagramFontSize) || 17)) - 17);
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = palette.muted;
        ctx.font = '500 12.5px "Inter", sans-serif';
        ctx.fillText(noteText, BASE_WIDTH / 2, lineY + 72 + extraIgH, BASE_WIDTH - padX * 2);
        ctx.restore();
      }

      footerTop = lineY - 14;
    }

    if ((mode === "png" || mode === "text_and_png") && images.footerPng) {
      const h = Number(footer.pngHeight) || 110;
      ctx.save();
      ctx.globalAlpha = Math.max(0.05, Math.min(1, (Number(footer.pngOpacity) || 100) / 100));
      drawImageContain(ctx, images.footerPng, 0, BASE_HEIGHT - h, BASE_WIDTH, h);
      ctx.restore();
      footerTop = Math.min(footerTop, BASE_HEIGHT - h - 14);
    } else if (mode === "png") {
      footerTop = BASE_HEIGHT - (Number(footer.pngHeight) || 110);
    }

    return footerTop;
  }

  function formatRuntimeDisplay(raw) {
    const s = String(raw == null ? "" : raw).trim().replace(/\s+/g, " ");
    if (!s) return "";
    let totalMins = null;
    const mMins = s.match(/^(\d+(?:\.\d+)?)\s*(?:mins?|minutes?|m)?$/i);
    if (mMins) {
      totalMins = Math.round(parseFloat(mMins[1]));
    } else {
      const mHm = s.match(/^(?:PT)?\s*(\d+)\s*(?:hrs?|hours?|h)\s*(?:(\d+)\s*(?:mins?|minutes?|m)?)?$/i);
      if (mHm) {
        totalMins = parseInt(mHm[1], 10) * 60 + parseInt(mHm[2] || "0", 10);
      } else {
        return s;
      }
    }
    if (!totalMins || totalMins <= 0) return "";
    const hrs = Math.floor(totalMins / 60);
    const rem = totalMins % 60;
    return hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
  }

  function buildMetaString(movie) {
    const parts = [];
    if (!hasDubbedShows(movie)) {
      if (movie.format) parts.push(movie.format);
      const fullLang = formatLanguageFull(movie.language);
      if (fullLang) parts.push(fullLang);
    }
    if (movie.certification) parts.push(movie.certification);
    const runtimeText = formatRuntimeDisplay(movie.runtime);
    if (runtimeText) parts.push(runtimeText);
    return parts.join("  •  ");
  }

  function resolveLayout(requestedLayout, count, movies = []) {
    if (requestedLayout && requestedLayout !== "auto") return requestedLayout;
    if (count <= 1) return "spotlight";
    const hasHeavyAudioVariants = (movies || []).some(
      (m) => Array.isArray(m?.audioShows) && m.audioShows.length >= 2
    );
    if (hasHeavyAudioVariants && count <= 6) {
      return "adaptive_audio_rows";
    }
    if (count === 2) return "two_rows_below";
    if (count === 3) return "rows";
    if (count === 4) return "four_grid_2x2";
    if (count <= 6) return "grid2";
    if (count <= 9) return "grid3";
    return "compact_grid4";
  }

  function renderTwoRowsBelowLayout(ctx, movies, area, state, palette, posterImgs) {
    const list = movies.slice(0, 2);
    const count = list.length;
    const gapY = 20;
    const cardH = Math.min(545, (area.h - gapY * (count - 1)) / count);
    const totalH = count * cardH + (count - 1) * gapY;
    let curY = area.y + Math.max(0, (area.h - totalH) / 2);

    const radius = Number(state.design.posterRadius) ?? 14;
    const showMeta = state.design.showMetaBadges !== false;

    for (let i = 0; i < count; i += 1) {
      const movie = list[i];
      const pImg = posterImgs[i];
      const cardX = area.x;
      const cardW = area.w;
      const cardRadius = Math.min(22, radius + 6);

      ctx.save();
      roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.restore();

      if (state.design?.highlightPoster !== false) {
        drawCardBackdrop(ctx, pImg, cardX, curY, cardW, cardH, cardRadius, palette);
      }

      ctx.save();
      roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();

      const pad = 16;
      const infoReserve = showMeta ? 156 : 132;
      const posterH = Math.max(180, cardH - pad * 2 - infoReserve);
      const posterW = Math.min(cardW - pad * 2, Math.round(posterH * (2 / 3)));
      const posterX = cardX + (cardW - posterW) / 2;
      const posterY = curY + pad;

      drawMoviePoster(ctx, pImg, movie, posterX, posterY, posterW, posterH, Math.min(radius, 18), state, palette);

      const textX = cardX + 26;
      const textW = cardW - 52;
      let cursorY = posterY + posterH + 14;

      ctx.save();
      const titleSize = getMovieTitleFontSize(cardH >= 480 ? 27 : 23, state);
      ctx.fillStyle = palette.text;
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const lines = wrapLines(ctx, movie.title, textW, 1);
      ctx.fillText(lines[0], cardX + cardW / 2, cursorY, textW);
      cursorY += Math.round(titleSize * 1.16);

      const meta = showMeta ? buildMetaString(movie) : "";
      if (meta) {
        ctx.fillStyle = palette.muted;
        ctx.font = '600 16px "Plus Jakarta Sans", "Inter", sans-serif';
        ctx.fillText(meta, cardX + cardW / 2, cursorY + 2, textW);
        cursorY += 28;
      } else {
        cursorY += 8;
      }
      ctx.restore();

      const availTimingH = Math.max(44, curY + cardH - pad - cursorY);
      drawMovieShowtimeGroups(
        ctx,
        movie,
        textX,
        cursorY,
        textW,
        availTimingH,
        { centerAlign: true, pillStyle: state.design.pillStyle },
        state.design,
        palette
      );

      curY += cardH + gapY;
    }
  }

  function renderRowsLayout(ctx, movies, area, state, palette, posterImgs) {
    const count = movies.length;
    const gapY = count >= 4 ? 16 : 20;
    const cardH = Math.min(340, (area.h - gapY * (count - 1)) / count);
    const totalH = count * cardH + (count - 1) * gapY;
    let curY = area.y + Math.max(0, (area.h - totalH) / 2);

    const radius = Number(state.design.posterRadius) ?? 14;
    const showMeta = state.design.showMetaBadges !== false;

    for (let i = 0; i < count; i += 1) {
      const movie = movies[i];
      const pImg = posterImgs[i];
      const cardX = area.x;
      const cardW = area.w;
      const cardRadius = Math.min(20, radius + 5);

      ctx.save();
      roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.restore();

      if (state.design?.highlightPoster !== false) {
        drawCardBackdrop(ctx, pImg, cardX, curY, cardW, cardH, cardRadius, palette);
      }

      ctx.save();
      roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();

      const innerPad = Math.max(12, Math.round(cardH * 0.065));
      const posterH = cardH - innerPad * 2;
      const posterW = Math.round(posterH * (2 / 3));
      const posterX = cardX + innerPad;
      const posterY = curY + innerPad;

      drawMoviePoster(ctx, pImg, movie, posterX, posterY, posterW, posterH, Math.min(radius, 16), state, palette);

      const contentX = posterX + posterW + Math.max(22, Math.round(cardH * 0.09));
      const contentW = cardX + cardW - innerPad - contentX;

      const titleFontSize = getMovieTitleFontSize(cardH >= 260 ? 29 : cardH >= 200 ? 25 : 22, state);
      ctx.save();
      ctx.fillStyle = palette.text;
      ctx.font = getDisplayFont(state.design.fontFamily, titleFontSize, 700);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const lines = wrapLines(ctx, movie.title, contentW, 2);
      const lineStep = Math.round(titleFontSize * 1.14);
      let textCursorY = posterY + 4;
      for (const line of lines) {
        ctx.fillText(line, contentX, textCursorY);
        textCursorY += lineStep;
      }

      const meta = showMeta ? buildMetaString(movie) : "";
      if (meta) {
        ctx.fillStyle = palette.muted;
        ctx.font = `600 ${cardH >= 210 ? 16 : 14}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, contentX, textCursorY + 4, contentW);
        textCursorY += cardH >= 210 ? 38 : 28;
      } else {
        textCursorY += 14;
      }
      ctx.restore();

      const availTimingH = Math.max(40, curY + cardH - innerPad - textCursorY);
      drawMovieShowtimeGroups(
        ctx,
        movie,
        contentX,
        textCursorY,
        contentW,
        availTimingH,
        { centerAlign: false, pillStyle: state.design.pillStyle },
        state.design,
        palette
      );

      curY += cardH + gapY;
    }
  }

  function renderGridLayout(ctx, movies, area, cols, state, palette, posterImgs) {
    const count = movies.length;
    const rows = Math.ceil(count / cols);
    const gapX = cols === 2 ? 20 : cols >= 4 ? 11 : 14;
    const gapY = cols >= 4 ? 12 : rows >= 3 ? 14 : 20;
    const cardW = (area.w - gapX * (cols - 1)) / cols;
    const maxCardH = cols === 2 ? 980 : cols >= 4 ? 420 : 500;
    const cardH = Math.min(maxCardH, (area.h - gapY * (rows - 1)) / rows);

    const totalH = rows * cardH + (rows - 1) * gapY;
    const startY = area.y + Math.max(0, (area.h - totalH) / 2);

    const radius = Number(state.design.posterRadius) ?? 14;
    const showMeta = state.design.showMetaBadges !== false;

    for (let i = 0; i < count; i += 1) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const itemsInRow = r === rows - 1 ? count - r * cols : cols;
      const rowTotalW = itemsInRow * cardW + (itemsInRow - 1) * gapX;
      const rowStartX = area.x + (area.w - rowTotalW) / 2;

      const cardX = rowStartX + c * (cardW + gapX);
      const cardY = startY + r * (cardH + gapY);
      const movie = movies[i];
      const pImg = posterImgs[i];
      const cardRadius = Math.min(20, radius + 4);

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.restore();

      if (state.design?.highlightPoster !== false) {
        drawCardBackdrop(ctx, pImg, cardX, cardY, cardW, cardH, cardRadius, palette);
      }

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();

      const pad = cols === 2 ? 14 : cols >= 4 ? 8 : 10;
      // Reserve proportional footer inside card for Title + Meta + Big 2-row Timings
      const infoReserve =
        cols === 2
          ? Math.max(170, Math.min(245, Math.round(cardH * 0.33)))
          : cols >= 4
            ? Math.max(114, Math.min(156, Math.round(cardH * 0.39)))
            : Math.max(125, Math.min(175, Math.round(cardH * 0.34)));

      const maxPosterH = Math.max(90, cardH - pad * 2 - infoReserve);
      const maxPosterW = cardW - pad * 2;
      let posterH = maxPosterH;
      let posterW = posterH * (2 / 3);
      if (posterW > maxPosterW) {
        posterW = maxPosterW;
        posterH = posterW * 1.5;
      }
      const posterX = cardX + (cardW - posterW) / 2;
      const posterY = cardY + pad;

      drawMoviePoster(ctx, pImg, movie, posterX, posterY, posterW, posterH, Math.min(radius, 16), state, palette);

      const textX = cardX + pad;
      const textW = cardW - pad * 2;
      let cursorY = posterY + posterH + (cols === 2 ? 12 : cols >= 4 ? 7 : 9);

      ctx.save();
      const baseTitle = cols === 2 ? (cardH >= 600 ? 26 : 22) : cols >= 4 ? 14.5 : 17;
      const titleSize = getMovieTitleFontSize(baseTitle, state);
      ctx.fillStyle = palette.text;
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const lines = wrapLines(ctx, movie.title, textW, cols >= 4 ? 1 : 2);
      for (const line of lines) {
        ctx.fillText(line, cardX + cardW / 2, cursorY, textW);
        cursorY += Math.round(titleSize * 1.15);
      }

      const meta = showMeta ? buildMetaString(movie) : "";
      if (meta) {
        ctx.fillStyle = palette.muted;
        ctx.font = `600 ${cols === 2 ? 14.5 : cols >= 4 ? 10 : 11.5}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, cardX + cardW / 2, cursorY + 2, textW);
        cursorY += cols === 2 ? 24 : cols >= 4 ? 15 : 19;
      } else {
        cursorY += 5;
      }
      ctx.restore();

      const availTimingH = Math.max(32, cardY + cardH - pad - cursorY);
      drawMovieShowtimeGroups(
        ctx,
        movie,
        textX,
        cursorY,
        textW,
        availTimingH,
        { centerAlign: true, pillStyle: state.design.pillStyle, maxPerRow: 2 },
        state.design,
        palette
      );
    }
  }

  function measureSingleMovieHeroTag(ctx, state, maxWidth = 600) {
    const cfg = state.design?.singleHeroTag;
    if (!cfg || !cfg.enabled) return null;
    const text = String(cfg.text || "").trim();
    if (!text) return null;

    let fontSize = Math.max(12, Math.min(48, Number(cfg.fontSize) || 22));
    const fontFamily = cfg.fontFamily || "Bebas Neue";
    let padX = Math.max(14, Math.round(fontSize * 0.92));
    let padY = Math.max(7, Math.round(fontSize * 0.42));

    ctx.save();
    ctx.font = getDisplayFont(fontFamily, fontSize, 700);
    let textW = ctx.measureText(text).width;
    const safeMaxW = Math.max(120, maxWidth);
    while (textW + padX * 2 > safeMaxW && fontSize > 11) {
      fontSize -= 1;
      padX = Math.max(10, Math.round(fontSize * 0.85));
      padY = Math.max(6, Math.round(fontSize * 0.4));
      ctx.font = getDisplayFont(fontFamily, fontSize, 700);
      textW = ctx.measureText(text).width;
    }
    ctx.restore();

    const pillW = Math.min(safeMaxW, Math.round(textW + padX * 2));
    const pillH = Math.round(fontSize * 1.18 + padY * 2);
    return {
      text,
      fontFamily,
      fontSize,
      textColor: cfg.textColor || "#ffffff",
      bgColor: cfg.bgColor || "#e11d48",
      position: cfg.position || "above_title",
      offsetX: Number.isFinite(Number(cfg.offsetX)) ? Number(cfg.offsetX) : 0,
      offsetY: Number.isFinite(Number(cfg.offsetY)) ? Number(cfg.offsetY) : 0,
      pillW,
      pillH,
      padX,
    };
  }

  function drawSingleMovieHeroTagPill(ctx, tagMetrics, cx, topY) {
    if (!tagMetrics) return;
    const {
      text,
      fontFamily,
      fontSize,
      textColor,
      bgColor,
      pillW,
      pillH,
      padX,
    } = tagMetrics;
    const drawX = cx - pillW / 2;
    const radius = Math.min(16, Math.max(8, Math.round(pillH * 0.34)));

    ctx.save();
    ctx.shadowColor = rgba(bgColor, 0.52);
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;

    roundedRectPath(ctx, drawX, topY, pillW, pillH, radius);
    ctx.fillStyle = bgColor;
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    const sheen = ctx.createLinearGradient(drawX, topY, drawX, topY + pillH);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.16)");
    sheen.addColorStop(1, "rgba(0, 0, 0, 0.2)");
    ctx.fillStyle = sheen;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.font = getDisplayFont(fontFamily, fontSize, 700);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, cx, topY + pillH / 2 + 1, Math.max(40, pillW - padX * 1.4));
    ctx.restore();
  }

  function drawSingleMovieHeroTagAtAnchor(ctx, tagMetrics, bounds, defaultCx, defaultTopY) {
    if (!tagMetrics) return;
    let cx = defaultCx;
    let topY = defaultTopY;
    if (tagMetrics.position === "top_center") {
      cx = bounds.x + bounds.w / 2;
      topY = bounds.y + 28;
    } else if (tagMetrics.position === "top_left") {
      cx = bounds.x + 28 + tagMetrics.pillW / 2;
      topY = bounds.y + 28;
    } else if (tagMetrics.position === "center_poster") {
      cx = bounds.x + bounds.w / 2;
      topY = bounds.y + (bounds.h - tagMetrics.pillH) * 0.42;
    }
    drawSingleMovieHeroTagPill(ctx, tagMetrics, cx + tagMetrics.offsetX, topY + tagMetrics.offsetY);
  }

  function wrapPromoQuoteLines(ctx, rawText, maxWidth, letterSpacing = 0, maxLines = 4) {
    const paragraphs = String(rawText || "")
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((p) => p.trim())
      .filter(Boolean);
    const lines = [];
    for (const para of paragraphs) {
      const words = para.split(/\s+/).filter(Boolean);
      let current = "";
      for (const word of words) {
        const test = current ? `${current} ${word}` : word;
        if (measureSpacedTextWidth(ctx, test, letterSpacing) <= maxWidth || !current) {
          current = test;
        } else {
          lines.push(current);
          current = word;
          if (lines.length >= maxLines) break;
        }
      }
      if (lines.length < maxLines && current) {
        lines.push(current);
      }
      if (lines.length >= maxLines) break;
    }
    return lines.slice(0, maxLines);
  }

  function parseFontStyleSpec(rawStyle) {
    const s = String(rawStyle || "italic 700").trim();
    const isItalic = s.startsWith("italic");
    const m = s.match(/(400|500|600|700|800)/);
    const weight = m ? Number(m[1]) : 700;
    return { weight, style: isItalic ? "italic" : "normal" };
  }

  function measureSinglePromoQuote(ctx, state, maxWidth = 840, palette = null) {
    const cfg = state.design?.singlePromoQuote;
    if (!cfg || !cfg.enabled) return null;
    const text = String(cfg.text || "").trim();
    if (!text) return null;

    const fontFamily = cfg.fontFamily || "Playfair Display";
    const { weight, style } = parseFontStyleSpec(cfg.fontStyle || "italic 700");
    let fontSize = Math.max(14, Math.min(62, Number(cfg.fontSize) || 28));
    const letterSpacing = Number.isFinite(Number(cfg.letterSpacing)) ? Number(cfg.letterSpacing) : 0.5;
    const overlayStyle = cfg.overlayStyle || "editorial_lines";
    const textColor = cfg.textColor || "#f8fafc";
    const accentColor = cfg.accentColor || palette?.accent || "#f5c451";
    const textAlign = cfg.textAlign || "center";
    const position = cfg.position || "above_title";
    const offsetX = Number.isFinite(Number(cfg.offsetX)) ? Number(cfg.offsetX) : 0;
    const offsetY = Number.isFinite(Number(cfg.offsetY)) ? Number(cfg.offsetY) : 0;

    const isBoxed = overlayStyle === "frosted_card" || overlayStyle === "highlight_pill" || overlayStyle === "gold_frame";
    const safeMaxW = Math.max(220, maxWidth);
    const padX = isBoxed ? Math.max(22, Math.round(fontSize * 0.95)) : 18;
    const padY = isBoxed ? Math.max(12, Math.round(fontSize * 0.5)) : overlayStyle === "editorial_lines" ? 14 : 6;
    const innerMaxW = Math.max(160, safeMaxW - padX * 2);

    ctx.save();
    let lines = [];
    while (fontSize >= 14) {
      ctx.font = getDisplayFont(fontFamily, fontSize, weight, style);
      lines = wrapPromoQuoteLines(ctx, text, innerMaxW, letterSpacing, 4);
      const widest = lines.reduce((acc, ln) => Math.max(acc, measureSpacedTextWidth(ctx, ln, letterSpacing)), 0);
      if (widest <= innerMaxW + 8 || fontSize <= 16) break;
      fontSize -= 1;
    }
    const maxLineW = lines.reduce((acc, ln) => Math.max(acc, measureSpacedTextWidth(ctx, ln, letterSpacing)), 0);
    ctx.restore();

    const lineH = Math.round(fontSize * 1.26);
    const textBlockH = lines.length * lineH;
    const boxW = Math.min(safeMaxW, Math.round(maxLineW + padX * 2 + (overlayStyle === "editorial_lines" ? 28 : 0)));
    const boxH = textBlockH + padY * 2;
    return {
      lines,
      fontFamily,
      fontSize,
      weight,
      style,
      letterSpacing,
      overlayStyle,
      textColor,
      accentColor,
      textAlign,
      position,
      offsetX,
      offsetY,
      lineH,
      padX,
      padY,
      boxW,
      boxH,
      isBoxed,
    };
  }

  function drawFadingAccentLine(ctx, x, y, width, height, colorHex, align = "center", peakAlpha = 0.86) {
    if (width <= 0) return;
    const grad = ctx.createLinearGradient(x, 0, x + width, 0);
    if (align === "left") {
      grad.addColorStop(0, rgba(colorHex, peakAlpha));
      grad.addColorStop(0.55, rgba(colorHex, peakAlpha * 0.65));
      grad.addColorStop(1, rgba(colorHex, 0));
    } else if (align === "right") {
      grad.addColorStop(0, rgba(colorHex, 0));
      grad.addColorStop(0.45, rgba(colorHex, peakAlpha * 0.65));
      grad.addColorStop(1, rgba(colorHex, peakAlpha));
    } else {
      grad.addColorStop(0, rgba(colorHex, 0));
      grad.addColorStop(0.25, rgba(colorHex, peakAlpha * 0.55));
      grad.addColorStop(0.5, rgba(colorHex, peakAlpha));
      grad.addColorStop(0.75, rgba(colorHex, peakAlpha * 0.55));
      grad.addColorStop(1, rgba(colorHex, 0));
    }
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, width, height);
  }

  function drawSinglePromoQuoteBlock(ctx, metrics, bounds, anchorX, topY) {
    if (!metrics || !metrics.lines.length) return;
    const {
      lines,
      fontFamily,
      fontSize,
      weight,
      style,
      letterSpacing,
      overlayStyle,
      textColor,
      accentColor,
      textAlign,
      lineH,
      padY,
      boxW,
      boxH,
    } = metrics;

    const minX = bounds.x + 24;
    const maxX = bounds.x + bounds.w - 24;
    let boxX;
    if (textAlign === "left") {
      boxX = Math.max(minX, Math.min(maxX - boxW, anchorX));
    } else if (textAlign === "right") {
      boxX = Math.max(minX, Math.min(maxX - boxW, anchorX - boxW));
    } else {
      boxX = Math.max(minX, Math.min(maxX - boxW, anchorX - boxW / 2));
    }

    ctx.save();
    if (overlayStyle === "frosted_card") {
      const r = Math.min(18, Math.round(boxH * 0.28));
      ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 6;
      roundedRectPath(ctx, boxX, topY, boxW, boxH, r);
      ctx.fillStyle = "rgba(10, 14, 24, 0.62)";
      ctx.fill();
      ctx.shadowColor = "transparent";
      const sheen = ctx.createLinearGradient(boxX, topY, boxX, topY + boxH);
      sheen.addColorStop(0, "rgba(255, 255, 255, 0.14)");
      sheen.addColorStop(0.5, "rgba(255, 255, 255, 0.03)");
      sheen.addColorStop(1, "rgba(0, 0, 0, 0.18)");
      ctx.fillStyle = sheen;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = rgba(accentColor, 0.55);
      ctx.stroke();
    } else if (overlayStyle === "highlight_pill") {
      const r = Math.min(20, Math.round(boxH * 0.36));
      ctx.shadowColor = rgba(accentColor, 0.45);
      ctx.shadowBlur = 20;
      ctx.shadowOffsetY = 5;
      roundedRectPath(ctx, boxX, topY, boxW, boxH, r);
      ctx.fillStyle = accentColor;
      ctx.fill();
      ctx.shadowColor = "transparent";
      const sheen = ctx.createLinearGradient(boxX, topY, boxX, topY + boxH);
      sheen.addColorStop(0, "rgba(255, 255, 255, 0.18)");
      sheen.addColorStop(1, "rgba(0, 0, 0, 0.18)");
      ctx.fillStyle = sheen;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
      ctx.stroke();
    } else if (overlayStyle === "gold_frame") {
      const r = Math.min(14, Math.round(boxH * 0.2));
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = 20;
      ctx.shadowOffsetY = 6;
      roundedRectPath(ctx, boxX, topY, boxW, boxH, r);
      ctx.fillStyle = "rgba(8, 10, 18, 0.84)";
      ctx.fill();
      ctx.shadowColor = rgba(accentColor, 0.42);
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = accentColor;
      ctx.stroke();
      ctx.shadowColor = "transparent";
      if (boxW > 24 && boxH > 20) {
        roundedRectPath(ctx, boxX + 5, topY + 5, boxW - 10, boxH - 10, Math.max(4, r - 4));
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = rgba(accentColor, 0.4);
        ctx.stroke();
      }
    } else if (overlayStyle === "editorial_lines") {
      const barW = Math.min(bounds.w - 76, Math.max(240, Math.round(boxW * 0.82)));
      const barX =
        textAlign === "left"
          ? boxX + metrics.padX
          : textAlign === "right"
            ? boxX + boxW - metrics.padX - barW
            : boxX + boxW / 2 - barW / 2;
      drawFadingAccentLine(ctx, barX, topY + 2, barW, 2, accentColor, textAlign, 0.88);
      drawFadingAccentLine(ctx, barX, topY + boxH - 4, barW, 2, accentColor, textAlign, 0.88);
    }

    ctx.font = getDisplayFont(fontFamily, fontSize, weight, style);
    ctx.textBaseline = "middle";
    ctx.fillStyle = textColor;
    if (overlayStyle !== "highlight_pill") {
      ctx.shadowColor = "rgba(0, 0, 0, 0.88)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 2;
    } else {
      ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1;
    }

    const drawTextX =
      textAlign === "left"
        ? boxX + metrics.padX
        : textAlign === "right"
          ? boxX + boxW - metrics.padX
          : boxX + boxW / 2;
    const maxTextW = Math.max(80, boxW - 24);
    let lineY = topY + padY + lineH / 2;
    for (const ln of lines) {
      drawSpacedText(ctx, ln, drawTextX, lineY, letterSpacing, maxTextW, textAlign);
      lineY += lineH;
    }
    ctx.restore();
  }

  function drawSinglePromoQuoteAtAnchor(ctx, metrics, bounds, defaultTopY) {
    if (!metrics) return;
    let anchorX;
    if (metrics.textAlign === "left") {
      anchorX = bounds.x + 36;
    } else if (metrics.textAlign === "right") {
      anchorX = bounds.x + bounds.w - 36;
    } else {
      anchorX = bounds.x + bounds.w / 2;
    }
    let topY = defaultTopY;
    if (metrics.position === "top_poster") {
      topY = bounds.y + 34;
    } else if (metrics.position === "upper_poster") {
      topY = bounds.y + Math.round(bounds.h * 0.22);
    } else if (metrics.position === "center_poster") {
      topY = bounds.y + Math.round((bounds.h - metrics.boxH) * 0.43);
    }
    drawSinglePromoQuoteBlock(ctx, metrics, bounds, anchorX + metrics.offsetX, topY + metrics.offsetY);
  }


  const SINGLE_LAYOUT_DEFAULTS = {
    single_additional_show: {
      headlineText: "ADDITIONAL\nSHOW",
      headlineFont: "Anton",
      headlineSize: 72,
      headlineColor: "#ffffff",
      headlineSpacing: 1.5,
      subheadlineText: "",
      subheadlineFont: "Oswald",
      subheadlineSize: 22,
      subheadlineColor: "#e2e8f0",
      pillBgColor: "#f97316",
      pillTextColor: "#ffffff",
      dateChipBgColor: "#ffffff",
      dateChipTextColor: "#0f172a",
      pillRadius: 24,
      pillIconType: "clock",
      artworkAspect: "16_9",
      artworkRadius: 24,
      topWashOpacity: 34,
      bottomWashOpacity: 50,
    },
    single_price_drop: {
      headlineText: "SPECIAL OFFER",
      headlineFont: "Anton",
      headlineSize: 54,
      headlineColor: "#ffffff",
      headlineSpacing: 1.5,
      subheadlineText: "",
      subheadlineFont: "Oswald",
      subheadlineSize: 22,
      subheadlineColor: "#cbd5e1",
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
      topWashOpacity: 24,
      bottomWashOpacity: 45,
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
      bottomWashOpacity: 20,
    },
    single_editorial_split: {
      headlineText: "NOW SHOWING",
      headlineFont: "Bebas Neue",
      headlineSize: 30,
      headlineColor: "#ffffff",
      headlineSpacing: 2,
      subheadlineText: "",
      subheadlineFont: "Playfair Display",
      subheadlineSize: 20,
      subheadlineColor: "#cbd5e1",
      artworkAspect: "tall",
      artworkRadius: 18,
      topWashOpacity: 20,
      bottomWashOpacity: 40,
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
      topWashOpacity: 25,
      bottomWashOpacity: 50,
    },
  };

  function resolveSinglePromoConfig(state, layoutMode, palette) {
    const base = SINGLE_LAYOUT_DEFAULTS[layoutMode] || SINGLE_LAYOUT_DEFAULTS.single_additional_show;
    const userCfg = state.design?.singlePromoConfig || {};
    const num = (v, fb) => (v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : fb);
    const str = (v, fb) => (v !== undefined && v !== null ? String(v) : fb);
    return {
      headlineText: str(userCfg.headlineText, base.headlineText || "ADDITIONAL\nSHOW"),
      headlineFont: str(userCfg.headlineFont || base.headlineFont, "Anton"),
      headlineSize: num(userCfg.headlineSize, base.headlineSize || 64),
      headlineColor: str(userCfg.headlineColor || base.headlineColor, "#ffffff"),
      headlineSpacing: num(userCfg.headlineSpacing, base.headlineSpacing ?? 1.5),
      subheadlineText: str(userCfg.subheadlineText, base.subheadlineText || ""),
      subheadlineFont: str(userCfg.subheadlineFont || base.subheadlineFont, "Oswald"),
      subheadlineSize: num(userCfg.subheadlineSize, base.subheadlineSize || 22),
      subheadlineColor: str(userCfg.subheadlineColor || base.subheadlineColor, "#e2e8f0"),
      showDateChip: userCfg.showDateChip !== false,
      dateOverrideText: str(userCfg.dateOverrideText, ""),
      dateChipBgColor: str(userCfg.dateChipBgColor || base.dateChipBgColor, "#ffffff"),
      dateChipTextColor: str(userCfg.dateChipTextColor || base.dateChipTextColor, "#0f172a"),
      pillBgColor: str(userCfg.pillBgColor || base.pillBgColor || palette?.accent, "#f97316"),
      pillTextColor: str(userCfg.pillTextColor || base.pillTextColor, "#ffffff"),
      pillRadius: num(userCfg.pillRadius, base.pillRadius ?? 22),
      pillIconType: str(userCfg.pillIconType || base.pillIconType, "sunrise"),
      offerLabelText: str(userCfg.offerLabelText, base.offerLabelText || "TICKET PRICE SLASHED TO"),
      offerLabelColor: str(userCfg.offerLabelColor || base.offerLabelColor, "#f8fafc"),
      offerPreText: str(userCfg.offerPreText, base.offerPreText || "FROM"),
      offerBoxBgColor: str(userCfg.offerBoxBgColor || base.offerBoxBgColor, "#0ea5e9"),
      offerBoxTextColor: str(userCfg.offerBoxTextColor || base.offerBoxTextColor, "#ffffff"),
      offerPriceText: str(userCfg.offerPriceText, base.offerPriceText || "\u20b9150/-"),
      offerPriceColor: str(userCfg.offerPriceColor || base.offerPriceColor, "#22c55e"),
      offerPriceSize: num(userCfg.offerPriceSize, base.offerPriceSize || 108),
      showTimings: userCfg.showTimings !== false,
      timingSizeScale: num(userCfg.timingSizeScale, base.timingSizeScale ?? 120),
      artworkScale: num(userCfg.artworkScale, base.artworkScale ?? 100),
      artworkAspect: str(userCfg.artworkAspect || base.artworkAspect, "auto"),
      artworkRadius: num(userCfg.artworkRadius, base.artworkRadius ?? 24),
      topWashOpacity: num(userCfg.topWashOpacity, base.topWashOpacity ?? 36),
      bottomWashOpacity: num(userCfg.bottomWashOpacity, base.bottomWashOpacity ?? 55),
      blockOffsetY: num(userCfg.blockOffsetY, 0),
    };
  }

  function formatAnnouncementDateLabel(header, cfg, style = "words") {
    const override = String(cfg?.dateOverrideText || "").trim();
    if (override) return override.toUpperCase();
    const parseIso = (isoStr) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoStr || "").trim());
      if (!m) return null;
      return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    };
    const dFrom = parseIso(header?.fromDate);
    const dTo = parseIso(header?.toDate);
    const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    const days = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
    if (!dFrom) {
      return String(header?.dateText || "").trim().toUpperCase();
    }
    if (dTo && dTo.getTime() !== dFrom.getTime()) {
      const fStr = `${String(dFrom.getDate()).padStart(2, "0")} ${months[dFrom.getMonth()]}`;
      const tStr = `${String(dTo.getDate()).padStart(2, "0")} ${months[dTo.getMonth()]} ${dTo.getFullYear()}`;
      return `${fStr} - ${tStr}`;
    }
    const dd = String(dFrom.getDate()).padStart(2, "0");
    const mm = String(dFrom.getMonth() + 1).padStart(2, "0");
    const yyyy = dFrom.getFullYear();
    const dayName = days[dFrom.getDay()];
    if (style === "numeric_box") {
      return `${dd}-${mm}-${yyyy} ( ${dayName} )`;
    }
    return `${dd} ${months[dFrom.getMonth()]} ${yyyy} (${dayName})`;
  }

  function resolvePromoArtworkSize(maxW, maxH, pImg, aspectMode) {
    const imgRatio = pImg && pImg.width && pImg.height ? pImg.width / pImg.height : 1.6;
    if (aspectMode === "16_9") {
      const h = Math.min(maxH, Math.round(maxW / 1.778));
      return { w: Math.min(maxW, Math.round(h * 1.778)), h };
    }
    if (aspectMode === "4_3") {
      const h = Math.min(maxH, Math.round(maxW / 1.333));
      return { w: Math.min(maxW, Math.round(h * 1.333)), h };
    }
    if (aspectMode === "square") {
      const side = Math.min(maxW, maxH);
      return { w: side, h: side };
    }
    if (aspectMode === "tall") {
      return { w: Math.min(maxW, Math.round(maxH * 0.68)), h: maxH };
    }
    if (imgRatio >= 1) {
      const h = Math.min(maxH, Math.max(220, Math.round(maxW / imgRatio)));
      return { w: maxW, h };
    }
    const w = Math.min(maxW, Math.max(Math.min(maxW, 460), Math.round(maxH * imgRatio)));
    return { w, h: maxH };
  }

  function drawPromoPillIcon(ctx, iconType, cx, cy, size, color = "#facc15") {
    if (!iconType || iconType === "none") return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (iconType === "sunrise") {
      const r = size * 0.34;
      ctx.beginPath();
      ctx.arc(0, size * 0.14, r, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = Math.max(2, size * 0.085);
      for (let i = 0; i < 5; i += 1) {
        const ang = Math.PI + (i * Math.PI) / 4;
        const r1 = r * 1.35;
        const r2 = r * 1.8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r1, size * 0.14 + Math.sin(ang) * r1);
        ctx.lineTo(Math.cos(ang) * r2, size * 0.14 + Math.sin(ang) * r2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-size * 0.48, size * 0.28);
      ctx.lineTo(size * 0.48, size * 0.28);
      ctx.stroke();
    } else if (iconType === "star") {
      ctx.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const rad = i % 2 === 0 ? size * 0.46 : size * 0.2;
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    } else if (iconType === "clock") {
      const r = size * 0.42;
      ctx.lineWidth = Math.max(2, size * 0.09);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r * 0.56);
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.44, r * 0.2);
      ctx.stroke();
    } else if (iconType === "flame") {
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.48);
      ctx.bezierCurveTo(size * 0.36, -size * 0.14, size * 0.42, size * 0.28, 0, size * 0.48);
      ctx.bezierCurveTo(-size * 0.42, size * 0.28, -size * 0.36, -size * 0.14, 0, -size * 0.48);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderSingleAdditionalShowLayout(ctx, movie, pImg, area, state, palette) {
    const cfg = resolveSinglePromoConfig(state, "single_additional_show", palette);
    const pillBg = cfg.pillBgColor || "#f97316";
    const pillInk = cfg.pillTextColor || "#ffffff";
    const centerX = area.x + area.w / 2;

    ctx.save();
    const glow = ctx.createRadialGradient(centerX, area.y + area.h * 0.46, 40, centerX, area.y + area.h * 0.46, area.w * 0.65);
    glow.addColorStop(0, rgba(pillBg, 0.34));
    glow.addColorStop(0.55, rgba(pillBg, 0.11));
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(area.x - 40, area.y, area.w + 80, area.h);
    ctx.restore();

    let cursorY = area.y + 8 + cfg.blockOffsetY;

    const headLines = String(cfg.headlineText || "ADDITIONAL\nSHOW")
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);
    if (headLines.length) {
      let headSize = Math.max(30, Math.min(108, cfg.headlineSize));
      const maxHeadW = area.w - 60;
      ctx.save();
      for (const ln of headLines) {
        ctx.font = getDisplayFont(cfg.headlineFont, headSize, 800);
        while (measureSpacedTextWidth(ctx, ln, cfg.headlineSpacing) > maxHeadW && headSize > 26) {
          headSize -= 2;
          ctx.font = getDisplayFont(cfg.headlineFont, headSize, 800);
        }
      }
      ctx.fillStyle = cfg.headlineColor || "#ffffff";
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 16;
      ctx.textBaseline = "top";
      const lineStep = Math.round(headSize * 1.05);
      for (const ln of headLines) {
        drawSpacedText(ctx, ln, centerX, cursorY, cfg.headlineSpacing, maxHeadW, "center");
        cursorY += lineStep;
      }
      ctx.restore();
      cursorY += 8;
    }

    if (cfg.subheadlineText.trim()) {
      ctx.save();
      ctx.font = getDisplayFont(cfg.subheadlineFont, cfg.subheadlineSize, 700);
      ctx.fillStyle = cfg.subheadlineColor;
      ctx.textBaseline = "top";
      drawSpacedText(ctx, cfg.subheadlineText.trim(), centerX, cursorY, 1.2, area.w - 80, "center");
      ctx.restore();
      cursorY += Math.round(cfg.subheadlineSize * 1.25) + 4;
    }

    if (cfg.showDateChip) {
      const dateStr = formatAnnouncementDateLabel(state.header, cfg, "words");
      if (dateStr) {
        ctx.save();
        ctx.font = getDisplayFont("Oswald", 21, 700);
        ctx.fillStyle = "rgba(241, 245, 249, 0.92)";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        drawSpacedText(ctx, dateStr, centerX, cursorY, 1.1, area.w - 100, "center");
        ctx.restore();
        cursorY += 32;
      }
    }

    const tracks = getMovieAudioTracks(movie);
    const primaryTimes = tracks[0]?.timings?.length ? tracks[0].timings : (movie.timings || []);
    const timeStr = primaryTimes.length ? primaryTimes.join("  \u2022  ") : "SHOWTIME";
    const metaSub = [
      formatLanguageFull(movie.language),
      movie.format && movie.format !== "2D" ? movie.format : "",
      movie.certification || "",
    ]
      .filter(Boolean)
      .join(" \u2022 ")
      .toUpperCase();

    const pillMaxW = Math.min(area.w - 40, 760);
    const leftTitleText = String(movie.title || "UNTITLED").toUpperCase();
    let leftFontSize = 30;
    let rightFontSize = Math.round((primaryTimes.length <= 1 ? 42 : primaryTimes.length === 2 ? 32 : 24) * Math.max(0.7, Math.min(1.45, cfg.timingSizeScale / 115)));

    ctx.save();
    ctx.font = getDisplayFont("Oswald", leftFontSize, 700);
    const leftMaxW = pillMaxW * 0.44;
    while (ctx.measureText(leftTitleText).width > leftMaxW && leftFontSize > 18) {
      leftFontSize -= 1;
      ctx.font = getDisplayFont("Oswald", leftFontSize, 700);
    }
    const leftW = Math.max(150, ctx.measureText(leftTitleText).width);

    ctx.font = getDisplayFont("Anton", rightFontSize, 800);
    const rightMaxW = pillMaxW * 0.46;
    while (ctx.measureText(timeStr).width > rightMaxW && rightFontSize > 16) {
      rightFontSize -= 1;
      ctx.font = getDisplayFont("Anton", rightFontSize, 800);
    }
    const rightW = Math.max(140, ctx.measureText(timeStr).width);
    ctx.restore();

    const pillPadX = 30;
    const divGap = 32;
    const pillW = Math.min(pillMaxW, Math.max(360, Math.round(leftW + rightW + pillPadX * 2 + divGap)));
    const pillH = metaSub ? 88 : 74;
    const pillX = centerX - pillW / 2;
    const pillY = cursorY + 4;
    const pillRad = Math.min(Math.round(pillH / 2), Math.max(6, cfg.pillRadius));

    ctx.save();
    ctx.shadowColor = rgba(pillBg, 0.45);
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 6;
    roundedRectPath(ctx, pillX, pillY, pillW, pillH, pillRad);
    ctx.fillStyle = pillBg;
    ctx.fill();
    ctx.shadowColor = "transparent";
    const sheen = ctx.createLinearGradient(pillX, pillY, pillX, pillY + pillH);
    sheen.addColorStop(0, "rgba(255,255,255,0.16)");
    sheen.addColorStop(1, "rgba(0,0,0,0.12)");
    ctx.fillStyle = sheen;
    ctx.fill();

    const splitRatio = leftW / Math.max(1, leftW + rightW);
    const divX = pillX + pillPadX + (pillW - pillPadX * 2 - divGap) * splitRatio + divGap / 2;
    ctx.strokeStyle = rgba(pillInk, 0.6);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(divX, pillY + 14);
    ctx.lineTo(divX, pillY + pillH - 14);
    ctx.stroke();

    const leftCx = pillX + (divX - pillX) / 2;
    ctx.fillStyle = pillInk;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = getDisplayFont("Oswald", leftFontSize, 700);
    ctx.fillText(leftTitleText, leftCx, metaSub ? pillY + pillH * 0.36 : pillY + pillH * 0.5, divX - pillX - 24);
    if (metaSub) {
      ctx.font = '700 15px "Plus Jakarta Sans", "Inter", sans-serif';
      ctx.fillStyle = rgba(pillInk, 0.88);
      ctx.fillText(metaSub, leftCx, pillY + pillH * 0.73, divX - pillX - 24);
    }

    const rightCx = divX + (pillX + pillW - divX) / 2;
    ctx.fillStyle = "#0b0f19";
    if (pillBg.toLowerCase() === "#0b0f19" || pillBg.toLowerCase() === "#0f172a") {
      ctx.fillStyle = pillInk;
    }
    ctx.font = getDisplayFont("Anton", rightFontSize, 800);
    ctx.fillText(timeStr, rightCx, pillY + pillH / 2 + 1, pillX + pillW - divX - 22);
    ctx.restore();

    cursorY = pillY + pillH + 22;

    if (tracks.length > 1) {
      const extraText = tracks
        .slice(1)
        .map((tr) => `${formatLanguageFull(tr.language).toUpperCase()}: ${(tr.timings || []).join(", ")}`)
        .join("   |   ");
      ctx.save();
      ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = palette.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(extraText, centerX, cursorY - 12, area.w - 80);
      ctx.restore();
      cursorY += 16;
    }

    const availArtH = Math.max(200, area.y + area.h - 10 - cursorY);
    const maxArtW = Math.min(area.w - 28, 880);
    const { w: artW, h: artH } = resolvePromoArtworkSize(maxArtW, availArtH, pImg, cfg.artworkAspect);
    const artX = centerX - artW / 2;
    const artY = cursorY + Math.max(0, (availArtH - artH) / 2);
    const artRadius = Math.max(8, cfg.artworkRadius);

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    roundedRectPath(ctx, artX, artY, artW, artH, artRadius);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.restore();

    if (pImg) {
      ctx.save();
      roundedRectPath(ctx, artX, artY, artW, artH, artRadius);
      ctx.clip();
      const focus = resolveFadeFocus(movie, 0.35);
      const metrics = drawCoverAligned(ctx, pImg, artX, artY, artW, artH, focus.alignX, focus.alignY, focus.zoom);
      lastFadePosterZones.push({
        uid: movie.uid,
        x: artX,
        y: artY,
        w: artW,
        h: artH,
        defaultY: 35,
        overflowW: metrics.overflowW,
        overflowH: metrics.overflowH,
      });
      ctx.restore();
    } else {
      drawPosterPlaceholder(ctx, artX, artY, artW, artH, artRadius, palette, movie.title);
    }

    ctx.save();
    roundedRectPath(ctx, artX, artY, artW, artH, artRadius);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = rgba(pillBg, 0.42);
    ctx.stroke();
    ctx.restore();
    drawPosterCornerBadges(ctx, movie, artX, artY, artW, artH);
  }

  function renderSinglePriceDropLayout(ctx, movie, pImg, area, state, palette) {
    const cfg = resolveSinglePromoConfig(state, "single_price_drop", palette);
    const centerX = area.x + area.w / 2;
    const priceColor = cfg.offerPriceColor || "#22c55e";
    const boxBg = cfg.offerBoxBgColor || "#0ea5e9";
    const boxText = cfg.offerBoxTextColor || "#ffffff";

    ctx.save();
    const glow = ctx.createRadialGradient(centerX + 180, area.y + area.h * 0.78, 30, centerX + 180, area.y + area.h * 0.78, area.w * 0.55);
    glow.addColorStop(0, rgba(priceColor, 0.22));
    glow.addColorStop(0.55, rgba(boxBg, 0.1));
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(area.x - 40, area.y, area.w + 80, area.h);
    ctx.restore();

    const hasTimings = cfg.showTimings && ((movie.timings && movie.timings.length) || (movie.audioShows && movie.audioShows.length));
    const calloutH = 160;
    const calloutY = area.y + area.h - calloutH - 8 + cfg.blockOffsetY;
    const titleSectionH = 88;
    const reservedTimingH = hasTimings ? 195 : 22;
    const baseMaxArtH = Math.max(210, calloutY - area.y - titleSectionH - reservedTimingH - 20);
    const scaledMaxArtH = Math.max(
      180,
      Math.min(calloutY - area.y - titleSectionH - 24, Math.round(baseMaxArtH * (cfg.artworkScale / 100)))
    );
    const maxArtW = Math.min(area.w - 28, 900);
    const { w: artW, h: artH } = resolvePromoArtworkSize(maxArtW, scaledMaxArtH, pImg, cfg.artworkAspect);
    const artX = centerX - artW / 2;
    const artY = area.y + 8;
    const artRadius = Math.max(8, cfg.artworkRadius);

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.74)";
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 8;
    roundedRectPath(ctx, artX, artY, artW, artH, artRadius);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.restore();

    if (pImg) {
      ctx.save();
      roundedRectPath(ctx, artX, artY, artW, artH, artRadius);
      ctx.clip();
      const focus = resolveFadeFocus(movie, 0.3);
      const metrics = drawCoverAligned(ctx, pImg, artX, artY, artW, artH, focus.alignX, focus.alignY, focus.zoom);
      lastFadePosterZones.push({
        uid: movie.uid,
        x: artX,
        y: artY,
        w: artW,
        h: artH,
        defaultY: 30,
        overflowW: metrics.overflowW,
        overflowH: metrics.overflowH,
      });
      ctx.restore();
    } else {
      drawPosterPlaceholder(ctx, artX, artY, artW, artH, artRadius, palette, movie.title);
    }

    ctx.save();
    roundedRectPath(ctx, artX, artY, artW, artH, artRadius);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = rgba(palette.accent, 0.35);
    ctx.stroke();
    ctx.restore();
    drawPosterCornerBadges(ctx, movie, artX, artY, artW, artH);

    let cursorY = artY + artH + 18;
    const titleSize = getMovieTitleFontSize(34, state);
    ctx.save();
    ctx.font = getDisplayFont("Anton", titleSize, 800);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(String(movie.title || "UNTITLED").toUpperCase(), centerX, cursorY, area.w - 60);
    cursorY += Math.round(titleSize * 1.15);

    const metaStr = buildMetaString(movie).toUpperCase();
    if (metaStr) {
      ctx.font = '600 18px "Plus Jakarta Sans", "Inter", sans-serif';
      ctx.fillStyle = "rgba(226, 232, 240, 0.88)";
      ctx.fillText(metaStr, centerX, cursorY + 2, area.w - 60);
      cursorY += 32;
    }
    ctx.restore();

    if (hasTimings) {
      const availTimingH = Math.max(84, calloutY - 14 - cursorY);
      const effectiveDesign = {
        ...state.design,
        timingScale: Math.max(
          60,
          Math.min(185, Math.round(((Number(state.design?.timingScale) || 105) * cfg.timingSizeScale) / 100))
        ),
        timingSizeMode: cfg.timingSizeScale >= 120 ? "large" : state.design?.timingSizeMode || "auto",
      };
      const timingBoxW = area.w - 60;
      const measuredH = drawMovieShowtimeGroups(
        ctx,
        movie,
        area.x + 30,
        cursorY,
        timingBoxW,
        availTimingH,
        { centerAlign: true, pillStyle: state.design.pillStyle, unclamped: true, dryRun: true },
        effectiveDesign,
        palette
      );
      const drawTimingY = cursorY + Math.max(0, Math.round((availTimingH - (measuredH || availTimingH)) / 2));
      drawMovieShowtimeGroups(
        ctx,
        movie,
        area.x + 30,
        drawTimingY,
        timingBoxW,
        availTimingH,
        { centerAlign: true, pillStyle: state.design.pillStyle, unclamped: true },
        effectiveDesign,
        palette
      );
    }
    const leftBlockX = area.x + 28;
    const leftBlockW = Math.round(area.w * 0.44);

    ctx.save();
    ctx.font = getDisplayFont("Oswald", 30, 700);
    ctx.fillStyle = cfg.offerLabelColor || "#f8fafc";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(String(cfg.offerLabelText || "TICKET PRICE SLASHED TO").toUpperCase(), leftBlockX, calloutY, leftBlockW + 40);

    const boxY = calloutY + 42;
    const boxH = 104;
    ctx.fillStyle = boxBg;
    roundedRectPath(ctx, leftBlockX, boxY, leftBlockW, boxH, 6);
    ctx.fill();

    ctx.fillStyle = boxText;
    ctx.font = getDisplayFont("Anton", 40, 800);
    ctx.fillText(String(cfg.offerPreText || "FROM").toUpperCase(), leftBlockX + 18, boxY + 12, leftBlockW - 36);

    if (cfg.showDateChip) {
      const dateStr = formatAnnouncementDateLabel(state.header, cfg, "words");
      if (dateStr) {
        ctx.font = getDisplayFont("Oswald", 22, 700);
        ctx.fillStyle = rgba(boxText, 0.94);
        ctx.fillText(dateStr, leftBlockX + 18, boxY + 62, leftBlockW - 36);
      }
    }

    const priceText = String(cfg.offerPriceText || "\u20b9150/-").trim();
    const rightX = area.x + area.w - 28;
    const rightMaxW = area.w - leftBlockW - 76;
    let pSize = Math.max(48, Math.min(154, cfg.offerPriceSize));
    ctx.font = getDisplayFont("Anton", pSize, 900);
    while (ctx.measureText(priceText).width > rightMaxW && pSize > 42) {
      pSize -= 2;
      ctx.font = getDisplayFont("Anton", pSize, 900);
    }
    ctx.fillStyle = priceColor;
    ctx.shadowColor = rgba(priceColor, 0.45);
    ctx.shadowBlur = 26;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(priceText, rightX, calloutY + 86, rightMaxW);
    ctx.restore();
  }

  function renderSingleMorningDemandLayout(ctx, movie, pImg, area, state, palette) {
    const cfg = resolveSinglePromoConfig(state, "single_morning_demand", palette);
    const radius = Math.max(12, cfg.artworkRadius);
    const cardW = area.w;
    const cardH = area.h - 6;
    const cardX = area.x;
    const cardY = area.y + (area.h - cardH) / 2;
    const centerX = cardX + cardW / 2;

    ctx.save();
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.clip();

    if (pImg) {
      const focus = resolveFadeFocus(movie, 0.45);
      const metrics = drawCoverAligned(ctx, pImg, cardX, cardY, cardW, cardH, focus.alignX, focus.alignY, focus.zoom);
      lastFadePosterZones.push({
        uid: movie.uid,
        x: cardX,
        y: cardY,
        w: cardW,
        h: cardH,
        defaultY: 45,
        overflowW: metrics.overflowW,
        overflowH: metrics.overflowH,
      });
    } else {
      drawPosterPlaceholder(ctx, cardX, cardY, cardW, cardH, 0, palette, movie.title);
    }

    const topWash = Math.max(0, Math.min(0.88, cfg.topWashOpacity / 100));
    if (topWash > 0.01) {
      const topScrim = ctx.createLinearGradient(0, cardY, 0, cardY + cardH * 0.46);
      const headRgb = hexToRgb(cfg.headlineColor || "#0f172a");
      const brightHead = headRgb.r + headRgb.g + headRgb.b > 380;
      const washRgb = brightHead ? "6, 10, 18" : "215, 232, 248";
      topScrim.addColorStop(0, `rgba(${washRgb}, ${topWash})`);
      topScrim.addColorStop(0.6, `rgba(${washRgb}, ${topWash * 0.42})`);
      topScrim.addColorStop(1, `rgba(${washRgb}, 0)`);
      ctx.fillStyle = topScrim;
      ctx.fillRect(cardX, cardY, cardW, cardH * 0.46);
    }
    ctx.restore();

    ctx.save();
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = rgba(palette.accent, 0.42);
    ctx.stroke();
    ctx.restore();
    drawPosterCornerBadges(ctx, movie, cardX, cardY, cardW, cardH);

    let cursorY = cardY + 34 + cfg.blockOffsetY;
    const maxW = cardW - 68;

    const headLines = String(cfg.headlineText || "ROMANTIC BLOCKBUSTER")
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 2);
    if (headLines.length) {
      let hSize = Math.max(28, Math.min(96, cfg.headlineSize));
      ctx.save();
      for (const ln of headLines) {
        ctx.font = getDisplayFont(cfg.headlineFont, hSize, 800);
        while (measureSpacedTextWidth(ctx, ln, cfg.headlineSpacing) > maxW && hSize > 24) {
          hSize -= 2;
          ctx.font = getDisplayFont(cfg.headlineFont, hSize, 800);
        }
      }
      ctx.fillStyle = cfg.headlineColor || "#0f172a";
      ctx.textBaseline = "top";
      for (const ln of headLines) {
        drawSpacedText(ctx, ln, centerX, cursorY, cfg.headlineSpacing, maxW, "center");
        cursorY += Math.round(hSize * 1.06);
      }
      ctx.restore();
      cursorY += 8;
    }

    if (cfg.subheadlineText.trim()) {
      let sSize = Math.max(13, Math.min(38, cfg.subheadlineSize));
      ctx.save();
      ctx.font = getDisplayFont(cfg.subheadlineFont, sSize, 700);
      while (measureSpacedTextWidth(ctx, cfg.subheadlineText.trim(), 1.2) > maxW && sSize > 12) {
        sSize -= 1;
        ctx.font = getDisplayFont(cfg.subheadlineFont, sSize, 700);
      }
      ctx.fillStyle = cfg.subheadlineColor || "#0f172a";
      ctx.textBaseline = "top";
      drawSpacedText(ctx, cfg.subheadlineText.trim(), centerX, cursorY, 1.2, maxW, "center");
      ctx.restore();
      cursorY += Math.round(sSize * 1.3) + 12;
    }

    if (cfg.showDateChip) {
      const dateStr = formatAnnouncementDateLabel(state.header, cfg, "numeric_box");
      if (dateStr) {
        ctx.save();
        ctx.font = getDisplayFont("Oswald", 24, 700);
        const dw = Math.min(maxW - 40, ctx.measureText(dateStr).width + 44);
        const dh = 46;
        const dx = centerX - dw / 2;
        ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 4;
        ctx.fillStyle = cfg.dateChipBgColor || "#ffffff";
        roundedRectPath(ctx, dx, cursorY, dw, dh, 4);
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = rgba(cfg.pillBgColor || "#1d4ed8", 0.32);
        ctx.stroke();

        ctx.fillStyle = cfg.dateChipTextColor || "#0f172a";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(dateStr, centerX, cursorY + dh / 2 + 1, dw - 20);
        ctx.restore();
        cursorY += dh + 14;
      }
    }

    const tracks = getMovieAudioTracks(movie);
    const allTimings = tracks[0]?.timings?.length ? tracks[0].timings : (movie.timings || []);
    const pipeTimes = allTimings.length ? allTimings.join("  |  ") : "SHOWTIMES";
    const hasIcon = cfg.pillIconType && cfg.pillIconType !== "none";
    const iconSize = 36;
    const iconSlot = hasIcon ? iconSize + 14 : 0;

    let tFontSize = Math.round(30 * Math.max(0.7, Math.min(1.45, cfg.timingSizeScale / 115)));
    ctx.save();
    ctx.font = getDisplayFont("Oswald", tFontSize, 700);
    const maxRibbonW = cardW - 56;
    while (ctx.measureText(pipeTimes).width + iconSlot + 60 > maxRibbonW && tFontSize > 16) {
      tFontSize -= 1;
      ctx.font = getDisplayFont("Oswald", tFontSize, 700);
    }
    const textW = ctx.measureText(pipeTimes).width;
    const ribbonW = Math.min(maxRibbonW, Math.max(280, Math.round(textW + iconSlot + 64)));
    const ribbonH = Math.max(64, Math.round(tFontSize * 1.9));
    const ribbonX = centerX - ribbonW / 2;
    const ribbonRad = Math.min(Math.round(ribbonH / 2), Math.max(6, cfg.pillRadius));

    ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    roundedRectPath(ctx, ribbonX, cursorY, ribbonW, ribbonH, ribbonRad);
    ctx.fillStyle = cfg.pillBgColor || "#1d4ed8";
    ctx.fill();
    ctx.shadowColor = "transparent";

    const contentTotalW = iconSlot + textW;
    const startContentX = centerX - contentTotalW / 2;
    if (hasIcon) {
      drawPromoPillIcon(ctx, cfg.pillIconType, startContentX + iconSize / 2, cursorY + ribbonH / 2, iconSize, "#facc15");
    }
    ctx.fillStyle = cfg.pillTextColor || "#ffffff";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(pipeTimes, startContentX + iconSlot, cursorY + ribbonH / 2 + 1, ribbonW - iconSlot - 32);
    ctx.restore();

    if (state.design.showMetaBadges !== false) {
      const bottomStr = [movie.title, buildMetaString(movie)].filter(Boolean).join("  \u2022  ");
      if (bottomStr) {
        ctx.save();
        ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
        const bw = Math.min(cardW - 80, ctx.measureText(bottomStr).width + 36);
        const bh = 32;
        const bx = centerX - bw / 2;
        const by = cardY + cardH - bh - 16;
        roundedRectPath(ctx, bx, by, bw, bh, 16);
        ctx.fillStyle = "rgba(8, 10, 18, 0.72)";
        ctx.fill();
        ctx.fillStyle = "rgba(241, 245, 249, 0.92)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(bottomStr, centerX, by + bh / 2, bw - 24);
        ctx.restore();
      }
    }
  }

  function renderSingleEditorialSplitLayout(ctx, movie, pImg, area, state, palette) {
    const cfg = resolveSinglePromoConfig(state, "single_editorial_split", palette);
    const cardH = Math.min(890, area.h - 14);
    const cardW = area.w;
    const cardX = area.x;
    const cardY = area.y + (area.h - cardH) / 2;
    const cardRadius = Math.max(16, cfg.artworkRadius);

    ctx.save();
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.restore();

    if (state.design?.highlightPoster !== false) {
      drawCardBackdrop(ctx, pImg, cardX, cardY, cardW, cardH, cardRadius, palette);
    }

    ctx.save();
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();
    ctx.restore();

    const pad = 28;
    const posterH = cardH - pad * 2;
    const posterW = Math.min(460, Math.round(posterH * 0.67));
    const posterX = cardX + pad;
    const posterY = cardY + pad;

    if (pImg) {
      ctx.save();
      roundedRectPath(ctx, posterX, posterY, posterW, posterH, Math.max(12, Number(state.design.posterRadius) || 14));
      ctx.clip();
      const focus = resolveFadeFocus(movie, 0.5);
      const metrics = drawCoverAligned(ctx, pImg, posterX, posterY, posterW, posterH, focus.alignX, focus.alignY, focus.zoom);
      lastFadePosterZones.push({
        uid: movie.uid,
        x: posterX,
        y: posterY,
        w: posterW,
        h: posterH,
        defaultY: 50,
        overflowW: metrics.overflowW,
        overflowH: metrics.overflowH,
      });
      ctx.restore();
    } else {
      drawPosterPlaceholder(ctx, posterX, posterY, posterW, posterH, 14, palette, movie.title);
    }
    drawPosterCornerBadges(ctx, movie, posterX, posterY, posterW, posterH);

    const textX = posterX + posterW + 34;
    const textW = cardX + cardW - pad - textX;
    let cursorY = posterY + 12 + cfg.blockOffsetY;

    const kicker = String(cfg.headlineText || "NOW SHOWING").replace(/\n/g, " ").trim();
    if (kicker) {
      ctx.save();
      ctx.font = getDisplayFont(cfg.headlineFont, Math.min(24, cfg.headlineSize), 800);
      const kw = Math.min(textW, ctx.measureText(kicker).width + 30);
      const kh = 38;
      roundedRectPath(ctx, textX, cursorY, kw, kh, 10);
      ctx.fillStyle = cfg.pillBgColor || palette.accent;
      ctx.fill();
      ctx.fillStyle = cfg.pillTextColor || "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(kicker, textX + kw / 2, cursorY + kh / 2 + 1, kw - 18);
      ctx.restore();
      cursorY += kh + 18;
    }

    const titleSize = getMovieTitleFontSize(40, state);
    ctx.save();
    ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
    ctx.fillStyle = palette.text;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const tLines = wrapLines(ctx, movie.title, textW, 3);
    for (const ln of tLines) {
      ctx.fillText(ln, textX, cursorY, textW);
      cursorY += Math.round(titleSize * 1.16);
    }

    if (cfg.subheadlineText.trim()) {
      cursorY += 6;
      ctx.font = getDisplayFont(cfg.subheadlineFont, Math.min(22, cfg.subheadlineSize), 600, "italic");
      ctx.fillStyle = cfg.subheadlineColor || palette.muted;
      const sLines = wrapLines(ctx, cfg.subheadlineText.trim(), textW, 2);
      for (const ln of sLines) {
        ctx.fillText(ln, textX, cursorY, textW);
        cursorY += Math.round(Math.min(22, cfg.subheadlineSize) * 1.25);
      }
    }

    const metaStr = state.design.showMetaBadges !== false ? buildMetaString(movie) : "";
    if (metaStr) {
      cursorY += 8;
      ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = palette.muted;
      ctx.fillText(metaStr, textX, cursorY, textW);
      cursorY += 32;
    }

    if (cfg.showDateChip) {
      const dateStr = formatAnnouncementDateLabel(state.header, cfg, "words");
      if (dateStr) {
        cursorY += 4;
        ctx.font = getDisplayFont("Oswald", 18, 700);
        ctx.fillStyle = palette.accent;
        ctx.fillText(dateStr, textX, cursorY, textW);
        cursorY += 28;
      }
    }

    drawFadingAccentLine(ctx, textX, cursorY + 4, textW, 1.6, palette.accent, "left", 0.78);
    cursorY += 22;
    ctx.restore();

    const availTimingH = Math.max(100, cardY + cardH - pad - cursorY);
    drawMovieShowtimeGroups(
      ctx,
      movie,
      textX,
      cursorY,
      textW,
      availTimingH,
      { centerAlign: false, pillStyle: state.design.pillStyle },
      state.design,
      palette
    );
  }

  function renderSingleMarqueeFrameLayout(ctx, movie, pImg, area, state, palette) {
    const cfg = resolveSinglePromoConfig(state, "single_marquee_frame", palette);
    const centerX = area.x + area.w / 2;
    const accent = cfg.pillBgColor || palette.accent;

    let cursorY = area.y + 8 + cfg.blockOffsetY;

    const headStr = String(cfg.headlineText || "NOW IN CINEMAS").replace(/\n/g, "  \u2022  ").trim();
    const headSize = Math.max(24, Math.min(54, cfg.headlineSize));
    ctx.save();
    ctx.font = getDisplayFont(cfg.headlineFont, headSize, 800);
    ctx.fillStyle = cfg.headlineColor || "#ffffff";
    ctx.textBaseline = "top";
    drawSpacedText(ctx, headStr, centerX, cursorY, cfg.headlineSpacing, area.w - 60, "center");
    cursorY += Math.round(headSize * 1.12);

    if (cfg.subheadlineText.trim()) {
      ctx.font = getDisplayFont(cfg.subheadlineFont, Math.min(22, cfg.subheadlineSize), 600);
      ctx.fillStyle = cfg.subheadlineColor || palette.muted;
      drawSpacedText(ctx, cfg.subheadlineText.trim(), centerX, cursorY + 2, 1.6, area.w - 80, "center");
      cursorY += Math.round(Math.min(22, cfg.subheadlineSize) * 1.3) + 4;
    }

    drawFadingAccentLine(ctx, centerX - 240, cursorY + 4, 480, 1.8, accent, "center", 0.85);
    cursorY += 18;
    ctx.restore();

    const dockH = 215;
    const maxArtH = Math.max(240, area.y + area.h - cursorY - dockH - 18);
    const maxArtW = Math.min(area.w - 60, 820);
    const { w: artW, h: artH } = resolvePromoArtworkSize(maxArtW, maxArtH, pImg, cfg.artworkAspect);
    const artX = centerX - artW / 2;
    const artY = cursorY;
    const artRadius = Math.max(10, cfg.artworkRadius);

    ctx.save();
    ctx.shadowColor = rgba(accent, 0.34);
    ctx.shadowBlur = 28;
    roundedRectPath(ctx, artX - 6, artY - 6, artW + 12, artH + 12, artRadius + 4);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = rgba(accent, 0.45);
    ctx.stroke();
    ctx.restore();

    if (pImg) {
      ctx.save();
      roundedRectPath(ctx, artX, artY, artW, artH, artRadius);
      ctx.clip();
      const focus = resolveFadeFocus(movie, 0.35);
      const metrics = drawCoverAligned(ctx, pImg, artX, artY, artW, artH, focus.alignX, focus.alignY, focus.zoom);
      lastFadePosterZones.push({
        uid: movie.uid,
        x: artX,
        y: artY,
        w: artW,
        h: artH,
        defaultY: 35,
        overflowW: metrics.overflowW,
        overflowH: metrics.overflowH,
      });
      ctx.restore();
    } else {
      drawPosterPlaceholder(ctx, artX, artY, artW, artH, artRadius, palette, movie.title);
    }

    ctx.save();
    roundedRectPath(ctx, artX, artY, artW, artH, artRadius);
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();
    ctx.restore();
    drawPosterCornerBadges(ctx, movie, artX, artY, artW, artH);

    const dockY = artY + artH + 18;
    const dockW = area.w;
    const realDockH = Math.max(145, area.y + area.h - 6 - dockY);
    ctx.save();
    roundedRectPath(ctx, area.x, dockY, dockW, realDockH, 18);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    let dy = dockY + 18;
    const titleSize = getMovieTitleFontSize(30, state);
    ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
    ctx.fillStyle = palette.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(movie.title, centerX, dy, dockW - 48);
    dy += Math.round(titleSize * 1.15);

    const metaBits = [buildMetaString(movie)];
    if (cfg.showDateChip) {
      const ds = formatAnnouncementDateLabel(state.header, cfg, "words");
      if (ds) metaBits.push(ds);
    }
    const metaCombined = metaBits.filter(Boolean).join("  \u2022  ");
    if (metaCombined) {
      ctx.font = '600 15.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = palette.muted;
      ctx.fillText(metaCombined, centerX, dy + 2, dockW - 48);
      dy += 28;
    }
    ctx.restore();

    drawMovieShowtimeGroups(
      ctx,
      movie,
      area.x + 28,
      dy + 4,
      dockW - 56,
      Math.max(58, dockY + realDockH - dy - 14),
      { centerAlign: true, pillStyle: state.design.pillStyle },
      state.design,
      palette
    );
  }

  function renderSinglePromoPosterLayout(ctx, movie, pImg, area, state, palette) {
    const rawRadius = Number(state.design?.posterRadius);
    const radius = Math.max(16, (Number.isFinite(rawRadius) ? rawRadius : 14) + 4);
    const showMeta = state.design.showMetaBadges !== false;

    const cardH = area.h - 12;
    const cardW = Math.min(area.w, Math.round(cardH * 0.76));
    const cardRatio = cardW / cardH;
    const imgRatio = pImg && pImg.width && pImg.height ? pImg.width / pImg.height : 2 / 3;
    const isLandscapeImg = Boolean(pImg && pImg.width && pImg.height && imgRatio > cardRatio * 1.18);
    const cardX = area.x + (area.w - cardW) / 2;
    const cardY = area.y + (area.h - cardH) / 2;
    const cardBounds = { x: cardX, y: cardY, w: cardW, h: cardH };

    // Subtle full-width ambient poster glow behind the hero rectangle (matching single_hero_fill)
    if (pImg && cardW < area.w - 20) {
      ctx.save();
      roundedRectPath(ctx, area.x, cardY + 24, area.w, cardH - 48, radius + 6);
      ctx.clip();
      ctx.globalAlpha = palette.isLight ? 0.14 : 0.22;
      drawImageCover(ctx, pImg, area.x, cardY + 24, area.w, cardH - 48, 0);
      ctx.globalAlpha = 1;
      const sideFade = ctx.createRadialGradient(
        BASE_WIDTH / 2,
        cardY + cardH / 2,
        cardW * 0.35,
        BASE_WIDTH / 2,
        cardY + cardH / 2,
        area.w * 0.62
      );
      sideFade.addColorStop(0, "rgba(0,0,0,0)");
      sideFade.addColorStop(1, rgba(palette.bg, 0.96));
      ctx.fillStyle = sideFade;
      ctx.fillRect(area.x, cardY + 24, area.w, cardH - 48);
      ctx.restore();
    }

    ctx.save();
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.clip();

    if (pImg) {
      const artH = isLandscapeImg
        ? Math.min(cardH - 210, Math.max(240, Math.round(cardW / imgRatio)))
        : cardH;
      const focus = resolveFadeFocus(movie, isLandscapeImg ? 0.35 : 0.5);
      const metrics = drawCoverAligned(
        ctx,
        pImg,
        cardX,
        cardY,
        cardW,
        artH,
        focus.alignX,
        focus.alignY,
        focus.zoom
      );
      lastFadePosterZones.push({
        uid: movie.uid,
        x: cardX,
        y: cardY,
        w: cardW,
        h: artH,
        defaultY: isLandscapeImg ? 35 : 50,
        overflowW: metrics.overflowW,
        overflowH: metrics.overflowH,
      });
      if (isLandscapeImg && artH < cardH) {
        const artFadeStart = cardY + Math.round(artH * 0.56);
        const artFade = ctx.createLinearGradient(0, artFadeStart, 0, cardY + artH);
        artFade.addColorStop(0, "rgba(6, 8, 14, 0)");
        artFade.addColorStop(1, "rgba(6, 8, 14, 0.98)");
        ctx.fillStyle = artFade;
        ctx.fillRect(cardX, artFadeStart, cardW, cardY + artH - artFadeStart);
        ctx.fillStyle = "rgba(6, 8, 14, 0.98)";
        ctx.fillRect(cardX, cardY + artH - 1, cardW, cardH - artH + 2);
      }
    } else {
      drawPosterPlaceholder(ctx, cardX, cardY, cardW, cardH, 0, palette, movie.title);
    }

    // Soft upper vignette so top promotional sayings stay readable over bright sky/artwork
    const topVignetteH = Math.round(cardH * 0.28);
    const topScrim = ctx.createLinearGradient(0, cardY, 0, cardY + topVignetteH);
    topScrim.addColorStop(0, "rgba(6, 8, 14, 0.56)");
    topScrim.addColorStop(1, "rgba(6, 8, 14, 0)");
    ctx.fillStyle = topScrim;
    ctx.fillRect(cardX, cardY, cardW, topVignetteH);

    const padX = Math.max(26, Math.min(38, Math.round(cardW * 0.048)));
    const textW = cardW - padX * 2;
    const textX = cardX + padX;
    const bottomPad = 30;

    const tagMetrics = measureSingleMovieHeroTag(ctx, state, textW);
    const tagAboveTitle = Boolean(tagMetrics && tagMetrics.position === "above_title");
    const extraTagH = tagAboveTitle ? tagMetrics.pillH + 14 : 0;

    const quoteMetrics = measureSinglePromoQuote(ctx, state, textW, palette);
    const quoteAboveTitle = Boolean(quoteMetrics && quoteMetrics.position === "above_title");
    const quoteBelowTitle = Boolean(quoteMetrics && quoteMetrics.position === "below_title");
    const quoteBottomPoster = Boolean(quoteMetrics && quoteMetrics.position === "bottom_poster");
    const quoteAboveH = quoteAboveTitle ? quoteMetrics.boxH + 16 : 0;
    const quoteBelowH = quoteBelowTitle ? quoteMetrics.boxH + 14 : 0;
    const quoteBottomH = quoteBottomPoster ? quoteMetrics.boxH + 14 : 0;

    const titleSize = getMovieTitleFontSize(40, state);
    ctx.save();
    ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
    const titleLines = wrapLines(ctx, movie.title, textW, 2);
    ctx.restore();
    const meta = showMeta ? buildMetaString(movie) : "";

    const maxTimingH = Math.min(hasDubbedShows(movie) ? 235 : 175, Math.round(cardH * 0.25));
    let timingBlockH;
    if (hasDubbedShows(movie)) {
      const tracks = getMovieAudioTracks(movie);
      timingBlockH = Math.min(maxTimingH, tracks.length * 68);
    } else {
      const timingLayout = computeSmartTimingLayout(ctx, movie.timings || [], textW, maxTimingH, state.design);
      timingBlockH = movie.timings && movie.timings.length ? timingLayout.totalH : 32;
    }

    const titleBlockH = titleLines.length * Math.round(titleSize * 1.15);
    const metaBlockH = meta ? 30 : 8;
    const dividerGap = 16;
    const totalOverlayH = extraTagH + quoteAboveH + titleBlockH + metaBlockH + quoteBelowH + dividerGap + timingBlockH + quoteBottomH;

    let cursorY = cardY + cardH - bottomPad - totalOverlayH;

    const scrimStart = Math.max(cardY + Math.round(cardH * 0.22), Math.min(cardY + cardH * 0.44, cursorY - 120));
    const scrim = ctx.createLinearGradient(0, scrimStart, 0, cardY + cardH);
    scrim.addColorStop(0, "rgba(6, 8, 14, 0)");
    scrim.addColorStop(0.42, "rgba(6, 8, 14, 0.78)");
    scrim.addColorStop(1, "rgba(6, 8, 14, 0.96)");
    ctx.fillStyle = scrim;
    ctx.fillRect(cardX, scrimStart, cardW, cardY + cardH - scrimStart);
    ctx.restore();

    if (state.design?.highlightPoster !== false) {
      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(palette.accent, 0.46);
      ctx.stroke();
      ctx.restore();
    }

    drawPosterCornerBadges(ctx, movie, cardX, cardY, cardW, cardH);

    if (tagAboveTitle) {
      drawSingleMovieHeroTagAtAnchor(ctx, tagMetrics, cardBounds, cardX + cardW / 2, cursorY);
      cursorY += extraTagH;
    }

    if (quoteAboveTitle) {
      drawSinglePromoQuoteAtAnchor(ctx, quoteMetrics, cardBounds, cursorY);
      cursorY += quoteAboveH;
    }

    ctx.save();
    ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
    ctx.shadowColor = "rgba(0, 0, 0, 0.82)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (const line of titleLines) {
      ctx.fillText(line, cardX + cardW / 2, cursorY, textW);
      cursorY += Math.round(titleSize * 1.15);
    }

    if (meta) {
      ctx.fillStyle = "rgba(226, 232, 240, 0.92)";
      ctx.font = '600 17px "Plus Jakarta Sans", "Inter", sans-serif';
      ctx.fillText(meta, cardX + cardW / 2, cursorY + 4, textW);
      cursorY += 30;
    } else {
      cursorY += 8;
    }
    ctx.restore();

    if (quoteBelowTitle) {
      drawSinglePromoQuoteAtAnchor(ctx, quoteMetrics, cardBounds, cursorY + 4);
      cursorY += quoteBelowH;
    }

    // Accent divider above showtime pills
    ctx.save();
    const divW = Math.min(440, Math.round(textW * 0.56));
    drawFadingAccentLine(ctx, cardX + cardW / 2 - divW / 2, cursorY + 4, divW, 1.8, palette.accent, "center", 0.72);
    ctx.restore();
    cursorY += dividerGap;

    drawMovieShowtimeGroups(
      ctx,
      movie,
      textX,
      cursorY,
      textW,
      timingBlockH + 8,
      { centerAlign: true, pillStyle: state.design.pillStyle },
      state.design,
      palette
    );

    if (quoteBottomPoster) {
      drawSinglePromoQuoteAtAnchor(ctx, quoteMetrics, cardBounds, cursorY + timingBlockH + 12);
    } else if (quoteMetrics && !quoteAboveTitle && !quoteBelowTitle) {
      drawSinglePromoQuoteAtAnchor(ctx, quoteMetrics, cardBounds, cardY + 34);
    }

    if (tagMetrics && !tagAboveTitle) {
      drawSingleMovieHeroTagAtAnchor(ctx, tagMetrics, cardBounds, cardX + cardW / 2, cursorY);
    }
  }

  function renderSingleHeroFillLayout(ctx, movie, pImg, area, state, palette) {
    const radius = Math.max(14, Number(state.design.posterRadius) ?? 18);
    const showMeta = state.design.showMetaBadges !== false;

    const cardH = area.h - 12;
    const cardW = Math.min(area.w, Math.round(cardH * 0.76));
    const cardX = area.x + (area.w - cardW) / 2;
    const cardY = area.y + (area.h - cardH) / 2;

    // Subtle full-width ambient poster glow behind the large hero poster
    if (pImg && cardW < area.w - 20) {
      ctx.save();
      roundedRectPath(ctx, area.x, cardY + 24, area.w, cardH - 48, radius + 6);
      ctx.clip();
      ctx.globalAlpha = palette.isLight ? 0.14 : 0.22;
      drawImageCover(ctx, pImg, area.x, cardY + 24, area.w, cardH - 48, 0);
      ctx.globalAlpha = 1;
      const sideFade = ctx.createRadialGradient(BASE_WIDTH / 2, cardY + cardH / 2, cardW * 0.35, BASE_WIDTH / 2, cardY + cardH / 2, area.w * 0.62);
      sideFade.addColorStop(0, "rgba(0,0,0,0)");
      sideFade.addColorStop(1, rgba(palette.bg, 0.96));
      ctx.fillStyle = sideFade;
      ctx.fillRect(area.x, cardY + 24, area.w, cardH - 48);
      ctx.restore();
    }

    drawMoviePoster(ctx, pImg, movie, cardX, cardY, cardW, cardH, radius, state, palette);

    const padX = 32;
    const textW = cardW - padX * 2;
    const textX = cardX + padX;
    const bottomPad = 28;

    const tagMetrics = measureSingleMovieHeroTag(ctx, state, textW);
    const tagAboveTitle = Boolean(tagMetrics && tagMetrics.position === "above_title");
    const extraTagH = tagAboveTitle ? tagMetrics.pillH + 14 : 0;

    const titleSize = getMovieTitleFontSize(34, state);
    ctx.save();
    ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
    const titleLines = wrapLines(ctx, movie.title, textW, 2);
    ctx.restore();
    const meta = showMeta ? buildMetaString(movie) : "";

    // Measure timing pills to anchor the whole tag+title+meta+timings block cleanly at the bottom
    const maxTimingH = Math.min(hasDubbedShows(movie) ? 240 : 180, Math.round(cardH * 0.28));
    let timingBlockH;
    if (hasDubbedShows(movie)) {
      const tracks = getMovieAudioTracks(movie);
      timingBlockH = Math.min(maxTimingH, tracks.length * 68);
    } else {
      const timingLayout = computeSmartTimingLayout(ctx, movie.timings || [], textW, maxTimingH, state.design);
      timingBlockH = movie.timings && movie.timings.length ? timingLayout.totalH : 32;
    }

    const titleBlockH = titleLines.length * Math.round(titleSize * 1.15);
    const metaBlockH = meta ? 30 : 8;
    const totalOverlayH = extraTagH + titleBlockH + metaBlockH + 14 + timingBlockH;

    let cursorY = cardY + cardH - bottomPad - totalOverlayH;

    // Rich bottom gradient overlay inside the hero poster for crisp tag, title & showtime contrast
    ctx.save();
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.clip();
    const scrimStart = Math.max(cardY, Math.min(cardY + cardH * 0.44, cursorY - 90));
    const scrim = ctx.createLinearGradient(0, scrimStart, 0, cardY + cardH);
    scrim.addColorStop(0, "rgba(8, 10, 16, 0)");
    scrim.addColorStop(0.45, "rgba(8, 10, 16, 0.76)");
    scrim.addColorStop(1, "rgba(8, 10, 16, 0.96)");
    ctx.fillStyle = scrim;
    ctx.fillRect(cardX, scrimStart, cardW, cardY + cardH - scrimStart);
    ctx.restore();

    if (tagAboveTitle) {
      drawSingleMovieHeroTagAtAnchor(
        ctx,
        tagMetrics,
        { x: cardX, y: cardY, w: cardW, h: cardH },
        cardX + cardW / 2,
        cursorY
      );
      cursorY += extraTagH;
    }

    ctx.save();
    ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
    ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (const line of titleLines) {
      ctx.fillText(line, cardX + cardW / 2, cursorY, textW);
      cursorY += Math.round(titleSize * 1.15);
    }

    if (meta) {
      ctx.fillStyle = "rgba(226, 232, 240, 0.9)";
      ctx.font = '600 16.5px "Plus Jakarta Sans", "Inter", sans-serif';
      ctx.fillText(meta, cardX + cardW / 2, cursorY + 4, textW);
      cursorY += 30;
    } else {
      cursorY += 8;
    }
    ctx.restore();

    drawMovieShowtimeGroups(
      ctx,
      movie,
      textX,
      cursorY + 8,
      textW,
      timingBlockH + 8,
      { centerAlign: true, pillStyle: state.design.pillStyle },
      state.design,
      palette
    );

    if (tagMetrics && !tagAboveTitle) {
      drawSingleMovieHeroTagAtAnchor(
        ctx,
        tagMetrics,
        { x: cardX, y: cardY, w: cardW, h: cardH },
        cardX + cardW / 2,
        cursorY
      );
    }

    const heroQuote = measureSinglePromoQuote(ctx, state, textW, palette);
    if (heroQuote) {
      drawSinglePromoQuoteAtAnchor(
        ctx,
        heroQuote,
        { x: cardX, y: cardY, w: cardW, h: cardH },
        Math.max(cardY + 32, cardY + cardH - bottomPad - totalOverlayH - heroQuote.boxH - 16)
      );
    }
  }

  function renderSpotlightLayout(ctx, movies, area, state, palette, posterImgs) {
    const hero = movies[0];
    const rest = movies.slice(1);
    const radius = Number(state.design.posterRadius) ?? 14;
    const showMeta = state.design.showMetaBadges !== false;

    if (!rest.length) {
      const cardH = Math.min(880, area.h - 16);
      const cardW = area.w;
      const cardX = area.x;
      const cardY = area.y + (area.h - cardH) / 2;
      const cardRadius = 24;

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.restore();

      if (state.design?.highlightPoster !== false) {
        drawCardBackdrop(ctx, posterImgs[0], cardX, cardY, cardW, cardH, cardRadius, palette);
      }

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();

      const pad = 28;
      const posterH = cardH - pad * 2;
      const posterW = Math.min(460, Math.round(posterH * (2 / 3)));
      const posterX = cardX + pad;
      const posterY = cardY + pad;

      drawMoviePoster(ctx, posterImgs[0], hero, posterX, posterY, posterW, posterH, radius, state, palette);

      const textX = posterX + posterW + 34;
      const textW = cardX + cardW - pad - textX;
      let cursorY = posterY + 20;

      const spotTagMetrics = measureSingleMovieHeroTag(ctx, state, textW);
      if (spotTagMetrics && spotTagMetrics.position === "above_title") {
        drawSingleMovieHeroTagAtAnchor(
          ctx,
          spotTagMetrics,
          { x: posterX, y: posterY, w: posterW, h: posterH },
          textX + spotTagMetrics.pillW / 2,
          cursorY
        );
        cursorY += spotTagMetrics.pillH + 16;
      } else {
        ctx.save();
        ctx.fillStyle = palette.accent;
        ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText("FEATURED PRESENTATION", textX, cursorY);
        cursorY += 32;
        ctx.restore();
      }

      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = palette.text;
      const heroTitleSize = getMovieTitleFontSize(34, state);
      ctx.font = getDisplayFont(state.design.fontFamily, heroTitleSize, 700);
      const lines = wrapLines(ctx, hero.title, textW, 3);
      for (const line of lines) {
        ctx.fillText(line, textX, cursorY);
        cursorY += Math.round(heroTitleSize * 1.18);
      }

      const meta = showMeta ? buildMetaString(hero) : "";
      if (meta) {
        ctx.fillStyle = palette.muted;
        ctx.font = '600 18px "Plus Jakarta Sans", "Inter", sans-serif';
        ctx.fillText(meta, textX, cursorY + 6, textW);
        cursorY += 42;
      } else {
        cursorY += 16;
      }

      ctx.strokeStyle = palette.divider;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(textX, cursorY);
      ctx.lineTo(textX + textW, cursorY);
      ctx.stroke();
      cursorY += 26;
      ctx.restore();

      const availTimingH = Math.max(80, cardY + cardH - pad - cursorY);
      drawMovieShowtimeGroups(
        ctx,
        hero,
        textX,
        cursorY,
        textW,
        availTimingH,
        { centerAlign: false, pillStyle: state.design.pillStyle },
        state.design,
        palette
      );

      if (spotTagMetrics && spotTagMetrics.position !== "above_title") {
        drawSingleMovieHeroTagAtAnchor(
          ctx,
          spotTagMetrics,
          { x: posterX, y: posterY, w: posterW, h: posterH },
          posterX + posterW / 2,
          posterY + 28
        );
      }
      return;
    }

    const heroH = Math.min(370, Math.round(area.h * 0.36));
    const gap = 18;
    renderRowsLayout(ctx, [hero], { x: area.x, y: area.y, w: area.w, h: heroH }, state, palette, [posterImgs[0]]);
    const restArea = {
      x: area.x,
      y: area.y + heroH + gap,
      w: area.w,
      h: area.h - heroH - gap,
    };
    const restCols = rest.length <= 2 ? 2 : 3;
    renderGridLayout(ctx, rest, restArea, restCols, state, palette, posterImgs.slice(1));
  }

  const GRADIENT_PRESETS = {
    midnight_royal: { start: "#14213d", end: "#090c18", glow: "#3b82f6" },
    grand_obsidian: { start: "#0d162c", end: "#05070e", glow: "#38bdf8" },
    royal_purple_glow: { start: "#3b0f7a", end: "#1d0645", glow: "#9333ea" },
    crimson_noir: { start: "#2d0b16", end: "#0a070b", glow: "#e11d48" },
    emerald_luxe: { start: "#0b261e", end: "#070c0b", glow: "#10b981" },
    amber_gold: { start: "#2b1b0a", end: "#0b0a09", glow: "#f59e0b" },
    sunset_violet: { start: "#271036", end: "#0a0814", glow: "#a855f7" },
    deep_ocean: { start: "#092a35", end: "#050d14", glow: "#06b6d4" },
    cyber_magenta: { start: "#330a2e", end: "#0b0d1a", glow: "#ec4899" },
    copper_dusk: { start: "#38180e", end: "#0f0907", glow: "#fb923c" },
    arctic_slate: { start: "#1b2838", end: "#0d1117", glow: "#60a5fa" },
    crimson_gold: { start: "#3b0a17", end: "#1c1209", glow: "#facc15" },
    ivory_warm: { start: "#faf6ed", end: "#e8dfd0", glow: "#d97706" },
    rose_pearl: { start: "#f9eff2", end: "#ebe2e7", glow: "#e11d48" },
  };

  const posterColorCache = new WeakMap();

  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return { h: h * 360, s: s * 100, l: l * 100 };
  }

  function hslCss(h, s, l, alpha = 1) {
    const hue = ((h % 360) + 360) % 360;
    const sat = Math.max(0, Math.min(100, s));
    const lig = Math.max(0, Math.min(100, l));
    return alpha >= 1
      ? `hsl(${hue.toFixed(0)}, ${sat.toFixed(0)}%, ${lig.toFixed(0)}%)`
      : `hsla(${hue.toFixed(0)}, ${sat.toFixed(0)}%, ${lig.toFixed(0)}%, ${alpha})`;
  }

  function extractPosterGradientColors(img) {
    if (!img) return null;
    if (posterColorCache.has(img)) {
      return posterColorCache.get(img);
    }
    try {
      const sw = 24;
      const sh = 36;
      const sampleCanvas = document.createElement("canvas");
      sampleCanvas.width = sw;
      sampleCanvas.height = sh;
      const sctx = sampleCanvas.getContext("2d", { willReadFrequently: true });
      sctx.drawImage(img, 0, 0, sw, sh);
      const data = sctx.getImageData(0, 0, sw, sh).data;

      // Quantize into 18 hue bins (20 deg each) + neutral fallback
      const bins = Array.from({ length: 18 }, () => ({ weight: 0, hSum: 0, sSum: 0, lSum: 0 }));
      let avgR = 0;
      let avgG = 0;
      let avgB = 0;
      let count = 0;

      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        avgR += r;
        avgG += g;
        avgB += b;
        count += 1;

        const { h, s, l } = rgbToHsl(r, g, b);
        if (l < 8 || l > 92) continue;
        // Prefer rich midtone colors from the poster
        const midWeight = 1 - Math.abs(l - 48) / 52;
        const w = (0.15 + (s / 100) * 1.4) * Math.max(0.15, midWeight);
        const binIdx = Math.floor(((h % 360) / 360) * 18) % 18;
        bins[binIdx].weight += w;
        bins[binIdx].hSum += h * w;
        bins[binIdx].sSum += s * w;
        bins[binIdx].lSum += l * w;
      }

      const sorted = bins
        .map((b, idx) => ({ ...b, idx }))
        .filter((b) => b.weight > 0)
        .sort((a, b) => b.weight - a.weight);

      let primary;
      let secondary;
      if (sorted.length) {
        const p = sorted[0];
        primary = {
          h: p.hSum / p.weight,
          s: Math.max(22, Math.min(78, p.sSum / p.weight)),
          l: p.lSum / p.weight,
        };
        const distinct = sorted.find((b) => {
          const bh = b.hSum / b.weight;
          const diff = Math.abs(bh - primary.h);
          return Math.min(diff, 360 - diff) >= 35;
        });
        if (distinct) {
          secondary = {
            h: distinct.hSum / distinct.weight,
            s: Math.max(18, Math.min(72, distinct.sSum / distinct.weight)),
            l: distinct.lSum / distinct.weight,
          };
        } else {
          secondary = { h: primary.h + 24, s: primary.s * 0.8, l: primary.l };
        }
      } else if (count > 0) {
        const avg = rgbToHsl(avgR / count, avgG / count, avgB / count);
        primary = { h: avg.h, s: Math.max(15, avg.s), l: avg.l };
        secondary = { h: avg.h + 20, s: Math.max(12, avg.s * 0.7), l: avg.l };
      } else {
        return null;
      }

      const result = { primary, secondary };
      posterColorCache.set(img, result);
      return result;
    } catch (_) {
      return null;
    }
  }

  function drawBackground(ctx, state, palette, bgImg, firstPosterImg) {
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);

    if (bgImg) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      drawImageCover(ctx, bgImg, 0, 0, BASE_WIDTH, BASE_HEIGHT, 0);
      ctx.restore();
      const grad = ctx.createLinearGradient(0, 0, 0, BASE_HEIGHT);
      grad.addColorStop(0, rgba(palette.bg, 0.72));
      grad.addColorStop(0.5, rgba(palette.bg, 0.62));
      grad.addColorStop(1, rgba(palette.bg, 0.85));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
      return;
    }

    const gradMode = state.design?.bgGradientMode || "auto";

    if (gradMode === "auto" && firstPosterImg) {
      const extracted = extractPosterGradientColors(firstPosterImg);
      if (extracted) {
        const { primary, secondary } = extracted;
        const grad = ctx.createLinearGradient(0, 0, BASE_WIDTH * 0.65, BASE_HEIGHT);
        if (palette.isLight) {
          grad.addColorStop(0, hslCss(primary.h, Math.min(40, primary.s * 0.55), 90));
          grad.addColorStop(0.55, hslCss(secondary.h, Math.min(30, secondary.s * 0.4), 94));
          grad.addColorStop(1, palette.bg);
        } else {
          grad.addColorStop(0, hslCss(primary.h, Math.min(68, primary.s), 21));
          grad.addColorStop(0.48, hslCss(secondary.h, Math.min(54, secondary.s * 0.82), 12));
          grad.addColorStop(1, hslCss(primary.h, Math.min(42, primary.s * 0.6), 6));
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);

        if (state.design?.showCinemaGrain !== false) {
          const radial = ctx.createRadialGradient(BASE_WIDTH * 0.5, 190, 40, BASE_WIDTH * 0.5, 380, 880);
          radial.addColorStop(
            0,
            hslCss(primary.h, Math.min(82, primary.s + 10), palette.isLight ? 62 : 45, palette.isLight ? 0.14 : 0.22)
          );
          radial.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = radial;
          ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
        }
        return;
      }
    }

    if (gradMode === "custom") {
      const start = state.design?.bgGradStart || "#1a243b";
      const end = state.design?.bgGradEnd || "#090b12";
      const grad = ctx.createLinearGradient(0, 0, BASE_WIDTH * 0.4, BASE_HEIGHT);
      grad.addColorStop(0, start);
      grad.addColorStop(1, end);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    } else if (GRADIENT_PRESETS[gradMode]) {
      const preset = GRADIENT_PRESETS[gradMode];
      const grad = ctx.createLinearGradient(0, 0, BASE_WIDTH * 0.5, BASE_HEIGHT);
      grad.addColorStop(0, preset.start);
      grad.addColorStop(1, preset.end);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
      if (state.design?.showCinemaGrain !== false) {
        const radial = ctx.createRadialGradient(BASE_WIDTH * 0.5, 180, 40, BASE_WIDTH * 0.5, 360, 880);
        radial.addColorStop(0, rgba(preset.glow, 0.18));
        radial.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = radial;
        ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
      }
      return;
    }

    if (state.design?.showCinemaGrain !== false) {
      const radial = ctx.createRadialGradient(BASE_WIDTH * 0.5, 160, 40, BASE_WIDTH * 0.5, 360, 900);
      radial.addColorStop(0, rgba(palette.accent, palette.isLight ? 0.10 : 0.14));
      radial.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    }
  }

  let lastFadePosterZones = [];

  function drawCoverAligned(ctx, img, x, y, w, h, alignX = 0.5, alignY = 0.25, zoom = 1) {
    if (!img || !img.width || !img.height) return { overflowW: 0, overflowH: 0 };
    const imgRatio = img.width / img.height;
    const boxRatio = w / h;
    let baseW = w;
    let baseH = h;
    if (imgRatio > boxRatio) {
      baseH = h;
      baseW = h * imgRatio;
    } else {
      baseW = w;
      baseH = w / imgRatio;
    }
    const safeZoom = Math.max(1, Math.min(2.5, Number(zoom) || 1));
    const drawW = baseW * safeZoom;
    const drawH = baseH * safeZoom;
    const safeAlignX = Math.max(0, Math.min(1, Number.isFinite(alignX) ? alignX : 0.5));
    const safeAlignY = Math.max(0, Math.min(1, Number.isFinite(alignY) ? alignY : 0.25));
    const drawX = x + (w - drawW) * safeAlignX;
    const drawY = y + (h - drawH) * safeAlignY;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    return {
      overflowW: Math.max(0, drawW - w),
      overflowH: Math.max(0, drawH - h),
    };
  }

  function resolveFadeFocus(movie, defaultY) {
    const rawX = Number(movie?.posterFocusX);
    const rawY = Number(movie?.posterFocusY);
    const rawZ = Number(movie?.posterZoom);
    return {
      alignX: Number.isFinite(rawX) ? Math.max(0, Math.min(100, rawX)) / 100 : 0.5,
      alignY: Number.isFinite(rawY) ? Math.max(0, Math.min(100, rawY)) / 100 : defaultY,
      zoom: Number.isFinite(rawZ) ? Math.max(100, Math.min(250, rawZ)) / 100 : 1,
    };
  }

  function buildFadeCardPalette(palette) {
    return {
      ...palette,
      text: "#ffffff",
      muted: "#d2d5de",
      isLight: false,
      pillSoftBg: "rgba(255, 255, 255, 0.10)",
      pillSoftBorder: "rgba(255, 255, 255, 0.28)",
    };
  }

  function computeAdaptiveRowHeights(ctx, movies, area, gapY, state, timingPalette, opts = {}) {
    const count = movies.length;
    if (!count) return { heights: [], totalH: 0 };
    const availH = Math.max(120, area.h - gapY * (count - 1));
    const equalH = availH / count;
    const minCardH = Math.max(82, Math.min(opts.minCardH ?? 138, equalH));
    const maxCardH = opts.maxCardH ?? 540;
    const posterRatio = opts.posterRatio ?? 0.40;
    const contentRatio = opts.contentRatio ?? 0.89;
    const padRightRatio = opts.padRightRatio ?? 0.09;
    const baseTitleOverride = opts.baseTitleSize;
    const forceProportional = Boolean(opts.forceProportional);

    const cardW = area.w;
    const posterZoneW = Math.round(cardW * posterRatio);
    const contentX = area.x + Math.round(posterZoneW * contentRatio);
    const padRight = Math.max(22, Math.round(Math.min(200, equalH) * padRightRatio));
    const contentW = Math.max(160, area.x + cardW - padRight - contentX);
    const showMeta = state.design.showMetaBadges !== false;

    const neededHeights = [];
    let anyHeavy = false;
    for (let i = 0; i < count; i += 1) {
      const m = movies[i];
      const tracks = getMovieAudioTracks(m);
      if (tracks.length >= 2) anyHeavy = true;
      const baseTitle = baseTitleOverride || (count <= 3 ? 28 : count <= 5 ? 24 : 20);
      const titleFontSize = getMovieTitleFontSize(baseTitle, state);
      ctx.save();
      ctx.font = getDisplayFont(state.design.fontFamily, titleFontSize, 700);
      const lines = wrapLines(ctx, m.title, contentW, 2);
      ctx.restore();
      const titleH = lines.length * Math.round(titleFontSize * 1.12);
      const meta = showMeta ? buildMetaString(m) : "";
      const metaH = meta ? 28 : 8;
      const timingsH = drawMovieShowtimeGroups(
        ctx,
        m,
        0,
        0,
        contentW,
        700,
        { centerAlign: false, pillStyle: state.design.pillStyle, maxPerRow: opts.maxPerRow || Infinity, dryRun: true, unclamped: true },
        state.design,
        timingPalette
      );
      const padY = tracks.length >= 3 ? 18 : 16;
      const reqH = Math.ceil(padY * 2 + titleH + metaH + timingsH + 4);
      neededHeights.push(reqH);
    }

    if (!forceProportional && !anyHeavy && Math.max(...neededHeights) <= Math.min(maxCardH, equalH)) {
      const h = Math.min(opts.uniformMaxH ?? maxCardH, equalH);
      return { heights: movies.map(() => h), totalH: count * h + gapY * (count - 1) };
    }

    let heights = neededHeights.map((req) => Math.min(maxCardH, Math.max(minCardH, req)));
    let sumH = heights.reduce((a, b) => a + b, 0);

    if (sumH < availH) {
      const extra = availH - sumH;
      const weights = heights.map((h, idx) => (neededHeights[idx] > equalH ? 1.5 : 1.0));
      const wSum = weights.reduce((a, b) => a + b, 0);
      heights = heights.map((h, idx) => Math.min(maxCardH, h + extra * (weights[idx] / wSum)));
    } else if (sumH > availH) {
      const overflow = sumH - availH;
      const slacks = heights.map((h) => Math.max(0, h - minCardH));
      const slackSum = slacks.reduce((a, b) => a + b, 0);
      if (slackSum > 0) {
        const shrinkRatio = Math.min(1, overflow / slackSum);
        heights = heights.map((h, idx) => h - slacks[idx] * shrinkRatio);
      } else {
        const scaleDown = availH / sumH;
        heights = heights.map((h) => h * scaleDown);
      }
    }

    heights = heights.map((h) => Math.round(h));
    const totalH = heights.reduce((a, b) => a + b, 0) + gapY * (count - 1);
    return { heights, totalH };
  }

  function renderPosterFadeRowsLayout(ctx, movies, area, state, palette, posterImgs) {
    const count = movies.length;
    const gapY = count >= 4 ? 14 : 18;
    const fadePalette = buildFadeCardPalette(palette);
    const { heights: cardHeights, totalH } = computeAdaptiveRowHeights(
      ctx,
      movies,
      area,
      gapY,
      state,
      fadePalette,
      { minCardH: count >= 5 ? 94 : 124, maxCardH: 540, uniformMaxH: 295, posterRatio: 0.46, contentRatio: 0.89 }
    );
    let curY = area.y + Math.max(0, (area.h - totalH) / 2);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const cardRadius = Math.min(22, Math.max(12, radius + 4));
    const showMeta = state.design.showMetaBadges !== false;
    const fadeBaseHex = "#08090c";

    for (let i = 0; i < count; i += 1) {
      const movie = movies[i];
      const pImg = posterImgs[i];
      const cardX = area.x;
      const cardW = area.w;
      const cardH = cardHeights[i];

      if (state.design?.highlightPoster !== false) {
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.52)";
        ctx.shadowBlur = 20;
        ctx.shadowOffsetY = 8;
        roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
        ctx.fillStyle = fadeBaseHex;
        ctx.fill();
        ctx.restore();
      }

      const posterZoneW = Math.round(cardW * 0.46);
      const posterRight = cardX + posterZoneW;

      ctx.save();
      roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
      ctx.clip();

      ctx.fillStyle = fadeBaseHex;
      ctx.fillRect(cardX, curY, cardW, cardH);

      if (pImg) {
        const focus = resolveFadeFocus(movie, 0.22);
        ctx.save();
        ctx.beginPath();
        ctx.rect(cardX, curY, posterZoneW, cardH);
        ctx.clip();
        const metrics = drawCoverAligned(
          ctx,
          pImg,
          cardX,
          curY,
          posterZoneW,
          cardH,
          focus.alignX,
          focus.alignY,
          focus.zoom
        );
        ctx.restore();
        lastFadePosterZones.push({
          uid: movie.uid,
          x: cardX,
          y: curY,
          w: posterZoneW,
          h: cardH,
          defaultY: 22,
          overflowW: metrics.overflowW,
          overflowH: metrics.overflowH,
        });
      } else {
        drawPosterPlaceholder(ctx, cardX, curY, posterZoneW, cardH, 0, fadePalette, movie.title);
      }

      // Seamless horizontal fade from poster edge into solid black right panel
      const fadeStartX = cardX + Math.round(posterZoneW * 0.50);
      const fadeEndX = posterRight + 8;
      const hFade = ctx.createLinearGradient(fadeStartX, curY, fadeEndX, curY);
      hFade.addColorStop(0, "rgba(8, 9, 12, 0)");
      hFade.addColorStop(0.58, "rgba(8, 9, 12, 0.62)");
      hFade.addColorStop(0.86, "rgba(8, 9, 12, 0.94)");
      hFade.addColorStop(1, "rgba(8, 9, 12, 1)");
      ctx.fillStyle = hFade;
      ctx.fillRect(fadeStartX, curY, cardX + cardW - fadeStartX, cardH);

      // Subtle bottom dark ground vignette for depth
      const bFade = ctx.createLinearGradient(cardX, curY + cardH * 0.55, cardX, curY + cardH);
      bFade.addColorStop(0, "rgba(8, 9, 12, 0)");
      bFade.addColorStop(1, "rgba(8, 9, 12, 0.36)");
      ctx.fillStyle = bFade;
      ctx.fillRect(cardX, curY + cardH * 0.55, cardW, cardH * 0.45);

      drawShowTagBadge(ctx, movie, cardX + 4, curY + 4, Math.min(250, posterZoneW * 0.65), cardH);
      drawTopRightPosterBadges(ctx, movie, cardX + cardW - 224, curY + 4, 220, cardH);
      ctx.restore();

      // Clean perimeter stroke
      ctx.save();
      roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.stroke();
      ctx.restore();

      const contentX = cardX + Math.round(posterZoneW * 0.89);
      const padRight = Math.max(22, Math.round(Math.min(260, cardH) * 0.09));
      const padY = Math.max(12, Math.round(Math.min(220, cardH) * 0.10));
      const contentW = cardX + cardW - padRight - contentX;

      const titleFontSize = getMovieTitleFontSize(cardH >= 230 ? 31 : cardH >= 165 ? 25 : 21, state);
      ctx.save();
      ctx.fillStyle = palette.isLight ? "#f5c451" : palette.accent;
      ctx.font = getDisplayFont(state.design.fontFamily, titleFontSize, 700);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const lines = wrapLines(ctx, movie.title, contentW, 2);
      const lineStep = Math.round(titleFontSize * 1.12);
      const meta = showMeta ? buildMetaString(movie) : "";
      const metaH = meta ? (cardH >= 180 ? 30 : 24) : 8;
      const estTimingsH = drawMovieShowtimeGroups(
        ctx,
        movie,
        0,
        0,
        contentW,
        Math.max(36, cardH - padY * 2 - lines.length * lineStep - metaH),
        { centerAlign: false, pillStyle: state.design.pillStyle, dryRun: true },
        state.design,
        fadePalette
      );
      const totalContentH = lines.length * lineStep + metaH + estTimingsH;
      let textCursorY = curY + Math.max(padY, Math.round((cardH - totalContentH) / 2));

      for (const line of lines) {
        ctx.fillText(line, contentX, textCursorY);
        textCursorY += lineStep;
      }

      if (meta) {
        ctx.fillStyle = "#d5d8e2";
        ctx.font = `600 ${cardH >= 180 ? 15 : 13}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, contentX, textCursorY + 3, contentW);
        textCursorY += metaH;
      } else {
        textCursorY += metaH;
      }
      ctx.restore();

      const availTimingH = Math.max(34, curY + cardH - padY - textCursorY);
      drawMovieShowtimeGroups(
        ctx,
        movie,
        contentX,
        textCursorY,
        contentW,
        availTimingH,
        { centerAlign: false, pillStyle: state.design.pillStyle },
        state.design,
        fadePalette
      );

      curY += cardH + gapY;
    }
  }

  function resolveFadeCardBaseColor(pImg, fallbackHex = "#08090c") {
    const extracted = extractPosterGradientColors(pImg);
    if (!extracted?.primary) return fallbackHex;
    const { h, s } = extracted.primary;
    // Deep, rich low-luminance tint so white/accent typography always stays crisp
    const sat = Math.min(48, Math.max(12, s * 0.72));
    const lig = 11;
    // Convert HSL to RGB for gradient stops with alpha
    const c = (1 - Math.abs(2 * (lig / 100) - 1)) * (sat / 100);
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = lig / 100 - c / 2;
    let r = 0; let g = 0; let b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    const rr = Math.round((r + m) * 255);
    const gg = Math.round((g + m) * 255);
    const bb = Math.round((b + m) * 255);
    return {
      hex: `rgb(${rr}, ${gg}, ${bb})`,
      rgba: (a) => `rgba(${rr}, ${gg}, ${bb}, ${a})`,
    };
  }

  function renderPosterFadeGridLayout(ctx, movies, area, state, palette, posterImgs, forcedCols = null) {
    const count = movies.length;
    const cols = forcedCols
      ? (count <= 2 ? count : Math.min(forcedCols, count))
      : (count === 1 ? 1 : count <= 4 ? 2 : 3);
    const rows = Math.ceil(count / cols);
    const gapX = cols === 1 ? 0 : cols === 2 ? 22 : cols >= 4 ? 11 : 15;
    const gapY = cols >= 4 ? 12 : rows >= 3 ? 14 : 22;

    const maxCardW = cols === 1 ? Math.min(640, area.w * 0.72) : (area.w - gapX * (cols - 1)) / cols;
    const cardW = maxCardW;
    const maxCardH = cols === 1 ? 820 : cols === 2 ? 780 : cols >= 4 ? 390 : 485;
    const cardH = Math.min(maxCardH, (area.h - gapY * (rows - 1)) / rows);

    const totalH = rows * cardH + (rows - 1) * gapY;
    const startY = area.y + Math.max(0, (area.h - totalH) / 2);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const cardRadius = Math.min(22, Math.max(10, radius + (cols >= 4 ? 1 : 4)));
    const showMeta = state.design.showMetaBadges !== false;
    const fadePalette = buildFadeCardPalette(palette);

    for (let i = 0; i < count; i += 1) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const itemsInRow = r === rows - 1 ? count - r * cols : cols;
      const rowTotalW = itemsInRow * cardW + (itemsInRow - 1) * gapX;
      const rowStartX = area.x + (area.w - rowTotalW) / 2;

      const cardX = rowStartX + c * (cardW + gapX);
      const cardY = startY + r * (cardH + gapY);
      const movie = movies[i];
      const pImg = posterImgs[i];
      const tint = resolveFadeCardBaseColor(pImg);
      const fadeBaseHex = typeof tint === "string" ? tint : tint.hex;
      const fadeRgba = typeof tint === "string" ? (a) => `rgba(8, 9, 12, ${a})` : tint.rgba;

      if (state.design?.highlightPoster !== false) {
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.56)";
        ctx.shadowBlur = cols >= 4 ? 16 : 22;
        ctx.shadowOffsetY = cols >= 4 ? 6 : 9;
        roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
        ctx.fillStyle = fadeBaseHex;
        ctx.fill();
        ctx.restore();
      }

      const posterZoneH = Math.round(cardH * (cols >= 4 ? 0.72 : 0.78));

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.clip();

      ctx.fillStyle = fadeBaseHex;
      ctx.fillRect(cardX, cardY, cardW, cardH);

      if (pImg) {
        const focus = resolveFadeFocus(movie, 0.18);
        ctx.save();
        ctx.beginPath();
        ctx.rect(cardX, cardY, cardW, posterZoneH);
        ctx.clip();
        const metrics = drawCoverAligned(
          ctx,
          pImg,
          cardX,
          cardY,
          cardW,
          posterZoneH,
          focus.alignX,
          focus.alignY,
          focus.zoom
        );
        ctx.restore();
        lastFadePosterZones.push({
          uid: movie.uid,
          x: cardX,
          y: cardY,
          w: cardW,
          h: posterZoneH,
          defaultY: 18,
          overflowW: metrics.overflowW,
          overflowH: metrics.overflowH,
        });
      } else {
        drawPosterPlaceholder(ctx, cardX, cardY, cardW, posterZoneH, 0, fadePalette, movie.title);
      }

      // Smooth vertical fade from poster into deep tinted lower panel
      const fadeGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
      fadeGrad.addColorStop(0.0, fadeRgba(0.02));
      fadeGrad.addColorStop(0.38, fadeRgba(0.05));
      fadeGrad.addColorStop(0.56, fadeRgba(0.74));
      fadeGrad.addColorStop(0.68, fadeRgba(0.96));
      fadeGrad.addColorStop(0.75, fadeRgba(1));
      fadeGrad.addColorStop(1.0, fadeRgba(1));
      ctx.fillStyle = fadeGrad;
      ctx.fillRect(cardX, cardY, cardW, cardH);

      drawPosterCornerBadges(ctx, movie, cardX + 4, cardY + 4, cardW - 8, posterZoneH);
      ctx.restore();

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
      ctx.stroke();
      ctx.restore();

      const padX = cols <= 2 ? 18 : cols >= 4 ? 9 : 12;
      const bottomPad = cols <= 2 ? 16 : cols >= 4 ? 11 : 12;
      const textX = cardX + padX;
      const textW = cardW - padX * 2;
      const baseTitleSize = cols === 1 ? 30 : cols === 2 ? (cardH >= 560 ? 26 : 22) : cols >= 4 ? 15 : (rows >= 3 ? 17 : 18.5);
      const titleSize = getMovieTitleFontSize(baseTitleSize, state);

      ctx.save();
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      const lines = wrapLines(ctx, movie.title, textW, cols >= 4 ? 2 : 2);
      const lineStep = Math.round(titleSize * 1.13);
      const meta = showMeta ? buildMetaString(movie) : "";
      const metaH = meta ? (cols <= 2 ? 24 : cols >= 4 ? 15 : 18) : 5;
      const timingBudgetH = Math.round(cardH * (hasDubbedShows(movie) ? 0.34 : 0.24));
      const measuredTimingH = drawMovieShowtimeGroups(
        ctx,
        movie,
        textX,
        0,
        textW,
        timingBudgetH,
        { centerAlign: true, pillStyle: state.design.pillStyle, maxPerRow: cols >= 3 ? 2 : 3, dryRun: true },
        state.design,
        fadePalette
      );
      const neededBlockH = lines.length * lineStep + metaH + measuredTimingH;
      let cursorY = Math.max(cardY + Math.round(cardH * (cols >= 4 ? 0.44 : 0.47)), cardY + cardH - bottomPad - neededBlockH);

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      for (const line of lines) {
        ctx.fillText(line, cardX + cardW / 2, cursorY, textW);
        cursorY += lineStep;
      }

      if (meta) {
        ctx.fillStyle = palette.isLight ? "#f5c451" : palette.accent;
        ctx.font = `600 ${cols <= 2 ? 14 : cols >= 4 ? 10.5 : 11.5}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, cardX + cardW / 2, cursorY + 2, textW);
        cursorY += metaH;
      } else {
        cursorY += 5;
      }
      ctx.restore();

      const availTimingH = Math.max(28, cardY + cardH - bottomPad - cursorY);
      drawMovieShowtimeGroups(
        ctx,
        movie,
        textX,
        cursorY,
        textW,
        availTimingH,
        { centerAlign: true, pillStyle: state.design.pillStyle, maxPerRow: cols >= 3 ? 2 : 3 },
        state.design,
        fadePalette
      );
    }
  }

  function renderCompact2ColRowsLayout(ctx, movies, area, state, palette, posterImgs) {
    const count = movies.length;
    const cols = count === 1 ? 1 : 2;
    const rows = Math.ceil(count / cols);
    const gapX = 18;
    const gapY = rows >= 5 ? 11 : rows === 4 ? 14 : 18;
    const cardW = cols === 1 ? Math.min(760, area.w) : (area.w - gapX) / 2;
    const cardH = Math.min(235, (area.h - gapY * (rows - 1)) / rows);

    const totalH = rows * cardH + (rows - 1) * gapY;
    const startY = area.y + Math.max(0, (area.h - totalH) / 2);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const cardRadius = Math.min(26, Math.max(12, radius + 6));
    const showMeta = state.design.showMetaBadges !== false;

    for (let i = 0; i < count; i += 1) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const itemsInRow = r === rows - 1 ? count - r * cols : cols;
      const rowTotalW = itemsInRow * cardW + (itemsInRow - 1) * gapX;
      const rowStartX = area.x + (area.w - rowTotalW) / 2;

      const cardX = rowStartX + c * (cardW + gapX);
      const cardY = startY + r * (cardH + gapY);
      const movie = movies[i];
      const pImg = posterImgs[i];

      ctx.save();
      if (state.design?.highlightPoster !== false) {
        ctx.shadowColor = palette.isLight ? "rgba(0, 0, 0, 0.14)" : "rgba(0, 0, 0, 0.36)";
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 6;
      }
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.restore();

      if (state.design?.highlightPoster !== false) {
        drawCardBackdrop(ctx, pImg, cardX, cardY, cardW, cardH, cardRadius, palette);
      }

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();

      const innerPad = Math.max(10, Math.round(cardH * 0.08));
      const posterH = cardH - innerPad * 2;
      const posterW = Math.min(Math.round(cardW * 0.34), Math.round(posterH * 0.72));
      const posterX = cardX + innerPad;
      const posterY = cardY + innerPad;

      drawMoviePoster(
        ctx,
        pImg,
        movie,
        posterX,
        posterY,
        posterW,
        posterH,
        Math.min(radius, 16),
        state,
        palette
      );

      const contentX = posterX + posterW + Math.max(14, Math.round(cardH * 0.08));
      const contentW = cardX + cardW - innerPad - contentX;

      const baseTitleSize = cardH >= 190 ? 22 : cardH >= 150 ? 19 : 16.5;
      const titleSize = getMovieTitleFontSize(baseTitleSize, state);
      ctx.save();
      ctx.fillStyle = palette.accent;
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const lines = wrapLines(ctx, movie.title, contentW, 2);
      const lineStep = Math.round(titleSize * 1.12);
      let cursorY = posterY + 2;
      for (const line of lines) {
        ctx.fillText(line, contentX, cursorY, contentW);
        cursorY += lineStep;
      }

      const meta = showMeta ? buildMetaString(movie) : "";
      if (meta) {
        ctx.fillStyle = palette.muted;
        ctx.font = `600 ${cardH >= 170 ? 13.5 : 11.5}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, contentX, cursorY + 3, contentW);
        cursorY += cardH >= 170 ? 25 : 20;
      } else {
        cursorY += 8;
      }
      ctx.restore();

      const availTimingH = Math.max(32, cardY + cardH - innerPad - cursorY);
      drawMovieShowtimeGroups(
        ctx,
        movie,
        contentX,
        cursorY,
        contentW,
        availTimingH,
        { centerAlign: false, pillStyle: state.design.pillStyle, maxPerRow: 2 },
        state.design,
        palette
      );
    }
  }

  function renderFeaturedWideRowsLayout(ctx, movies, area, state, palette, posterImgs) {
    if (movies.length <= 2) {
      renderPosterFadeRowsLayout(ctx, movies, area, state, palette, posterImgs);
      return;
    }
    const hero = movies[0];
    const rest = movies.slice(1);
    const gap = rest.length >= 4 ? 12 : 16;
    const heroRatio = rest.length >= 5 ? 0.28 : rest.length === 4 ? 0.32 : 0.37;
    const heroH = Math.min(370, Math.round(area.h * heroRatio));

    renderPosterFadeRowsLayout(
      ctx,
      [hero],
      { x: area.x, y: area.y, w: area.w, h: heroH },
      state,
      palette,
      [posterImgs[0]]
    );

    const restArea = {
      x: area.x,
      y: area.y + heroH + gap,
      w: area.w,
      h: Math.max(120, area.h - heroH - gap),
    };
    renderPosterFadeRowsLayout(ctx, rest, restArea, state, palette, posterImgs.slice(1));
  }

  function renderWideBannerRowsLayout(ctx, movies, area, state, palette, posterImgs) {
    const count = movies.length;
    const gapY = count >= 4 ? 14 : 20;
    const fadePalette = buildFadeCardPalette(palette);
    const { heights: cardHeights, totalH } = computeAdaptiveRowHeights(
      ctx,
      movies,
      area,
      gapY,
      state,
      fadePalette,
      { minCardH: count >= 5 ? 94 : 124, maxCardH: 540, uniformMaxH: 285, posterRatio: 0.52, contentRatio: 0.94 }
    );
    let curY = area.y + Math.max(0, (area.h - totalH) / 2);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const cardRadius = Math.min(22, Math.max(10, radius + 4));
    const showMeta = state.design.showMetaBadges !== false;

    for (let i = 0; i < count; i += 1) {
      const movie = movies[i];
      const pImg = posterImgs[i];
      const cardX = area.x;
      const cardW = area.w;
      const cardH = cardHeights[i];
      const tint = resolveFadeCardBaseColor(pImg);
      const panelHex = typeof tint === "string" ? tint : tint.hex;
      const panelRgba = typeof tint === "string" ? (a) => `rgba(8, 9, 12, ${a})` : tint.rgba;

      if (state.design?.highlightPoster !== false) {
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.50)";
        ctx.shadowBlur = 20;
        ctx.shadowOffsetY = 8;
        roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
        ctx.fillStyle = panelHex;
        ctx.fill();
        ctx.restore();
      }

      const posterZoneW = Math.round(cardW * 0.52);

      ctx.save();
      roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
      ctx.clip();

      ctx.fillStyle = panelHex;
      ctx.fillRect(cardX, curY, cardW, cardH);

      if (pImg) {
        const focus = resolveFadeFocus(movie, 0.22);
        ctx.save();
        ctx.beginPath();
        ctx.rect(cardX, curY, posterZoneW, cardH);
        ctx.clip();
        const metrics = drawCoverAligned(
          ctx,
          pImg,
          cardX,
          curY,
          posterZoneW,
          cardH,
          focus.alignX,
          focus.alignY,
          focus.zoom
        );
        ctx.restore();
        lastFadePosterZones.push({
          uid: movie.uid,
          x: cardX,
          y: curY,
          w: posterZoneW,
          h: cardH,
          defaultY: 22,
          overflowW: metrics.overflowW,
          overflowH: metrics.overflowH,
        });
      } else {
        drawPosterPlaceholder(ctx, cardX, curY, posterZoneW, cardH, 0, fadePalette, movie.title);
      }

      const fadeStartX = cardX + Math.round(posterZoneW * 0.45);
      const fadeEndX = cardX + posterZoneW + 10;
      const hFade = ctx.createLinearGradient(fadeStartX, curY, fadeEndX, curY);
      hFade.addColorStop(0, panelRgba(0));
      hFade.addColorStop(0.55, panelRgba(0.68));
      hFade.addColorStop(0.88, panelRgba(0.96));
      hFade.addColorStop(1, panelRgba(1));
      ctx.fillStyle = hFade;
      ctx.fillRect(fadeStartX, curY, cardX + cardW - fadeStartX, cardH);

      drawShowTagBadge(ctx, movie, cardX + 6, curY + 6, Math.min(240, posterZoneW * 0.55), cardH);
      drawTopRightPosterBadges(ctx, movie, cardX + cardW - 224, curY + 6, 218, cardH);
      ctx.restore();

      ctx.save();
      roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.stroke();
      ctx.restore();

      const contentX = cardX + Math.round(posterZoneW * 0.94);
      const padRight = Math.max(24, Math.round(cardH * 0.1));
      const contentW = cardX + cardW - padRight - contentX;

      const titleSize = getMovieTitleFontSize(cardH >= 220 ? 34 : cardH >= 170 ? 28 : 23, state);
      ctx.save();
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      const lines = wrapLines(ctx, movie.title, contentW, 2);
      const lineStep = Math.round(titleSize * 1.12);
      const meta = showMeta ? buildMetaString(movie) : "";
      const hasTimings = (Array.isArray(movie.timings) && movie.timings.length > 0) || hasDubbedShows(movie);
      const metaH = meta ? 28 : 0;
      const timingsEstH = hasTimings
        ? hasDubbedShows(movie)
          ? (cardH >= 200 ? 94 : 74)
          : (cardH >= 200 ? 54 : 42)
        : 0;
      const blockH = lines.length * lineStep + metaH + timingsEstH;

      let textCursorY = curY + Math.max(14, (cardH - blockH) / 2);

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      for (const line of lines) {
        ctx.fillText(line, contentX, textCursorY, contentW);
        textCursorY += lineStep;
      }

      if (meta) {
        ctx.fillStyle = palette.isLight ? "#f5c451" : palette.accent;
        ctx.font = `700 ${cardH >= 200 ? 16 : 14}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, contentX, textCursorY + 4, contentW);
        textCursorY += 32;
      } else {
        textCursorY += 10;
      }
      ctx.restore();

      if (hasTimings) {
        const availTimingH = Math.max(36, curY + cardH - 12 - textCursorY);
        drawMovieShowtimeGroups(
          ctx,
          movie,
          contentX,
          textCursorY,
          contentW,
          availTimingH,
          { centerAlign: false, pillStyle: state.design.pillStyle },
          state.design,
          fadePalette
        );
      }

      curY += cardH + gapY;
    }
  }

  function renderAdaptiveAudioRowsLayout(ctx, movies, area, state, palette, posterImgs) {
    const list = movies.slice(0, 12);
    const count = list.length;
    if (!count) return;

    const gapY = count >= 6 ? 11 : count >= 4 ? 14 : 18;
    const fadePalette = buildFadeCardPalette(palette);
    const posterRatio = 0.37;
    const contentRatio = 0.90;
    const { heights: cardHeights, totalH } = computeAdaptiveRowHeights(
      ctx,
      list,
      area,
      gapY,
      state,
      fadePalette,
      {
        minCardH: count >= 6 ? 90 : count >= 4 ? 116 : 146,
        maxCardH: 580,
        uniformMaxH: 300,
        posterRatio,
        contentRatio,
        padRightRatio: 0.08,
        baseTitleSize: count >= 6 ? 21 : 26,
        maxPerRow: 3,
        forceProportional: true,
      }
    );

    let curY = area.y + Math.max(0, (area.h - totalH) / 2);
    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const cardRadius = Math.min(22, Math.max(12, radius + 4));
    const showMeta = state.design.showMetaBadges !== false;
    const cardBaseHex = palette.isLight ? "#101726" : "#0b101d";

    for (let i = 0; i < count; i += 1) {
      const movie = list[i];
      const pImg = posterImgs[i];
      const cardX = area.x;
      const cardW = area.w;
      const cardH = cardHeights[i];

      if (state.design?.highlightPoster !== false) {
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.48)";
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 7;
        roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
        ctx.fillStyle = cardBaseHex;
        ctx.fill();
        ctx.restore();
      }

      const posterZoneW = Math.round(cardW * posterRatio);

      ctx.save();
      roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
      ctx.clip();

      const cardGrad = ctx.createLinearGradient(cardX, curY, cardX + cardW, curY + cardH);
      cardGrad.addColorStop(0, "#0b1120");
      cardGrad.addColorStop(1, "#0e172a");
      ctx.fillStyle = cardGrad;
      ctx.fillRect(cardX, curY, cardW, cardH);

      if (pImg) {
        const focus = resolveFadeFocus(movie, 0.22);
        ctx.save();
        ctx.beginPath();
        ctx.rect(cardX, curY, posterZoneW, cardH);
        ctx.clip();
        const metrics = drawCoverAligned(
          ctx,
          pImg,
          cardX,
          curY,
          posterZoneW,
          cardH,
          focus.alignX,
          focus.alignY,
          focus.zoom
        );
        ctx.restore();
        lastFadePosterZones.push({
          uid: movie.uid,
          x: cardX,
          y: curY,
          w: posterZoneW,
          h: cardH,
          defaultY: 22,
          overflowW: metrics.overflowW,
          overflowH: metrics.overflowH,
        });
      } else {
        drawPosterPlaceholder(ctx, cardX, curY, posterZoneW, cardH, 0, fadePalette, movie.title);
      }

      const fadeStartX = cardX + Math.round(posterZoneW * 0.48);
      const fadeEndX = cardX + posterZoneW + 10;
      const hFade = ctx.createLinearGradient(fadeStartX, curY, fadeEndX, curY);
      hFade.addColorStop(0, "rgba(11, 17, 32, 0)");
      hFade.addColorStop(0.55, "rgba(11, 17, 32, 0.68)");
      hFade.addColorStop(0.88, "rgba(11, 17, 32, 0.96)");
      hFade.addColorStop(1, "rgba(12, 19, 34, 1)");
      ctx.fillStyle = hFade;
      ctx.fillRect(fadeStartX, curY, cardX + cardW - fadeStartX, cardH);

      drawShowTagBadge(ctx, movie, cardX + 5, curY + 5, Math.min(220, posterZoneW * 0.65), cardH);
      drawTopRightPosterBadges(ctx, movie, cardX + cardW - 224, curY + 5, 218, cardH);
      ctx.restore();

      ctx.save();
      roundedRectPath(ctx, cardX, curY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.15;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.stroke();
      ctx.restore();

      const contentX = cardX + Math.round(posterZoneW * contentRatio);
      const padRight = Math.max(20, Math.round(Math.min(220, cardH) * 0.09));
      const padY = Math.max(12, cardH >= 260 ? 18 : 13);
      const contentW = cardX + cardW - padRight - contentX;

      const tracks = getMovieAudioTracks(movie);
      const baseTitle = tracks.length >= 4 ? 27 : cardH >= 200 ? 27 : cardH >= 145 ? 24 : 21;
      const titleFontSize = getMovieTitleFontSize(baseTitle, state);
      ctx.save();
      ctx.fillStyle = palette.isLight ? "#f5c451" : palette.accent;
      ctx.font = getDisplayFont(state.design.fontFamily, titleFontSize, 700);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const lines = wrapLines(ctx, movie.title, contentW, 2);
      const lineStep = Math.round(titleFontSize * 1.12);
      const meta = showMeta ? buildMetaString(movie) : "";
      const metaH = meta ? 24 : 6;
      const measuredTimingsH = drawMovieShowtimeGroups(
        ctx,
        movie,
        0,
        0,
        contentW,
        Math.max(36, cardH - padY * 2 - lines.length * lineStep - metaH),
        { centerAlign: false, pillStyle: state.design.pillStyle, maxPerRow: 3, dryRun: true },
        state.design,
        fadePalette
      );
      const blockH = lines.length * lineStep + metaH + measuredTimingsH;
      let textCursorY = curY + Math.max(padY, Math.round((cardH - blockH) / 2));

      for (const line of lines) {
        ctx.fillText(line, contentX, textCursorY, contentW);
        textCursorY += lineStep;
      }
      if (meta) {
        ctx.fillStyle = "#cbd5e1";
        ctx.font = `600 ${cardH >= 180 ? 14.5 : 12.5}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, contentX, textCursorY + 2, contentW);
      }
      textCursorY += metaH;
      ctx.restore();

      const availTimingH = Math.max(30, curY + cardH - padY - textCursorY);
      drawMovieShowtimeGroups(
        ctx,
        movie,
        contentX,
        textCursorY,
        contentW,
        availTimingH,
        { centerAlign: false, pillStyle: state.design.pillStyle, maxPerRow: 3 },
        state.design,
        fadePalette
      );

      curY += cardH + gapY;
    }
  }

  function computeDenseGridCards(movies, area, cols, gapX, gapY, maxCardH = Infinity) {
    const count = movies.length;
    const safeCols = Math.max(1, cols);
    const rows = Math.max(1, Math.ceil(count / safeCols));
    const cardW = (area.w - gapX * (safeCols - 1)) / safeCols;
    const cardH = Math.min(maxCardH, (area.h - gapY * (rows - 1)) / rows);
    const totalH = rows * cardH + (rows - 1) * gapY;
    const startY = area.y + Math.max(0, (area.h - totalH) / 2);

    const cards = movies.map((movie, idx) => {
      const r = Math.floor(idx / safeCols);
      const c = idx % safeCols;
      const itemsInRow = r === rows - 1 ? count - r * safeCols : safeCols;
      const rowTotalW = itemsInRow * cardW + (itemsInRow - 1) * gapX;
      const rowStartX = area.x + (area.w - rowTotalW) / 2;
      return {
        movie,
        index: idx,
        x: rowStartX + c * (cardW + gapX),
        y: startY + r * (cardH + gapY),
        w: cardW,
        h: cardH,
      };
    });

    return { cols: safeCols, rows, cardW, cardH, cards };
  }

  function pushFadePosterZone(movie, x, y, w, h, defaultY, metrics) {
    if (!metrics) return;
    lastFadePosterZones.push({
      uid: movie.uid,
      x,
      y,
      w,
      h,
      defaultY,
      overflowW: metrics.overflowW,
      overflowH: metrics.overflowH,
    });
  }

  function renderSplitTwoColStripsLayout(ctx, movies, area, state, palette, posterImgs, forcedCols = null) {
    const list = movies.slice(0, 16);
    const cols = forcedCols || (list.length <= 4 ? 1 : 2);
    const rows = Math.ceil(list.length / cols);
    const gapX = 14;
    const gapY = rows >= 7 ? 7 : rows >= 5 ? 10 : 14;
    const { cardH, cards } = computeDenseGridCards(list, area, cols, gapX, gapY, 210);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const cardRadius = Math.min(18, Math.max(8, Math.round(radius * 0.9)));
    const showMeta = state.design.showMetaBadges !== false;
    const fadePalette = buildFadeCardPalette(palette);
    const timingDesign = cardH < 145
      ? { ...state.design, timingScale: Math.min(Number(state.design?.timingScale) || 105, 80) }
      : state.design;

    for (const item of cards) {
      const { movie, index: i, x: cardX, y: cardY, w: cardW } = item;
      const pImg = posterImgs[i];
      const tint = resolveFadeCardBaseColor(pImg);
      const panelHex = typeof tint === "string" ? tint : tint.hex;
      const panelRgba = typeof tint === "string" ? (a) => `rgba(8, 9, 12, ${a})` : tint.rgba;
      const posterZoneW = Math.round(cardW * 0.37);

      if (state.design?.highlightPoster !== false) {
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 5;
        roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
        ctx.fillStyle = panelHex;
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.clip();
      ctx.fillStyle = panelHex;
      ctx.fillRect(cardX, cardY, cardW, cardH);

      if (pImg) {
        const focus = resolveFadeFocus(movie, 0.22);
        ctx.save();
        ctx.beginPath();
        ctx.rect(cardX, cardY, posterZoneW, cardH);
        ctx.clip();
        const metrics = drawCoverAligned(ctx, pImg, cardX, cardY, posterZoneW, cardH, focus.alignX, focus.alignY, focus.zoom);
        ctx.restore();
        pushFadePosterZone(movie, cardX, cardY, posterZoneW, cardH, 22, metrics);
      } else {
        drawPosterPlaceholder(ctx, cardX, cardY, posterZoneW, cardH, 0, fadePalette, movie.title);
      }

      const fadeStartX = cardX + Math.round(posterZoneW * 0.42);
      const hFade = ctx.createLinearGradient(fadeStartX, cardY, cardX + posterZoneW + 8, cardY);
      hFade.addColorStop(0, panelRgba(0));
      hFade.addColorStop(0.58, panelRgba(0.7));
      hFade.addColorStop(1, panelRgba(1));
      ctx.fillStyle = hFade;
      ctx.fillRect(fadeStartX, cardY, cardX + cardW - fadeStartX, cardH);

      drawShowTagBadge(ctx, movie, cardX + 4, cardY + 4, Math.min(130, posterZoneW * 0.72), cardH);
      drawTopRightPosterBadges(ctx, movie, cardX + cardW - 140, cardY + 4, 134, cardH);
      ctx.restore();

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.stroke();
      ctx.restore();

      const contentX = cardX + Math.round(posterZoneW * 0.88);
      const padRight = cardH >= 150 ? 16 : 10;
      const contentW = cardX + cardW - padRight - contentX;
      const baseTitle = cardH >= 175 ? 23 : cardH >= 135 ? 18.5 : cardH >= 110 ? 16 : 14;
      const titleSize = getMovieTitleFontSize(baseTitle, state);

      ctx.save();
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      const lines = wrapLines(ctx, movie.title, contentW, cardH >= 145 ? 2 : 1);
      const lineStep = Math.round(titleSize * 1.12);
      const meta = showMeta ? buildMetaString(movie) : "";
      const padY = Math.max(8, Math.round(cardH * 0.1));
      let cursorY = cardY + padY;

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      for (const line of lines) {
        ctx.fillText(line, contentX, cursorY, contentW);
        cursorY += lineStep;
      }
      if (meta) {
        ctx.fillStyle = palette.isLight ? "#f5c451" : palette.accent;
        ctx.font = `600 ${cardH >= 145 ? 13 : 11}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, contentX, cursorY + 2, contentW);
        cursorY += cardH >= 145 ? 21 : 16;
      } else {
        cursorY += 4;
      }
      ctx.restore();

      const availH = Math.max(26, cardY + cardH - 8 - cursorY);
      drawMovieShowtimeGroups(
        ctx,
        movie,
        contentX,
        cursorY,
        contentW,
        availH,
        { centerAlign: false, pillStyle: state.design.pillStyle, maxPerRow: cols === 2 ? 3 : 5 },
        timingDesign,
        fadePalette
      );
    }
  }

  function renderMetroBoardListLayout(ctx, movies, area, state, palette, posterImgs) {
    const list = movies.slice(0, 16);
    const cols = list.length <= 7 ? 1 : 2;
    const rows = Math.ceil(list.length / cols);
    const gapX = 16;
    const gapY = rows >= 7 ? 7 : rows >= 5 ? 9 : 12;
    const { cardH, cards } = computeDenseGridCards(list, area, cols, gapX, gapY, 160);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const cardRadius = Math.min(14, Math.max(6, Math.round(radius * 0.75)));
    const showMeta = state.design.showMetaBadges !== false;
    const timingDesign = cardH < 128
      ? { ...state.design, timingScale: Math.min(Number(state.design?.timingScale) || 105, 82) }
      : state.design;

    for (const item of cards) {
      const { movie, index: i, x: cardX, y: cardY, w: cardW } = item;
      const pImg = posterImgs[i];

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();

      // Left glowing accent rail
      roundedRectPath(ctx, cardX, cardY, 6, cardH, 3);
      ctx.fillStyle = palette.accent;
      ctx.fill();
      ctx.restore();

      const pad = Math.max(7, Math.round(cardH * 0.09));
      const thumbH = cardH - pad * 2;
      const thumbW = Math.round(thumbH * (2 / 3));
      const thumbX = cardX + 12;
      const thumbY = cardY + pad;
      const thumbRadius = Math.min(8, cardRadius);

      if (pImg) {
        drawImageCover(ctx, pImg, thumbX, thumbY, thumbW, thumbH, thumbRadius);
      } else {
        drawPosterPlaceholder(ctx, thumbX, thumbY, thumbW, thumbH, thumbRadius, palette, "");
      }
      ctx.save();
      roundedRectPath(ctx, thumbX, thumbY, thumbW, thumbH, thumbRadius);
      ctx.lineWidth = 1;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();

      const contentX = thumbX + thumbW + (cols === 2 ? 11 : 16);
      const contentW = cardX + cardW - pad - contentX;

      if (cols === 1) {
        // Single-column wide multiplex departure board: Title/Meta left 44%, Timings right 54%
        const leftW = Math.round(contentW * 0.44);
        const rightX = contentX + leftW + 14;
        const rightW = cardX + cardW - pad - rightX;

        const titleSize = getMovieTitleFontSize(cardH >= 130 ? 22 : 18.5, state);
        ctx.save();
        ctx.fillStyle = palette.text;
        ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        const lines = wrapLines(ctx, movie.title, leftW, 2);
        const lineStep = Math.round(titleSize * 1.14);
        const meta = showMeta ? buildMetaString(movie) : "";
        const totalTextH = lines.length * lineStep + (meta ? 20 : 0);
        let textY = cardY + Math.max(pad, (cardH - totalTextH) / 2);
        for (const line of lines) {
          ctx.fillText(line, contentX, textY, leftW);
          textY += lineStep;
        }
        if (meta) {
          ctx.fillStyle = palette.muted;
          ctx.font = '600 13px "Plus Jakarta Sans", "Inter", sans-serif';
          ctx.fillText(meta, contentX, textY + 3, leftW);
        }
        ctx.restore();

        drawMovieShowtimeGroups(
          ctx,
          movie,
          rightX,
          cardY + pad,
          rightW,
          cardH - pad * 2,
          { centerAlign: false, pillStyle: state.design.pillStyle },
          timingDesign,
          palette
        );
      } else {
        const titleSize = getMovieTitleFontSize(cardH >= 135 ? 17.5 : cardH >= 115 ? 15.5 : 14, state);
        ctx.save();
        ctx.fillStyle = palette.text;
        ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        const lines = wrapLines(ctx, movie.title, contentW, 1);
        let curY = cardY + pad;
        ctx.fillText(lines[0], contentX, curY, contentW);
        curY += Math.round(titleSize * 1.15);

        const meta = showMeta ? buildMetaString(movie) : "";
        if (meta) {
          ctx.fillStyle = palette.accent;
          ctx.font = `600 ${cardH >= 120 ? 11.5 : 10.5}px "Plus Jakarta Sans", "Inter", sans-serif`;
          ctx.fillText(meta, contentX, curY + 1, contentW);
          curY += cardH >= 120 ? 17 : 14;
        } else {
          curY += 3;
        }
        ctx.restore();

        drawMovieShowtimeGroups(
          ctx,
          movie,
          contentX,
          curY,
          contentW,
          Math.max(24, cardY + cardH - pad - curY),
          { centerAlign: false, pillStyle: state.design.pillStyle, maxPerRow: 3 },
          timingDesign,
          palette
        );
      }
    }
  }

  function renderBentoHeroGridLayout(ctx, movies, area, state, palette, posterImgs) {
    const list = movies.slice(0, 16);
    if (list.length <= 2) {
      renderPosterFadeRowsLayout(ctx, list, area, state, palette, posterImgs);
      return;
    }

    const heroCount = list.length >= 6 ? 2 : 1;
    const heroes = list.slice(0, heroCount);
    const rest = list.slice(heroCount);
    const heroGap = 14;
    const heroH = heroCount === 2
      ? Math.min(205, Math.round(area.h * 0.21))
      : Math.min(250, Math.round(area.h * 0.27));

    if (heroCount === 1) {
      renderPosterFadeRowsLayout(
        ctx,
        heroes,
        { x: area.x, y: area.y, w: area.w, h: heroH },
        state,
        palette,
        [posterImgs[0]]
      );
    } else {
      const heroArea = { x: area.x, y: area.y, w: area.w, h: heroH };
      renderSplitTwoColStripsLayout(ctx, heroes, heroArea, state, palette, posterImgs.slice(0, 2), 2);
    }

    const restArea = {
      x: area.x,
      y: area.y + heroH + heroGap,
      w: area.w,
      h: Math.max(180, area.h - heroH - heroGap),
    };
    const restCols = rest.length <= 4 ? 2 : rest.length <= 9 ? 3 : 4;
    if (rest.length <= 8) {
      renderPosterFadeGridLayout(ctx, rest, restArea, state, palette, posterImgs.slice(heroCount), restCols);
    } else {
      renderMetroBoardListLayout(ctx, rest, restArea, state, palette, posterImgs.slice(heroCount));
    }
  }

  function renderDiagonalPosterCardsLayout(ctx, movies, area, state, palette, posterImgs) {
    const list = movies.slice(0, 16);
    const cols = list.length <= 2 ? list.length : list.length <= 4 ? 2 : list.length <= 9 ? 3 : 4;
    const rows = Math.ceil(list.length / cols);
    const gapX = cols >= 4 ? 11 : 15;
    const gapY = cols >= 4 ? 11 : rows >= 3 ? 13 : 18;
    const { cardH, cards } = computeDenseGridCards(list, area, cols, gapX, gapY, cols === 2 ? 520 : 420);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const cardRadius = Math.min(20, Math.max(8, radius + 2));
    const showMeta = state.design.showMetaBadges !== false;
    const timingDesign = cols >= 4
      ? { ...state.design, timingScale: Math.min(Number(state.design?.timingScale) || 105, 84) }
      : state.design;

    for (const item of cards) {
      const { movie, index: i, x: cardX, y: cardY, w: cardW } = item;
      const pImg = posterImgs[i];
      const padX = cols >= 4 ? 8 : 12;
      const padTop = cols >= 4 ? 6 : 8;
      const padBottom = cols >= 4 ? 8 : 10;
      const textW = cardW - padX * 2;
      const baseTitle = cols === 1 ? 26 : cols === 2 ? 22 : cols === 3 ? 17 : 14;
      const titleSize = getMovieTitleFontSize(baseTitle, state);

      ctx.save();
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      const lines = wrapLines(ctx, movie.title, textW, cols >= 4 ? 1 : 2);
      ctx.restore();
      const lineStep = Math.round(titleSize * 1.12);
      const meta = showMeta ? buildMetaString(movie) : "";
      const metaH = meta ? (cols >= 4 ? 14 : 18) : 4;
      const timingBudgetH = Math.min(Math.round(cardH * (hasDubbedShows(movie) ? 0.34 : 0.25)), cols >= 4 ? 82 : 118);
      const measuredTimingH = drawMovieShowtimeGroups(
        ctx,
        movie,
        cardX + padX,
        0,
        textW,
        timingBudgetH,
        { centerAlign: true, pillStyle: state.design.pillStyle, maxPerRow: cols >= 3 ? 2 : 3, dryRun: true },
        timingDesign,
        palette
      );
      const lowerBlockH = Math.min(Math.round(cardH * 0.56), Math.ceil(padTop + lines.length * lineStep + metaH + measuredTimingH + padBottom));
      const diagDrop = Math.round(cardH * (cols >= 4 ? 0.055 : 0.07));
      const splitLeftY = Math.max(cardY + Math.round(cardH * 0.40), cardY + cardH - lowerBlockH);
      const splitRightY = splitLeftY - diagDrop;

      if (state.design?.highlightPoster !== false) {
        ctx.save();
        ctx.shadowColor = palette.isLight ? "rgba(0, 0, 0, 0.16)" : "rgba(0, 0, 0, 0.44)";
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 6;
        roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
        ctx.fillStyle = palette.card;
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.clip();

      ctx.fillStyle = palette.card;
      ctx.fillRect(cardX, cardY, cardW, cardH);

      // Diagonal clipped upper poster region
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cardX, cardY);
      ctx.lineTo(cardX + cardW, cardY);
      ctx.lineTo(cardX + cardW, splitRightY);
      ctx.lineTo(cardX, splitLeftY);
      ctx.closePath();
      ctx.clip();

      if (pImg) {
        const focus = resolveFadeFocus(movie, 0.18);
        const metrics = drawCoverAligned(ctx, pImg, cardX, cardY, cardW, splitLeftY - cardY, focus.alignX, focus.alignY, focus.zoom);
        pushFadePosterZone(movie, cardX, cardY, cardW, splitLeftY - cardY, 18, metrics);
      } else {
        drawPosterPlaceholder(ctx, cardX, cardY, cardW, splitLeftY - cardY, 0, palette, movie.title);
      }

      drawShowTagBadge(ctx, movie, cardX + 5, cardY + 5, cardW * 0.65, cardH);
      drawTopRightPosterBadges(ctx, movie, cardX + cardW - 140, cardY + 5, 134, cardH);
      ctx.restore();

      // Diagonal glowing accent seam
      ctx.beginPath();
      ctx.moveTo(cardX - 2, splitLeftY);
      ctx.lineTo(cardX + cardW + 2, splitRightY);
      ctx.lineWidth = cols >= 4 ? 2.5 : 3.2;
      ctx.strokeStyle = palette.accent;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();

      let cursorY = splitLeftY + padTop;

      ctx.save();
      ctx.fillStyle = palette.text;
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      for (const line of lines) {
        ctx.fillText(line, cardX + cardW / 2, cursorY, textW);
        cursorY += lineStep;
      }

      if (meta) {
        ctx.fillStyle = palette.accent;
        ctx.font = `600 ${cols >= 4 ? 10 : 12}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, cardX + cardW / 2, cursorY + 2, textW);
        cursorY += metaH;
      } else {
        cursorY += metaH;
      }
      ctx.restore();

      const availH = Math.max(24, cardY + cardH - padBottom - cursorY);
      drawMovieShowtimeGroups(
        ctx,
        movie,
        cardX + padX,
        cursorY,
        textW,
        availH,
        { centerAlign: true, pillStyle: state.design.pillStyle, maxPerRow: cols >= 3 ? 2 : 3 },
        timingDesign,
        palette
      );
    }
  }

  function drawAppleFrostedGlassDock(ctx, dockX, dockY, dockW, dockH, dockR, cardSeed = 0) {
    // 1. Subtle floating shadow separating the glass panel from the poster behind it
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    roundedRectPath(ctx, dockX, dockY, dockW, dockH, dockR);
    ctx.fillStyle = "rgba(10, 14, 24, 0.28)";
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundedRectPath(ctx, dockX, dockY, dockW, dockH, dockR);
    ctx.clip();

    // 2. Capture and blur the exact poster pixels behind this dock (Apple UIBlurEffect vibrancy)
    try {
      const mat = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
      const scaleX = mat && mat.a > 0 ? mat.a : 1;
      const scaleY = mat && mat.d > 0 ? mat.d : scaleX;
      const cw = ctx.canvas?.width || 0;
      const ch = ctx.canvas?.height || 0;
      if (cw > 0 && ch > 0 && dockW > 4 && dockH > 4) {
        const padPxX = Math.round(20 * scaleX);
        const padPxY = Math.round(20 * scaleY);
        const pxX = dockX * scaleX;
        const pxY = dockY * scaleY;
        const pxW = dockW * scaleX;
        const pxH = dockH * scaleY;

        const srcX = Math.max(0, Math.floor(pxX - padPxX));
        const srcY = Math.max(0, Math.floor(pxY - padPxY));
        const srcX2 = Math.min(cw, Math.ceil(pxX + pxW + padPxX));
        const srcY2 = Math.min(ch, Math.ceil(pxY + pxH + padPxY));
        const srcW = Math.max(4, srcX2 - srcX);
        const srcH = Math.max(4, srcY2 - srcY);

        const step1 = document.createElement("canvas");
        step1.width = Math.max(32, Math.round(srcW * 0.45));
        step1.height = Math.max(24, Math.round(srcH * 0.45));
        const s1 = step1.getContext("2d");
        if (s1) {
          s1.imageSmoothingEnabled = true;
          s1.imageSmoothingQuality = "high";
          if ("filter" in s1) {
            s1.filter = "blur(1.8px) saturate(160%)";
          }
          s1.drawImage(ctx.canvas, srcX, srcY, srcW, srcH, 0, 0, step1.width, step1.height);
          if ("filter" in s1) {
            s1.filter = "none";
          }
        }

        const blurOut = document.createElement("canvas");
        blurOut.width = srcW;
        blurOut.height = srcH;
        const bo = blurOut.getContext("2d");
        if (bo) {
          bo.imageSmoothingEnabled = true;
          bo.imageSmoothingQuality = "high";
          if ("filter" in bo) {
            bo.filter = "blur(4.5px) saturate(165%)";
          }
          bo.drawImage(step1, 0, 0, srcW, srcH);
          if ("filter" in bo) {
            bo.filter = "none";
          }
          ctx.drawImage(
            blurOut,
            0,
            0,
            srcW,
            srcH,
            srcX / scaleX,
            srcY / scaleY,
            srcW / scaleX,
            srcH / scaleY
          );
        }
      }
    } catch (_) {
      // Fallback safely to translucent glass tint below if canvas sampling fails
    }

    // 3. Lighter translucent frosted tint so blurred poster artwork shows clearly through the glass
    const tintGrad = ctx.createLinearGradient(dockX, dockY, dockX, dockY + dockH);
    tintGrad.addColorStop(0, "rgba(24, 30, 46, 0.22)");
    tintGrad.addColorStop(0.5, "rgba(14, 18, 30, 0.30)");
    tintGrad.addColorStop(1, "rgba(10, 12, 22, 0.38)");
    ctx.fillStyle = tintGrad;
    ctx.fillRect(dockX, dockY, dockW, dockH);

    // 4. Apple diagonal specular glass sheen + subtle top inner edge glow
    const sheenGrad = ctx.createLinearGradient(dockX, dockY, dockX + dockW * 0.72, dockY + dockH);
    sheenGrad.addColorStop(0, "rgba(255, 255, 255, 0.16)");
    sheenGrad.addColorStop(0.36, "rgba(255, 255, 255, 0.04)");
    sheenGrad.addColorStop(0.68, "rgba(255, 255, 255, 0.0)");
    sheenGrad.addColorStop(1, "rgba(255, 255, 255, 0.05)");
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(dockX, dockY, dockW, dockH);

    const topLipH = Math.min(16, dockH * 0.24);
    const lipGrad = ctx.createLinearGradient(dockX, dockY, dockX, dockY + topLipH);
    lipGrad.addColorStop(0, "rgba(255, 255, 255, 0.13)");
    lipGrad.addColorStop(1, "rgba(255, 255, 255, 0.0)");
    ctx.fillStyle = lipGrad;
    ctx.fillRect(dockX, dockY, dockW, topLipH);

    // 5. Fine deterministic crystalline frost micro-speckle for tactile frosted surface
    ctx.fillStyle = "rgba(255, 255, 255, 0.032)";
    const dots = Math.min(55, Math.max(18, Math.round((dockW * dockH) / 550)));
    for (let k = 0; k < dots; k += 1) {
      const rx = ((Math.sin((k + 1) * 78.233 + cardSeed * 19.1) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin((k + 1) * 12.9898 + cardSeed * 41.7) * 28471.1357) % 1 + 1) % 1;
      ctx.fillRect(dockX + rx * dockW, dockY + ry * dockH, 1.2, 1.2);
    }

    ctx.restore();

    // 6. Crisp luminous outer Apple glass border & subtle inner rim
    ctx.save();
    const borderGrad = ctx.createLinearGradient(dockX, dockY, dockX, dockY + dockH);
    borderGrad.addColorStop(0, "rgba(255, 255, 255, 0.56)");
    borderGrad.addColorStop(0.28, "rgba(255, 255, 255, 0.24)");
    borderGrad.addColorStop(0.76, "rgba(255, 255, 255, 0.14)");
    borderGrad.addColorStop(1, "rgba(255, 255, 255, 0.28)");
    roundedRectPath(ctx, dockX, dockY, dockW, dockH, dockR);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();

    if (dockW > 10 && dockH > 10) {
      roundedRectPath(ctx, dockX + 1, dockY + 1, dockW - 2, dockH - 2, Math.max(4, dockR - 1));
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderMarqueePosterWallLayout(ctx, movies, area, state, palette, posterImgs) {
    const list = movies.slice(0, 16);
    const cols = list.length <= 2 ? list.length : list.length <= 4 ? 2 : list.length <= 9 ? 3 : 4;
    const rows = Math.ceil(list.length / cols);
    const gapX = cols >= 4 ? 11 : 15;
    const gapY = cols >= 4 ? 11 : rows >= 3 ? 13 : 18;
    const { cardH, cards } = computeDenseGridCards(list, area, cols, gapX, gapY, cols === 2 ? 560 : 440);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const cardRadius = Math.min(22, Math.max(10, radius + 3));
    const showMeta = state.design.showMetaBadges !== false;
    const glassPalette = {
      ...buildFadeCardPalette(palette),
      pillSoftBg: "rgba(255, 255, 255, 0.15)",
      pillSoftBorder: "rgba(255, 255, 255, 0.36)",
    };
    const timingDesign = cols >= 4
      ? { ...state.design, timingScale: Math.min(Number(state.design?.timingScale) || 105, 82) }
      : state.design;

    for (const item of cards) {
      const { movie, index: i, x: cardX, y: cardY, w: cardW } = item;
      const pImg = posterImgs[i];

      if (state.design?.highlightPoster !== false) {
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 6;
        roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
        ctx.fillStyle = "#090b10";
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.clip();

      if (pImg) {
        const focus = resolveFadeFocus(movie, 0.18);
        const metrics = drawCoverAligned(ctx, pImg, cardX, cardY, cardW, cardH, focus.alignX, focus.alignY, focus.zoom);
        pushFadePosterZone(movie, cardX, cardY, cardW, cardH, 18, metrics);
      } else {
        drawPosterPlaceholder(ctx, cardX, cardY, cardW, cardH, 0, glassPalette, "");
      }

      drawShowTagBadge(ctx, movie, cardX + 5, cardY + 5, cardW * 0.65, cardH);
      drawTopRightPosterBadges(ctx, movie, cardX + cardW - 140, cardY + 5, 134, cardH);

      // Measure exact info & timings height so the frosted dock tightly hugs content with no wasted space
      const dockInset = cols >= 4 ? 7 : 10;
      const dockW = cardW - dockInset * 2;
      const dockR = Math.max(10, cardRadius - 4);
      const padX = cols >= 4 ? 7 : 10;
      const padTop = cols >= 4 ? 7 : 10;
      const padBottom = cols >= 4 ? 7 : 10;
      const textW = dockW - padX * 2;
      const baseTitle = cols === 1 ? 26 : cols === 2 ? 21 : cols === 3 ? 16 : 13.5;
      const titleSize = getMovieTitleFontSize(baseTitle, state);

      ctx.save();
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      const lines = wrapLines(ctx, movie.title, textW, cols >= 4 ? 1 : 2);
      ctx.restore();
      const lineStep = Math.round(titleSize * 1.12);
      const meta = showMeta ? buildMetaString(movie) : "";
      const metaH = meta ? (cols >= 4 ? 14 : 17) : 4;
      const timingBudgetH = Math.min(Math.round(cardH * (hasDubbedShows(movie) ? 0.34 : 0.24)), cols >= 4 ? 78 : 112);
      const measuredTimingH = drawMovieShowtimeGroups(
        ctx,
        movie,
        0,
        0,
        textW,
        timingBudgetH,
        { centerAlign: true, pillStyle: state.design.pillStyle, maxPerRow: cols >= 3 ? 2 : 3, dryRun: true },
        timingDesign,
        glassPalette
      );

      const dockH = Math.min(
        Math.round(cardH * 0.62),
        Math.ceil(padTop + lines.length * lineStep + metaH + measuredTimingH + padBottom)
      );
      const dockX = cardX + dockInset;
      const dockY = cardY + cardH - dockInset - dockH;

      drawAppleFrostedGlassDock(ctx, dockX, dockY, dockW, dockH, dockR, i + 1);
      ctx.restore();

      ctx.save();
      const outerGlassBorder = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
      outerGlassBorder.addColorStop(0, "rgba(255, 255, 255, 0.32)");
      outerGlassBorder.addColorStop(0.5, "rgba(255, 255, 255, 0.14)");
      outerGlassBorder.addColorStop(1, "rgba(255, 255, 255, 0.22)");
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = outerGlassBorder;
      ctx.stroke();
      ctx.restore();

      let cursorY = dockY + padTop;
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 1;
      ctx.fillStyle = "#ffffff";
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      for (const line of lines) {
        ctx.fillText(line, dockX + dockW / 2, cursorY, textW);
        cursorY += lineStep;
      }

      if (meta) {
        ctx.fillStyle = palette.isLight ? "#f5c451" : palette.accent;
        ctx.font = `600 ${cols >= 4 ? 9.5 : 11.5}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, dockX + dockW / 2, cursorY + 1, textW);
        cursorY += metaH;
      } else {
        cursorY += metaH;
      }
      ctx.restore();

      const availH = Math.max(20, dockY + dockH - padBottom - cursorY);
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.68)";
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 1;
      drawMovieShowtimeGroups(
        ctx,
        movie,
        dockX + padX,
        cursorY,
        textW,
        availH,
        { centerAlign: true, pillStyle: state.design.pillStyle, maxPerRow: cols >= 3 ? 2 : 3 },
        timingDesign,
        glassPalette
      );
      ctx.restore();
    }
  }

  function clubSameTitleMoviesForRender(movies) {
    const out = [];
    const byTitle = new Map();
    for (const m of movies || []) {
      const titleKey = String(m?.title || "").trim().toLowerCase().replace(/\s+/g, " ");
      const langFull = formatLanguageFull(m?.language || "");
      const langKey = langFull.toLowerCase();
      const fmtVal = String(m?.format || "2D").trim() || "2D";
      const fmtKey = fmtVal.toLowerCase();
      const noteVal = String(m?.audioNote || "").trim();
      const noteKey = noteVal.toLowerCase();
      const existing = titleKey && !m?.keepSeparate ? byTitle.get(titleKey) : null;
      if (existing) {
        const primaryLangKey = formatLanguageFull(existing.language || "").toLowerCase();
        const primaryFmtKey = String(existing.format || "2D").trim().toLowerCase();
        const primaryNoteKey = String(existing.audioNote || "").trim().toLowerCase();
        const variantDiffers =
          (langKey && primaryLangKey && langKey !== primaryLangKey) ||
          (fmtKey && primaryFmtKey && fmtKey !== primaryFmtKey) ||
          (noteKey !== primaryNoteKey);
        if (variantDiffers) {
          if (!Array.isArray(existing.audioShows)) existing.audioShows = [];
          const incomingTracks = [
            {
              language: langFull || formatLanguageFull(existing.language || ""),
              format: fmtVal,
              audioNote: noteVal,
              color: "",
              timings: Array.isArray(m.timings) ? [...m.timings] : [],
            },
            ...(Array.isArray(m.audioShows) ? m.audioShows : []),
          ];
          for (const tr of incomingTracks) {
            const trLang = formatLanguageFull(tr.language || "");
            const trFmt = String(tr.format || fmtVal).trim() || "2D";
            const trNote = String(tr.audioNote || "").trim();
            const match = existing.audioShows.find(
              (s) =>
                formatLanguageFull(s.language || "").toLowerCase() === trLang.toLowerCase() &&
                String(s.format || "2D").trim().toLowerCase() === trFmt.toLowerCase() &&
                String(s.audioNote || "").trim().toLowerCase() === trNote.toLowerCase()
            );
            if (match) {
              const seen = new Set(match.timings || []);
              for (const t of tr.timings || []) {
                if (!seen.has(t)) {
                  seen.add(t);
                  match.timings.push(t);
                }
              }
            } else {
              existing.audioShows.push({
                ...tr,
                language: trLang,
                format: trFmt,
                audioNote: trNote,
                timings: Array.isArray(tr.timings) ? [...tr.timings] : [],
              });
            }
          }
          if (!existing.audioLayout || existing.audioLayout === "auto") {
            existing.audioLayout = "new_row";
          }
          continue;
        }
      }
      const cloned = {
        ...m,
        audioShows: Array.isArray(m?.audioShows)
          ? m.audioShows.map((s) => ({
              ...s,
              timings: Array.isArray(s.timings) ? [...s.timings] : [],
            }))
          : [],
      };
      out.push(cloned);
      if (titleKey && !m?.keepSeparate && !byTitle.has(titleKey)) {
        byTitle.set(titleKey, cloned);
      }
    }
    return out;
  }

  function drawCompactThumbWithBorder(ctx, pImg, movie, x, y, w, h, radius, state, palette) {
    if (w >= 54 && h >= 80) {
      drawMoviePoster(ctx, pImg, movie, x, y, w, h, radius, state, palette);
      return;
    }
    if (pImg) {
      drawImageCover(ctx, pImg, x, y, w, h, radius);
    } else {
      drawPosterPlaceholder(ctx, x, y, w, h, radius, palette, "");
    }
    ctx.save();
    roundedRectPath(ctx, x, y, w, h, radius);
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();
    ctx.restore();
  }

  function buildClampedTimingDesign(state, maxRowH) {
    const rawScale = Number(state.design?.timingScale) || 105;
    if (maxRowH < 72) {
      return { ...state.design, timingScale: Math.min(rawScale, 72) };
    }
    if (maxRowH < 96) {
      return { ...state.design, timingScale: Math.min(rawScale, 84) };
    }
    if (maxRowH < 130) {
      return { ...state.design, timingScale: Math.min(rawScale, 94) };
    }
    return state.design;
  }

  function renderCleanTimetableRowsLayout(ctx, movies, area, state, palette, posterImgs) {
    const list = movies.slice(0, 16);
    const count = list.length;
    const gapY = count >= 13 ? 4 : count >= 9 ? 6 : 8;
    const { cardH: rowH, cards } = computeDenseGridCards(list, area, 1, 0, gapY, 128);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const rowRadius = Math.min(10, Math.max(4, Math.round(radius * 0.55)));
    const showMeta = state.design.showMetaBadges !== false;
    const timingDesign = buildClampedTimingDesign(state, rowH);
    const zebraFill = palette.isLight ? "rgba(0, 0, 0, 0.036)" : "rgba(255, 255, 255, 0.042)";

    for (let idx = 0; idx < cards.length; idx += 1) {
      const { movie, index: i, x: rowX, y: rowY, w: rowW } = cards[idx];
      const pImg = posterImgs[i];

      if (idx % 2 === 0) {
        ctx.save();
        roundedRectPath(ctx, rowX, rowY, rowW, rowH, rowRadius);
        ctx.fillStyle = zebraFill;
        ctx.fill();
        ctx.restore();
      }
      if (idx < cards.length - 1) {
        const divY = Math.round(rowY + rowH + gapY / 2) + 0.5;
        ctx.save();
        ctx.strokeStyle = palette.cardBorder;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rowX + 4, divY);
        ctx.lineTo(rowX + rowW - 4, divY);
        ctx.stroke();
        ctx.restore();
      }

      const padY = Math.max(5, Math.round(rowH * 0.09));
      const padX = 10;
      const thumbH = Math.max(24, rowH - padY * 2);
      const thumbW = Math.round(thumbH * (2 / 3));
      const thumbRadius = Math.min(6, rowRadius);
      drawCompactThumbWithBorder(ctx, pImg, movie, rowX + padX, rowY + padY, thumbW, thumbH, thumbRadius, state, palette);

      const contentX = rowX + padX + thumbW + 14;
      const availW = rowX + rowW - padX - contentX;
      const leftW = Math.round(availW * 0.4);
      const sepX = contentX + leftW + 10;
      const rightX = sepX + 12;
      const rightW = Math.max(80, rowX + rowW - padX - rightX);

      ctx.save();
      ctx.strokeStyle = palette.cardBorder;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sepX + 0.5, rowY + padY + 2);
      ctx.lineTo(sepX + 0.5, rowY + rowH - padY - 2);
      ctx.stroke();
      ctx.restore();

      const maxTitleLines = rowH >= 78 ? 2 : 1;
      const baseTitleSize = rowH >= 96 ? 21 : rowH >= 74 ? 18 : rowH >= 60 ? 16 : 14.5;
      const titleSize = getMovieTitleFontSize(baseTitleSize, state);
      ctx.save();
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      ctx.fillStyle = palette.text;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const lines = wrapLines(ctx, movie.title, leftW, maxTitleLines);
      const lineStep = Math.round(titleSize * 1.12);
      const meta = showMeta ? buildMetaString(movie) : "";
      const metaSize = rowH >= 74 ? 12 : 10.5;
      const textBlockH = lines.length * lineStep + (meta ? metaSize + 6 : 0);
      let textY = rowY + Math.max(padY, (rowH - textBlockH) / 2);

      for (const line of lines) {
        ctx.fillText(line, contentX, textY, leftW);
        textY += lineStep;
      }
      if (meta) {
        ctx.fillStyle = palette.muted;
        ctx.font = `600 ${metaSize}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, contentX, textY + 3, leftW);
      }
      ctx.restore();

      const timingAvailH = Math.max(24, rowH - padY * 2);
      const measuredTimingH = drawMovieShowtimeGroups(
        ctx,
        movie,
        rightX,
        rowY + padY,
        rightW,
        timingAvailH,
        { centerAlign: false, pillStyle: state.design.pillStyle, dryRun: true },
        timingDesign,
        palette
      );
      const timingY = rowY + padY + Math.max(0, (timingAvailH - measuredTimingH) / 2);
      drawMovieShowtimeGroups(
        ctx,
        movie,
        rightX,
        timingY,
        rightW,
        timingAvailH,
        { centerAlign: false, pillStyle: state.design.pillStyle },
        timingDesign,
        palette
      );
    }
  }

  function renderSimpleTwoColDividerLayout(ctx, movies, area, state, palette, posterImgs) {
    const list = movies.slice(0, 16);
    const count = list.length;
    const cols = count === 1 ? 1 : 2;
    const gapX = 28;
    const gapY = count >= 13 ? 10 : count >= 9 ? 14 : 18;
    const { cardH, rows, cards } = computeDenseGridCards(list, area, cols, gapX, gapY, 190);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const thumbRadius = Math.min(10, Math.max(4, Math.round(radius * 0.7)));
    const showMeta = state.design.showMetaBadges !== false;
    const timingDesign = buildClampedTimingDesign(state, cardH);

    // Subtle open-canvas divider rules (no boxes)
    ctx.save();
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.65;
    if (cols === 2 && cards.length >= 2) {
      const topY = cards[0].y + 4;
      const lastCard = cards[cards.length - 1];
      const botY = lastCard.y + cardH - 4;
      const centerX = Math.round(area.x + area.w / 2) + 0.5;
      ctx.beginPath();
      ctx.moveTo(centerX, topY);
      ctx.lineTo(centerX, botY);
      ctx.stroke();
    }
    for (let r = 0; r < rows - 1; r += 1) {
      const rowFirst = cards[r * cols];
      if (!rowFirst) continue;
      const lineY = Math.round(rowFirst.y + cardH + gapY / 2) + 0.5;
      ctx.beginPath();
      ctx.moveTo(area.x + 2, lineY);
      ctx.lineTo(area.x + area.w - 2, lineY);
      ctx.stroke();
    }
    ctx.restore();

    for (const item of cards) {
      const { movie, index: i, x: cellX, y: cellY, w: cellW } = item;
      const pImg = posterImgs[i];

      const pad = Math.max(4, Math.round(cardH * 0.05));
      const thumbH = Math.max(40, cardH - pad * 2);
      const thumbW = Math.min(Math.round(cellW * 0.28), Math.round(thumbH * (2 / 3)));
      const adjThumbH = Math.min(thumbH, Math.round(thumbW * 1.5));
      const thumbY = cellY + Math.round((cardH - adjThumbH) / 2);

      drawCompactThumbWithBorder(ctx, pImg, movie, cellX + 2, thumbY, thumbW, adjThumbH, thumbRadius, state, palette);

      const contentX = cellX + 2 + thumbW + (cols === 1 ? 18 : 13);
      const contentW = cellX + cellW - 2 - contentX;

      const baseTitle = cardH >= 150 ? 21 : cardH >= 120 ? 17.5 : 15;
      const titleSize = getMovieTitleFontSize(baseTitle, state);
      ctx.save();
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      ctx.fillStyle = palette.text;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const maxLines = cardH >= 132 ? 2 : 1;
      const lines = wrapLines(ctx, movie.title, contentW, maxLines);
      const lineStep = Math.round(titleSize * 1.12);
      let cursorY = cellY + pad;
      for (const line of lines) {
        ctx.fillText(line, contentX, cursorY, contentW);
        cursorY += lineStep;
      }

      const meta = showMeta ? buildMetaString(movie) : "";
      if (meta) {
        ctx.fillStyle = palette.accent;
        ctx.font = `600 ${cardH >= 125 ? 12 : 10.5}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, contentX, cursorY + 2, contentW);
        cursorY += cardH >= 125 ? 18 : 14;
      } else {
        cursorY += 4;
      }
      ctx.restore();

      const availTimingH = Math.max(26, cellY + cardH - pad - cursorY);
      drawMovieShowtimeGroups(
        ctx,
        movie,
        contentX,
        cursorY,
        contentW,
        availTimingH,
        { centerAlign: false, pillStyle: state.design.pillStyle, maxPerRow: cols === 1 ? 5 : 3 },
        timingDesign,
        palette
      );
    }
  }

  function renderSimple3ColTilesLayout(ctx, movies, area, state, palette, posterImgs) {
    const list = movies.slice(0, 16);
    const count = list.length;
    const cols = count === 1 ? 1 : count === 2 ? 2 : 3;
    const gapX = 14;
    const gapY = count >= 13 ? 11 : count >= 10 ? 13 : 16;
    const { cardH, cards } = computeDenseGridCards(list, area, cols, gapX, gapY, 240);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const cardRadius = Math.min(18, Math.max(8, Math.round(radius * 0.85)));
    const showMeta = state.design.showMetaBadges !== false;
    const timingDesign = buildClampedTimingDesign(state, cardH >= 165 ? 135 : 92);

    for (const item of cards) {
      const { movie, index: i, x: cardX, y: cardY, w: cardW } = item;
      const pImg = posterImgs[i];

      ctx.save();
      if (state.design?.highlightPoster !== false) {
        ctx.shadowColor = palette.isLight ? "rgba(0, 0, 0, 0.1)" : "rgba(0, 0, 0, 0.32)";
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 4;
      }
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();

      const innerPad = Math.max(8, Math.round(cardH * 0.065));
      const posterH = cardH - innerPad * 2;
      const posterW = Math.min(Math.round(cardW * 0.34), Math.round(posterH * (2 / 3)));
      const posterX = cardX + innerPad;
      const posterY = cardY + innerPad;

      drawCompactThumbWithBorder(
        ctx,
        pImg,
        movie,
        posterX,
        posterY,
        posterW,
        posterH,
        Math.min(radius, 12),
        state,
        palette
      );

      const contentX = posterX + posterW + (cols === 3 ? 11 : 15);
      const contentW = cardX + cardW - innerPad - contentX;

      const baseTitle = cardH >= 185 ? 19.5 : cardH >= 150 ? 16.5 : 14.5;
      const titleSize = getMovieTitleFontSize(baseTitle, state);
      ctx.save();
      ctx.fillStyle = palette.text;
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const lines = wrapLines(ctx, movie.title, contentW, cardH >= 155 ? 2 : 1);
      const lineStep = Math.round(titleSize * 1.12);
      let cursorY = posterY + 1;
      for (const line of lines) {
        ctx.fillText(line, contentX, cursorY, contentW);
        cursorY += lineStep;
      }

      const meta = showMeta ? buildMetaString(movie) : "";
      if (meta) {
        ctx.fillStyle = palette.muted;
        ctx.font = `600 ${cardH >= 155 ? 11.5 : 10}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, contentX, cursorY + 2, contentW);
        cursorY += cardH >= 155 ? 18 : 14;
      } else {
        cursorY += 5;
      }
      ctx.restore();

      const availTimingH = Math.max(28, cardY + cardH - innerPad - cursorY);
      drawMovieShowtimeGroups(
        ctx,
        movie,
        contentX,
        cursorY,
        contentW,
        availTimingH,
        { centerAlign: false, pillStyle: state.design.pillStyle, maxPerRow: cols === 3 ? 2 : 3 },
        timingDesign,
        palette
      );
    }
  }

  async function renderScheduleCanvas(canvas, state, options = {}) {
    lastFadePosterZones = [];
    const scale = Number(options.scale) || BASE_SCALE;
    const targetW = BASE_WIDTH * scale;
    const targetH = BASE_HEIGHT * scale;

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    if (document.fonts) {
      try {
        if (typeof document.fonts.load === "function") {
          const headerFontName = resolveHeaderFontName(state.header, state.design);
          const headerFontSpec = getHeaderFont(headerFontName, getEffectiveHeaderFontSize(state.header, state.design));
          const subtitleFontSpec = getSubtitleFont(state.header);
          const titleFontSpec = getDisplayFont(state.design?.fontFamily || "Cinzel", 32, 700);
          await Promise.race([
            Promise.allSettled([
              document.fonts.load(headerFontSpec, state.header?.theaterName || "THEATER"),
              document.fonts.load(subtitleFontSpec, state.header?.subtitle || "SUBTITLE"),
              document.fonts.load(titleFontSpec, "MOVIE"),
            ]),
            new Promise((resolve) => setTimeout(resolve, 1500)),
          ]);
        }
        if (document.fonts.ready) {
          await document.fonts.ready;
        }
      } catch (_) {
        // Ignore font check errors
      }
    }

    const activeMovies = clubSameTitleMoviesForRender(
      (state.movies || []).filter((m) => m.visible !== false)
    );
    activeRenderDesign = state.design || {};
    try {
    const palette = resolvePalette(state.design || {});

    const bmsLogoPath = palette.isLight
      ? "/static/assets/bookmyshow-logo.png"
      : "/static/assets/bookmyshow-logo-white.png";
    const districtLogoPath = palette.isLight
      ? "/static/assets/district-logo.png"
      : "/static/assets/district-logo-white.png";
    const ticketNewLogoPath = "/static/assets/ticketnew-logo.png";

    const [
      headerLogo,
      headerPng,
      footerPng,
      fullOverlayPng,
      bgImg,
      bmsLogo,
      districtLogo,
      ticketNewLogo,
      ...posterImgs
    ] = await Promise.all([
      loadImage(state.header?.logoDataUrl),
      loadImage(state.header?.pngDataUrl),
      loadImage(state.footer?.pngDataUrl),
      loadImage(state.fullOverlay?.pngDataUrl),
      loadImage(state.design?.bgImageDataUrl),
      state.footer?.showBookMyShow !== false ? loadImage(bmsLogoPath) : Promise.resolve(null),
      state.footer?.showDistrict ? loadImage(districtLogoPath) : Promise.resolve(null),
      state.footer?.showTicketNew ? loadImage(ticketNewLogoPath) : Promise.resolve(null),
      ...activeMovies.map((m) => loadImage(m.customPosterDataUrl || m.posterUrl)),
    ]);

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    drawBackground(ctx, state, palette, bgImg, posterImgs[0] || null);

    const images = { headerLogo, headerPng, footerPng, bmsLogo, districtLogo, ticketNewLogo };
    const headerBottom = drawHeader(ctx, state, palette, images);
    const footerTop = drawFooter(ctx, state, palette, images);

    const safePad = Number(state.fullOverlay?.safePadding) || 0;
    const area = {
      x: 52,
      y: headerBottom + safePad,
      w: BASE_WIDTH - 104,
      h: Math.max(200, footerTop - headerBottom - safePad * 2),
    };

    if (!activeMovies.length) {
      ctx.save();
      roundedRectPath(ctx, area.x, area.y + area.h * 0.2, area.w, area.h * 0.6, 20);
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.stroke();

      ctx.fillStyle = palette.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = getDisplayFont(state.design.fontFamily, 32, 700);
      ctx.fillText("Add Movies & Showtimes", BASE_WIDTH / 2, BASE_HEIGHT / 2 - 18);
      ctx.fillStyle = palette.muted;
      ctx.font = '500 18px "Inter", sans-serif';
      ctx.fillText("Search TMDB or upload a custom movie poster from the left panel", BASE_WIDTH / 2, BASE_HEIGHT / 2 + 24);
      ctx.restore();
    } else {
      const layout = resolveLayout(state.design?.layoutMode, activeMovies.length, activeMovies);
      if (layout === "single_promo_poster") {
        renderSinglePromoPosterLayout(ctx, activeMovies[0], posterImgs[0], area, state, palette);
      } else if (layout === "single_additional_show") {
        renderSingleAdditionalShowLayout(ctx, activeMovies[0], posterImgs[0], area, state, palette);
      } else if (layout === "single_price_drop") {
        renderSinglePriceDropLayout(ctx, activeMovies[0], posterImgs[0], area, state, palette);
      } else if (layout === "single_morning_demand") {
        renderSingleMorningDemandLayout(ctx, activeMovies[0], posterImgs[0], area, state, palette);
      } else if (layout === "single_editorial_split") {
        renderSingleEditorialSplitLayout(ctx, activeMovies[0], posterImgs[0], area, state, palette);
      } else if (layout === "single_marquee_frame") {
        renderSingleMarqueeFrameLayout(ctx, activeMovies[0], posterImgs[0], area, state, palette);
      } else if (layout === "single_hero_fill") {
        renderSingleHeroFillLayout(ctx, activeMovies[0], posterImgs[0], area, state, palette);
      } else if (layout === "two_cols_only") {
        renderGridLayout(ctx, activeMovies.slice(0, 2), area, 2, state, palette, posterImgs.slice(0, 2));
      } else if (layout === "two_rows_below") {
        renderTwoRowsBelowLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "four_grid_2x2") {
        renderGridLayout(ctx, activeMovies.slice(0, 4), area, 2, state, palette, posterImgs.slice(0, 4));
      } else if (layout === "rows") {
        renderRowsLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "grid2") {
        renderGridLayout(ctx, activeMovies, area, 2, state, palette, posterImgs);
      } else if (layout === "grid3") {
        renderGridLayout(ctx, activeMovies, area, 3, state, palette, posterImgs);
      } else if (layout === "compact_grid4") {
        renderGridLayout(ctx, activeMovies, area, 4, state, palette, posterImgs);
      } else if (layout === "compact_2col_rows") {
        renderCompact2ColRowsLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "clean_timetable_rows") {
        renderCleanTimetableRowsLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "simple_two_col_divider") {
        renderSimpleTwoColDividerLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "simple_3col_tiles") {
        renderSimple3ColTilesLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "split_two_col_strips") {
        renderSplitTwoColStripsLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "metro_board_list") {
        renderMetroBoardListLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "bento_hero_grid") {
        renderBentoHeroGridLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "diagonal_poster_cards") {
        renderDiagonalPosterCardsLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "marquee_poster_wall") {
        renderMarqueePosterWallLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "featured_wide_rows") {
        renderFeaturedWideRowsLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "wide_banner_rows") {
        renderWideBannerRowsLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "adaptive_audio_rows") {
        renderAdaptiveAudioRowsLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "spotlight") {
        renderSpotlightLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "poster_fade_rows") {
        renderPosterFadeRowsLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "poster_fade_grid") {
        renderPosterFadeGridLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "poster_fade_grid_4") {
        renderPosterFadeGridLayout(ctx, activeMovies, area, state, palette, posterImgs, 4);
      }
    }

    if (fullOverlayPng) {
      ctx.save();
      const op = Number(state.fullOverlay?.opacity ?? 100) / 100;
      ctx.globalAlpha = Math.max(0.05, Math.min(1, op));
      ctx.drawImage(fullOverlayPng, 0, 0, BASE_WIDTH, BASE_HEIGHT);
      ctx.restore();
    }

    ctx.restore();
    } finally {
      activeRenderDesign = null;
    }
  }

  return {
    BASE_WIDTH,
    BASE_HEIGHT,
    BASE_SCALE,
    formatLanguageFull,
    formatRuntimeDisplay,
    resolveMovieShowTag,
    resolvePalette,
    pickAltAudioTrackColor,
    renderScheduleCanvas,
    getFadePosterZones: () => lastFadePosterZones.slice(),
  };
})();
