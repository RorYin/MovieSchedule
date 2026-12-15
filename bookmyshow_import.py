"""BookMyShow schedule parser & importer for Sri Raghavendra Cinemas, Hoskote.

Parses schedule data captured from a user-visible BookMyShow venue page
(window.__INITIAL_STATE__ JSON, HTML, or copied/rendered visible page text)
into the normalized schedule payload consumed by MovieSchedule & TMDB enrichment.
"""

from __future__ import annotations

import html as html_lib
import json
import os
import re
import ssl
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any

RAGHAVENDRA_BMS_VENUE_CODE = "RTHT"
RAGHAVENDRA_BMS_BASE_URL = (
    "https://in.bookmyshow.com/cinemas/BANG/sri-raghavendra-cinemas-hoskote/buytickets/RTHT"
)
IST_OFFSET = timezone(timedelta(hours=5, minutes=30))

KNOWN_LANGUAGES = (
    "Tamil",
    "Telugu",
    "Kannada",
    "Malayalam",
    "Hindi",
    "English",
    "Marathi",
    "Bengali",
    "Punjabi",
    "Gujarati",
    "Odia",
    "Urdu",
    "Japanese",
    "Korean",
)
KNOWN_LANG_BY_LOWER = {lang.lower(): lang for lang in KNOWN_LANGUAGES}
LANG_ABBREV = {
    "ta": "Tamil",
    "te": "Telugu",
    "kn": "Kannada",
    "ml": "Malayalam",
    "hi": "Hindi",
    "en": "English",
}

FORMAT_TOKENS = ("MS INFVSN 3D", "MS INFVSN 2D", "INFVSN 3D", "INFVSN 2D", "IMAX 3D", "IMAX 2D", "IMAX", "4DX", "3D", "2D", "4K", "ATMOS")

SHOWTIME_RE = re.compile(r"\b(1[0-2]|0?[1-9]):([0-5]\d)\s*(AM|PM)\b", re.I)
URL_DATE_RE = re.compile(r"/buytickets/[A-Z0-9]+/(\d{8})\b", re.I)
ISO_DATE_RE = re.compile(r"\b(\d{4}-\d{2}-\d{2})\b")

NOISE_EXACT = {
    "book tickets",
    "bookmyshow",
    "filters",
    "filter",
    "format",
    "price",
    "show timings",
    "showtimes",
    "subtitles",
    "languages",
    "available",
    "fast filling",
    "almost full",
    "sold out",
    "housefull",
    "cancellation available",
    "m-ticket",
    "food & beverage",
    "food and beverage",
    "f&b",
    "lan",
    "sub",
    "info",
    "today",
    "tomorrow",
    "clear",
    "apply",
    "select",
    "cinemas",
    "movies",
    "now showing",
    "sri raghavendra cinemas",
    "sri raghavendra cinemas: hoskote",
    "sri raghavendra talkies",
    "hoskote",
    "bengaluru",
}

NOISE_CONTAINS = (
    "bookmyshow",
    "copyright",
    "terms & conditions",
    "privacy policy",
    "all rights reserved",
    "cancellation available",
    "m-ticket available",
    "select a date",
    "available in",
    "sri raghavendra",
    "direction",
    "view details",
)

MONTH_MAP = {
    "jan": 1,
    "feb": 2,
    "mar": 3,
    "apr": 4,
    "may": 5,
    "jun": 6,
    "jul": 7,
    "aug": 8,
    "sep": 9,
    "oct": 10,
    "nov": 11,
    "dec": 12,
}


def build_raghavendra_bms_url(date_iso: str | None = None) -> str:
    """Build the BookMyShow buytickets URL for Sri Raghavendra Cinemas, Hoskote."""
    cleaned = (date_iso or "").strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}$", cleaned):
        date_code = cleaned.replace("-", "")
    elif re.match(r"^\d{8}$", cleaned):
        date_code = cleaned
    else:
        date_code = datetime.now(IST_OFFSET).strftime("%Y%m%d")
    return f"{RAGHAVENDRA_BMS_BASE_URL}/{date_code}"


