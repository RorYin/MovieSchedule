/**
 * Cloudflare Worker: TicketNew Theater Schedule Scraper + CORS Poster Proxy
 *
 * Deploy free on Cloudflare Workers (https://workers.cloudflare.com/):
 *   1. Create a Worker in Cloudflare Dashboard -> Edit Code -> paste this file -> Deploy.
 *   2. Copy your Worker URL (e.g. https://ticketnew-sync.yourname.workers.dev).
 *   3. Paste it into CineSchedule Studio -> TicketNew Live Sync -> Cloudflare Worker URL
 *      (or set TICKETNEW_WORKER_URL in your server .env).
 *
 * Endpoints:
 *   GET /?url=<ticketnew-theater-url>&date=YYYY-MM-DD
 *     - Scrapes <script id="__NEXT_DATA__"> from the given TicketNew theater URL
 *       and returns normalized showtimes JSON (IST) + raw nextData payload.
 *     - Query param `url` is optional (defaults to Grand Cinemas Hosur).
 *     - Query param `includeNextData=0` omits `nextData` for smaller responses.
 *
 *   GET /?image=<https://b.zmtcdn.com/...>
 *     - Proxies allowlisted TicketNew/District poster images with CORS headers
 *       for HTML5 Canvas export.
 */

const DEFAULT_THEATER_URL =
  "https://ticketnew.com/movies/bengaluru/grand-cinemas-karnur-bus-stop-hosur-c/1015289";

const ALLOWED_THEATER_HOSTS = new Set(["ticketnew.com", "www.ticketnew.com"]);

const ALLOWED_IMAGE_HOSTS = new Set([
  "b.zmtcdn.com",
  "cdn.district.in",
  "cdn.ticketnew.com",
  "assetscdn1.paytm.com",
]);

const LANGUAGE_NAMES = {
  en: "English",
  ta: "Tamil",
  te: "Telugu",
  hi: "Hindi",
  ml: "Malayalam",
  kn: "Kannada",
  mr: "Marathi",
  bn: "Bengali",
  pa: "Punjabi",
  gu: "Gujarati",
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
  "Access-Control-Max-Age": "86400",
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
    },
  });
}

function resolveLanguageName(code) {
  const cleaned = String(code || "").trim();
  if (!cleaned) return "";
  return LANGUAGE_NAMES[cleaned.toLowerCase()] || cleaned;
}

function parseIstParts(session) {
  const rawTime = String(session?.showTime || "").trim();
  let utcMs = NaN;
  if (rawTime) {
    const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(rawTime) ? rawTime : `${rawTime}Z`;
    const parsed = Date.parse(normalized);
    if (!Number.isNaN(parsed)) utcMs = parsed;
  }
  if (Number.isNaN(utcMs)) {
    const sidParts = String(session?.sid || "").split("__");
    if (sidParts.length >= 2 && /^\d+$/.test(sidParts[1])) {
      utcMs = Number(sidParts[1]) * 1000;
    }
  }
  if (Number.isNaN(utcMs)) return null;

  // Shift UTC epoch by +05:30 (19800000 ms) to read IST calendar & clock fields reliably
  const ist = new Date(utcMs + 19800000);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");
  const h24 = ist.getUTCHours();
  const mins = String(ist.getUTCMinutes()).padStart(2, "0");
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = String(h24 % 12 || 12).padStart(2, "0");

  return {
    epochMs: utcMs,
    dateStr: `${year}-${month}-${day}`,
    timeStr: `${h12}:${mins} ${ampm}`,
  };
}

