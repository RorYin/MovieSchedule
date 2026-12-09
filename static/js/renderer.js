/**
 * CineSchedule 4:5 Canvas Renderer
 * Draws the complete theater movie schedule at exact 4:5 aspect ratio (1080 x 1350 logical px).
 */

window.CineRenderer = (() => {
  const BASE_WIDTH = 1080;
  const BASE_HEIGHT = 1350;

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
    ctx.fillStyle = palette.isLight ? "#e5e0d5" : "#1a2030";
    ctx.fill();
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = palette.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText("NO POSTER", x + w / 2, y + h / 2 - 12);
    ctx.font = '500 12px "Inter", sans-serif';
    const shortTitle = (title || "").slice(0, 20);
    ctx.fillText(shortTitle, x + w / 2, y + h / 2 + 12);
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
  };

  function resolveMovieShowTag(movie) {
    const tag = String(movie?.showTag || "").trim().toLowerCase();
    if (tag === "premiere" || tag === "special" || tag === "fans") {
      return tag;
    }
    return movie?.isPremiereShow ? "premiere" : "";
  }

  function isMovie3D(movie) {
    return /\b3D\b/i.test(String(movie?.format || ""));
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

  function drawTopRightPosterBadges(ctx, movie, x, y, w, h, leftOccupied = null) {
    const styles = [];
    if (isMovie3D(movie)) {
      styles.push(POSTER_BADGE_STYLES.threeD);
    }
    if (movie.isDciFlat || movie.isFlatRatio) {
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
    const base = ctx.measureText(str).width;
    if (!letterSpacing || str.length <= 1) return base;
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
    const padX = Math.max(11, Math.round(pillHeight * 0.42));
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

  function computeSmartTimingLayout(ctx, timings, maxWidth, availHeight, design, maxPerRow = Infinity) {
    const mode = design?.timingSizeMode || "auto";
    const scaleMult = Math.max(0.75, Math.min(1.5, (Number(design?.timingScale) || 105) / 100));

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

    const targetMaxFont = Math.round(maxFont * scaleMult);
    const targetMinFont = Math.round(minFont * scaleMult);
    const maxAllowedRows = maxPerRow === 2 ? Math.max(3, Math.ceil(timings.length / 2)) : 3;

    ctx.save();
    let best = null;
    for (let f = targetMaxFont; f >= targetMinFont; f -= 1) {
      const pillH = Math.round(f * 2.15);
      const gapX = Math.max(6, Math.round(f * 0.45));
      const gapY = Math.max(6, Math.round(f * 0.42));
      const layout = measurePillRows(ctx, timings, maxWidth, f, pillH, gapX, gapY, maxPerRow);
      if (layout.totalH <= availHeight && layout.rows.length <= maxAllowedRows) {
        best = layout;
        break;
      }
    }
    if (!best) {
      const f = Math.max(11, targetMinFont - 1);
      const pillH = Math.max(24, Math.round(f * 2.0));
      best = measurePillRows(ctx, timings, maxWidth, f, pillH, 6, 5, maxPerRow);
    }
    ctx.restore();
    return best;
  }

  function drawPipeTextTimings(ctx, timings, x, y, maxWidth, availHeight, options, design, palette) {
    const { centerAlign = false, maxPerRow = Infinity } = options;
    const mode = design?.timingSizeMode || "auto";
    const scaleMult = Math.max(0.75, Math.min(1.5, (Number(design?.timingScale) || 105) / 100));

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

    const startFont = Math.round(maxFont * scaleMult);
    const stopFont = Math.round(minFont * scaleMult);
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
      best = measurePipeRows(Math.max(11, stopFont - 1));
    }

    const { rows, fontSize, lineH, sepW } = best;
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
    const { centerAlign = false, pillStyle = "filled", maxPerRow = Infinity } = options;

    if (!timings || !timings.length) {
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

    const layout = computeSmartTimingLayout(ctx, timings, maxWidth, availHeight, design, maxPerRow);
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
        ctx.fillText(pill.label, curX + pill.w / 2, curY + pillHeight / 2 + 0.5);
        curX += pill.w + gapX;
      }
      curY += pillHeight + gapY;
    }

    ctx.restore();
    return layout.totalH;
  }

  function formatScheduleDateRange(header) {
    const manual = (header.dateText || "").trim();
    if (manual) return manual;

    function parseLocal(iso) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || "").trim());
      if (!m) return null;
      return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    }

    const fromD = parseLocal(header.fromDate);
    const toD = parseLocal(header.toDate);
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
      const dateText = formatScheduleDateRange(header);
      const letterSpacing = Number(header.letterSpacing ?? 1);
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
          drawSpacedText(ctx, subtitle, BASE_WIDTH / 2, curY, Math.max(0, letterSpacing * 0.35), BASE_WIDTH - padX * 2, "center");
          ctx.restore();
          curY += Math.round(subtitleSize * 1.25) + gapY;
        }

        if (dateText) {
          ctx.save();
          ctx.font = '700 14.5px "Plus Jakarta Sans", sans-serif';
          const tw = ctx.measureText(dateText).width;
          const badgeW = Math.min(BASE_WIDTH - padX * 2, tw + 34);
          const bx = (BASE_WIDTH - badgeW) / 2;
          const by = curY;
          roundedRectPath(ctx, bx, by, badgeW, 32, 8);
          ctx.fillStyle = palette.pillSoftBg;
          ctx.fill();
          ctx.strokeStyle = palette.pillSoftBorder;
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.fillStyle = palette.accent;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(dateText, BASE_WIDTH / 2, by + 16.5, badgeW - 20);
          ctx.restore();
          curY += 34 + gapY;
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

        headerBottom = lineY + 14 + Math.round(gapY * 0.4);
      } else {
        const topY = 38;
        let textX = padX;
        const logoSize = logoImg ? Math.round(70 * logoZoom) : 0;
        if (logoImg) {
          drawImageContain(ctx, logoImg, padX + logoOffsetX, topY + logoOffsetY, logoSize, logoSize);
          textX += logoSize + gapX;
        }

        let dateBadgeW = 0;
        if (dateText) {
          ctx.save();
          ctx.font = '700 14.5px "Plus Jakarta Sans", sans-serif';
          const tw = ctx.measureText(dateText).width;
          dateBadgeW = Math.min(360, tw + 30);
          const bx = BASE_WIDTH - padX - dateBadgeW;
          const by = topY + 8;
          roundedRectPath(ctx, bx, by, dateBadgeW, 34, 8);
          ctx.fillStyle = palette.pillSoftBg;
          ctx.fill();
          ctx.strokeStyle = palette.pillSoftBorder;
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.fillStyle = palette.accent;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(dateText, bx + dateBadgeW / 2, by + 17.5, dateBadgeW - 18);
          ctx.restore();
        }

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
            Math.max(0, letterSpacing * 0.35),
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

        headerBottom = lineY + 14 + Math.round(gapY * 0.4);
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

      // Bottom Left: Official BookMyShow logo + "Book your tickets now"
      if (footer.showBookMyShow !== false) {
        drawBookMyShowLogo(ctx, padX, contentY - 2, palette, images.bmsLogo);
        const bmsText = (footer.bookMyShowText || "Book your tickets now").trim();
        if (bmsText) {
          ctx.save();
          ctx.fillStyle = palette.text;
          ctx.globalAlpha = 0.88;
          ctx.font = '600 15px "Plus Jakarta Sans", "Inter", sans-serif';
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          ctx.fillText(bmsText, padX, contentY + 32, 440);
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

  function buildMetaString(movie) {
    const parts = [];
    if (movie.format) parts.push(movie.format);
    const fullLang = formatLanguageFull(movie.language);
    if (fullLang) parts.push(fullLang);
    if (movie.certification) parts.push(movie.certification);
    if (movie.runtime) parts.push(movie.runtime);
    return parts.join("  •  ");
  }

  function resolveLayout(requestedLayout, count) {
    if (requestedLayout && requestedLayout !== "auto") return requestedLayout;
    if (count <= 1) return "spotlight";
    if (count === 2) return "two_rows_below";
    if (count === 3) return "rows";
    if (count === 4) return "four_grid_2x2";
    if (count <= 6) return "grid2";
    return "grid3";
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
      drawTimingPills(
        ctx,
        movie.timings,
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
      drawTimingPills(
        ctx,
        movie.timings,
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
    const gapX = cols === 2 ? 20 : 14;
    const gapY = rows >= 3 ? 14 : 20;
    const cardW = (area.w - gapX * (cols - 1)) / cols;
    const cardH = Math.min(cols === 2 ? 980 : 500, (area.h - gapY * (rows - 1)) / rows);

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

      const pad = cols === 2 ? 14 : 10;
      // Reserve proportional footer inside card for Title + Meta + Big 2-row Timings
      const infoReserve =
        cols === 2
          ? Math.max(170, Math.min(245, Math.round(cardH * 0.33)))
          : Math.max(125, Math.min(175, Math.round(cardH * 0.34)));

      const maxPosterH = Math.max(110, cardH - pad * 2 - infoReserve);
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
      let cursorY = posterY + posterH + (cols === 2 ? 12 : 9);

      ctx.save();
      const titleSize = getMovieTitleFontSize(cols === 2 ? (cardH >= 600 ? 26 : 22) : 17, state);
      ctx.fillStyle = palette.text;
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const lines = wrapLines(ctx, movie.title, textW, 2);
      for (const line of lines) {
        ctx.fillText(line, cardX + cardW / 2, cursorY);
        cursorY += Math.round(titleSize * 1.15);
      }

      const meta = showMeta ? buildMetaString(movie) : "";
      if (meta) {
        ctx.fillStyle = palette.muted;
        ctx.font = `600 ${cols === 2 ? 14.5 : 11.5}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, cardX + cardW / 2, cursorY + 2, textW);
        cursorY += cols === 2 ? 24 : 19;
      } else {
        cursorY += 6;
      }
      ctx.restore();

      const availTimingH = Math.max(38, cardY + cardH - pad - cursorY);
      drawTimingPills(
        ctx,
        movie.timings,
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

    // Rich bottom gradient overlay inside the hero poster for crisp title & showtime contrast
    ctx.save();
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.clip();
    const scrimStart = cardY + cardH * 0.44;
    const scrim = ctx.createLinearGradient(0, scrimStart, 0, cardY + cardH);
    scrim.addColorStop(0, "rgba(8, 10, 16, 0)");
    scrim.addColorStop(0.45, "rgba(8, 10, 16, 0.76)");
    scrim.addColorStop(1, "rgba(8, 10, 16, 0.96)");
    ctx.fillStyle = scrim;
    ctx.fillRect(cardX, scrimStart, cardW, cardH - cardH * 0.44);
    ctx.restore();

    // Redraw top-corner badges cleanly above any rim if needed (already crisp at top of poster)
    const padX = 32;
    const textW = cardW - padX * 2;
    const textX = cardX + padX;
    const bottomPad = 28;

    const titleSize = getMovieTitleFontSize(34, state);
    ctx.save();
    ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
    const titleLines = wrapLines(ctx, movie.title, textW, 2);
    const meta = showMeta ? buildMetaString(movie) : "";

    // Measure timing pills to anchor the whole title+meta+timings block cleanly at the bottom
    const maxTimingH = Math.min(180, Math.round(cardH * 0.22));
    const timingLayout = computeSmartTimingLayout(ctx, movie.timings || [], textW, maxTimingH, state.design);
    const timingBlockH = movie.timings && movie.timings.length ? timingLayout.totalH : 32;

    const titleBlockH = titleLines.length * Math.round(titleSize * 1.15);
    const metaBlockH = meta ? 30 : 8;
    const totalOverlayH = titleBlockH + metaBlockH + 14 + timingBlockH;

    let cursorY = cardY + cardH - bottomPad - totalOverlayH;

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

    drawTimingPills(
      ctx,
      movie.timings,
      textX,
      cursorY + 8,
      textW,
      timingBlockH + 8,
      { centerAlign: true, pillStyle: state.design.pillStyle },
      state.design,
      palette
    );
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

      ctx.save();
      ctx.fillStyle = palette.accent;
      ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("FEATURED PRESENTATION", textX, cursorY);
      cursorY += 32;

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
      drawTimingPills(
        ctx,
        hero.timings,
        textX,
        cursorY,
        textW,
        availTimingH,
        { centerAlign: false, pillStyle: state.design.pillStyle },
        state.design,
        palette
      );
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

  function renderPosterFadeRowsLayout(ctx, movies, area, state, palette, posterImgs) {
    const count = movies.length;
    const gapY = count >= 4 ? 14 : 18;
    const cardH = Math.min(295, (area.h - gapY * (count - 1)) / count);
    const totalH = count * cardH + (count - 1) * gapY;
    let curY = area.y + Math.max(0, (area.h - totalH) / 2);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const cardRadius = Math.min(22, Math.max(12, radius + 4));
    const showMeta = state.design.showMetaBadges !== false;
    const fadePalette = buildFadeCardPalette(palette);
    const fadeBaseHex = "#08090c";

    for (let i = 0; i < count; i += 1) {
      const movie = movies[i];
      const pImg = posterImgs[i];
      const cardX = area.x;
      const cardW = area.w;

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
      const padRight = Math.max(22, Math.round(cardH * 0.09));
      const padY = Math.max(14, Math.round(cardH * 0.11));
      const contentW = cardX + cardW - padRight - contentX;

      const titleFontSize = getMovieTitleFontSize(cardH >= 230 ? 31 : cardH >= 180 ? 26 : 22, state);
      ctx.save();
      ctx.fillStyle = palette.isLight ? "#f5c451" : palette.accent;
      ctx.font = getDisplayFont(state.design.fontFamily, titleFontSize, 700);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const lines = wrapLines(ctx, movie.title, contentW, 2);
      const lineStep = Math.round(titleFontSize * 1.12);
      let textCursorY = curY + padY;
      for (const line of lines) {
        ctx.fillText(line, contentX, textCursorY);
        textCursorY += lineStep;
      }

      const meta = showMeta ? buildMetaString(movie) : "";
      if (meta) {
        ctx.fillStyle = "#d5d8e2";
        ctx.font = `600 ${cardH >= 200 ? 15.5 : 13.5}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, contentX, textCursorY + 4, contentW);
        textCursorY += cardH >= 200 ? 34 : 26;
      } else {
        textCursorY += 10;
      }
      ctx.restore();

      const availTimingH = Math.max(38, curY + cardH - padY - textCursorY);
      drawTimingPills(
        ctx,
        movie.timings,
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

  function renderPosterFadeGridLayout(ctx, movies, area, state, palette, posterImgs) {
    const count = movies.length;
    const cols = count === 1 ? 1 : count <= 4 ? 2 : 3;
    const rows = Math.ceil(count / cols);
    const gapX = cols === 1 ? 0 : cols === 2 ? 22 : 16;
    const gapY = rows >= 3 ? 16 : 22;

    const maxCardW = cols === 1 ? Math.min(640, area.w * 0.72) : (area.w - gapX * (cols - 1)) / cols;
    const cardW = maxCardW;
    const cardH = Math.min(cols === 1 ? 820 : cols === 2 ? 780 : 485, (area.h - gapY * (rows - 1)) / rows);

    const totalH = rows * cardH + (rows - 1) * gapY;
    const startY = area.y + Math.max(0, (area.h - totalH) / 2);

    const rawRadius = Number(state.design?.posterRadius);
    const radius = Number.isFinite(rawRadius) ? rawRadius : 14;
    const cardRadius = Math.min(22, Math.max(12, radius + 4));
    const showMeta = state.design.showMetaBadges !== false;
    const fadePalette = buildFadeCardPalette(palette);
    const fadeBaseHex = "#08090c";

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

      if (state.design?.highlightPoster !== false) {
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.56)";
        ctx.shadowBlur = 22;
        ctx.shadowOffsetY = 9;
        roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
        ctx.fillStyle = fadeBaseHex;
        ctx.fill();
        ctx.restore();
      }

      const posterZoneH = Math.round(cardH * 0.78);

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

      // Smooth vertical fade from poster into deep black lower panel
      const fadeGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
      fadeGrad.addColorStop(0.0, "rgba(8, 9, 12, 0.03)");
      fadeGrad.addColorStop(0.42, "rgba(8, 9, 12, 0.06)");
      fadeGrad.addColorStop(0.60, "rgba(8, 9, 12, 0.72)");
      fadeGrad.addColorStop(0.72, "rgba(8, 9, 12, 0.96)");
      fadeGrad.addColorStop(0.78, "rgba(8, 9, 12, 1)");
      fadeGrad.addColorStop(1.0, "rgba(8, 9, 12, 1)");
      ctx.fillStyle = fadeGrad;
      ctx.fillRect(cardX, cardY, cardW, cardH);

      drawPosterCornerBadges(ctx, movie, cardX + 4, cardY + 4, cardW - 8, posterZoneH);
      ctx.restore();

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.stroke();
      ctx.restore();

      const padX = cols <= 2 ? 18 : 12;
      const bottomPad = cols <= 2 ? 16 : 12;
      const textX = cardX + padX;
      const textW = cardW - padX * 2;
      const baseTitleSize = cols === 1 ? 30 : cols === 2 ? (cardH >= 560 ? 26 : 22) : 18;
      const titleSize = getMovieTitleFontSize(baseTitleSize, state);

      ctx.save();
      ctx.font = getDisplayFont(state.design.fontFamily, titleSize, 700);
      const lines = wrapLines(ctx, movie.title, textW, 2);
      const lineStep = Math.round(titleSize * 1.14);
      const meta = showMeta ? buildMetaString(movie) : "";
      const metaH = meta ? (cols <= 2 ? 24 : 18) : 6;
      const timingMinReserve = state.design.pillStyle === "pipe_text" ? (cols === 3 ? 34 : 42) : (cols === 3 ? 52 : 66);
      const neededBlockH = lines.length * lineStep + metaH + timingMinReserve;
      let cursorY = Math.max(cardY + Math.round(cardH * 0.56), cardY + cardH - bottomPad - neededBlockH);

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      for (const line of lines) {
        ctx.fillText(line, cardX + cardW / 2, cursorY);
        cursorY += lineStep;
      }

      if (meta) {
        ctx.fillStyle = palette.isLight ? "#f5c451" : palette.accent;
        ctx.font = `600 ${cols <= 2 ? 14 : 11.5}px "Plus Jakarta Sans", "Inter", sans-serif`;
        ctx.fillText(meta, cardX + cardW / 2, cursorY + 2, textW);
        cursorY += metaH;
      } else {
        cursorY += 6;
      }
      ctx.restore();

      const availTimingH = Math.max(30, cardY + cardH - bottomPad - cursorY);
      drawTimingPills(
        ctx,
        movie.timings,
        textX,
        cursorY,
        textW,
        availTimingH,
        { centerAlign: true, pillStyle: state.design.pillStyle, maxPerRow: cols === 3 ? 2 : 3 },
        state.design,
        fadePalette
      );
    }
  }

  async function renderScheduleCanvas(canvas, state, options = {}) {
    lastFadePosterZones = [];
    const scale = options.scale || 1;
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

    const activeMovies = (state.movies || []).filter((m) => m.visible !== false);
    const palette = resolvePalette(state.design || {});

    const bmsLogoPath = palette.isLight
      ? "/static/assets/bookmyshow-logo.png"
      : "/static/assets/bookmyshow-logo-white.png";

    const [headerLogo, headerPng, footerPng, fullOverlayPng, bgImg, bmsLogo, ...posterImgs] = await Promise.all([
      loadImage(state.header?.logoDataUrl),
      loadImage(state.header?.pngDataUrl),
      loadImage(state.footer?.pngDataUrl),
      loadImage(state.fullOverlay?.pngDataUrl),
      loadImage(state.design?.bgImageDataUrl),
      state.footer?.showBookMyShow !== false ? loadImage(bmsLogoPath) : Promise.resolve(null),
      ...activeMovies.map((m) => loadImage(m.customPosterDataUrl || m.posterUrl)),
    ]);

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    drawBackground(ctx, state, palette, bgImg, posterImgs[0] || null);

    const images = { headerLogo, headerPng, footerPng, bmsLogo };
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
      const layout = resolveLayout(state.design?.layoutMode, activeMovies.length);
      if (layout === "single_hero_fill") {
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
      } else if (layout === "spotlight") {
        renderSpotlightLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "poster_fade_rows") {
        renderPosterFadeRowsLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "poster_fade_grid") {
        renderPosterFadeGridLayout(ctx, activeMovies, area, state, palette, posterImgs);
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
  }

  return {
    BASE_WIDTH,
    BASE_HEIGHT,
    formatLanguageFull,
    resolveMovieShowTag,
    renderScheduleCanvas,
    getFadePosterZones: () => lastFadePosterZones.slice(),
  };
})();