def _normalize_date_str(raw: str | None) -> str:
    s = (raw or "").strip()
    if not s:
        return ""
    m_url = URL_DATE_RE.search(s)
    if m_url:
        s = m_url.group(1)
    if re.match(r"^\d{8}$", s):
        return f"{s[:4]}-{s[4:6]}-{s[6:8]}"
    m_iso = ISO_DATE_RE.search(s)
    if m_iso:
        return m_iso.group(1)
    return ""


def normalize_runtime(raw: Any) -> str:
    """Convert raw minute counts (e.g. 155, '155', '155 mins') or h/m text into 'Xh Ym'."""
    if raw is None or isinstance(raw, bool):
        return ""
    total_mins: int | None = None
    if isinstance(raw, (int, float)):
        mins = int(round(raw))
        total_mins = mins if mins > 0 else 0
    else:
        s = re.sub(r"\s+", " ", str(raw)).strip()
        if not s:
            return ""
        m_mins = re.match(r"^(\d+(?:\.\d+)?)\s*(?:mins?|minutes?|m)?$", s, re.I)
        if m_mins:
            mins = int(round(float(m_mins.group(1))))
            total_mins = mins if mins > 0 else 0
        else:
            m_hm = re.match(
                r"^(?:PT)?\s*(\d+)\s*(?:hrs?|hours?|h)\s*(?:(\d+)\s*(?:mins?|minutes?|m)?)?$",
                s,
                re.I,
            )
            if m_hm:
                hrs = int(m_hm.group(1))
                mins = int(m_hm.group(2) or 0)
                total_mins = hrs * 60 + mins
            else:
                return s
    if not total_mins or total_mins <= 0:
        return ""
    hours, rem = divmod(total_mins, 60)
    if hours > 0:
        return f"{hours}h {rem}m"
    return f"{rem}m"


def _normalize_time_token(hour_s: str, min_s: str, mer_s: str) -> str:
    hour = int(hour_s)
    return f"{hour:02d}:{min_s} {mer_s.upper()}"


def _normalize_language(raw: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z]+", " ", (raw or "").strip()).strip().lower()
    if cleaned in KNOWN_LANG_BY_LOWER:
        return KNOWN_LANG_BY_LOWER[cleaned]
    if cleaned in LANG_ABBREV:
        return LANG_ABBREV[cleaned]
    return cleaned.title() if cleaned else ""


def _proxy_bms_poster_url(raw_url: str) -> str:
    cleaned = (raw_url or "").strip()
    if not cleaned:
        return ""
    if cleaned.startswith("//"):
        cleaned = f"https:{cleaned}"
    parsed = urllib.parse.urlparse(cleaned)
    host = (parsed.hostname or "").lower()
    if parsed.scheme in ("http", "https") and (
        "bmscdn.com" in host or "bookmyshow.com" in host or "zmtcdn.com" in host
    ):
        if parsed.scheme == "http":
            cleaned = "https://" + cleaned[len("http://") :]
        return f"/api/ticketnew/image?url={urllib.parse.quote(cleaned, safe='')}"
    return ""


def _extract_initial_state_from_html(raw_html: str) -> dict[str, Any] | None:
    if not raw_html:
        return None
    for marker in ("window.__INITIAL_STATE__ =", "window.__INITIAL_STATE__="):
        idx = raw_html.find(marker)
        if idx == -1:
            continue
        start = raw_html.find("{", idx)
        if start == -1:
            continue
        decoder = json.JSONDecoder()
        try:
            obj, _ = decoder.raw_decode(raw_html[start:])
            if isinstance(obj, dict):
                return obj
        except json.JSONDecodeError:
            continue
    return None


def _html_to_text(raw_html: str) -> str:
    cleaned = re.sub(r"<(script|style|noscript)[^>]*>.*?</\1>", "\n", raw_html, flags=re.S | re.I)
    cleaned = re.sub(r"<(?:br|p|div|li|tr|h[1-6]|section|article)[^>]*>", "\n", cleaned, flags=re.I)
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    cleaned = html_lib.unescape(cleaned)
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in cleaned.splitlines()]
    return "\n".join(ln for ln in lines if ln)