function isRecentRelease(releaseDateStr, activeDateStr) {
  if (!releaseDateStr || !activeDateStr) return false;
  const relMs = Date.parse(`${String(releaseDateStr).slice(0, 10)}T00:00:00Z`);
  const actMs = Date.parse(`${String(activeDateStr).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(relMs) || Number.isNaN(actMs)) return false;
  const diffDays = (actMs - relMs) / 86400000;
  return diffDays >= 0 && diffDays <= 3;
}

function parseTicketNewNextData(nextData, { requestedDate = "", cinemaId = "", sourceUrl = "" } = {}) {
  const cinemaSessions =
    nextData?.props?.pageProps?.data?.serverState?.cinemaSessions || {};

  let sessionBucket = null;
  if (cinemaId && requestedDate && typeof cinemaSessions[`${cinemaId}${requestedDate}`] === "object") {
    sessionBucket = cinemaSessions[`${cinemaId}${requestedDate}`];
  }
  if (!sessionBucket && cinemaId && typeof cinemaSessions[cinemaId] === "object") {
    sessionBucket = cinemaSessions[cinemaId];
  }
  if (!sessionBucket) {
    sessionBucket = Object.values(cinemaSessions).find(
      (v) => v && typeof v === "object" && ("meta" in v || "pageData" in v)
    );
  }
  if (!sessionBucket) {
    throw new Error("No TicketNew session data found for this theater URL.");
  }

  const meta = sessionBucket.meta || {};
  const cinemaInfo = meta.cinema || {};
  const availableDates = ((sessionBucket.data && sessionBucket.data.sessionDates) || [])
    .map((d) => String(d || "").trim())
    .filter(Boolean);
  const sessions = (sessionBucket.pageData && sessionBucket.pageData.sessions) || [];
  const rawMovies = Array.isArray(meta.movies) ? meta.movies : [];
  const groupedMovies = Array.isArray(meta.groupedMovies) ? meta.groupedMovies : [];

  const releaseByContent = new Map();
  for (const gm of groupedMovies) {
    if (gm && gm.contentId != null && gm.releaseDate) {
      releaseByContent.set(String(gm.contentId), String(gm.releaseDate));
    }
  }

  let activeDate = requestedDate || availableDates[0] || "";
  if (!activeDate && sessions.length > 0) {
    const firstIst = parseIstParts(sessions[0]);
    if (firstIst) activeDate = firstIst.dateStr;
  }

  const sessionsByMid = new Map();
  for (const sess of sessions) {
    if (!sess || typeof sess !== "object") continue;
    const mid = String(sess.mid || "").trim();
    if (!mid) continue;
    if (!sessionsByMid.has(mid)) sessionsByMid.set(mid, []);
    sessionsByMid.get(mid).push(sess);
  }

  const moviesOut = [];
  for (const mv of rawMovies) {
    if (!mv || typeof mv !== "object") continue;
    const mid = String(mv.id || "").trim();
    const title = String(mv.name || mv.label || "").trim();
    if (!title) continue;

    const mvSessions = sessionsByMid.get(mid) || [];
    const parsedSlots = [];
    const seenTimes = new Set();
    const screens = [];

    for (const sess of mvSessions) {
      const ist = parseIstParts(sess);
      if (!ist) continue;
      const audi = String(sess.premiumLabel || sess.audi || "").trim();
      if (audi && !screens.includes(audi)) screens.push(audi);
      if (!seenTimes.has(ist.timeStr)) {
        seenTimes.add(ist.timeStr);
        parsedSlots.push({ epochMs: ist.epochMs, timeStr: ist.timeStr, audi });
      }
    }

    parsedSlots.sort((a, b) => a.epochMs - b.epochMs);
    const timings = parsedSlots.map((s) => s.timeStr);

    const durationMins = Number(mv.duration || 0) || 0;
    const runtime =
      durationMins > 0 ? `${Math.floor(durationMins / 60)}h ${durationMins % 60}m` : "";
    const rawPosterUrl = String(mv.appImgPath || mv.imgPath || "").trim();
    const releaseDate =
      mv.contentId != null ? releaseByContent.get(String(mv.contentId)) || "" : "";
    const isNew = Boolean(mv.isNew) || isRecentRelease(releaseDate, activeDate);
    const format = String(mv.scrnFmt || "2D").trim() || "2D";
    const rawLang = String(mv.lang || "").trim();

    moviesOut.push({
      ticketNewId: mid,
      contentId: mv.contentId ?? null,
      title,
      language: rawLang.length <= 3 ? resolveLanguageName(rawLang) : rawLang,
      format,
      certification: String(mv.censor || "").trim(),
      runtime,
      genres: (Array.isArray(mv.grn) ? mv.grn : []).map((g) => String(g)).filter(Boolean).slice(0, 3),
      isNew,
      showTag: isNew ? "new" : "",
      releaseDate,
      posterUrl: rawPosterUrl,
      rawPosterUrl,
      timings,
      screens,
    });
  }

  moviesOut.sort(
    (a, b) =>
      b.timings.length - a.timings.length ||
      Number(b.isNew) - Number(a.isNew) ||
      a.title.toLowerCase().localeCompare(b.title.toLowerCase())
  );

  const totalShowtimes = moviesOut.reduce((sum, m) => sum + m.timings.length, 0);
  const scheduleFrom = availableDates[0] || activeDate;
  const scheduleTo = availableDates.length > 1 ? availableDates[availableDates.length - 1] : "";

  return {
    cinema: {
      id: String(cinemaInfo.id || cinemaId || ""),
      name: String(cinemaInfo.name || "Theater Schedule"),
      address: String(cinemaInfo.address || ""),
      logoUrl: String(cinemaInfo.cinemaLogoUrl || ""),
    },
    activeDate,
    availableDates,
    scheduleRange: {
      fromDate: scheduleFrom,
      toDate: scheduleTo,
    },
    movies: moviesOut,
    totalShowtimes,
    sourceUrl: sourceUrl || DEFAULT_THEATER_URL,
  };
}

async function handleImageProxy(imageUrlRaw) {
  let targetUrl;
  try {
    targetUrl = new URL(imageUrlRaw);
  } catch {
    return jsonResponse({ error: "Invalid image URL." }, 400);
  }
  if (
    targetUrl.protocol !== "https:" ||
    !ALLOWED_IMAGE_HOSTS.has(targetUrl.hostname.toLowerCase())
  ) {
    return jsonResponse({ error: "Unsupported poster image host." }, 400);
  }

  const upstream = await fetch(targetUrl.toString(), {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    },
  });
  if (!upstream.ok) {
    return jsonResponse({ error: `Image upstream HTTP ${upstream.status}` }, 502);
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("Content-Type") || "image/jpeg",
      "Cache-Control": "public, max-age=86400",
      ...CORS_HEADERS,
    },
  });
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== "GET") {
      return jsonResponse({ error: "Method not allowed. Use GET." }, 405);
    }

    const reqUrl = new URL(request.url);
    const imageParam = (reqUrl.searchParams.get("image") || "").trim();
    if (imageParam) {
      return handleImageProxy(imageParam);
    }

    const rawTheaterUrl = (reqUrl.searchParams.get("url") || DEFAULT_THEATER_URL).trim();
    const dateParam = (reqUrl.searchParams.get("date") || "").trim();
    const includeNextData = reqUrl.searchParams.get("includeNextData") !== "0";

    let targetUrl;
    try {
      targetUrl = new URL(rawTheaterUrl);
    } catch {
      return jsonResponse({ error: "Invalid TicketNew theater URL." }, 400);
    }

    if (
      targetUrl.protocol !== "https:" ||
      !ALLOWED_THEATER_HOSTS.has(targetUrl.hostname.toLowerCase())
    ) {
      return jsonResponse(
        { error: "Only https://ticketnew.com theater URLs are supported." },
        400
      );
    }

    if (dateParam) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
        return jsonResponse({ error: "Invalid date format. Expected YYYY-MM-DD." }, 400);
      }
      targetUrl.searchParams.set("fromdate", dateParam);
    }

    const idMatch = targetUrl.pathname.match(/\/(\d+)(?:\/)?$/);
    const cinemaId = idMatch ? idMatch[1] : "";
    const effectiveDate = dateParam || (targetUrl.searchParams.get("fromdate") || "").trim();

    let upstream;
    try {
      upstream = await fetch(targetUrl.toString(), {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
        },
        cf: { cacheTtl: 60, cacheEverything: false },
      });
    } catch (err) {
      return jsonResponse({ error: `Failed to reach TicketNew: ${err.message}` }, 502);
    }

    if (!upstream.ok) {
      return jsonResponse({ error: `TicketNew returned HTTP ${upstream.status}` }, 502);
    }

    const html = await upstream.text();
    const match = html.match(/<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
    if (!match) {
      return jsonResponse(
        { error: "Could not find TicketNew schedule payload (__NEXT_DATA__) on page." },
        502
      );
    }

    let nextData;
    try {
      nextData = JSON.parse(match[1]);
    } catch {
      return jsonResponse({ error: "TicketNew returned invalid JSON payload." }, 502);
    }

    try {
      const parsed = parseTicketNewNextData(nextData, {
        requestedDate: effectiveDate,
        cinemaId,
        sourceUrl: targetUrl.toString(),
      });
      if (includeNextData) {
        parsed.nextData = nextData;
      }
      return jsonResponse(parsed);
    } catch (err) {
      return jsonResponse({ error: err.message || "Failed to parse TicketNew schedule." }, 502);
    }
  },
};
