/**
 * CineSchedule 4:5 Canvas Renderer
 * Draws the complete theater movie schedule at exact 4:5 aspect ratio (1080 x 1350 logical px).
 */

window.CineRenderer = (() => {
  const BASE_WIDTH = 1080;
  const BASE_HEIGHT = 1350;

  const THEMES = {
    midnight: {
      bg: "#0b0e17",
      bgSecondary: "#141a2b",
      card: "#131926",
      cardBorder: "rgba(255, 255, 255, 0.09)",
      accent: "#e8b85a",
      accentInk: "#151107",
      text: "#f5f7fb",
      muted: "#9aa5b8",
      pillSoftBg: "rgba(232, 184, 90, 0.14)",
      pillSoftBorder: "rgba(232, 184, 90, 0.38)",
      divider: "rgba(255, 255, 255, 0.12)",
      isLight: false,
    },
    editorial: {
      bg: "#f5f2eb",
      bgSecondary: "#ebe5d8",
      card: "#ffffff",
      cardBorder: "rgba(20, 20, 20, 0.10)",
      accent: "#b8432e",
      accentInk: "#ffffff",
      text: "#161616",
      muted: "#5c5a55",
      pillSoftBg: "rgba(184, 67, 46, 0.10)",
      pillSoftBorder: "rgba(184, 67, 46, 0.30)",
      divider: "rgba(20, 20, 20, 0.14)",
      isLight: true,
    },
    neon: {
      bg: "#090c18",
      bgSecondary: "#131833",
      card: "#101528",
      cardBorder: "rgba(56, 189, 248, 0.18)",
      accent: "#ff3b6b",
      accentInk: "#ffffff",
      text: "#f8fafc",
      muted: "#94a3b8",
      pillSoftBg: "rgba(255, 59, 107, 0.16)",
      pillSoftBorder: "rgba(255, 59, 107, 0.45)",
      divider: "rgba(148, 163, 184, 0.18)",
      isLight: false,
    },
    velvet: {
      bg: "#16080f",
      bgSecondary: "#2a0e1b",
      card: "#210c16",
      cardBorder: "rgba(242, 213, 155, 0.16)",
      accent: "#f2d59b",
      accentInk: "#1d0912",
      text: "#fcf7ee",
      muted: "#c6a8b4",
      pillSoftBg: "rgba(242, 213, 155, 0.14)",
      pillSoftBorder: "rgba(242, 213, 155, 0.36)",
      divider: "rgba(242, 213, 155, 0.16)",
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
    // Keep cache bounded
    if (imagePromiseCache.size > 150) {
      const firstKey = imagePromiseCache.keys().next().value;
      imagePromiseCache.delete(firstKey);
    }
    return promise;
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
      muted: rgba(text, 0.66),
      pillSoftBg: rgba(accent, 0.15),
      pillSoftBorder: rgba(accent, 0.4),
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
      // Truncate last line cleanly if overflowed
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

  function getDisplayFont(fontName, size, weight = 700) {
    const fallback = fontName === "Bebas Neue" ? "Impact, sans-serif" : '"Plus Jakarta Sans", Georgia, serif';
    return `${weight} ${size}px "${fontName}", ${fallback}`;
  }

  function drawTimingPills(ctx, timings, x, y, maxWidth, options, palette) {
    const {
      pillHeight = 36,
      fontSize = 16,
      gapX = 8,
      gapY = 8,
      pillStyle = "filled",
      maxRows = 3,
      centerAlign = false,
    } = options;

    if (!timings || !timings.length) {
      ctx.save();
      ctx.fillStyle = palette.muted;
      ctx.font = `500 ${Math.max(13, fontSize - 2)}px "Inter", sans-serif`;
      ctx.textAlign = centerAlign ? "center" : "left";
      ctx.textBaseline = "top";
      ctx.fillText("Showtimes TBA", centerAlign ? x + maxWidth / 2 : x, y + 6);
      ctx.restore();
      return pillHeight;
    }

    ctx.save();
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "Inter", sans-serif`;
    const padX = Math.round(pillHeight * 0.42);
    const items = timings.map((t) => {
      const label = String(t).trim();
      const textW = ctx.measureText(label).width;
      return { label, w: Math.min(maxWidth, textW + padX * 2) };
    });

    const rows = [];
    let currentRow = [];
    let rowW = 0;

    for (const item of items) {
      const needed = currentRow.length ? gapX + item.w : item.w;
      if (rowW + needed <= maxWidth) {
        currentRow.push(item);
        rowW += needed;
      } else {
        if (currentRow.length) rows.push({ items: currentRow, width: rowW });
        currentRow = [item];
        rowW = item.w;
        if (rows.length >= maxRows) break;
      }
    }
    if (currentRow.length && rows.length < maxRows) {
      rows.push({ items: currentRow, width: rowW });
    }

    let curY = y;
    const radius = Math.min(10, pillHeight / 2);

    for (const row of rows) {
      let curX = centerAlign ? x + (maxWidth - row.width) / 2 : x;
      for (const pill of row.items) {
        roundedRectPath(ctx, curX, curY, pill.w, pillHeight, radius);
        if (pillStyle === "filled") {
          ctx.fillStyle = palette.accent;
          ctx.fill();
          ctx.fillStyle = palette.accentInk;
        } else if (pillStyle === "outlined") {
          ctx.fillStyle = palette.isLight ? "rgba(0,0,0,0.02)" : "rgba(255,255,255,0.03)";
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = palette.accent;
          ctx.stroke();
          ctx.fillStyle = palette.text;
        } else {
          ctx.fillStyle = palette.pillSoftBg;
          ctx.fill();
          ctx.lineWidth = 1.2;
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
    return rows.length * pillHeight + Math.max(0, rows.length - 1) * gapY;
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
      const topY = 44;
      const logoImg = images.headerLogo;
      let textX = padX;
      if (logoImg) {
        const logoSize = 68;
        drawImageContain(ctx, logoImg, padX, topY + 2, logoSize, logoSize);
        textX += logoSize + 18;
      }

      // Date badge on top-right
      const dateText = (header.dateText || "").trim();
      let dateBadgeW = 0;
      if (dateText) {
        ctx.save();
        ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(dateText).width;
        dateBadgeW = Math.min(320, tw + 30);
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

      const titleMaxW = BASE_WIDTH - padX - textX - (dateBadgeW ? dateBadgeW + 20 : 0);
      const theaterName = (header.theaterName || "THEATER SHOWTIMES").trim();
      ctx.save();
      ctx.fillStyle = palette.text;
      const fontSize = design.fontFamily === "Bebas Neue" ? 50 : 38;
      ctx.font = getDisplayFont(design.fontFamily, fontSize, 700);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(theaterName, textX, topY, Math.max(200, titleMaxW));

      const subtitle = (header.subtitle || "").trim();
      if (subtitle) {
        ctx.fillStyle = palette.muted;
        ctx.font = '600 16px "Plus Jakarta Sans", "Inter", sans-serif';
        ctx.fillText(subtitle, textX, topY + (design.fontFamily === "Bebas Neue" ? 54 : 46), BASE_WIDTH - padX - textX);
      }
      ctx.restore();

      const lineY = topY + 86;
      ctx.save();
      ctx.strokeStyle = palette.divider;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX, lineY);
      ctx.lineTo(BASE_WIDTH - padX, lineY);
      ctx.stroke();

      // Short accent highlight bar on left of rule
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(padX, lineY);
      ctx.lineTo(padX + 110, lineY);
      ctx.stroke();
      ctx.restore();

      headerBottom = lineY + 22;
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
      return BASE_HEIGHT - 30;
    }

    const padX = 52;
    let footerTop = BASE_HEIGHT - 30;

    if (mode === "text" || mode === "text_and_png") {
      const hasNote = Boolean((footer.note || "").trim());
      const footerH = hasNote ? 90 : 68;
      const lineY = BASE_HEIGHT - footerH;

      ctx.save();
      ctx.strokeStyle = palette.divider;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX, lineY);
      ctx.lineTo(BASE_WIDTH - padX, lineY);
      ctx.stroke();

      ctx.fillStyle = palette.muted;
      ctx.font = '600 15px "Inter", sans-serif';
      ctx.textBaseline = "top";

      const leftText = (footer.left || "").trim();
      const rightText = (footer.right || "").trim();
      const noteText = (footer.note || "").trim();

      if (leftText) {
        ctx.textAlign = "left";
        ctx.fillText(leftText, padX, lineY + 16, 480);
      }
      if (rightText) {
        ctx.textAlign = "right";
        ctx.fillStyle = palette.accent;
        ctx.fillText(rightText, BASE_WIDTH - padX, lineY + 16, 480);
      }
      if (noteText) {
        ctx.textAlign = "center";
        ctx.fillStyle = palette.muted;
        ctx.font = '500 13px "Inter", sans-serif';
        ctx.fillText(noteText, BASE_WIDTH / 2, lineY + 46, BASE_WIDTH - padX * 2);
      }
      ctx.restore();

      footerTop = lineY - 18;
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
    if (movie.certification) parts.push(movie.certification);
    if (movie.language) parts.push(movie.language);
    if (movie.runtime) parts.push(movie.runtime);
    return parts.join("  •  ");
  }

  function resolveLayout(requestedLayout, count) {
    if (requestedLayout && requestedLayout !== "auto") return requestedLayout;
    if (count <= 1) return "spotlight";
    if (count <= 4) return "rows";
    if (count <= 6) return "grid2";
    return "grid3";
  }

  function renderRowsLayout(ctx, movies, area, state, palette, posterImgs) {
    const count = movies.length;
    const gapY = count >= 4 ? 18 : 24;
    const cardH = Math.min(310, (area.h - gapY * (count - 1)) / count);
    const totalH = count * cardH + (count - 1) * gapY;
    let curY = area.y + Math.max(0, (area.h - totalH) / 2);

    const radius = Number(state.design.posterRadius) ?? 14;
    const showMeta = state.design.showMetaBadges !== false;

    for (let i = 0; i < count; i += 1) {
      const movie = movies[i];
      const cardX = area.x;
      const cardW = area.w;

      // Card container
      ctx.save();
      roundedRectPath(ctx, cardX, curY, cardW, cardH, Math.min(20, radius + 4));
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();

      const innerPad = Math.max(12, Math.round(cardH * 0.08));
      const posterH = cardH - innerPad * 2;
      const posterW = Math.round(posterH * (2 / 3));
      const posterX = cardX + innerPad;
      const posterY = curY + innerPad;

      const pImg = posterImgs[i];
      if (pImg) {
        drawImageCover(ctx, pImg, posterX, posterY, posterW, posterH, Math.min(radius, 16));
      } else {
        drawPosterPlaceholder(ctx, posterX, posterY, posterW, posterH, Math.min(radius, 16), palette, movie.title);
      }

      const contentX = posterX + posterW + Math.max(20, Math.round(cardH * 0.1));
      const contentW = cardX + cardW - innerPad - contentX;

      // Title
      const titleFontSize = cardH >= 240 ? 31 : cardH >= 185 ? 26 : 22;
      ctx.save();
      ctx.fillStyle = palette.text;
      ctx.font = getDisplayFont(state.design.fontFamily, titleFontSize, 700);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const lines = wrapLines(ctx, movie.title, contentW, 2);
      const lineStep = Math.round(titleFontSize * 1.16);
      let textCursorY = posterY + 2;
      for (const line of lines) {
        ctx.fillText(line, contentX, textCursorY);
        textCursorY += lineStep;
      }

      // Metadata line
      const meta = showMeta ? buildMetaString(movie) : "";
      if (meta) {
        ctx.fillStyle = palette.muted;
        ctx.font = `600 ${cardH >= 200 ? 15 : 13}px "Inter", sans-serif`;
        ctx.fillText(meta, contentX, textCursorY + 4, contentW);
        textCursorY += cardH >= 200 ? 28 : 22;
      } else {
        textCursorY += 8;
      }

      // Showtimes label
      const pillH = cardH >= 230 ? 40 : cardH >= 180 ? 34 : 29;
      const pillFont = cardH >= 230 ? 17 : cardH >= 180 ? 15 : 13.5;
      const remainingH = curY + cardH - innerPad - textCursorY;
      if (remainingH >= pillH + 22 && cardH >= 195) {
        ctx.fillStyle = palette.accent;
        ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
        ctx.fillText("SHOWTIMINGS", contentX, textCursorY + 4);
        textCursorY += 22;
      }
      ctx.restore();

      drawTimingPills(
        ctx,
        movie.timings,
        contentX,
        textCursorY,
        contentW,
        {
          pillHeight: pillH,
          fontSize: pillFont,
          gapX: 8,
          gapY: 7,
          pillStyle: state.design.pillStyle,
          maxRows: cardH >= 210 ? 3 : 2,
          centerAlign: false,
        },
        palette
      );

      curY += cardH + gapY;
    }
  }

  function renderGridLayout(ctx, movies, area, cols, state, palette, posterImgs) {
    const count = movies.length;
    const rows = Math.ceil(count / cols);
    const gapX = cols === 2 ? 22 : 16;
    const gapY = rows >= 3 ? 16 : 22;
    const cardW = (area.w - gapX * (cols - 1)) / cols;
    const cardH = Math.min(cols === 2 ? 520 : 390, (area.h - gapY * (rows - 1)) / rows);

    const totalH = rows * cardH + (rows - 1) * gapY;
    const startY = area.y + Math.max(0, (area.h - totalH) / 2);

    const radius = Number(state.design.posterRadius) ?? 14;
    const showMeta = state.design.showMetaBadges !== false;

    for (let i = 0; i < count; i += 1) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      // Center last row if incomplete
      const itemsInRow = r === rows - 1 ? count - r * cols : cols;
      const rowTotalW = itemsInRow * cardW + (itemsInRow - 1) * gapX;
      const rowStartX = area.x + (area.w - rowTotalW) / 2;

      const cardX = rowStartX + c * (cardW + gapX);
      const cardY = startY + r * (cardH + gapY);
      const movie = movies[i];

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, Math.min(18, radius + 3));
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();

      const pad = cols === 2 ? 14 : 11;
      const infoReserve = cols === 2 ? (cardH >= 410 ? 158 : 132) : cardH >= 320 ? 128 : 108;
      const maxPosterH = Math.max(90, cardH - pad * 2 - infoReserve);
      const posterH = maxPosterH;
      const posterW = Math.min(cardW - pad * 2, posterH * (2 / 3));
      const posterX = cardX + (cardW - posterW) / 2;
      const posterY = cardY + pad;

      const pImg = posterImgs[i];
      if (pImg) {
        drawImageCover(ctx, pImg, posterX, posterY, posterW, posterH, Math.min(radius, 14));
      } else {
        drawPosterPlaceholder(ctx, posterX, posterY, posterW, posterH, Math.min(radius, 14), palette, movie.title);
      }

      const textX = cardX + pad;
      const textW = cardW - pad * 2;
      let cursorY = posterY + posterH + 10;

      ctx.save();
      const titleSize = cols === 2 ? (cardH >= 400 ? 22 : 19) : 16.5;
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
      if (meta && infoReserve >= 120) {
        ctx.fillStyle = palette.muted;
        ctx.font = `600 ${cols === 2 ? 12.5 : 11}px "Inter", sans-serif`;
        ctx.fillText(meta, cardX + cardW / 2, cursorY + 2, textW);
        cursorY += 20;
      } else {
        cursorY += 5;
      }
      ctx.restore();

      const pillH = cols === 2 ? 29 : 24;
      const pillFont = cols === 2 ? 13 : 11.5;
      drawTimingPills(
        ctx,
        movie.timings,
        textX,
        cursorY,
        textW,
        {
          pillHeight: pillH,
          fontSize: pillFont,
          gapX: 5,
          gapY: 5,
          pillStyle: state.design.pillStyle,
          maxRows: 2,
          centerAlign: true,
        },
        palette
      );
    }
  }

  function renderSpotlightLayout(ctx, movies, area, state, palette, posterImgs) {
    const hero = movies[0];
    const rest = movies.slice(1);
    const radius = Number(state.design.posterRadius) ?? 14;
    const showMeta = state.design.showMetaBadges !== false;

    if (!rest.length) {
      // Single-movie Hero Showcase
      const cardH = Math.min(820, area.h - 20);
      const cardW = area.w;
      const cardX = area.x;
      const cardY = area.y + (area.h - cardH) / 2;

      ctx.save();
      roundedRectPath(ctx, cardX, cardY, cardW, cardH, 24);
      ctx.fillStyle = palette.card;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();

      const pad = 32;
      const posterH = cardH - pad * 2;
      const posterW = Math.min(430, Math.round(posterH * (2 / 3)));
      const posterX = cardX + pad;
      const posterY = cardY + pad;

      if (posterImgs[0]) {
        drawImageCover(ctx, posterImgs[0], posterX, posterY, posterW, posterH, radius);
      } else {
        drawPosterPlaceholder(ctx, posterX, posterY, posterW, posterH, radius, palette, hero.title);
      }

      const textX = posterX + posterW + 34;
      const textW = cardX + cardW - pad - textX;
      let cursorY = posterY + 24;

      ctx.save();
      ctx.fillStyle = palette.accent;
      ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("FEATURED PRESENTATION", textX, cursorY);
      cursorY += 32;

      ctx.fillStyle = palette.text;
      ctx.font = getDisplayFont(state.design.fontFamily, 46, 700);
      const lines = wrapLines(ctx, hero.title, textW, 3);
      for (const line of lines) {
        ctx.fillText(line, textX, cursorY);
        cursorY += 54;
      }

      const meta = showMeta ? buildMetaString(hero) : "";
      if (meta) {
        ctx.fillStyle = palette.muted;
        ctx.font = '600 18px "Inter", sans-serif';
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
      cursorY += 24;

      ctx.fillStyle = palette.accent;
      ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
      ctx.fillText("SHOWTIMINGS", textX, cursorY);
      cursorY += 30;
      ctx.restore();

      drawTimingPills(
        ctx,
        hero.timings,
        textX,
        cursorY,
        textW,
        {
          pillHeight: 48,
          fontSize: 20,
          gapX: 12,
          gapY: 12,
          pillStyle: state.design.pillStyle,
          maxRows: 5,
          centerAlign: false,
        },
        palette
      );
      return;
    }

    // Hero on top + grid below
    const heroH = Math.min(340, area.h * 0.40);
    const gap = 20;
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

  async function renderScheduleCanvas(canvas, state, options = {}) {
    const scale = options.scale || 1;
    const targetW = BASE_WIDTH * scale;
    const targetH = BASE_HEIGHT * scale;

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    // Ensure Google Fonts are loaded before drawing text
    if (document.fonts && document.fonts.ready) {
      try {
        await document.fonts.ready;
      } catch (_) {
        // Ignore font check errors
      }
    }

    const activeMovies = (state.movies || []).filter((m) => m.visible !== false);
    const palette = resolvePalette(state.design || {});

    // Preload all needed images concurrently
    const [headerLogo, headerPng, footerPng, fullOverlayPng, bgImg, ...posterImgs] = await Promise.all([
      loadImage(state.header?.logoDataUrl),
      loadImage(state.header?.pngDataUrl),
      loadImage(state.footer?.pngDataUrl),
      loadImage(state.fullOverlay?.pngDataUrl),
      loadImage(state.design?.bgImageDataUrl),
      ...activeMovies.map((m) => loadImage(m.customPosterDataUrl || m.posterUrl)),
    ]);

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // 1. Solid background (important for JPG export!)
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);

    // 2. Ambient radial glow or custom background image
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
    } else if (state.design?.showCinemaGrain !== false) {
      const radial = ctx.createRadialGradient(BASE_WIDTH * 0.5, 160, 40, BASE_WIDTH * 0.5, 360, 900);
      radial.addColorStop(0, rgba(palette.accent, palette.isLight ? 0.10 : 0.14));
      radial.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    }

    // 3. Header & Footer
    const images = { headerLogo, headerPng, footerPng };
    const headerBottom = drawHeader(ctx, state, palette, images);
    const footerTop = drawFooter(ctx, state, palette, images);

    const safePad = Number(state.fullOverlay?.safePadding) || 0;
    const area = {
      x: 52,
      y: headerBottom + safePad,
      w: BASE_WIDTH - 104,
      h: Math.max(200, footerTop - headerBottom - safePad * 2),
    };

    // 4. Main Movies Area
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
      if (layout === "rows") {
        renderRowsLayout(ctx, activeMovies, area, state, palette, posterImgs);
      } else if (layout === "grid2") {
        renderGridLayout(ctx, activeMovies, area, 2, state, palette, posterImgs);
      } else if (layout === "grid3") {
        renderGridLayout(ctx, activeMovies, area, 3, state, palette, posterImgs);
      } else if (layout === "spotlight") {
        renderSpotlightLayout(ctx, activeMovies, area, state, palette, posterImgs);
      }
    }

    // 5. Optional Full 4:5 Frame PNG Overlay on top of everything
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
    renderScheduleCanvas,
  };
})();