def _walk_initial_state_movies(state: Any) -> tuple[list[dict[str, Any]], list[str]]:
    """Extract movie showtime objects & available dates cleanly from BookMyShow __INITIAL_STATE__."""
    found: dict[tuple[str, str, str], dict[str, Any]] = {}
    dates_found: list[str] = []

    def _record_date(val: Any) -> None:
        if isinstance(val, str):
            norm = _normalize_date_str(val)
            if norm and norm not in dates_found:
                dates_found.append(norm)

    def _add_movie_entry(
        title: str,
        language: str,
        fmt: str,
        cert: str,
        runtime: str,
        timings: list[str],
        poster_raw: str,
    ) -> None:
        clean_t, t_cert, t_lang, t_fmt = _strip_meta_from_title_line(title)
        t_clean = re.sub(r"\s+", " ", (clean_t or "").strip())
        if not t_clean or not timings:
            return
        raw_lang = (language or "").strip() or t_lang
        lang_norm = _normalize_language(raw_lang)
        lang_explicit = bool(lang_norm)
        fmt_clean = (fmt or t_fmt or "2D").strip().upper() or "2D"
        cert_clean = (cert or t_cert or "").strip()
        norm_runtime = normalize_runtime(runtime)
        key = (t_clean.lower(), lang_norm.lower(), fmt_clean.lower())
        entry = found.get(key)
        if entry is None:
            entry = {
                "title": t_clean,
                "language": lang_norm,
                "_langExplicit": lang_explicit,
                "format": fmt_clean,
                "certification": cert_clean,
                "runtime": norm_runtime,
                "posterUrl": _proxy_bms_poster_url(poster_raw),
                "rawPosterUrl": poster_raw,
                "sourceProvider": "bookmyshow",
                "timings": [],
                "isNew": False,
                "showTag": "",
                "audioShows": [],
            }
            found[key] = entry
        seen = set(entry["timings"])
        for t in timings:
            if t not in seen:
                seen.add(t)
                entry["timings"].append(t)
        if cert_clean and not entry["certification"]:
            entry["certification"] = cert_clean
        if norm_runtime and not entry["runtime"]:
            entry["runtime"] = norm_runtime
        if poster_raw and not entry["posterUrl"]:
            entry["posterUrl"] = _proxy_bms_poster_url(poster_raw)

    def _extract_timings_from_list(items: Any) -> list[str]:
        out: list[str] = []
        if not isinstance(items, list):
            return out
        for it in items:
            if isinstance(it, str):
                for m in SHOWTIME_RE.finditer(it):
                    tok = _normalize_time_token(m.group(1), m.group(2), m.group(3))
                    if tok not in out:
                        out.append(tok)
            elif isinstance(it, dict):
                for tk in ("ShowTimeDisplay", "showTimeDisplay", "ShowTime", "showTime", "SessionTime", "time", "displayTime", "label"):
                    val = it.get(tk)
                    if isinstance(val, str):
                        for m in SHOWTIME_RE.finditer(val):
                            tok = _normalize_time_token(m.group(1), m.group(2), m.group(3))
                            if tok not in out:
                                out.append(tok)
        return out

    def _visit(node: Any) -> None:
        if isinstance(node, list):
            for child in node:
                _visit(child)
            return
        if not isinstance(node, dict):
            return

        for dk in ("ShowDateCode", "showDateCode", "selectedDate", "dateCode", "showDate"):
            if dk in node:
                _record_date(node.get(dk))

        # Check if node looks like an event/movie showtime bucket in BookMyShow state
        title = ""
        for tk in ("EventTitle", "eventTitle", "EventName", "eventName", "Title", "title", "movieName"):
            if isinstance(node.get(tk), str) and node.get(tk).strip():
                title = node[tk].strip()
                break

        if title:
            lang = ""
            for lk in ("EventLanguage", "eventLanguage", "Language", "language", "lang"):
                if isinstance(node.get(lk), str) and node.get(lk).strip():
                    lang = node[lk].strip()
                    break
            fmt = ""
            for fk in ("EventDimension", "Dimension", "dimension", "Format", "format", "screenFormat"):
                if isinstance(node.get(fk), str) and node.get(fk).strip():
                    fmt = node[fk].strip()
                    break
            cert = ""
            for ck in ("EventCensor", "censor", "certification", "Censor"):
                if isinstance(node.get(ck), str) and node.get(ck).strip():
                    cert = node[ck].strip()
                    break
            runtime = ""
            for rk in ("EventDuration", "duration", "Duration", "runtime"):
                norm_val = normalize_runtime(node.get(rk))
                if norm_val:
                    runtime = norm_val
                    break
            poster = ""
            for pk in ("EventImageUrl", "posterUrl", "imageUrl", "imgUrl", "PosterUrl", "poster"):
                if isinstance(node.get(pk), str) and node.get(pk).strip():
                    poster = node[pk].strip()
                    break

            # BookMyShow ChildEvents structure: EventGroup holds ChildEvents with per-language ShowTimes.
            # Prefer ChildEvents cleanly so the outer EventGroup doesn't emit a duplicate un-suffixed card.
            child_events = node.get("ChildEvents") or node.get("childEvents")
            handled_child_events = False
            if isinstance(child_events, list) and child_events:
                for ce in child_events:
                    if not isinstance(ce, dict):
                        continue
                    ce_lang = str(ce.get("EventLanguage") or ce.get("Language") or lang or "")
                    ce_fmt = str(ce.get("EventDimension") or ce.get("Dimension") or fmt or "")
                    ce_cert = str(ce.get("EventCensor") or ce.get("censor") or cert or "")
                    ce_poster = str(ce.get("EventImageUrl") or poster or "")
                    ce_times: list[str] = []
                    for sk in ("ShowTimes", "showTimes", "showtimes", "sessions", "Sessions"):
                        if sk in ce:
                            ce_times.extend(_extract_timings_from_list(ce.get(sk)))
                    if ce_times:
                        handled_child_events = True
                        _add_movie_entry(
                            str(ce.get("EventTitle") or ce.get("EventName") or title),
                            ce_lang,
                            ce_fmt,
                            ce_cert,
                            runtime,
                            ce_times,
                            ce_poster,
                        )

            if not handled_child_events:
                direct_timings: list[str] = []
                for sk in ("ShowTimes", "showTimes", "showtimes", "sessions", "Sessions", "timings"):
                    if sk in node:
                        direct_timings.extend(_extract_timings_from_list(node.get(sk)))
                if direct_timings:
                    _add_movie_entry(title, lang, fmt, cert, runtime, direct_timings, poster)

        for k, child in node.items():
            if k in ("ChildEvents", "childEvents"):
                continue
            if isinstance(child, (dict, list)):
                _visit(child)

    _visit(state)
    return list(found.values()), sorted(dates_found)


def _strip_meta_from_title_line(line: str) -> tuple[str, str, str, str]:
    """Parse title, certification, language, format from a BookMyShow movie heading line."""
    text = re.sub(r"\s+", " ", (line or "").strip())
    cert = ""
    lang = ""
    fmt = ""
    lang_alt = "|".join(KNOWN_LANGUAGES)

    for _ in range(5):
        prev = text
        # Leading/trailing censor like "Title (U/A 13+)" / "Title (UA16+)"
        m_cert = re.search(
            r"(?:\(\s*)?\b(U/A\s*16\+|U/A\s*13\+|U/A\s*7\+|UA16\+|UA13\+|UA7\+|U/A|UA|U|A)\s*\)?\s*$",
            text,
            re.I,
        )
        if m_cert:
            cert = cert or re.sub(r"\s+", "", m_cert.group(1).upper())
            text = text[: m_cert.start()].strip()
            text = re.sub(r"[\(\[\|\-•:,]+$", "", text).strip()

        # Trailing or inline parenthetical metadata: "(Tamil)", "(Tamil, 3D)", "(2D)", etc.
        for paren in re.findall(r"\(([^)]+)\)", text):
            parts = [p.strip() for p in re.split(r"[,•|/]+", paren) if p.strip()]
            found_meta = False
            for part in parts:
                norm_l = _normalize_language(part)
                if norm_l in KNOWN_LANGUAGES:
                    lang = lang or norm_l
                    found_meta = True
                elif part.upper() in FORMAT_TOKENS or re.match(r"^(2D|3D|4K|IMAX)$", part, re.I):
                    fmt = fmt or part.upper()
                    found_meta = True
                elif re.match(r"^(U/A\s*\d*\+?|UA\s*\d*\+?|U|A)$", part, re.I):
                    cert = cert or re.sub(r"\s+", "", part.upper())
                    found_meta = True
            if found_meta:
                text = text.replace(f"({paren})", " ")

        # Trailing dash/pipe language suffix like "Jailer 2 - Tamil" or "Jailer 2 - Tamil 3D"
        m_dash_lang = re.search(
            rf"\s*[-–—|•]\s*({lang_alt})(?:\s+(MS\s*INFVSN\s*3D|MS\s*INFVSN\s*2D|INFVSN\s*3D|INFVSN\s*2D|IMAX\s*3D|IMAX\s*2D|IMAX|4DX|3D|2D|4K|ATMOS))?\s*$",
            text,
            re.I,
        )
        if m_dash_lang:
            lang = lang or _normalize_language(m_dash_lang.group(1))
            if m_dash_lang.group(2):
                fmt = fmt or m_dash_lang.group(2).upper()
            text = text[: m_dash_lang.start()].strip()

        # Trailing dash format suffix like "Jailer 2 - 3D" / "Jailer 2 - 2D"
        m_dash_fmt = re.search(
            r"\s*[-–—|•]\s*(MS\s*INFVSN\s*3D|MS\s*INFVSN\s*2D|INFVSN\s*3D|INFVSN\s*2D|IMAX\s*3D|IMAX\s*2D|IMAX|4DX|3D|2D|4K|ATMOS)\s*$",
            text,
            re.I,
        )
        if m_dash_fmt:
            fmt = fmt or m_dash_fmt.group(1).upper()
            text = text[: m_dash_fmt.start()].strip()

        text = re.sub(r"\s+", " ", text).strip(" -–—|•,:")
        if text == prev:
            break

    return text, cert, lang, fmt


def _parse_meta_only_line(line: str) -> tuple[str, str, str] | None:
    """Return (cert, language, format) if line looks purely like movie metadata, else None."""
    cleaned = re.sub(r"\s+", " ", (line or "").strip())
    if not cleaned or len(cleaned) > 65 or SHOWTIME_RE.search(cleaned):
        return None
    tokens = [t.strip(" ()[]") for t in re.split(r"(?:[,•|\-]+|(?<!U)/)", cleaned) if t.strip(" ()[]")]
    if not tokens:
        return None

    cert = ""
    lang = ""
    fmt = ""
    matched_tokens = 0
    for tok in tokens:
        low = tok.lower()
        up = tok.upper()
        if low in KNOWN_LANG_BY_LOWER:
            lang = lang or KNOWN_LANG_BY_LOWER[low]
            matched_tokens += 1
        elif up in FORMAT_TOKENS or up in ("DOLBY", "ATMOS", "DOLBY ATMOS", "SCREENX"):
            if not fmt or up in ("3D", "4K", "IMAX", "IMAX 3D"):
                fmt = up if up in ("2D", "3D", "4K", "IMAX", "IMAX 3D", "IMAX 2D") else (fmt or "2D")
            matched_tokens += 1
        elif re.match(r"^(U/A\s*\d*\+?|UA\s*\d*\+?|U|A)$", tok, re.I):
            cert = re.sub(r"\s+", "", up)
            matched_tokens += 1
    if matched_tokens > 0 and matched_tokens == len(tokens):
        return cert, lang, fmt
    return None


def _is_noise_line(line: str) -> bool:
    low = re.sub(r"\s+", " ", (line or "").strip()).lower()
    if not low:
        return True
    if low in NOISE_EXACT:
        return True
    if any(tok in low for tok in NOISE_CONTAINS):
        return True
    if re.match(r"^(mon|tue|wed|thu|fri|sat|sun)$", low):
        return True
    if re.match(r"^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)$", low):
        return True
    if re.match(r"^\d{1,2}$", low):
        return True
    if re.match(r"^[₹$]\s*\d+", low):
        return True
    return False


def _parse_visible_text_movies(raw_text: str) -> tuple[list[dict[str, Any]], list[str]]:
    """Extract movie showtimes from visible BookMyShow page text (DOM innerText or Ctrl+A copy)."""
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in (raw_text or "").splitlines()]
    lines = [ln for ln in lines if ln]

    dates_found: list[str] = []
    cur_year = datetime.now(IST_OFFSET).year
    for i, ln in enumerate(lines):
        m_iso = ISO_DATE_RE.search(ln)
        if m_iso and m_iso.group(1) not in dates_found:
            dates_found.append(m_iso.group(1))
        m_dm = re.match(r"^(\d{1,2})\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b", ln, re.I)
        if m_dm:
            mon = MONTH_MAP[m_dm.group(2).lower()]
            day = int(m_dm.group(1))
            try:
                iso = f"{cur_year:04d}-{mon:02d}-{day:02d}"
                if iso not in dates_found:
                    dates_found.append(iso)
            except ValueError:
                pass
        elif re.match(r"^\d{1,2}$", ln) and i + 1 < len(lines) and lines[i + 1].strip().lower() in MONTH_MAP:
            mon = MONTH_MAP[lines[i + 1].strip().lower()]
            day = int(ln)
            iso = f"{cur_year:04d}-{mon:02d}-{day:02d}"
            if iso not in dates_found:
                dates_found.append(iso)

    blocks: list[dict[str, Any]] = []
    cur_block: dict[str, Any] | None = None
    pending_header: list[str] = []

    def _flush_block() -> None:
        nonlocal cur_block
        if cur_block and cur_block.get("title") and cur_block.get("timings"):
            blocks.append(cur_block)
        cur_block = None

    for ln in lines:
        matches = list(SHOWTIME_RE.finditer(ln))
        if matches:
            times = [_normalize_time_token(m.group(1), m.group(2), m.group(3)) for m in matches]
            if cur_block is None or pending_header:
                # Start a new movie block from pending_header lines
                _flush_block()
                title = ""
                cert = ""
                lang = ""
                fmt = ""
                for h_ln in pending_header:
                    meta_only = _parse_meta_only_line(h_ln)
                    if meta_only is not None:
                        c2, l2, f2 = meta_only
                        cert = cert or c2
                        lang = lang or l2
                        fmt = fmt or f2
                        continue
                    t2, c2, l2, f2 = _strip_meta_from_title_line(h_ln)
                    if t2 and not title:
                        title = t2
                    elif t2 and title and len(t2) > 2:
                        # Handle cases where the earlier line was noise like theater info
                        if not _is_noise_line(t2):
                            title = t2
                    cert = cert or c2
                    lang = lang or l2
                    fmt = fmt or f2
                pending_header = []
                if title:
                    cur_block = {
                        "title": title,
                        "language": lang,
                        "_langExplicit": bool(lang),
                        "format": fmt or "2D",
                        "certification": cert,
                        "runtime": "",
                        "posterUrl": "",
                        "rawPosterUrl": "",
                        "sourceProvider": "bookmyshow",
                        "timings": [],
                        "isNew": False,
                        "showTag": "",
                        "audioShows": [],
                    }
            if cur_block is not None:
                for tok in times:
                    if tok not in cur_block["timings"]:
                        cur_block["timings"].append(tok)
            continue

        if _is_noise_line(ln):
            continue

        if cur_block is not None and not pending_header:
            # A non-noise, non-showtime line after showtimes signals the start of the next movie
            _flush_block()

        pending_header.append(ln)
        if len(pending_header) > 4:
            pending_header.pop(0)

    _flush_block()

    # Combine identical (title, language, format) blocks cleanly
    return _deduplicate_bms_movies(blocks), dates_found


def _deduplicate_bms_movies(raw_movies: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Collapse duplicate BookMyShow entries (e.g. 'Jailer 2' + 'Jailer 2 - Tamil') cleanly."""
    normalized: list[dict[str, Any]] = []
    for raw in raw_movies:
        clean_t, t_cert, t_lang, t_fmt = _strip_meta_from_title_line(str(raw.get("title") or ""))
        title = re.sub(r"\s+", " ", clean_t).strip()
        if not title:
            continue
        raw_lang = str(raw.get("language") or "").strip() or t_lang
        lang_norm = _normalize_language(raw_lang)
        lang_explicit = bool(raw.get("_langExplicit")) or bool(lang_norm)
        fmt = str(raw.get("format") or t_fmt or "2D").strip().upper() or "2D"
        cert = str(raw.get("certification") or t_cert or "").strip()

        item = dict(raw)
        item["title"] = title
        item["language"] = lang_norm
        item["_langExplicit"] = lang_explicit
        item["format"] = fmt
        item["certification"] = cert
        item["runtime"] = normalize_runtime(raw.get("runtime"))
        item["timings"] = list(raw.get("timings") or [])
        normalized.append(item)

    merged_list: list[dict[str, Any]] = []
    by_tlf: dict[tuple[str, str, str], dict[str, Any]] = {}
    by_tf: dict[tuple[str, str], list[dict[str, Any]]] = {}

    def _merge_into(target: dict[str, Any], src: dict[str, Any]) -> None:
        seen = set(target["timings"])
        for t in src.get("timings") or []:
            if t not in seen:
                seen.add(t)
                target["timings"].append(t)
        for field in ("certification", "runtime", "posterUrl", "rawPosterUrl"):
            if src.get(field) and not target.get(field):
                target[field] = src[field]

    # Pass 1: register all explicit-language entries first so unlabelled parent entries can merge into them in any order
    unlabelled: list[dict[str, Any]] = []
    for m in normalized:
        if not m["language"]:
            unlabelled.append(m)
            continue
        tf = (m["title"].lower(), m["format"].lower())
        tlf = (m["title"].lower(), m["language"].lower(), m["format"].lower())
        existing = by_tlf.get(tlf)
        if existing is not None:
            _merge_into(existing, m)
            continue
        clean_entry = dict(m)
        clean_entry.pop("_langExplicit", None)
        by_tlf[tlf] = clean_entry
        by_tf.setdefault(tf, []).append(clean_entry)
        merged_list.append(clean_entry)

    # Pass 2: fold unlabelled entries into matching explicit-language entries, otherwise default to Tamil
    for m in unlabelled:
        tf = (m["title"].lower(), m["format"].lower())
        if tf in by_tf:
            _merge_into(by_tf[tf][0], m)
            continue
        final_lang = "Tamil"
        tlf = (m["title"].lower(), final_lang.lower(), m["format"].lower())
        existing = by_tlf.get(tlf)
        if existing is not None:
            _merge_into(existing, m)
            continue
        clean_entry = dict(m)
        clean_entry.pop("_langExplicit", None)
        clean_entry["language"] = final_lang
        by_tlf[tlf] = clean_entry
        merged_list.append(clean_entry)

    def _time_sort_key(tok: str) -> tuple[int, int]:
        m = SHOWTIME_RE.search(tok or "")
        if not m:
            return (99, 99)
        hr = int(m.group(1)) % 12
        if m.group(3).upper() == "PM":
            hr += 12
        return (hr, int(m.group(2)))

    for entry in merged_list:
        entry["timings"].sort(key=_time_sort_key)

    return merged_list


def parse_bookmyshow_payload(
    raw_input: str = "",
    *,
    initial_state: dict[str, Any] | None = None,
    html: str = "",
    page_text: str = "",
    requested_date: str | None = None,
    url: str = "",
) -> dict[str, Any]:
    """Parse captured BookMyShow venue data into normalized schedule format."""
    raw = (raw_input or "").strip()
    parsed_state = initial_state if isinstance(initial_state, dict) else None
    raw_html = (html or "").strip()
    visible_text = (page_text or "").strip()

    if raw and not (parsed_state or raw_html or visible_text):
        if raw.startswith("{"):
            try:
                maybe_json = json.loads(raw)
                if isinstance(maybe_json, dict):
                    if any(k in maybe_json for k in ("initialState", "pageText", "html", "url")):
                        parsed_state = maybe_json.get("initialState") if isinstance(maybe_json.get("initialState"), dict) else None
                        raw_html = str(maybe_json.get("html") or "").strip()
                        visible_text = str(maybe_json.get("pageText") or "").strip()
                        url = str(maybe_json.get("url") or url or "")
                    else:
                        parsed_state = maybe_json
            except json.JSONDecodeError:
                visible_text = raw
        elif "<html" in raw.lower() or "<script" in raw.lower() or "<div" in raw.lower():
            raw_html = raw
        else:
            visible_text = raw

    if parsed_state is None and raw_html:
        parsed_state = _extract_initial_state_from_html(raw_html)
    if not visible_text and raw_html:
        visible_text = _html_to_text(raw_html)

    movies: list[dict[str, Any]] = []
    dates_found: list[str] = []

    if parsed_state:
        st_movies, st_dates = _walk_initial_state_movies(parsed_state)
        movies.extend(_deduplicate_bms_movies(st_movies))
        for d in st_dates:
            if d not in dates_found:
                dates_found.append(d)

    if not movies and visible_text:
        tx_movies, tx_dates = _parse_visible_text_movies(visible_text)
        movies.extend(tx_movies)
        for d in tx_dates:
            if d not in dates_found:
                dates_found.append(d)

    if not movies:
        raise ValueError(
            "Could not detect any BookMyShow movies/showtimes. "
            "Open the Sri Raghavendra Cinemas BookMyShow page until showtimes are visible, then retry."
        )

    url_date = _normalize_date_str(url)
    req_date = _normalize_date_str(requested_date)
    active_date = req_date or url_date or (dates_found[0] if dates_found else datetime.now(IST_OFFSET).strftime("%Y-%m-%d"))
    if active_date and active_date not in dates_found:
        dates_found.insert(0, active_date)
    dates_found = sorted(set(dates_found))

    total_showtimes = sum(len(m.get("timings") or []) for m in movies)
    return {
        "source": "bookmyshow",
        "cinema": {
            "id": RAGHAVENDRA_BMS_VENUE_CODE,
            "name": "Sri Raghavendra Cinemas, Hoskote",
            "url": build_raghavendra_bms_url(active_date),
        },
        "activeDate": active_date,
        "availableDates": dates_found,
        "scheduleRange": {
            "fromDate": dates_found[0] if dates_found else active_date,
            "toDate": dates_found[-1] if len(dates_found) > 1 else "",
        },
        "movies": movies,
        "totalShowtimes": total_showtimes,
    }


def fetch_raghavendra_bms_html(requested_date: str | None = None, timeout: float = 15.0) -> tuple[str, str]:
    """Attempt server-side fetch of the BookMyShow Sri Raghavendra Cinemas page."""
    target_url = build_raghavendra_bms_url(requested_date)
    req = urllib.request.Request(
        target_url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            ),
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-IN,en;q=0.9",
            "Referer": "https://in.bookmyshow.com/",
        },
        method="GET",
    )
    ca_file = (os.environ.get("SSL_CERT_FILE") or "").strip()
    ctx = ssl.create_default_context(cafile=ca_file) if ca_file else None
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            raw_html = resp.read().decode("utf-8", errors="replace")
            final_url = resp.geturl() or target_url
    except urllib.error.HTTPError as exc:
        raise RuntimeError(
            f"BookMyShow blocked server fetch (HTTP {exc.code}). Open BMS Tab and paste the page HTML below."
        ) from exc
    except (urllib.error.URLError, OSError, TimeoutError) as exc:
        raise RuntimeError(
            f"Could not reach BookMyShow from server: {exc}. Open BMS Tab and paste the page HTML below."
        ) from exc

    lowered = raw_html.lower()
    if (
        "__initial_state__" not in lowered
        and ("cf-browser-verification" in lowered or "attention required" in lowered or "just a moment..." in lowered)
    ):
        raise RuntimeError(
            "BookMyShow returned an anti-bot verification page. Open BMS Tab and paste the page HTML below."
        )
    return final_url, raw_html
