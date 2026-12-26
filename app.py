"""MovieSchedule Web App Server.

Serves the Theater Showtime Studio frontend, proxies TMDB movie searches/details,
and caches/proxies TMDB poster images over same-origin HTTP so HTML5 Canvas 4:5
PNG/JPG exports never encounter cross-origin taint issues.
"""

from __future__ import annotations

import base64
import copy
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import ssl
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import bookmyshow_import
import subscriptions

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = Path(os.environ.get("MOVIESCHEDULE_STATIC_DIR") or (BASE_DIR / "static"))
ENV_PATH = Path(os.environ.get("MOVIESCHEDULE_ENV_PATH") or (BASE_DIR / ".env"))
DATA_DIR = Path(os.environ.get("MOVIESCHEDULE_DATA_DIR") or (BASE_DIR / "data"))
PRESETS_PATH = DATA_DIR / "presets.json"
SUBSCRIPTIONS_PATH = DATA_DIR / "subscriptions.json"
DEFAULT_PRESETS_PATH = Path(
    os.environ.get("MOVIESCHEDULE_DEFAULT_PRESETS_PATH") or (BASE_DIR / "presets" / "presets.json")
)
TEMPLATE_DIR = Path(os.environ.get("MOVIESCHEDULE_TEMPLATE_DIR") or (BASE_DIR / "template"))
TEMPLATE_FILENAME_RE = re.compile(r"^[a-zA-Z0-9._-]+\.json$")

TMDB_API_BASE = "https://api.themoviedb.org/3"
TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p"
ALLOWED_IMAGE_SIZES = {"w185", "w342", "w500", "w780", "w1280", "original"}
POSTER_PATH_RE = re.compile(r"^/[a-zA-Z0-9._-]+$")
MAX_IMAGE_CACHE_ITEMS = 120
MAX_REQUEST_BODY_BYTES = 64 * 1024 * 1024

GRAND_TICKETNEW_CINEMA_ID = "1015289"
GRAND_TICKETNEW_URL = "https://ticketnew.com/movies/bengaluru/grand-cinemas-karnur-bus-stop-hosur-c/1015289"
ALLOWED_TICKETNEW_IMAGE_HOSTS = {
    "b.zmtcdn.com",
    "cdn.district.in",
    "cdn.ticketnew.com",
    "assetscdn1.paytm.com",
    "in.bmscdn.com",
    "assets-in.bmscdn.com",
}
IST_OFFSET = timezone(timedelta(hours=5, minutes=30))

LANGUAGE_NAMES = {
    "en": "English",
    "ta": "Tamil",
    "te": "Telugu",
    "hi": "Hindi",
    "ml": "Malayalam",
    "kn": "Kannada",
    "mr": "Marathi",
    "bn": "Bengali",
    "pa": "Punjabi",
    "gu": "Gujarati",
    "or": "Odia",
    "ur": "Urdu",
    "ja": "Japanese",
    "ko": "Korean",
    "zh": "Chinese",
    "cn": "Cantonese",
    "es": "Spanish",
    "fr": "French",
    "de": "German",
    "it": "Italian",
    "pt": "Portuguese",
    "ru": "Russian",
    "ar": "Arabic",
    "th": "Thai",
    "id": "Indonesian",
}


def resolve_language_name(code: str | None) -> str:
    """Convert an ISO 639-1 language code (e.g., 'ta') into a full language name ('Tamil')."""
    cleaned = (code or "").strip()
    if not cleaned:
        return ""
    lower = cleaned.lower()
    if lower in LANGUAGE_NAMES:
        return LANGUAGE_NAMES[lower]
    return cleaned.upper() if len(cleaned) <= 3 else cleaned.title()


def load_dotenv(env_path: Path = ENV_PATH) -> dict[str, str]:
    """Load simple KEY=VALUE pairs from a .env file into os.environ (non-overwriting)."""
    loaded: dict[str, str] = {}
    if not env_path.is_file():
        return loaded
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            loaded[key] = value
            os.environ.setdefault(key, value)
    return loaded


def save_tmdb_key_to_env(api_key: str, env_path: Path = ENV_PATH) -> None:
    """Persist TMDB_API_KEY cleanly to the local .env file and update os.environ."""
    os.environ["TMDB_API_KEY"] = api_key
    if (os.environ.get("MOVIESCHEDULE_DISABLE_DOTENV_WRITE") or "").strip() == "1":
        return
    lines: list[str] = []
    if env_path.is_file():
        lines = env_path.read_text(encoding="utf-8").splitlines()

    updated = False
    new_lines: list[str] = []
    for line in lines:
        stripped = line.strip()
        if stripped.startswith("TMDB_API_KEY=") or stripped.startswith("TMDB_READ_ACCESS_TOKEN="):
            if stripped.startswith("TMDB_API_KEY="):
                new_lines.append(f"TMDB_API_KEY={api_key}")
                updated = True
            else:
                new_lines.append(line)
        else:
            new_lines.append(line)

    if not updated:
        if new_lines and new_lines[-1] != "":
            new_lines.append("")
        new_lines.append(f"TMDB_API_KEY={api_key}")

    env_path.parent.mkdir(parents=True, exist_ok=True)
    env_path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")


class ImageCache:
    """Thread-safe bounded LRU cache for proxied TMDB poster image bytes."""

    def __init__(self, max_items: int = MAX_IMAGE_CACHE_ITEMS) -> None:
        self._max_items = max_items
        self._lock = threading.Lock()
        self._items: OrderedDict[str, tuple[bytes, str]] = OrderedDict()

    def get(self, key: str) -> tuple[bytes, str] | None:
        with self._lock:
            item = self._items.get(key)
            if item is not None:
                self._items.move_to_end(key)
            return item

    def set(self, key: str, value: tuple[bytes, str]) -> None:
        with self._lock:
            self._items[key] = value
            self._items.move_to_end(key)
            while len(self._items) > self._max_items:
                self._items.popitem(last=False)


IMAGE_CACHE = ImageCache()


def get_effective_tmdb_key(request_key: str | None) -> str:
    """Return the request-supplied TMDB key or fall back to server environment key."""
    cleaned = (request_key or "").strip()
    if cleaned:
        return cleaned
    return (os.environ.get("TMDB_API_KEY") or os.environ.get("TMDB_READ_ACCESS_TOKEN") or "").strip()


def get_tmdb_key_candidates(request_key: str | None) -> list[str]:
    """Return ordered unique non-empty TMDB credentials (header first, then shared .env keys)."""
    candidates: list[str] = []
    for raw in (
        request_key,
        os.environ.get("TMDB_API_KEY"),
        os.environ.get("TMDB_READ_ACCESS_TOKEN"),
    ):
        cleaned = (raw or "").strip()
        if cleaned and cleaned not in candidates:
            candidates.append(cleaned)
    return candidates


def _call_tmdb_with_fallback(request_key: str | None, caller) -> Any:
    """Invoke a TMDB call using header key first, falling back to shared .env keys on 401."""
    keys = get_tmdb_key_candidates(request_key)
    if not keys:
        raise PermissionError("TMDB API key is not configured.")
    last_exc: Exception | None = None
    for idx, key in enumerate(keys):
        try:
            return caller(key)
        except RuntimeError as exc:
            last_exc = exc
            if "TMDB HTTP 401" in str(exc) and idx + 1 < len(keys):
                continue
            raise
    if last_exc is not None:
        raise last_exc
    raise PermissionError("TMDB API key is not configured.")


def _tmdb_error_payload(exc: Exception) -> dict[str, str]:
    msg = str(exc)
    payload: dict[str, str] = {"error": msg}
    if "TMDB HTTP 401" in msg:
        payload["code"] = "INVALID_API_KEY"
    return payload


DEFAULT_CINEMAS: dict[str, dict[str, str]] = {
    "raghavendra-cinemas": {
        "id": "raghavendra-cinemas",
        "name": "Raghavendra Cinemas",
        "subtitle": "DCI-FLAT 1.85:1 • 4K Laser • Premium Recliner Seating",
        "slug": "raghavendra",
        "passwordEnv": "RAGHAVENDRA_PASSWORD",
    },
    "grand-cinemas": {
        "id": "grand-cinemas",
        "name": "Grand Cinemas",
        "subtitle": "Hosur • 4 Screens • 4K RGB Laser • Dolby Atmos",
        "slug": "grand",
        "passwordEnv": "GRAND_PASSWORD",
    },
}

CINEMAS_PATH = DATA_DIR / "cinemas.json"


def get_cinema_registry() -> dict[str, dict[str, Any]]:
    """Return configured cinema definitions merged with optional data/cinemas.json."""
    registry: dict[str, dict[str, Any]] = {
        cid: dict(meta) for cid, meta in DEFAULT_CINEMAS.items()
    }
    if CINEMAS_PATH.is_file():
        try:
            raw = json.loads(CINEMAS_PATH.read_text(encoding="utf-8"))
            if isinstance(raw, list):
                for item in raw:
                    if isinstance(item, dict) and item.get("id"):
                        cid = str(item["id"]).strip()
                        merged = dict(registry.get(cid, {}))
                        merged.update(item)
                        registry[cid] = merged
        except (json.JSONDecodeError, OSError):
            pass
    return registry


def resolve_cinema(identifier: str | None) -> dict[str, Any] | None:
    """Resolve a cinema entry by id or URL slug (e.g., 'raghavendra', 'grand')."""
    cleaned = (identifier or "").strip().strip("/").lower()
    if not cleaned:
        return None
    if cleaned.startswith("cinema/"):
        cleaned = cleaned[len("cinema/") :].strip("/")
    registry = get_cinema_registry()
    if cleaned in registry:
        return registry[cleaned]
    for meta in registry.values():
        slug = str(meta.get("slug") or "").strip().lower()
        extra_slugs = [str(s).strip().lower() for s in meta.get("slugs", [])]
        if cleaned == slug or cleaned in extra_slugs:
            return meta
    return None


def get_cinema_password(cinema_id: str) -> str:
    """Return password configured for a specific cinema (falls back to APP_PASSWORD if unset)."""
    meta = resolve_cinema(cinema_id)
    if not meta:
        return ""
    env_var = str(meta.get("passwordEnv") or "").strip()
    pw = (os.environ.get(env_var) if env_var else None) or str(meta.get("password") or "")
    pw = pw.strip()
    if pw:
        return pw
    return get_effective_app_password()


def has_any_cinema_password() -> bool:
    """Return True if at least one cinema has its own dedicated password set."""
    for meta in get_cinema_registry().values():
        env_var = str(meta.get("passwordEnv") or "").strip()
        pw = (os.environ.get(env_var) if env_var else None) or str(meta.get("password") or "")
        if pw.strip():
            return True
    return False


SESSION_COOKIE_NAME = "ms_session"
SESSION_TTL_SECONDS = 7 * 24 * 60 * 60


def get_effective_app_password() -> str:
    """Return configured webapp access password from environment (empty disables lock)."""
    return (os.environ.get("APP_PASSWORD") or "").strip()


def _session_cookie_name(cinema_id: str | None = None) -> str:
    if not cinema_id:
        return SESSION_COOKIE_NAME
    safe = re.sub(r"[^a-z0-9_]+", "_", cinema_id.lower()).strip("_")
    return f"{SESSION_COOKIE_NAME}_{safe}"


def _auth_signing_key(secret_material: str) -> bytes:
    salt = (os.environ.get("AUTH_SECRET") or str(BASE_DIR)).encode("utf-8")
    return hashlib.sha256(b"movieschedule:" + salt + b":" + secret_material.encode("utf-8")).digest()


def _issue_session_token(password: str, scope: str = "*") -> str:
    exp = int(time.time()) + SESSION_TTL_SECONDS
    payload = f"{exp:x}:{scope}"
    sig = hmac.new(_auth_signing_key(f"{scope}:{password}"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def _verify_session_token_for_secret(token: str, password: str, expected_scope: str) -> bool:
    if not token or "." not in token or ":" not in token:
        return False
    payload, sig = token.split(".", 1)
    exp_hex, scope = payload.split(":", 1)
    if scope != expected_scope:
        return False
    try:
        exp = int(exp_hex, 16)
    except ValueError:
        return False
    if exp < int(time.time()):
        return False
    expected_sig = hmac.new(
        _auth_signing_key(f"{scope}:{password}"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(sig, expected_sig)


def _read_cookie_value(headers: dict[str, str], cookie_name: str) -> str | None:
    raw_cookie = _get_header(headers, "Cookie") or ""
    if not raw_cookie:
        return None
    cookie = SimpleCookie()
    try:
        cookie.load(raw_cookie)
    except Exception:
        return None
    morsel = cookie.get(cookie_name)
    return morsel.value if morsel is not None else None


def resolve_request_auth(
    headers: dict[str, str],
    requested_cinema: str | None = None,
) -> tuple[bool, bool, str | None, dict[str, Any] | None]:
    """Resolve auth state: (password_required, authenticated, effective_scope, cinema_meta)."""
    cinema_meta = resolve_cinema(requested_cinema) if requested_cinema else None
    if requested_cinema and cinema_meta is None:
        return True, False, None, None

    if cinema_meta is not None:
        cid = cinema_meta["id"]
        pw = get_cinema_password(cid)
        if not pw:
            return False, True, cid, cinema_meta
        token = _read_cookie_value(headers, _session_cookie_name(cid)) or ""
        if _verify_session_token_for_secret(token, pw, cid):
            return True, True, cid, cinema_meta
        return True, False, None, cinema_meta

    master_pw = get_effective_app_password()
    any_cinema_pw = has_any_cinema_password()
    if not master_pw and not any_cinema_pw:
        return False, True, "*", None

    token = _read_cookie_value(headers, SESSION_COOKIE_NAME) or ""
    if master_pw and _verify_session_token_for_secret(token, master_pw, "*"):
        return True, True, "*", None

    for cid, meta in get_cinema_registry().items():
        cpw = get_cinema_password(cid)
        if cpw and _verify_session_token_for_secret(token, cpw, cid):
            return True, True, cid, meta

    return True, False, None, None


def is_request_authenticated(headers: dict[str, str], requested_cinema: str | None = None) -> bool:
    """Check whether request has a valid session cookie when password protection is enabled."""
    _, authenticated, _, _ = resolve_request_auth(headers, requested_cinema=requested_cinema)
    return authenticated


def _session_cookie_header(value: str, max_age: int, cookie_name: str = SESSION_COOKIE_NAME) -> tuple[str, str]:
    return (
        "Set-Cookie",
        f"{cookie_name}={value}; Path=/; Max-Age={max_age}; HttpOnly; SameSite=Lax",
    )


def _urlopen(req: urllib.request.Request, timeout: float):
    """Open an HTTP/HTTPS URL, using SSL_CERT_FILE (e.g. Android certifi) when configured."""
    ca_file = (os.environ.get("SSL_CERT_FILE") or "").strip()
    if ca_file:
        ctx = ssl.create_default_context(cafile=ca_file)
        return urllib.request.urlopen(req, timeout=timeout, context=ctx)
    return urllib.request.urlopen(req, timeout=timeout)


def tmdb_request(
    endpoint: str,
    api_key: str,
    params: dict[str, str | int] | None = None,
    timeout: float = 10.0,
) -> dict[str, Any]:
    """Execute a TMDB v3 REST API GET request using either v3 key or v4 Bearer token."""
    if not api_key:
        raise PermissionError("TMDB API key is not configured.")

    query_params: dict[str, str] = {}
    if params:
        query_params.update({k: str(v) for k, v in params.items()})

    headers = {
        "Accept": "application/json",
        "User-Agent": "MovieScheduleStudio/1.0",
    }

    # v4 Read Access Tokens are JWTs (typically start with 'eyJ' or contain dots and length > 45)
    is_bearer = api_key.startswith("eyJ") or ("." in api_key and len(api_key) > 45)
    if is_bearer:
        headers["Authorization"] = f"Bearer {api_key}"
    else:
        query_params["api_key"] = api_key

    query_string = urllib.parse.urlencode(query_params)
    url = f"{TMDB_API_BASE}{endpoint}"
    if query_string:
        url = f"{url}?{query_string}"

    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with _urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw)
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        try:
            err_json = json.loads(body)
            msg = err_json.get("status_message") or body
        except json.JSONDecodeError:
            msg = body or str(exc)
        raise RuntimeError(f"TMDB HTTP {exc.code}: {msg}") from exc
    except urllib.error.URLError as exc:
        raise ConnectionError(f"Could not reach TMDB: {exc.reason}") from exc


def fetch_tmdb_image(path: str, size: str = "w780", timeout: float = 12.0) -> tuple[bytes, str]:
    """Fetch a TMDB poster image with validation and in-memory LRU caching."""
    if size not in ALLOWED_IMAGE_SIZES:
        raise ValueError(f"Unsupported image size: {size}")
    if not POSTER_PATH_RE.match(path):
        raise ValueError("Invalid TMDB poster path.")

    cache_key = f"{size}:{path}"
    cached = IMAGE_CACHE.get(cache_key)
    if cached is not None:
        return cached

    url = f"{TMDB_IMAGE_BASE}/{size}{path}"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "MovieScheduleStudio/1.0"},
        method="GET",
    )
    try:
        with _urlopen(req, timeout=timeout) as resp:
            content_type = resp.headers.get("Content-Type", "image/jpeg")
            data = resp.read()
            IMAGE_CACHE.set(cache_key, (data, content_type))
            return data, content_type
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"Failed to load TMDB image (HTTP {exc.code})") from exc
    except urllib.error.URLError as exc:
        raise ConnectionError(f"Network error fetching TMDB image: {exc.reason}") from exc


def fetch_ticketnew_image(img_url: str, timeout: float = 12.0) -> tuple[bytes, str]:
    """Fetch and cache a TicketNew/District movie poster from an allowlisted HTTPS CDN host."""
    cleaned = (img_url or "").strip()
    parsed = urllib.parse.urlparse(cleaned)
    host = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or host not in ALLOWED_TICKETNEW_IMAGE_HOSTS:
        raise ValueError("Unsupported TicketNew poster image URL.")

    cache_key = f"tn:{cleaned}"
    cached = IMAGE_CACHE.get(cache_key)
    if cached is not None:
        return cached

    req = urllib.request.Request(
        cleaned,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
        method="GET",
    )
    try:
        with _urlopen(req, timeout=timeout) as resp:
            content_type = resp.headers.get("Content-Type", "image/jpeg")
            data = resp.read()
            IMAGE_CACHE.set(cache_key, (data, content_type))
            return data, content_type
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"Failed to load TicketNew image (HTTP {exc.code})") from exc
    except urllib.error.URLError as exc:
        raise ConnectionError(f"Network error fetching TicketNew image: {exc.reason}") from exc


def _parse_ticketnew_ist_dt(session: dict[str, Any]) -> datetime | None:
    """Convert TicketNew UTC showTime ('YYYY-MM-DDTHH:MM') or sid timestamp to IST datetime."""
    raw_time = str(session.get("showTime") or "").strip()
    if raw_time:
        try:
            dt_utc = datetime.fromisoformat(raw_time.replace("Z", "+00:00"))
            if dt_utc.tzinfo is None:
                dt_utc = dt_utc.replace(tzinfo=timezone.utc)
            return dt_utc.astimezone(IST_OFFSET)
        except ValueError:
            pass
    sid = str(session.get("sid") or "")
    parts = sid.split("__")
    if len(parts) >= 2 and parts[1].isdigit():
        return datetime.fromtimestamp(int(parts[1]), tz=timezone.utc).astimezone(IST_OFFSET)
    return None


def _is_recent_release(release_date_str: str, active_date_str: str) -> bool:
    if not release_date_str or not active_date_str:
        return False
    try:
        rel_dt = datetime.strptime(release_date_str[:10], "%Y-%m-%d").date()
        act_dt = datetime.strptime(active_date_str[:10], "%Y-%m-%d").date()
        diff = (act_dt - rel_dt).days
        return 0 <= diff <= 3
    except ValueError:
        return False


def parse_ticketnew_next_data(
    next_data: dict[str, Any],
    requested_date: str | None = None,
    cinema_id: str = GRAND_TICKETNEW_CINEMA_ID,
    club: bool = True,
) -> dict[str, Any]:
    """Parse TicketNew Next.js __NEXT_DATA__ JSON into normalized Grand Cinemas schedule payload."""
    page_props = next_data.get("props", {}).get("pageProps", {})
    server_state = page_props.get("data", {}).get("serverState", {})
    cinema_sessions = server_state.get("cinemaSessions") or {}

    session_bucket = None
    if requested_date:
        session_bucket = cinema_sessions.get(f"{cinema_id}{requested_date}")
    if not isinstance(session_bucket, dict):
        session_bucket = cinema_sessions.get(cinema_id)
    if not isinstance(session_bucket, dict):
        for val in cinema_sessions.values():
            if isinstance(val, dict) and ("meta" in val or "pageData" in val):
                session_bucket = val
                break
    if not isinstance(session_bucket, dict):
        raise RuntimeError("No TicketNew session data found for Grand Cinemas.")

    meta = session_bucket.get("meta") or {}
    cinema_info = meta.get("cinema") or {}
    available_dates = [
        str(d) for d in (session_bucket.get("data") or {}).get("sessionDates", []) if d
    ]
    sessions = (session_bucket.get("pageData") or {}).get("sessions") or []
    raw_movies = meta.get("movies") or []
    grouped_movies = meta.get("groupedMovies") or []

    release_by_content: dict[Any, str] = {}
    for gm in grouped_movies:
        if isinstance(gm, dict) and gm.get("contentId") is not None and gm.get("releaseDate"):
            release_by_content[gm["contentId"]] = str(gm["releaseDate"])

    active_date = requested_date or (available_dates[0] if available_dates else "")
    if not active_date and sessions:
        first_ist = _parse_ticketnew_ist_dt(sessions[0])
        if first_ist is not None:
            active_date = first_ist.strftime("%Y-%m-%d")

    sessions_by_mid: dict[str, list[dict[str, Any]]] = {}
    for sess in sessions:
        if not isinstance(sess, dict):
            continue
        mid = str(sess.get("mid") or "").strip()
        if not mid:
            continue
        sessions_by_mid.setdefault(mid, []).append(sess)

    movies_out: list[dict[str, Any]] = []
    for mv in raw_movies:
        if not isinstance(mv, dict):
            continue
        mid = str(mv.get("id") or "").strip()
        title = str(mv.get("name") or mv.get("label") or "").strip()
        if not title:
            continue

        mv_sessions = sessions_by_mid.get(mid, [])
        parsed_slots: list[tuple[datetime, str, str]] = []
        seen_times: set[str] = set()
        screens: list[str] = []

        for sess in mv_sessions:
            ist_dt = _parse_ticketnew_ist_dt(sess)
            if ist_dt is None:
                continue
            time_str = ist_dt.strftime("%I:%M %p")
            audi = str(sess.get("premiumLabel") or sess.get("audi") or "").strip()
            if audi and audi not in screens:
                screens.append(audi)
            if time_str not in seen_times:
                seen_times.add(time_str)
                parsed_slots.append((ist_dt, time_str, audi))

        parsed_slots.sort(key=lambda item: item[0])
        timings = [item[1] for item in parsed_slots]

        runtime_str = bookmyshow_import.normalize_runtime(mv.get("duration"))

        raw_poster = str(mv.get("appImgPath") or mv.get("imgPath") or "").strip()
        poster_url = ""
        if raw_poster:
            parsed_img = urllib.parse.urlparse(raw_poster)
            if parsed_img.scheme == "https" and (parsed_img.hostname or "").lower() in ALLOWED_TICKETNEW_IMAGE_HOSTS:
                poster_url = f"/api/ticketnew/image?url={urllib.parse.quote(raw_poster, safe='')}"
            else:
                poster_url = raw_poster

        release_date = release_by_content.get(mv.get("contentId"), "")
        is_new = bool(mv.get("isNew")) or _is_recent_release(release_date, active_date)
        scrn_fmt = str(mv.get("scrnFmt") or "2D").strip() or "2D"

        movies_out.append(
            {
                "ticketNewId": mid,
                "contentId": mv.get("contentId"),
                "title": title,
                "language": resolve_language_name(mv.get("lang")) if len(str(mv.get("lang") or "")) <= 3 else str(mv.get("lang") or ""),
                "format": scrn_fmt,
                "certification": str(mv.get("censor") or "").strip(),
                "runtime": runtime_str,
                "genres": [str(g) for g in (mv.get("grn") or []) if g][:3],
                "isNew": is_new,
                "showTag": "new" if is_new else "",
                "releaseDate": release_date,
                "posterUrl": poster_url,
                "rawPosterUrl": raw_poster,
                "timings": timings,
                "screens": screens,
            }
        )

    if club:
        movies_out = _club_ticketnew_movies_by_title(movies_out)
    movies_out.sort(
        key=lambda item: (
            -(len(item.get("timings") or []) + sum(len(s.get("timings") or []) for s in (item.get("audioShows") or []))),
            0 if item.get("isNew") else 1,
            str(item.get("title") or "").lower(),
        )
    )
    total_showtimes = sum(
        len(m.get("timings") or [])
        + sum(len(s.get("timings") or []) for s in (m.get("audioShows") or []))
        for m in movies_out
    )

    schedule_from = available_dates[0] if available_dates else active_date
    schedule_to = available_dates[-1] if len(available_dates) > 1 else ""

    return {
        "cinema": {
            "id": str(cinema_info.get("id") or cinema_id),
            "name": str(cinema_info.get("name") or "Grand Cinemas, Karnur Bus Stop, Hosur"),
            "address": str(cinema_info.get("address") or ""),
            "logoUrl": str(cinema_info.get("cinemaLogoUrl") or ""),
        },
        "activeDate": active_date,
        "availableDates": available_dates,
        "scheduleRange": {
            "fromDate": schedule_from,
            "toDate": schedule_to,
        },
        "movies": movies_out,
        "totalShowtimes": total_showtimes,
        "sourceUrl": f"{GRAND_TICKETNEW_URL}?fromdate={active_date}" if active_date else GRAND_TICKETNEW_URL,
    }


LANGUAGE_CODES_BY_NAME = {name.lower(): code for code, name in LANGUAGE_NAMES.items()}


def fetch_tmdb_movie_details_payload(movie_id: str | int, api_key: str) -> dict[str, Any]:
    """Fetch and normalize TMDB movie details, posters, and 16:9 backdrops."""
    details = tmdb_request(
        f"/movie/{movie_id}",
        api_key,
        {
            "append_to_response": "images,release_dates",
            "include_image_language": "en,null",
        },
    )
    posters_raw = details.get("images", {}).get("posters", [])
    seen_paths: set[str] = set()
    posters: list[dict[str, Any]] = []
    primary_path = details.get("poster_path")
    if primary_path:
        seen_paths.add(primary_path)
        posters.append(
            {
                "path": primary_path,
                "thumbUrl": f"/api/tmdb/image?path={urllib.parse.quote(primary_path)}&size=w342",
                "url": f"/api/tmdb/image?path={urllib.parse.quote(primary_path)}&size=w780",
                "lang": "primary",
                "aspectRatio": 0.67,
            }
        )
    for p in posters_raw:
        p_path = p.get("file_path")
        if p_path and p_path not in seen_paths:
            seen_paths.add(p_path)
            posters.append(
                {
                    "path": p_path,
                    "thumbUrl": f"/api/tmdb/image?path={urllib.parse.quote(p_path)}&size=w342",
                    "url": f"/api/tmdb/image?path={urllib.parse.quote(p_path)}&size=w780",
                    "lang": p.get("iso_639_1") or "none",
                    "aspectRatio": round(float(p.get("aspect_ratio") or 0.67), 2),
                }
            )
        if len(posters) >= 18:
            break

    backdrops_raw = details.get("images", {}).get("backdrops", [])
    seen_backdrop_paths: set[str] = set()
    backdrops: list[dict[str, Any]] = []
    primary_backdrop = details.get("backdrop_path")
    if primary_backdrop:
        seen_backdrop_paths.add(primary_backdrop)
        backdrops.append(
            {
                "path": primary_backdrop,
                "thumbUrl": f"/api/tmdb/image?path={urllib.parse.quote(primary_backdrop)}&size=w500",
                "url": f"/api/tmdb/image?path={urllib.parse.quote(primary_backdrop)}&size=w1280",
                "lang": "primary",
                "aspectRatio": 1.78,
            }
        )
    for b in backdrops_raw:
        b_path = b.get("file_path")
        if b_path and b_path not in seen_backdrop_paths:
            seen_backdrop_paths.add(b_path)
            backdrops.append(
                {
                    "path": b_path,
                    "thumbUrl": f"/api/tmdb/image?path={urllib.parse.quote(b_path)}&size=w500",
                    "url": f"/api/tmdb/image?path={urllib.parse.quote(b_path)}&size=w1280",
                    "lang": b.get("iso_639_1") or "none",
                    "aspectRatio": round(float(b.get("aspect_ratio") or 1.78), 2),
                }
            )
        if len(backdrops) >= 18:
            break

    runtime_str = bookmyshow_import.normalize_runtime(details.get("runtime"))
    genres = [g.get("name") for g in details.get("genres", []) if g.get("name")][:2]
    return {
        "id": details.get("id"),
        "title": details.get("title") or "Untitled",
        "year": (details.get("release_date") or "")[:4],
        "language": resolve_language_name(details.get("original_language")),
        "runtime": runtime_str,
        "certification": extract_certification(details),
        "genres": genres,
        "posters": posters,
        "backdrops": backdrops,
    }


def _normalize_title_key(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", (text or "").lower())


def _score_tmdb_candidate(
    candidate: dict[str, Any],
    query_title: str,
    target_lang_code: str,
    target_release_date: str,
    active_date: str,
) -> float:
    norm_query = _normalize_title_key(query_title)
    cand_title = str(candidate.get("title") or "")
    cand_orig = str(candidate.get("original_title") or "")
    norm_cand = _normalize_title_key(cand_title)
    norm_orig = _normalize_title_key(cand_orig)

    score = 0.0
    if norm_query and (norm_cand == norm_query or norm_orig == norm_query):
        score += 100.0
    elif norm_query and (
        norm_query in norm_cand or norm_cand in norm_query or norm_query in norm_orig or norm_orig in norm_query
    ):
        score += 45.0
    else:
        q_words = set(re.findall(r"[a-z0-9]+", query_title.lower()))
        c_words = set(re.findall(r"[a-z0-9]+", f"{cand_title} {cand_orig}".lower()))
        overlap = len(q_words & c_words)
        if overlap == 0:
            return -100.0
        score += overlap * 20.0

    if not candidate.get("poster_path"):
        score -= 60.0
    else:
        score += 25.0

    if target_lang_code and str(candidate.get("original_language") or "").lower() == target_lang_code:
        score += 35.0

    cand_year_str = str(candidate.get("release_date") or "")[:4]
    ref_year_str = (target_release_date or active_date or "")[:4]
    if cand_year_str.isdigit() and ref_year_str.isdigit():
        diff = abs(int(cand_year_str) - int(ref_year_str))
        if diff == 0:
            score += 40.0
        elif diff <= 2:
            score += 20.0
        elif diff >= 6:
            score -= 15.0

    score += min(10.0, float(candidate.get("popularity") or 0) * 0.15)
    return score


def _normalize_tmdb_keys(api_key: Any) -> list[str]:
    if isinstance(api_key, (list, tuple)):
        keys: list[str] = []
        for raw in api_key:
            cleaned = str(raw or "").strip()
            if cleaned and cleaned not in keys:
                keys.append(cleaned)
        return keys
    cleaned = str(api_key or "").strip()
    return [cleaned] if cleaned else []


def _tmdb_request_with_keys(
    endpoint: str,
    keys: list[str],
    params: dict[str, str] | None = None,
) -> tuple[dict[str, Any], str]:
    last_exc: Exception | None = None
    for idx, key in enumerate(keys):
        try:
            return tmdb_request(endpoint, key, params), key
        except RuntimeError as exc:
            last_exc = exc
            if "TMDB HTTP 401" in str(exc) and idx + 1 < len(keys):
                continue
            raise
    if last_exc is not None:
        raise last_exc
    raise PermissionError("TMDB API key is not configured.")


def _build_ticketnew_tmdb_queries(title: str) -> list[tuple[str, str]]:
    """Return ordered (search_query, score_reference_title) tuples for TicketNew titles."""
    queries: list[tuple[str, str]] = []
    seen: set[str] = set()

    def _add(q: str, ref: str) -> None:
        q_clean = re.sub(r"\s+", " ", q).strip()
        if not q_clean:
            return
        k = q_clean.lower()
        if k not in seen:
            seen.add(k)
            queries.append((q_clean, ref))

    _add(title, title)
    stripped = re.sub(r"\s*[\(\[].*?[\)\]]\s*", " ", title).strip()
    if stripped and stripped.lower() != title.lower():
        _add(stripped, stripped)

    base = stripped or title
    for sep in (":", " - "):
        if sep in base:
            left, right = [part.strip() for part in base.split(sep, 1)]
            if len(left) >= 3:
                _add(left, title)
            if len(right) >= 5:
                _add(right, title)
    return queries


def _enrich_single_ticketnew_movie(
    movie: dict[str, Any],
    api_key: Any,
    active_date: str,
) -> dict[str, Any]:
    out = dict(movie)
    out.setdefault("tmdbId", None)
    out.setdefault("posters", [])
    out.setdefault("backdrops", [])
    out["posterSource"] = str(movie.get("sourceProvider") or "ticketnew")

    keys = _normalize_tmdb_keys(api_key)
    if not keys:
        return out

    title = str(movie.get("title") or "").strip()
    if not title:
        return out

    target_lang = LANGUAGE_CODES_BY_NAME.get(str(movie.get("language") or "").strip().lower(), "")
    target_rel = str(movie.get("releaseDate") or "")

    queries = _build_ticketnew_tmdb_queries(title)
    best_cand: dict[str, Any] | None = None
    best_score = -1.0
    working_key = keys[0]

    for q, ref_title in queries:
        try:
            search_data, working_key = _tmdb_request_with_keys(
                "/search/movie",
                keys,
                {"query": q, "include_adult": "false", "language": "en-US"},
            )
        except RuntimeError as exc:
            if "TMDB HTTP 401" in str(exc):
                out["_tmdbAuthFailed"] = True
            return out
        except (PermissionError, ConnectionError):
            return out

        for cand in (search_data.get("results") or [])[:10]:
            sc = _score_tmdb_candidate(cand, ref_title, target_lang, target_rel, active_date)
            if sc > best_score:
                best_score = sc
                best_cand = cand
        if best_score >= 120.0:
            break

    if not best_cand or best_score < 60.0 or not best_cand.get("poster_path"):
        return out

    ordered_keys = [working_key] + [k for k in keys if k != working_key]
    details = None
    for idx, k in enumerate(ordered_keys):
        try:
            details = fetch_tmdb_movie_details_payload(best_cand["id"], k)
            break
        except RuntimeError as exc:
            if "TMDB HTTP 401" in str(exc) and idx + 1 < len(ordered_keys):
                continue
            if "TMDB HTTP 401" in str(exc):
                out["_tmdbAuthFailed"] = True
            return out
        except (PermissionError, ConnectionError):
            return out

    if not details:
        return out

    posters = details.get("posters") or []
    tmdb_poster_url = (
        posters[0]["url"]
        if posters
        else f"/api/tmdb/image?path={urllib.parse.quote(best_cand['poster_path'])}&size=w780"
    )
    out["tmdbId"] = details.get("id")
    out["posterUrl"] = tmdb_poster_url
    out["posters"] = posters
    out["backdrops"] = details.get("backdrops") or []
    out["posterSource"] = "tmdb"
    if out.get("runtime"):
        out["runtime"] = bookmyshow_import.normalize_runtime(out["runtime"])
    if not out.get("runtime") and details.get("runtime"):
        out["runtime"] = bookmyshow_import.normalize_runtime(details["runtime"])
    if not out.get("certification") and details.get("certification"):
        out["certification"] = details["certification"]
    return out


def _club_title_norm_key(title: str) -> str:
    cleaned = re.sub(r"\s*[\(\[].*?[\)\]]\s*", " ", str(title or "")).strip()
    return re.sub(r"\s+", " ", cleaned.lower())


def _club_ticketnew_movies_by_title(movies: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Merge duplicate movie cards sharing the same TMDB id or title into one multi-audio card."""
    clubbed: list[dict[str, Any]] = []
    by_title: dict[str, dict[str, Any]] = {}
    by_tmdb: dict[int, dict[str, Any]] = {}

    def _merge_timings(target: list[str], extra: list[str]) -> None:
        seen = set(target)
        for t in extra:
            if t not in seen:
                seen.add(t)
                target.append(t)

    def _add_or_merge_alt(existing: dict[str, Any], lang_v: str, fmt_v: str, note_v: str, timings_v: list[str], color_v: str = "") -> None:
        audio_shows = existing.setdefault("audioShows", [])
        l_low = lang_v.strip().lower()
        f_low = (fmt_v or "2D").strip().lower()
        n_low = note_v.strip().lower()
        matched_track = next(
            (
                s
                for s in audio_shows
                if str(s.get("language") or "").strip().lower() == l_low
                and str(s.get("format") or "2D").strip().lower() == f_low
                and str(s.get("audioNote") or "").strip().lower() == n_low
            ),
            None,
        )
        if matched_track is not None:
            _merge_timings(matched_track.setdefault("timings", []), timings_v)
        else:
            track_obj: dict[str, Any] = {
                "language": lang_v or str(existing.get("language") or "Tamil"),
                "format": fmt_v or "2D",
                "audioNote": note_v,
                "timings": list(timings_v),
            }
            if color_v:
                track_obj["color"] = color_v
            audio_shows.append(track_obj)
        existing["audioLayout"] = "new_row"

    for item in movies:
        raw_title = str(item.get("title") or "").strip()
        title_key = _club_title_norm_key(raw_title)
        raw_tmdb = item.get("tmdbId")
        tmdb_key = int(raw_tmdb) if isinstance(raw_tmdb, int) and raw_tmdb > 0 else None

        lang_val = str(item.get("language") or "").strip()
        lang_key = lang_val.lower()
        fmt_val = str(item.get("format") or "2D").strip() or "2D"
        note_val = str(item.get("audioNote") or "").strip()

        existing = None
        if not item.get("keepSeparate"):
            if tmdb_key is not None and tmdb_key in by_tmdb:
                existing = by_tmdb[tmdb_key]
            elif title_key and title_key in by_title:
                existing = by_title[title_key]

        if existing is not None:
            primary_lang_key = str(existing.get("language") or "").strip().lower()
            primary_fmt_key = str(existing.get("format") or "2D").strip().lower()
            primary_note_key = str(existing.get("audioNote") or "").strip().lower()
            is_same_primary = (
                (not lang_key or not primary_lang_key or lang_key == primary_lang_key)
                and fmt_val.lower() == primary_fmt_key
                and note_val.lower() == primary_note_key
            )
            extra_timings = list(item.get("timings") or [])
            if is_same_primary:
                _merge_timings(existing.setdefault("timings", []), extra_timings)
            else:
                _add_or_merge_alt(
                    existing,
                    lang_val or str(existing.get("language") or ""),
                    fmt_val,
                    note_val,
                    extra_timings,
                )

            for sub in item.get("audioShows") or []:
                s_lang = str(sub.get("language") or lang_val).strip()
                s_fmt = str(sub.get("format") or fmt_val).strip() or "2D"
                s_note = str(sub.get("audioNote") or "").strip()
                s_times = list(sub.get("timings") or [])
                if (
                    s_lang.lower() == primary_lang_key
                    and s_fmt.lower() == primary_fmt_key
                    and s_note.lower() == primary_note_key
                ):
                    _merge_timings(existing.setdefault("timings", []), s_times)
                else:
                    _add_or_merge_alt(existing, s_lang, s_fmt, s_note, s_times, str(sub.get("color") or ""))

            if item.get("isNew"):
                existing["isNew"] = True
                existing["showTag"] = existing.get("showTag") or item.get("showTag") or "new"
            if existing.get("posterSource") != "tmdb" and item.get("posterSource") == "tmdb":
                for k in ("tmdbId", "posterUrl", "posters", "backdrops", "posterSource"):
                    if item.get(k):
                        existing[k] = item[k]
                if tmdb_key is not None and tmdb_key not in by_tmdb:
                    by_tmdb[tmdb_key] = existing
            if not existing.get("runtime") and item.get("runtime"):
                existing["runtime"] = bookmyshow_import.normalize_runtime(item["runtime"])
            if not existing.get("certification") and item.get("certification"):
                existing["certification"] = item["certification"]
            continue

        entry = dict(item)
        entry["audioShows"] = [dict(s) for s in (item.get("audioShows") or [])]
        entry.setdefault("audioLayout", "new_row")
        clubbed.append(entry)
        if not entry.get("keepSeparate"):
            if title_key and title_key not in by_title:
                by_title[title_key] = entry
            if tmdb_key is not None and tmdb_key not in by_tmdb:
                by_tmdb[tmdb_key] = entry

    return clubbed


def _sort_ticketnew_movies(movies: list[dict[str, Any]]) -> None:
    movies.sort(
        key=lambda item: (
            -(len(item.get("timings") or []) + sum(len(s.get("timings") or []) for s in (item.get("audioShows") or []))),
            0 if item.get("isNew") else 1,
            str(item.get("title") or "").lower(),
        )
    )


def enrich_ticketnew_schedule_with_tmdb(schedule: dict[str, Any], api_key: Any) -> dict[str, Any]:
    """Resolve TMDB movie posters/metadata per TicketNew title before multi-language clubbing."""
    movies = schedule.get("movies") or []
    if not movies:
        return schedule

    active_date = str(schedule.get("activeDate") or "")
    keys = _normalize_tmdb_keys(api_key)
    if not keys:
        for m in movies:
            m.setdefault("tmdbId", None)
            m.setdefault("posters", [])
            m.setdefault("backdrops", [])
            m["posterSource"] = str(m.get("sourceProvider") or "ticketnew")
        clubbed = _club_ticketnew_movies_by_title(movies)
        schedule["movies"] = clubbed
        schedule["tmdbMatchedCount"] = 0
        schedule["ticketNewFallbackCount"] = len(clubbed)
        schedule["tmdbStatus"] = "unconfigured"
        schedule["totalShowtimes"] = sum(
            len(m.get("timings") or [])
            + sum(len(s.get("timings") or []) for s in (m.get("audioShows") or []))
            for m in clubbed
        )
        return schedule

    with ThreadPoolExecutor(max_workers=min(6, len(movies))) as pool:
        enriched = list(pool.map(lambda mv: _enrich_single_ticketnew_movie(mv, keys, active_date), movies))

    auth_failed = any(bool(m.pop("_tmdbAuthFailed", False)) for m in enriched)
    clubbed = _club_ticketnew_movies_by_title(enriched)
    tmdb_hits = sum(1 for m in clubbed if m.get("posterSource") == "tmdb")
    schedule["movies"] = clubbed
    schedule["tmdbMatchedCount"] = tmdb_hits
    schedule["ticketNewFallbackCount"] = len(clubbed) - tmdb_hits
    schedule["tmdbStatus"] = "invalid_key" if (auth_failed and tmdb_hits == 0) else "ok"
    schedule["totalShowtimes"] = sum(
        len(m.get("timings") or [])
        + sum(len(s.get("timings") or []) for s in (m.get("audioShows") or []))
        for m in clubbed
    )
    return schedule


def scrape_grand_ticketnew_schedule(
    requested_date: str | None = None,
    timeout: float = 15.0,
    tmdb_api_key: Any = "",
) -> dict[str, Any]:
    """Fetch and parse Grand Cinemas Hosur live showtimes from TicketNew."""
    cleaned_date = (requested_date or "").strip() or None
    if cleaned_date and not re.match(r"^\d{4}-\d{2}-\d{2}$", cleaned_date):
        raise ValueError("Invalid date format. Expected YYYY-MM-DD.")

    url = GRAND_TICKETNEW_URL
    if cleaned_date:
        url = f"{GRAND_TICKETNEW_URL}?{urllib.parse.urlencode({'fromdate': cleaned_date})}"

    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        },
        method="GET",
    )
    try:
        with _urlopen(req, timeout=timeout) as resp:
            html = resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"TicketNew HTTP {exc.code}") from exc
    except urllib.error.URLError as exc:
        raise ConnectionError(f"Could not reach TicketNew: {exc.reason}") from exc

    match = re.search(r'<script[^>]+id=["\']__NEXT_DATA__["\'][^>]*>(.*?)</script>', html, re.S | re.I)
    if not match:
        raise RuntimeError("Could not find TicketNew schedule payload on page.")
    try:
        next_data = json.loads(match.group(1))
    except json.JSONDecodeError as exc:
        raise RuntimeError("Invalid JSON payload returned by TicketNew.") from exc

    parsed = parse_ticketnew_next_data(next_data, requested_date=cleaned_date, club=False)
    enriched = enrich_ticketnew_schedule_with_tmdb(parsed, tmdb_api_key)
    _sort_ticketnew_movies(enriched.get("movies") or [])
    return enriched


def normalize_movie_summary(item: dict[str, Any]) -> dict[str, Any]:
    """Normalize a TMDB search/now-playing movie object for the frontend."""
    poster_path = item.get("poster_path")
    release_date = item.get("release_date") or ""
    year = release_date[:4] if len(release_date) >= 4 else ""
    return {
        "id": item.get("id"),
        "title": item.get("title") or item.get("original_title") or "Untitled",
        "originalTitle": item.get("original_title") or "",
        "releaseDate": release_date,
        "year": year,
        "language": resolve_language_name(item.get("original_language")),
        "overview": item.get("overview") or "",
        "voteAverage": round(float(item.get("vote_average") or 0), 1),
        "posterPath": poster_path,
        "posterThumbUrl": f"/api/tmdb/image?path={urllib.parse.quote(poster_path)}&size=w342"
        if poster_path
        else None,
        "posterUrl": f"/api/tmdb/image?path={urllib.parse.quote(poster_path)}&size=w780"
        if poster_path
        else None,
    }


def extract_certification(details: dict[str, Any]) -> str:
    """Extract a clean theatrical rating/certification (preferring IN/US/GB) from TMDB release_dates."""
    results = details.get("release_dates", {}).get("results", [])
    by_country = {entry.get("iso_3166_1"): entry.get("release_dates", []) for entry in results}
    for country in ("IN", "US", "GB"):
        for release in by_country.get(country, []):
            cert = (release.get("certification") or "").strip()
            if cert:
                return cert
    for entry in results:
        for release in entry.get("release_dates", []):
            cert = (release.get("certification") or "").strip()
            if cert:
                return cert
    return ""


def get_preset_owner(preset: dict[str, Any]) -> str:
    """Return owning cinema id for a preset (falling back to preset id for built-ins)."""
    return str(preset.get("owner") or preset.get("id") or "").strip()


def filter_presets_for_scope(presets: list[dict[str, Any]], scope: str | None) -> list[dict[str, Any]]:
    """Return presets visible to the active auth scope ('*' sees all)."""
    if not scope or scope == "*":
        return presets
    return [p for p in presets if get_preset_owner(p) == scope]


def read_default_presets() -> list[dict[str, Any]]:
    """Read repository-shipped saved presets JSON if present."""
    if not DEFAULT_PRESETS_PATH.is_file():
        return []
    try:
        data = json.loads(DEFAULT_PRESETS_PATH.read_text(encoding="utf-8"))
        return [p for p in data if isinstance(p, dict)] if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def read_presets_store() -> list[dict[str, Any]]:
    """Read saved theater/schedule presets from disk, seeding shipped presets on first run."""
    if PRESETS_PATH.is_file():
        try:
            data = json.loads(PRESETS_PATH.read_text(encoding="utf-8"))
            if isinstance(data, list):
                return data
        except (json.JSONDecodeError, OSError):
            return []
    defaults = read_default_presets()
    if defaults:
        try:
            write_presets_store(defaults)
        except OSError:
            pass
        return defaults
    return []


def merge_missing_default_presets() -> int:
    """Append newly shipped presets (and refresh unedited shipped ones) into PRESETS_PATH."""
    defaults = read_default_presets()
    if not defaults:
        return 0
    existing = read_presets_store()
    existing_by_id: dict[str, int] = {}
    for idx, item in enumerate(existing):
        if isinstance(item, dict):
            pid = str(item.get("id") or "").strip()
            if pid and pid not in existing_by_id:
                existing_by_id[pid] = idx
    changed = 0
    for item in defaults:
        pid = str(item.get("id") or "").strip()
        if not pid:
            continue
        if pid not in existing_by_id:
            existing.append(item)
            existing_by_id[pid] = len(existing) - 1
            changed += 1
        else:
            cur_idx = existing_by_id[pid]
            cur_item = existing[cur_idx]
            if not cur_item.get("userModified"):
                existing[cur_idx] = item
                changed += 1
    if changed or not PRESETS_PATH.is_file():
        write_presets_store(existing)
    return changed


def write_presets_store(presets: list[dict[str, Any]]) -> None:
    """Persist saved theater/schedule presets to disk."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    PRESETS_PATH.write_text(json.dumps(presets, indent=2), encoding="utf-8")


def _extract_template_payload(parsed: Any) -> dict[str, Any]:
    """Extract schedule state object from a wrapped or raw template JSON object."""
    if not isinstance(parsed, dict):
        raise ValueError("Template JSON must be an object.")
    payload = parsed.get("preset") if isinstance(parsed.get("preset"), dict) else parsed
    if not any(k in payload for k in ("header", "footer", "design", "movies")):
        raise ValueError("Template JSON does not look like a CineSchedule template.")
    return payload


def _extract_template_owner(
    parsed: Any,
    filename: str = "",
    payload: dict[str, Any] | None = None,
) -> str:
    if isinstance(parsed, dict):
        explicit = str(parsed.get("owner") or "").strip()
        if explicit:
            return explicit
    theater = str(((payload or {}).get("header") or {}).get("theaterName") or "").strip().lower()
    fname = (filename or "").strip().lower()
    if not theater and isinstance(parsed, dict):
        try:
            inferred_payload = _extract_template_payload(parsed)
            theater = str((inferred_payload.get("header") or {}).get("theaterName") or "").strip().lower()
        except ValueError:
            pass
    for cid, meta in get_cinema_registry().items():
        tokens = {
            cid.lower(),
            str(meta.get("slug") or "").strip().lower(),
            str(meta.get("name") or "").strip().lower(),
        }
        tokens.update(str(s).strip().lower() for s in meta.get("slugs", []))
        tokens.discard("")
        if any(tok in fname or tok in theater for tok in tokens):
            return cid
    return ""


def _sanitize_template_filename(raw_name: str) -> str:
    stem = Path(raw_name.strip()).stem if raw_name.strip() else "template"
    clean_stem = re.sub(r"[^a-zA-Z0-9._-]+", "-", stem).strip(".-") or "template"
    filename = f"{clean_stem}.json"
    if not TEMPLATE_FILENAME_RE.match(filename):
        raise ValueError("Invalid template filename.")
    return filename


def _template_display_name(filename: str, payload: dict[str, Any]) -> str:
    theater = str((payload.get("header") or {}).get("theaterName") or "").strip()
    return theater or Path(filename).stem


def list_templates(owner_scope: str | None = None) -> list[dict[str, Any]]:
    """List valid .json templates in the template/ folder, filtered by owner_scope when scoped."""
    TEMPLATE_DIR.mkdir(parents=True, exist_ok=True)
    entries: list[dict[str, Any]] = []
    for p in TEMPLATE_DIR.iterdir():
        if not p.is_file() or p.suffix.lower() != ".json":
            continue
        try:
            raw = json.loads(p.read_text(encoding="utf-8"))
            payload = _extract_template_payload(raw)
            owner = _extract_template_owner(raw, p.name, payload)
            if owner_scope and owner_scope != "*" and owner != owner_scope:
                continue
            entries.append(
                {
                    "filename": p.name,
                    "name": _template_display_name(p.name, payload),
                    "owner": owner,
                    "sizeBytes": p.stat().st_size,
                }
            )
        except (OSError, json.JSONDecodeError, ValueError):
            continue

    entries.sort(key=lambda item: (0 if item["filename"].lower() == "template.json" else 1, item["filename"].lower()))
    return entries


def load_template_file(filename: str, owner_scope: str | None = None) -> dict[str, Any]:
    """Load and parse a specific template .json file from template/."""
    if not TEMPLATE_FILENAME_RE.match(filename):
        raise ValueError("Invalid template filename.")
    target = (TEMPLATE_DIR / filename).resolve()
    if target.parent != TEMPLATE_DIR.resolve() or not target.is_file():
        raise FileNotFoundError(f"Template '{filename}' not found.")
    raw = json.loads(target.read_text(encoding="utf-8"))
    payload = _extract_template_payload(raw)
    owner = _extract_template_owner(raw, target.name, payload)
    if owner_scope and owner_scope != "*" and owner != owner_scope:
        raise PermissionError("You do not have permission to access this template.")
    return {
        "filename": target.name,
        "name": _template_display_name(target.name, payload),
        "owner": owner,
        "data": payload,
    }


def save_template_file(raw_filename: str, raw_json: Any, owner_scope: str | None = None) -> dict[str, Any]:
    """Validate and store an uploaded/saved .json template directly inside template/."""
    TEMPLATE_DIR.mkdir(parents=True, exist_ok=True)
    filename = _sanitize_template_filename(raw_filename)
    parsed = json.loads(raw_json) if isinstance(raw_json, str) else raw_json
    payload = _extract_template_payload(parsed)
    target = (TEMPLATE_DIR / filename).resolve()
    if target.parent != TEMPLATE_DIR.resolve():
        raise ValueError("Invalid template path.")

    if target.is_file() and owner_scope and owner_scope != "*":
        try:
            existing_raw = json.loads(target.read_text(encoding="utf-8"))
            existing_owner = _extract_template_owner(existing_raw, target.name)
            if existing_owner != owner_scope:
                stem = Path(filename).stem
                filename = _sanitize_template_filename(f"{owner_scope}--{stem}")
                target = (TEMPLATE_DIR / filename).resolve()
        except (OSError, json.JSONDecodeError):
            pass

    wrapped: dict[str, Any] = {
        "app": "CineScheduleStudio",
        "version": 1,
        "preset": payload,
    }
    if owner_scope and owner_scope != "*":
        wrapped["owner"] = owner_scope
    target.write_text(json.dumps(wrapped, indent=2), encoding="utf-8")
    saved_owner = _extract_template_owner(wrapped, filename, payload)
    return {
        "filename": filename,
        "name": _template_display_name(filename, payload),
        "owner": saved_owner,
        "data": payload,
    }


def delete_template_file(filename: str, owner_scope: str | None = None) -> None:
    """Delete a .json template from template/."""
    if not TEMPLATE_FILENAME_RE.match(filename):
        raise ValueError("Invalid template filename.")
    target = (TEMPLATE_DIR / filename).resolve()
    if target.parent != TEMPLATE_DIR.resolve() or not target.is_file():
        raise FileNotFoundError(f"Template '{filename}' not found.")
    if owner_scope and owner_scope != "*":
        try:
            raw = json.loads(target.read_text(encoding="utf-8"))
            if _extract_template_owner(raw, target.name) != owner_scope:
                raise PermissionError("You do not have permission to delete this template.")
        except (OSError, json.JSONDecodeError) as exc:
            raise PermissionError("You do not have permission to delete this template.") from exc
    target.unlink()


def _find_main_template_for_owner(owner: str) -> dict[str, Any] | None:
    """Return the main template entry (preferring <owner>-preset.json) for a cinema owner."""
    candidates = list_templates(owner_scope=owner)
    if not candidates:
        return None
    preferred_name = f"{owner}-preset.json".lower()
    for entry in candidates:
        if entry["filename"].lower() == preferred_name:
            return entry
    return candidates[0]


def _sync_owner_header_footer(
    target_owner: str,
    src_filename: str,
    header_data: dict[str, Any],
    footer_data: dict[str, Any],
    presets: list[dict[str, Any]],
) -> tuple[int, int, int, bool]:
    """Replace only header & footer in other templates and presets belonging to target_owner."""
    updated_templates = 0
    updated_presets = 0
    linked_style_presets = 0
    presets_changed = False

    if TEMPLATE_DIR.is_dir():
        for tpl_path in sorted(TEMPLATE_DIR.iterdir(), key=lambda p: p.name.lower()):
            if not tpl_path.is_file() or tpl_path.suffix.lower() != ".json":
                continue
            if tpl_path.name == src_filename:
                continue
            try:
                raw = json.loads(tpl_path.read_text(encoding="utf-8"))
                payload = _extract_template_payload(raw)
                owner = _extract_template_owner(raw, tpl_path.name, payload)
            except (OSError, json.JSONDecodeError, ValueError):
                continue
            if owner != target_owner:
                continue
            payload["header"] = copy.deepcopy(header_data)
            payload["footer"] = copy.deepcopy(footer_data)
            if isinstance(raw.get("preset"), dict):
                wrapped: dict[str, Any] = dict(raw)
                wrapped["preset"] = payload
            else:
                wrapped = {
                    "app": "CineScheduleStudio",
                    "version": 1,
                    "preset": payload,
                }
            if target_owner:
                wrapped["owner"] = target_owner
            tpl_path.write_text(json.dumps(wrapped, indent=2), encoding="utf-8")
            updated_templates += 1

    for idx, preset in enumerate(presets):
        if not isinstance(preset, dict) or get_preset_owner(preset) != target_owner:
            continue
        data = preset.get("data")
        if not isinstance(data, dict):
            continue
        if data.get("useTemplateHeaderFooter"):
            linked_style_presets += 1
            removed = False
            if "header" in data:
                data.pop("header", None)
                removed = True
            if "footer" in data:
                data.pop("footer", None)
                removed = True
            if removed:
                presets_changed = True
            continue
        next_data = copy.deepcopy(data)
        next_data["header"] = copy.deepcopy(header_data)
        next_data["footer"] = copy.deepcopy(footer_data)
        next_preset = dict(preset)
        next_preset["data"] = next_data
        next_preset["userModified"] = True
        presets[idx] = next_preset
        updated_presets += 1
        presets_changed = True

    return updated_templates, updated_presets, linked_style_presets, presets_changed


def sync_header_footer_from_template(
    owner_scope: str | None = None,
    source_filename: str | None = None,
) -> dict[str, Any]:
    """Copy only header & footer from the cinema main template into its other templates & presets."""
    clean_source = str(source_filename or "").strip()
    sources: list[tuple[str, str, dict[str, Any]]] = []

    if clean_source:
        loaded = load_template_file(clean_source, owner_scope=owner_scope)
        src_owner = loaded.get("owner") or (owner_scope if owner_scope and owner_scope != "*" else "")
        if not src_owner:
            raise ValueError("Could not determine which cinema owns the source template.")
        sources.append((src_owner, loaded["filename"], loaded["data"]))
    elif owner_scope and owner_scope != "*":
        main_meta = _find_main_template_for_owner(owner_scope)
        if not main_meta:
            raise FileNotFoundError(f"No main template found for '{owner_scope}'.")
        loaded = load_template_file(main_meta["filename"], owner_scope=owner_scope)
        sources.append((owner_scope, loaded["filename"], loaded["data"]))
    else:
        for cid in get_cinema_registry():
            main_meta = _find_main_template_for_owner(cid)
            if not main_meta:
                continue
            loaded = load_template_file(main_meta["filename"], owner_scope="*")
            sources.append((cid, loaded["filename"], loaded["data"]))

    if not sources:
        raise FileNotFoundError("No main template found in template/ folder.")

    presets = read_presets_store()
    total_templates = 0
    total_presets = 0
    total_linked = 0
    any_preset_write = False
    synced_sources: list[str] = []

    for target_owner, src_fname, src_data in sources:
        hdr = src_data.get("header")
        ftr = src_data.get("footer")
        if not isinstance(hdr, dict) or not isinstance(ftr, dict):
            continue
        u_tpl, u_pre, linked, pre_changed = _sync_owner_header_footer(
            target_owner,
            src_fname,
            hdr,
            ftr,
            presets,
        )
        total_templates += u_tpl
        total_presets += u_pre
        total_linked += linked
        any_preset_write = any_preset_write or pre_changed
        synced_sources.append(src_fname)

    if any_preset_write:
        write_presets_store(presets)

    return {
        "ok": True,
        "sourceFilenames": synced_sources,
        "updatedTemplates": total_templates,
        "updatedPresets": total_presets,
        "linkedStylePresets": total_linked,
        "templates": list_templates(owner_scope=owner_scope),
        "presets": filter_presets_for_scope(presets, owner_scope),
    }


def get_template_sync_server_url() -> str:
    """Return remote authority URL used to sync templates (empty when acting as server)."""
    explicit = (os.environ.get("TEMPLATE_SYNC_SERVER_URL") or "").strip().rstrip("/")
    if explicit:
        return explicit
    return subscriptions.get_subscription_server_url()


def is_template_sync_client_mode() -> bool:
    """Return True when desktop/Android/local client should pull templates from PythonAnywhere."""
    return bool(get_template_sync_server_url())


def get_sync_encryption_secret() -> str:
    """Return configured AUTH_SECRET used to encrypt/verify remote template & preset saves."""
    return (os.environ.get("AUTH_SECRET") or "").strip()


def is_encrypted_push_client_mode() -> bool:
    """Return True when client can push AUTH_SECRET-encrypted saves to PythonAnywhere."""
    return is_template_sync_client_mode() and bool(get_sync_encryption_secret())


def _derive_sync_keys(secret: str) -> tuple[bytes, bytes]:
    raw_secret = secret.encode("utf-8")
    enc_key = hashlib.sha256(b"CineScheduleSyncEnc:v1:" + raw_secret).digest()
    mac_key = hashlib.sha256(b"CineScheduleSyncMac:v1:" + raw_secret).digest()
    return enc_key, mac_key


def _xor_sha256_ctr(enc_key: bytes, nonce: bytes, data: bytes) -> bytes:
    """Stream XOR transform using SHA-256 counter blocks (pure stdlib, portable to Android/EXE)."""
    if not data:
        return b""
    out = bytearray(len(data))
    total = len(data)
    offset = 0
    counter = 0
    while offset < total:
        block = hashlib.sha256(enc_key + nonce + counter.to_bytes(4, "big")).digest()
        chunk_len = min(32, total - offset)
        for i in range(chunk_len):
            out[offset + i] = data[offset + i] ^ block[i]
        offset += chunk_len
        counter += 1
    return bytes(out)


def encrypt_sync_payload(payload: dict[str, Any], secret: str | None = None) -> dict[str, Any]:
    """Compress, encrypt, and HMAC-authenticate a JSON sync payload using AUTH_SECRET."""
    key_secret = (secret if secret is not None else get_sync_encryption_secret()).strip()
    if not key_secret:
        raise PermissionError("AUTH_SECRET is not configured for encrypted sync.")
    enc_key, mac_key = _derive_sync_keys(key_secret)
    envelope_inner = {
        "ts": int(time.time()),
        "nonceId": secrets.token_hex(8),
        "data": payload,
    }
    compressed = zlib.compress(json.dumps(envelope_inner, separators=(",", ":")).encode("utf-8"), level=6)
    nonce = secrets.token_bytes(16)
    ciphertext = _xor_sha256_ctr(enc_key, nonce, compressed)
    mac = hmac.new(mac_key, b"v1:" + nonce + ciphertext, hashlib.sha256).digest()
    return {
        "v": 1,
        "alg": "sha256-ctr-hmac",
        "nonce": base64.b64encode(nonce).decode("ascii"),
        "ciphertext": base64.b64encode(ciphertext).decode("ascii"),
        "mac": base64.b64encode(mac).decode("ascii"),
    }


def decrypt_sync_payload(
    envelope: dict[str, Any],
    secret: str | None = None,
    max_age_seconds: int = 300,
) -> dict[str, Any]:
    """Verify HMAC, decrypt, decompress, and validate timestamp of an AUTH_SECRET sync envelope."""
    key_secret = (secret if secret is not None else get_sync_encryption_secret()).strip()
    if not key_secret:
        raise PermissionError("Server AUTH_SECRET is not configured.")
    if not isinstance(envelope, dict) or envelope.get("v") != 1 or envelope.get("alg") != "sha256-ctr-hmac":
        raise ValueError("Unsupported encrypted sync envelope.")
    try:
        nonce = base64.b64decode(str(envelope.get("nonce") or ""), validate=True)
        ciphertext = base64.b64decode(str(envelope.get("ciphertext") or ""), validate=True)
        mac = base64.b64decode(str(envelope.get("mac") or ""), validate=True)
    except (ValueError, TypeError) as exc:
        raise ValueError("Invalid base64 fields in encrypted sync envelope.") from exc
    if len(nonce) != 16 or len(mac) != 32:
        raise ValueError("Invalid nonce or signature length in encrypted sync envelope.")

    enc_key, mac_key = _derive_sync_keys(key_secret)
    expected_mac = hmac.new(mac_key, b"v1:" + nonce + ciphertext, hashlib.sha256).digest()
    if not hmac.compare_digest(mac, expected_mac):
        raise PermissionError("Invalid AUTH_SECRET encryption signature.")

    try:
        plain_compressed = _xor_sha256_ctr(enc_key, nonce, ciphertext)
        inner_raw = zlib.decompress(plain_compressed).decode("utf-8")
        inner = json.loads(inner_raw)
    except (zlib.error, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("Could not decode encrypted sync payload.") from exc
    if not isinstance(inner, dict) or not isinstance(inner.get("data"), dict):
        raise ValueError("Malformed decrypted sync payload.")
    try:
        ts_val = int(inner.get("ts") or 0)
    except (TypeError, ValueError) as exc:
        raise ValueError("Missing sync timestamp.") from exc
    if abs(int(time.time()) - ts_val) > max_age_seconds:
        raise ValueError("Encrypted sync payload expired.")
    return inner["data"]


def _upsert_preset_entry(
    entry: dict[str, Any],
    owner_scope: str | None = None,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Insert or update a single preset entry inside PRESETS_PATH with scope validation."""
    pid = str(entry.get("id") or "").strip()
    name = str(entry.get("name") or "").strip()
    payload = entry.get("data")
    if not pid or not name or not isinstance(payload, dict):
        raise ValueError("Preset id, name, and data object are required.")

    presets = read_presets_store()
    existing_idx = next((i for i, p in enumerate(presets) if p.get("id") == pid), None)
    scope = str(owner_scope or "").strip()
    if scope and scope != "*":
        if existing_idx is not None and get_preset_owner(presets[existing_idx]) != scope:
            raise PermissionError("You do not have permission to modify this preset.")
        owner_val = scope
    else:
        owner_val = str(
            entry.get("owner")
            or (presets[existing_idx].get("owner") if existing_idx is not None else "")
            or ""
        ).strip()

    saved_entry: dict[str, Any] = {
        "id": pid,
        "name": name,
        "data": payload,
        "userModified": True,
    }
    if owner_val:
        saved_entry["owner"] = owner_val

    if existing_idx is not None:
        presets[existing_idx] = saved_entry
    else:
        presets.insert(0, saved_entry)
    presets = presets[:100]
    write_presets_store(presets)
    return saved_entry, presets


def _delete_preset_entry(preset_id: str, owner_scope: str | None = None) -> list[dict[str, Any]]:
    all_presets = read_presets_store()
    target = next((p for p in all_presets if p.get("id") == preset_id), None)
    scope = str(owner_scope or "").strip()
    if target is not None and scope and scope != "*":
        if get_preset_owner(target) != scope:
            raise PermissionError("You do not have permission to delete this preset.")
    presets = [p for p in all_presets if p.get("id") != preset_id]
    write_presets_store(presets)
    return presets


def apply_encrypted_sync_push(
    envelope: dict[str, Any],
    secret: str | None = None,
) -> dict[str, Any]:
    """Decrypt and apply a template/preset save action pushed from APK/EXE."""
    payload = decrypt_sync_payload(envelope, secret=secret)
    action = str(payload.get("action") or "").strip()
    scope = str(payload.get("scope") or "*").strip() or "*"
    if scope != "*" and resolve_cinema(scope) is None:
        raise ValueError("Invalid cinema scope in sync payload.")

    if action == "save_template":
        filename = str(payload.get("filename") or "template.json")
        raw_content = payload.get("raw") if "raw" in payload else payload.get("data")
        saved = save_template_file(filename, raw_content, owner_scope=scope)
        return {"ok": True, "action": action, "appliedTemplates": 1, "filename": saved["filename"]}

    if action == "delete_template":
        filename = str(payload.get("filename") or "")
        delete_template_file(filename, owner_scope=scope)
        return {"ok": True, "action": action, "deletedTemplate": filename}

    if action == "save_preset":
        entry = payload.get("preset")
        if not isinstance(entry, dict):
            raise ValueError("Missing preset object in sync payload.")
        saved_entry, _ = _upsert_preset_entry(entry, owner_scope=scope)
        return {"ok": True, "action": action, "appliedPresets": 1, "presetId": saved_entry["id"]}

    if action == "delete_preset":
        preset_id = str(payload.get("presetId") or "").strip()
        if not preset_id:
            raise ValueError("Missing presetId in sync payload.")
        _delete_preset_entry(preset_id, owner_scope=scope)
        return {"ok": True, "action": action, "deletedPresetId": preset_id}

    if action == "sync_header_footer":
        src_fname = str(payload.get("sourceFilename") or "").strip() or None
        res = sync_header_footer_from_template(owner_scope=scope, source_filename=src_fname)
        return {
            "ok": True,
            "action": action,
            "updatedTemplates": res["updatedTemplates"],
            "updatedPresets": res["updatedPresets"],
        }

    if action == "full_push":
        tpls = payload.get("templates") if isinstance(payload.get("templates"), list) else []
        presets_in = payload.get("presets") if isinstance(payload.get("presets"), list) else []
        applied_tpls = 0
        applied_presets = 0
        for t in tpls:
            if isinstance(t, dict) and t.get("filename") and (isinstance(t.get("raw"), dict) or isinstance(t.get("data"), dict)):
                raw_obj = t.get("raw") if isinstance(t.get("raw"), dict) else t.get("data")
                save_template_file(str(t["filename"]), raw_obj, owner_scope=scope)
                applied_tpls += 1
        for p in presets_in:
            if isinstance(p, dict) and p.get("id") and isinstance(p.get("data"), dict):
                _upsert_preset_entry(p, owner_scope=scope)
                applied_presets += 1
        return {
            "ok": True,
            "action": action,
            "appliedTemplates": applied_tpls,
            "appliedPresets": applied_presets,
        }

    raise ValueError(f"Unsupported sync action '{action}'.")


def push_sync_action_to_remote(
    action_payload: dict[str, Any],
    timeout: float = 20.0,
    queue_on_failure: bool = True,
) -> dict[str, Any]:
    """Encrypt a save/delete payload with AUTH_SECRET and push it to PythonAnywhere."""
    if not is_encrypted_push_client_mode():
        return {"attempted": False, "ok": False, "skipped": True}
    base_url = get_template_sync_server_url()
    ok, resp_data, err_msg = _send_encrypted_sync_envelope(base_url, action_payload, timeout=timeout)
    if ok:
        return {"attempted": True, "ok": True, "response": resp_data}
    if queue_on_failure:
        _enqueue_pending_sync(action_payload, err_msg)
    return {"attempted": True, "ok": False, "error": err_msg, "queued": queue_on_failure}


_SYNC_QUEUE_LOCK = threading.Lock()
_LAST_SYNC_STATUS: dict[str, str] = {"lastError": "", "lastSuccessAt": ""}


def _pending_sync_path() -> Path:
    return DATA_DIR / "pending_sync.json"


def _read_pending_sync_queue() -> list[dict[str, Any]]:
    path = _pending_sync_path()
    if not path.is_file():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return [x for x in data if isinstance(x, dict)] if isinstance(data, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def _write_pending_sync_queue(items: list[dict[str, Any]]) -> None:
    path = _pending_sync_path()
    if not items:
        if path.is_file():
            try:
                path.unlink()
            except OSError:
                pass
        return
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(items, indent=2), encoding="utf-8")


def _pending_sync_dedupe_key(action_payload: dict[str, Any]) -> str:
    act = str(action_payload.get("action") or "")
    scope = str(action_payload.get("scope") or "*")
    if act in ("save_template", "delete_template"):
        return f"tpl:{scope}:{action_payload.get('filename') or ''}"
    if act in ("save_preset", "delete_preset"):
        pid = (action_payload.get("preset") or {}).get("id") or action_payload.get("presetId") or ""
        return f"preset:{scope}:{pid}"
    return f"{act}:{scope}:{action_payload.get('sourceFilename') or ''}"


def _enqueue_pending_sync(action_payload: dict[str, Any], error_msg: str) -> None:
    with _SYNC_QUEUE_LOCK:
        items = _read_pending_sync_queue()
        key = _pending_sync_dedupe_key(action_payload)
        items = [it for it in items if _pending_sync_dedupe_key(it.get("payload") or {}) != key]
        items.append(
            {
                "payload": action_payload,
                "queuedAt": datetime.now(timezone.utc).isoformat(),
                "lastError": error_msg,
            }
        )
        _write_pending_sync_queue(items[-100:])


def _send_encrypted_sync_envelope(
    base_url: str,
    action_payload: dict[str, Any],
    timeout: float = 20.0,
) -> tuple[bool, dict[str, Any], str]:
    try:
        envelope = encrypt_sync_payload(action_payload)
        req = urllib.request.Request(
            f"{base_url}/api/sync/templates/push",
            data=json.dumps(envelope).encode("utf-8"),
            headers={"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "CineScheduleStudio/1.0"},
            method="POST",
        )
        with subscriptions._urlopen_with_cert(req, timeout=timeout) as resp:
            resp_data = json.loads(resp.read().decode("utf-8"))
        _LAST_SYNC_STATUS["lastError"] = ""
        _LAST_SYNC_STATUS["lastSuccessAt"] = datetime.now(timezone.utc).isoformat()
        return True, resp_data, ""
    except urllib.error.HTTPError as exc:
        err_msg = f"HTTP {exc.code}"
        try:
            err_body = json.loads(exc.read().decode("utf-8"))
            if err_body.get("error"):
                err_msg = str(err_body["error"])
        except Exception:
            pass
        _LAST_SYNC_STATUS["lastError"] = err_msg
        return False, {}, err_msg
    except (urllib.error.URLError, TimeoutError, OSError, PermissionError, ValueError) as exc:
        err_msg = str(exc)
        _LAST_SYNC_STATUS["lastError"] = err_msg
        return False, {}, err_msg


def flush_pending_sync_pushes(timeout: float = 20.0) -> dict[str, Any]:
    """Flush any queued local saves up to PythonAnywhere before pulling remote state."""
    if not is_encrypted_push_client_mode():
        return {"flushed": 0, "remaining": len(_read_pending_sync_queue())}
    base_url = get_template_sync_server_url()
    with _SYNC_QUEUE_LOCK:
        queue = _read_pending_sync_queue()
        if not queue:
            return {"flushed": 0, "remaining": 0}
        flushed = 0
        remaining: list[dict[str, Any]] = []
        for idx, item in enumerate(queue):
            payload = item.get("payload")
            if not isinstance(payload, dict):
                continue
            ok, _, err_msg = _send_encrypted_sync_envelope(base_url, payload, timeout=timeout)
            if ok:
                flushed += 1
            else:
                item["lastError"] = err_msg
                remaining.append(item)
                remaining.extend(queue[idx + 1 :])
                break
        _write_pending_sync_queue(remaining)
        return {"flushed": flushed, "remaining": len(remaining)}


def push_all_local_to_remote_server(
    owner_scope: str | None = None,
    timeout: float = 25.0,
) -> dict[str, Any]:
    """Encrypt and push all visible local templates & user-modified presets to PythonAnywhere."""
    if not is_template_sync_client_mode():
        return {"ok": False, "error": "Remote sync URL is not configured."}
    if not get_sync_encryption_secret():
        return {"ok": False, "error": "AUTH_SECRET is not configured for encrypted sync."}
    flush_pending_sync_pushes(timeout=timeout)
    scope = str(owner_scope or "*").strip() or "*"
    exported_tpls = export_public_templates(cinema_filter=None if scope == "*" else scope)["templates"]
    visible_presets = filter_presets_for_scope(read_presets_store(), scope)
    push_presets = [p for p in visible_presets if p.get("userModified")]

    applied_tpls = 0
    for t in exported_tpls:
        res = push_sync_action_to_remote(
            {
                "action": "save_template",
                "scope": scope,
                "filename": t["filename"],
                "raw": t["raw"],
            },
            timeout=timeout,
            queue_on_failure=False,
        )
        if not res.get("ok"):
            raise RuntimeError(res.get("error") or f"Failed to push template {t['filename']} to server.")
        applied_tpls += 1

    applied_presets = 0
    if push_presets:
        res_p = push_sync_action_to_remote(
            {
                "action": "full_push",
                "scope": scope,
                "templates": [],
                "presets": push_presets,
            },
            timeout=timeout,
            queue_on_failure=False,
        )
        if not res_p.get("ok"):
            raise RuntimeError(res_p.get("error") or "Failed to push presets to server.")
        applied_presets = int((res_p.get("response") or {}).get("appliedPresets", len(push_presets)))

    with _SYNC_QUEUE_LOCK:
        _write_pending_sync_queue([])

    return {
        "ok": True,
        "serverUrl": get_template_sync_server_url(),
        "appliedTemplates": applied_tpls,
        "appliedPresets": applied_presets,
    }


def export_public_presets(cinema_filter: str | None = None) -> dict[str, Any]:
    """Return public presets JSON list from PRESETS_PATH without authentication."""
    presets = read_presets_store()
    resolved_scope = "*"
    if cinema_filter and str(cinema_filter).strip() and str(cinema_filter).strip() != "*":
        meta = resolve_cinema(str(cinema_filter).strip())
        resolved_scope = meta["id"] if meta else str(cinema_filter).strip().lower()
    visible = filter_presets_for_scope(presets, resolved_scope)
    return {
        "ok": True,
        "count": len(visible),
        "syncedAt": datetime.now(timezone.utc).isoformat(),
        "presets": visible,
    }


def export_public_templates(
    cinema_filter: str | None = None,
    filename: str | None = None,
    include_presets: bool = False,
) -> dict[str, Any]:
    """Return public JSON template payload(s) from TEMPLATE_DIR without authentication."""
    TEMPLATE_DIR.mkdir(parents=True, exist_ok=True)
    clean_file = str(filename or "").strip()
    if clean_file:
        if not TEMPLATE_FILENAME_RE.match(clean_file):
            raise ValueError("Invalid template filename.")
        target = (TEMPLATE_DIR / clean_file).resolve()
        if target.parent != TEMPLATE_DIR.resolve() or not target.is_file():
            raise FileNotFoundError(f"Template '{clean_file}' not found.")
        raw_text = target.read_text(encoding="utf-8")
        raw_obj = json.loads(raw_text)
        payload = _extract_template_payload(raw_obj)
        owner = _extract_template_owner(raw_obj, target.name, payload)
        return {
            "ok": True,
            "template": {
                "filename": target.name,
                "name": _template_display_name(target.name, payload),
                "owner": owner,
                "sha256": hashlib.sha256(raw_text.encode("utf-8")).hexdigest(),
                "sizeBytes": target.stat().st_size,
                "raw": raw_obj,
            },
        }

    resolved_owner = ""
    if cinema_filter and str(cinema_filter).strip() and str(cinema_filter).strip() != "*":
        meta = resolve_cinema(str(cinema_filter).strip())
        resolved_owner = meta["id"] if meta else str(cinema_filter).strip().lower()

    entries: list[dict[str, Any]] = []
    for p in sorted(TEMPLATE_DIR.iterdir(), key=lambda x: x.name.lower()):
        if not p.is_file() or p.suffix.lower() != ".json":
            continue
        try:
            raw_text = p.read_text(encoding="utf-8")
            raw_obj = json.loads(raw_text)
            payload = _extract_template_payload(raw_obj)
            owner = _extract_template_owner(raw_obj, p.name, payload)
        except (OSError, json.JSONDecodeError, ValueError):
            continue
        if resolved_owner and owner != resolved_owner:
            continue
        entries.append(
            {
                "filename": p.name,
                "name": _template_display_name(p.name, payload),
                "owner": owner,
                "sha256": hashlib.sha256(raw_text.encode("utf-8")).hexdigest(),
                "sizeBytes": p.stat().st_size,
                "raw": raw_obj,
            }
        )

    res: dict[str, Any] = {
        "ok": True,
        "count": len(entries),
        "syncedAt": datetime.now(timezone.utc).isoformat(),
        "templates": entries,
    }
    if include_presets:
        res["presets"] = export_public_presets(cinema_filter=cinema_filter)["presets"]
    return res


def _merge_remote_presets_into_store(
    remote_presets: list[Any],
    owner_scope: str | None = None,
    protected_ids: set[str] | None = None,
) -> tuple[int, int, list[dict[str, Any]]]:
    """Merge presets pulled from PythonAnywhere into local PRESETS_PATH."""
    local_presets = read_presets_store()
    protected = protected_ids or set()
    default_by_id = {
        str(item.get("id") or "").strip(): item
        for item in read_default_presets()
        if isinstance(item, dict) and str(item.get("id") or "").strip()
    }
    local_idx_by_id: dict[str, int] = {}
    for idx, item in enumerate(local_presets):
        if isinstance(item, dict):
            pid = str(item.get("id") or "").strip()
            if pid and pid not in local_idx_by_id:
                local_idx_by_id[pid] = idx

    updated_count = 0
    unchanged_count = 0
    changed = False

    for remote_item in remote_presets:
        if not isinstance(remote_item, dict):
            continue
        pid = str(remote_item.get("id") or "").strip()
        if not pid or not isinstance(remote_item.get("data"), dict):
            continue
        if pid in protected:
            unchanged_count += 1
            continue
        owner = get_preset_owner(remote_item)
        if owner_scope and owner_scope != "*" and owner != owner_scope:
            continue

        candidate = copy.deepcopy(remote_item)
        default_match = default_by_id.get(pid)
        if default_match is not None and candidate.get("data") != default_match.get("data"):
            candidate["userModified"] = True

        if pid in local_idx_by_id:
            cur_idx = local_idx_by_id[pid]
            if local_presets[cur_idx] == candidate:
                unchanged_count += 1
            else:
                local_presets[cur_idx] = candidate
                updated_count += 1
                changed = True
        else:
            local_presets.insert(0, candidate)
            local_idx_by_id = {
                str(it.get("id") or "").strip(): i
                for i, it in enumerate(local_presets)
                if isinstance(it, dict) and str(it.get("id") or "").strip()
            }
            updated_count += 1
            changed = True

    if changed:
        write_presets_store(local_presets[:100])
        local_presets = read_presets_store()

    return updated_count, unchanged_count, filter_presets_for_scope(local_presets, owner_scope)


def sync_templates_from_remote_server(
    owner_scope: str | None = None,
    timeout: float = 12.0,
) -> dict[str, Any]:
    """Flush queued local saves first, then pull templates & presets from PythonAnywhere."""
    base_url = get_template_sync_server_url()
    if not base_url:
        return {
            "ok": False,
            "skipped": True,
            "error": "Remote template sync server URL is not configured.",
            "updatedCount": 0,
            "updatedFiles": [],
            "unchangedCount": 0,
            "updatedPresetsCount": 0,
            "unchangedPresetsCount": 0,
            "flushedPendingCount": 0,
            "templates": list_templates(owner_scope=owner_scope),
            "presets": filter_presets_for_scope(read_presets_store(), owner_scope),
        }

    flush_res = flush_pending_sync_pushes(timeout=max(timeout, 20.0))
    pending_after_flush = _read_pending_sync_queue()
    protected_tpls: set[str] = set()
    protected_presets: set[str] = set()
    for it in pending_after_flush:
        pl = it.get("payload") or {}
        if pl.get("filename"):
            protected_tpls.add(str(pl["filename"]))
        pid = (pl.get("preset") or {}).get("id") or pl.get("presetId")
        if pid:
            protected_presets.add(str(pid))

    qs: dict[str, str] = {"includePresets": "1"}
    if owner_scope and owner_scope != "*":
        qs["cinema"] = owner_scope
    url = f"{base_url}/api/public/templates?{urllib.parse.urlencode(qs)}"

    req = urllib.request.Request(
        url,
        headers={"Accept": "application/json", "User-Agent": "CineScheduleStudio/1.0"},
        method="GET",
    )
    with subscriptions._urlopen_with_cert(req, timeout=timeout) as resp:
        remote_data = json.loads(resp.read().decode("utf-8"))

    remote_list = remote_data.get("templates") if isinstance(remote_data, dict) else None
    if not isinstance(remote_list, list):
        raise ValueError("Remote server returned invalid templates payload.")

    TEMPLATE_DIR.mkdir(parents=True, exist_ok=True)
    updated_files: list[str] = []
    unchanged_count = 0

    for item in remote_list:
        if not isinstance(item, dict):
            continue
        fname = str(item.get("filename") or "").strip()
        if not fname or not TEMPLATE_FILENAME_RE.match(fname):
            continue
        if fname in protected_tpls:
            unchanged_count += 1
            continue
        raw_obj = item.get("raw") if isinstance(item.get("raw"), dict) else item.get("data")
        if not isinstance(raw_obj, dict):
            continue
        try:
            payload = _extract_template_payload(raw_obj)
        except ValueError:
            continue
        owner = str(item.get("owner") or "").strip() or _extract_template_owner(raw_obj, fname, payload)
        if owner_scope and owner_scope != "*" and owner != owner_scope:
            continue

        if isinstance(raw_obj.get("preset"), dict):
            wrapped = dict(raw_obj)
            if owner and not wrapped.get("owner"):
                wrapped["owner"] = owner
        else:
            wrapped = {
                "app": "CineScheduleStudio",
                "version": 1,
                "preset": payload,
            }
            if owner:
                wrapped["owner"] = owner

        target = (TEMPLATE_DIR / fname).resolve()
        if target.parent != TEMPLATE_DIR.resolve():
            continue

        next_text = json.dumps(wrapped, indent=2)
        if target.is_file():
            try:
                cur_obj = json.loads(target.read_text(encoding="utf-8"))
                if cur_obj == wrapped:
                    unchanged_count += 1
                    continue
            except (OSError, json.JSONDecodeError):
                pass
        target.write_text(next_text, encoding="utf-8")
        updated_files.append(fname)

    remote_presets = remote_data.get("presets") if isinstance(remote_data, dict) else None
    if not isinstance(remote_presets, list):
        try:
            p_url = f"{base_url}/api/public/presets"
            if owner_scope and owner_scope != "*":
                p_url = f"{p_url}?{urllib.parse.urlencode({'cinema': owner_scope})}"
            p_req = urllib.request.Request(
                p_url,
                headers={"Accept": "application/json", "User-Agent": "CineScheduleStudio/1.0"},
                method="GET",
            )
            with subscriptions._urlopen_with_cert(p_req, timeout=timeout) as p_resp:
                p_data = json.loads(p_resp.read().decode("utf-8"))
                if isinstance(p_data, dict) and isinstance(p_data.get("presets"), list):
                    remote_presets = p_data["presets"]
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, OSError, ValueError):
            remote_presets = None

    if isinstance(remote_presets, list):
        upd_presets, unch_presets, visible_presets = _merge_remote_presets_into_store(
            remote_presets,
            owner_scope=owner_scope,
            protected_ids=protected_presets,
        )
    else:
        upd_presets, unch_presets = 0, 0
        visible_presets = filter_presets_for_scope(read_presets_store(), owner_scope)

    return {
        "ok": True,
        "serverUrl": base_url,
        "updatedCount": len(updated_files),
        "updatedFiles": updated_files,
        "unchangedCount": unchanged_count,
        "updatedPresetsCount": upd_presets,
        "unchangedPresetsCount": unch_presets,
        "flushedPendingCount": flush_res.get("flushed", 0),
        "pendingSyncCount": flush_res.get("remaining", 0),
        "templates": list_templates(owner_scope=owner_scope),
        "presets": visible_presets,
    }


def _json_response(
    payload: Any,
    status: int = HTTPStatus.OK,
    extra_headers: list[tuple[str, str]] | None = None,
) -> tuple[int, list[tuple[str, str]], bytes]:
    body = json.dumps(payload).encode("utf-8")
    headers = [
        ("Content-Type", "application/json; charset=utf-8"),
        ("Content-Length", str(len(body))),
        ("Cache-Control", "no-store"),
    ]
    if extra_headers:
        headers.extend(extra_headers)
    return int(status), headers, body


def _bytes_response(
    data: bytes,
    content_type: str,
    status: int = HTTPStatus.OK,
    cache_control: str = "no-cache",
) -> tuple[int, list[tuple[str, str]], bytes]:
    headers = [
        ("Content-Type", content_type),
        ("Content-Length", str(len(data))),
        ("Cache-Control", cache_control),
    ]
    return int(status), headers, data


def _public_cinema_meta(meta: dict[str, Any] | None) -> dict[str, str] | None:
    if not meta:
        return None
    return {
        "id": str(meta.get("id") or ""),
        "name": str(meta.get("name") or ""),
        "subtitle": str(meta.get("subtitle") or ""),
        "slug": str(meta.get("slug") or meta.get("id") or ""),
    }


def get_cinema_subscription_status(cinema_id: str, force_refresh: bool = False) -> dict[str, Any]:
    """Return active subscription state for cinema_id (live-checked from PythonAnywhere in remote mode)."""
    meta = resolve_cinema(cinema_id)
    cid = meta["id"] if meta else cinema_id
    cname = str((meta or {}).get("name") or cid)
    if subscriptions.is_remote_client_mode():
        return subscriptions.fetch_remote_subscription_status(cid, cname, force_refresh=force_refresh)
    return subscriptions.evaluate_subscription(cid, cname, SUBSCRIPTIONS_PATH)


def list_all_cinema_subscriptions() -> list[dict[str, Any]]:
    """List subscription statuses for every configured cinema (authority server only)."""
    items: list[dict[str, Any]] = []
    for cid, meta in get_cinema_registry().items():
        items.append(subscriptions.evaluate_subscription(cid, str(meta.get("name") or cid), SUBSCRIPTIONS_PATH))
    return items


def _build_auth_unlock_payload(
    password_required: bool,
    scope: str,
    cinema_meta: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Assemble consistent login/unlock payload including subscription state."""
    is_remote = subscriptions.is_remote_client_mode()
    payload: dict[str, Any] = {
        "ok": True,
        "authenticated": True,
        "passwordRequired": password_required,
        "scope": scope,
        "isRemoteSubscriptionClient": is_remote,
        "subscriptionEnforced": subscriptions.is_subscription_enforced(),
    }
    if cinema_meta is not None:
        payload["cinema"] = _public_cinema_meta(cinema_meta)
    if scope == "*":
        payload["subscription"] = {
            "enforced": False,
            "unlocked": True,
            "isMaster": True,
            "authorityMode": not is_remote,
        }
    else:
        payload["subscription"] = get_cinema_subscription_status(scope, force_refresh=True)
    return payload


def _serve_cinema_index(cinema_meta: dict[str, Any]) -> tuple[int, list[tuple[str, str]], bytes]:
    target = (STATIC_DIR / "index.html").resolve()
    if not target.is_file():
        return _json_response({"error": "File not found"}, HTTPStatus.NOT_FOUND)
    html = target.read_text(encoding="utf-8")
    ctx_json = json.dumps(_public_cinema_meta(cinema_meta)).replace("</", "<\\/")
    injection = f"<script>window.__CINEMA_CONTEXT__ = {ctx_json};</script>\n</head>"
    if "</head>" in html:
        html = html.replace("</head>", injection, 1)
    else:
        html = f"<script>window.__CINEMA_CONTEXT__ = {ctx_json};</script>\n{html}"
    return _bytes_response(html.encode("utf-8"), "text/html; charset=utf-8", cache_control="no-cache")


def _serve_static_file(rel_path: str) -> tuple[int, list[tuple[str, str]], bytes]:
    clean_rel = rel_path.lstrip("/") or "index.html"
    target = (STATIC_DIR / clean_rel).resolve()
    if not str(target).startswith(str(STATIC_DIR.resolve())) or not target.is_file():
        return _json_response({"error": "File not found"}, HTTPStatus.NOT_FOUND)

    content_type, _ = mimetypes.guess_type(str(target))
    if not content_type:
        content_type = "application/octet-stream"
    if content_type.startswith("text/") or content_type == "application/javascript":
        content_type = f"{content_type}; charset=utf-8"

    return _bytes_response(target.read_bytes(), content_type, cache_control="no-cache")


def _parse_json_body(raw_body: bytes) -> dict[str, Any]:
    if not raw_body or len(raw_body) > MAX_REQUEST_BODY_BYTES:
        raise ValueError("Invalid request body size.")
    data = json.loads(raw_body.decode("utf-8"))
    if not isinstance(data, dict):
        raise ValueError("Expected JSON object.")
    return data


def _get_header(headers: dict[str, str], name: str) -> str | None:
    target = name.lower()
    for k, v in headers.items():
        if k.lower() == target:
            return v
    return None


def dispatch_request(
    method: str,
    path: str,
    query_string: str = "",
    headers: dict[str, str] | None = None,
    raw_body: bytes = b"",
) -> tuple[int, list[tuple[str, str]], bytes]:
    """Route an HTTP request and return (status_code, headers, body_bytes)."""
    req_headers = headers or {}
    query = urllib.parse.parse_qs(query_string)
    upper_method = method.upper()
    requested_cinema = (query.get("cinema") or [""])[0].strip() or _get_header(req_headers, "X-Cinema-Scope")

    if upper_method == "GET":
        if path == "/":
            return _serve_static_file("index.html")
        if path in ("/admin/subscriptions", "/subscriptions"):
            return _serve_static_file("subscriptions.html")
        if path.startswith("/static/"):
            return _serve_static_file(path[len("/static/") :])

        cinema_route_meta = resolve_cinema(path)
        if cinema_route_meta is not None:
            return _serve_cinema_index(cinema_route_meta)

        if path == "/api/health":
            return _json_response({"status": "ok"})

        if path == "/api/public/templates":
            cinema_filter = (query.get("cinema") or query.get("owner") or [""])[0].strip() or None
            file_filter = (query.get("filename") or [""])[0].strip() or None
            want_raw = str((query.get("raw") or [""])[0]).strip().lower() in ("1", "true", "yes")
            want_presets = str((query.get("includePresets") or [""])[0]).strip().lower() in ("1", "true", "yes")
            try:
                exported = export_public_templates(
                    cinema_filter=cinema_filter,
                    filename=file_filter,
                    include_presets=want_presets,
                )
                if file_filter and want_raw:
                    return _json_response(exported["template"]["raw"])
                return _json_response(exported)
            except FileNotFoundError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.NOT_FOUND)
            except (ValueError, json.JSONDecodeError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        if path == "/api/public/presets":
            cinema_filter = (query.get("cinema") or query.get("owner") or [""])[0].strip() or None
            return _json_response(export_public_presets(cinema_filter=cinema_filter))

        pub_tpl_match = re.match(r"^/api/public/templates/([^/]+)$", path)
        if pub_tpl_match:
            filename = urllib.parse.unquote(pub_tpl_match.group(1))
            want_raw = str((query.get("raw") or [""])[0]).strip().lower() in ("1", "true", "yes")
            try:
                exported = export_public_templates(filename=filename)
                if want_raw:
                    return _json_response(exported["template"]["raw"])
                return _json_response(exported["template"])
            except FileNotFoundError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.NOT_FOUND)
            except (ValueError, json.JSONDecodeError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        if path == "/api/auth/status":
            pw_required, authenticated, active_scope, cinema_meta = resolve_request_auth(
                req_headers,
                requested_cinema=requested_cinema,
            )
            payload: dict[str, Any] = {
                "passwordRequired": pw_required,
                "authenticated": authenticated,
            }
            if cinema_meta is not None:
                payload["cinema"] = _public_cinema_meta(cinema_meta)
            if authenticated:
                payload["isRemoteSubscriptionClient"] = subscriptions.is_remote_client_mode()
                payload["subscriptionEnforced"] = subscriptions.is_subscription_enforced()
            if authenticated and active_scope:
                payload["scope"] = active_scope
                if active_scope != "*":
                    payload["subscription"] = get_cinema_subscription_status(active_scope, force_refresh=True)
                else:
                    payload["subscription"] = {
                        "enforced": False,
                        "unlocked": True,
                        "isMaster": True,
                        "authorityMode": not subscriptions.is_remote_client_mode(),
                    }
            return _json_response(payload)

        if path == "/api/subscription/status":
            pw_required, authenticated, active_scope, cinema_meta = resolve_request_auth(
                req_headers,
                requested_cinema=requested_cinema,
            )
            target_cid = (
                (cinema_meta["id"] if cinema_meta else "")
                or (active_scope if active_scope and active_scope != "*" else "")
                or str((query.get("cinema") or [""])[0]).strip()
            )
            resolved_target = resolve_cinema(target_cid) if target_cid else None
            if resolved_target is None:
                return _json_response({"error": "Cinema identifier is required."}, HTTPStatus.BAD_REQUEST)
            cid = resolved_target["id"]
            sync_ok = (not subscriptions.is_remote_client_mode()) and subscriptions.verify_sync_request_headers(
                cid,
                _get_header(req_headers, "X-Subscription-Timestamp"),
                _get_header(req_headers, "X-Subscription-Signature"),
            )
            user_ok = authenticated and active_scope in (cid, "*")
            if not user_ok and not sync_ok:
                return _json_response({"error": "Unauthorized subscription status check."}, HTTPStatus.UNAUTHORIZED)
            force = str((query.get("refresh") or [""])[0]).strip() in ("1", "true", "yes")
            return _json_response({"subscription": get_cinema_subscription_status(cid, force_refresh=force)})

    if upper_method == "POST":
        if path == "/api/auth/login":
            try:
                body = _parse_json_body(raw_body) if raw_body else {}
            except (ValueError, json.JSONDecodeError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

            login_cinema = str(body.get("cinema") or requested_cinema or "").strip() or None
            if login_cinema:
                cinema_meta = resolve_cinema(login_cinema)
                if cinema_meta is None:
                    return _json_response({"ok": False, "error": "Unknown cinema endpoint."}, HTTPStatus.NOT_FOUND)
                cid = cinema_meta["id"]
                expected = get_cinema_password(cid)
                if not expected:
                    return _json_response(_build_auth_unlock_payload(False, cid, cinema_meta))
                submitted = str(body.get("password") or "")
                if not hmac.compare_digest(submitted.encode("utf-8"), expected.encode("utf-8")):
                    return _json_response({"ok": False, "error": "Incorrect password."}, HTTPStatus.UNAUTHORIZED)
                token = _issue_session_token(expected, scope=cid)
                return _json_response(
                    _build_auth_unlock_payload(True, cid, cinema_meta),
                    HTTPStatus.OK,
                    extra_headers=[_session_cookie_header(token, SESSION_TTL_SECONDS, _session_cookie_name(cid))],
                )

            master_pw = get_effective_app_password()
            any_cinema_pw = has_any_cinema_password()
            if not master_pw and not any_cinema_pw:
                return _json_response(_build_auth_unlock_payload(False, "*"))

            submitted = str(body.get("password") or "")
            if master_pw and hmac.compare_digest(submitted.encode("utf-8"), master_pw.encode("utf-8")):
                token = _issue_session_token(master_pw, scope="*")
                return _json_response(
                    _build_auth_unlock_payload(True, "*"),
                    HTTPStatus.OK,
                    extra_headers=[_session_cookie_header(token, SESSION_TTL_SECONDS, SESSION_COOKIE_NAME)],
                )

            for cid, meta in get_cinema_registry().items():
                cpw = get_cinema_password(cid)
                if cpw and hmac.compare_digest(submitted.encode("utf-8"), cpw.encode("utf-8")):
                    token = _issue_session_token(cpw, scope=cid)
                    return _json_response(
                        _build_auth_unlock_payload(True, cid, meta),
                        HTTPStatus.OK,
                        extra_headers=[_session_cookie_header(token, SESSION_TTL_SECONDS, SESSION_COOKIE_NAME)],
                    )

            return _json_response({"ok": False, "error": "Incorrect password."}, HTTPStatus.UNAUTHORIZED)

        if path == "/api/auth/logout":
            cinema_meta = resolve_cinema(requested_cinema) if requested_cinema else None
            cookie_name = _session_cookie_name(cinema_meta["id"] if cinema_meta else None)
            return _json_response(
                {"ok": True, "authenticated": False},
                HTTPStatus.OK,
                extra_headers=[_session_cookie_header("", 0, cookie_name)],
            )

        if path == "/api/sync/templates/push":
            if is_template_sync_client_mode():
                return _json_response(
                    {"error": "Sync push endpoint is only active on the authority server."},
                    HTTPStatus.FORBIDDEN,
                )
            try:
                envelope = _parse_json_body(raw_body)
                result = apply_encrypted_sync_push(envelope)
                return _json_response(result)
            except PermissionError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.UNAUTHORIZED)
            except FileNotFoundError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.NOT_FOUND)
            except (ValueError, json.JSONDecodeError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

    if path.startswith("/api/"):
        _, authenticated, active_scope, _ = resolve_request_auth(req_headers, requested_cinema=requested_cinema)
        if not authenticated and path in ("/api/tmdb/image", "/api/ticketnew/image"):
            for cid in get_cinema_registry():
                _, cinema_auth, _, _ = resolve_request_auth(req_headers, requested_cinema=cid)
                if cinema_auth:
                    authenticated = True
                    active_scope = cid
                    break
        if not authenticated:
            return _json_response({"error": "Authentication required", "code": "AUTH_REQUIRED"}, HTTPStatus.UNAUTHORIZED)
        if active_scope and active_scope != "*" and not path.startswith("/api/subscription/"):
            sub_status = get_cinema_subscription_status(active_scope, force_refresh=False)
            if sub_status.get("enforced") and not sub_status.get("unlocked"):
                return _json_response(
                    {
                        "error": sub_status.get("error") or "Subscription inactive or expired for this cinema.",
                        "code": "SUBSCRIPTION_REQUIRED",
                        "subscription": sub_status,
                    },
                    HTTPStatus.PAYMENT_REQUIRED,
                )
    else:
        active_scope = "*"

    if upper_method == "GET":

        if path == "/api/subscription/admin/list":
            if active_scope != "*" or subscriptions.is_remote_client_mode():
                return _json_response(
                    {"error": "Admin subscription controls are only available to master login on the authority server."},
                    HTTPStatus.FORBIDDEN,
                )
            json_data = subscriptions.export_synced_subscriptions_json(get_cinema_registry(), SUBSCRIPTIONS_PATH)
            default_price, default_days, default_trial_days = subscriptions.get_default_plan_config()
            upi_vpa, upi_payee, wa_number = subscriptions.get_payment_contact_config()
            return _json_response(
                {
                    "enforced": subscriptions.is_subscription_enforced(),
                    "subscriptions": list_all_cinema_subscriptions(),
                    "rawJson": json_data,
                    "defaults": {
                        "priceInr": default_price,
                        "planDays": default_days,
                        "trialDays": default_trial_days,
                        "upiVpa": upi_vpa,
                        "upiPayeeName": upi_payee,
                        "whatsappNumber": wa_number,
                    },
                }
            )

        if path == "/api/subscription/admin/json":
            if active_scope != "*" or subscriptions.is_remote_client_mode():
                return _json_response(
                    {"error": "Admin subscription controls are only available to master login on the authority server."},
                    HTTPStatus.FORBIDDEN,
                )
            return _json_response(subscriptions.export_synced_subscriptions_json(get_cinema_registry(), SUBSCRIPTIONS_PATH))

        if path == "/api/subscription/admin/qr":
            if active_scope != "*":
                return _json_response({"error": "Master access required."}, HTTPStatus.FORBIDDEN)
            qr_text = str((query.get("text") or [""])[0]).strip()
            try:
                return _json_response(subscriptions.build_qr_matrix(qr_text))
            except ValueError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        if path == "/api/config":
            server_key = os.environ.get("TMDB_API_KEY") or os.environ.get("TMDB_READ_ACCESS_TOKEN") or ""
            return _json_response(
                {
                    "hasServerKey": bool(server_key.strip()),
                    "keySource": "env" if server_key.strip() else "none",
                    "templateSyncEnabled": is_template_sync_client_mode(),
                    "templateSyncUrl": get_template_sync_server_url(),
                    "encryptedPushEnabled": is_encrypted_push_client_mode(),
                    "pendingSyncCount": len(_read_pending_sync_queue()),
                    "lastSyncError": _LAST_SYNC_STATUS.get("lastError", ""),
                    "lastSyncSuccessAt": _LAST_SYNC_STATUS.get("lastSuccessAt", ""),
                }
            )

        if path == "/api/tmdb/search":
            q = (query.get("query") or [""])[0].strip()
            page = (query.get("page") or ["1"])[0]
            if not q:
                return _json_response({"results": [], "totalResults": 0})
            req_tmdb_key = _get_header(req_headers, "X-TMDB-Key")
            try:
                data = _call_tmdb_with_fallback(
                    req_tmdb_key,
                    lambda k: tmdb_request(
                        "/search/movie",
                        k,
                        {"query": q, "page": page, "include_adult": "false", "language": "en-US"},
                    ),
                )
                results = [normalize_movie_summary(item) for item in data.get("results", [])]
                return _json_response(
                    {
                        "results": results,
                        "page": data.get("page", 1),
                        "totalPages": data.get("total_pages", 1),
                        "totalResults": data.get("total_results", len(results)),
                    }
                )
            except PermissionError as exc:
                return _json_response({"error": str(exc), "code": "NO_API_KEY"}, HTTPStatus.UNAUTHORIZED)
            except (RuntimeError, ConnectionError) as exc:
                return _json_response(_tmdb_error_payload(exc), HTTPStatus.BAD_GATEWAY)

        if path == "/api/tmdb/now-playing":
            page = (query.get("page") or ["1"])[0]
            req_tmdb_key = _get_header(req_headers, "X-TMDB-Key")
            try:
                data = _call_tmdb_with_fallback(
                    req_tmdb_key,
                    lambda k: tmdb_request(
                        "/movie/now_playing",
                        k,
                        {"page": page, "language": "en-US"},
                    ),
                )
                results = [normalize_movie_summary(item) for item in data.get("results", [])]
                return _json_response({"results": results})
            except PermissionError as exc:
                return _json_response({"error": str(exc), "code": "NO_API_KEY"}, HTTPStatus.UNAUTHORIZED)
            except (RuntimeError, ConnectionError) as exc:
                return _json_response(_tmdb_error_payload(exc), HTTPStatus.BAD_GATEWAY)

        movie_match = re.match(r"^/api/tmdb/movie/(\d+)$", path)
        if movie_match:
            movie_id = movie_match.group(1)
            req_tmdb_key = _get_header(req_headers, "X-TMDB-Key")
            try:
                payload = _call_tmdb_with_fallback(
                    req_tmdb_key,
                    lambda k: fetch_tmdb_movie_details_payload(movie_id, k),
                )
                return _json_response(payload)
            except PermissionError as exc:
                return _json_response({"error": str(exc), "code": "NO_API_KEY"}, HTTPStatus.UNAUTHORIZED)
            except (RuntimeError, ConnectionError) as exc:
                return _json_response(_tmdb_error_payload(exc), HTTPStatus.BAD_GATEWAY)

        if path == "/api/tmdb/image":
            img_path = (query.get("path") or [""])[0]
            size = (query.get("size") or ["w780"])[0]
            try:
                data, content_type = fetch_tmdb_image(img_path, size=size)
                return _bytes_response(data, content_type, cache_control="public, max-age=86400")
            except ValueError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            except (RuntimeError, ConnectionError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)

        if path == "/api/ticketnew/schedule":
            if active_scope not in ("grand-cinemas", "*"):
                return _json_response(
                    {"error": "TicketNew sync is only enabled for Grand Cinemas."},
                    HTTPStatus.FORBIDDEN,
                )
            date_param = (query.get("date") or [""])[0].strip() or None
            tmdb_keys = get_tmdb_key_candidates(_get_header(req_headers, "X-TMDB-Key"))
            try:
                schedule = scrape_grand_ticketnew_schedule(requested_date=date_param, tmdb_api_key=tmdb_keys)
                return _json_response(schedule)
            except ValueError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            except (RuntimeError, ConnectionError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)

        if path == "/api/ticketnew/image":
            img_url = (query.get("url") or [""])[0]
            try:
                data, content_type = fetch_ticketnew_image(img_url)
                return _bytes_response(data, content_type, cache_control="public, max-age=86400")
            except ValueError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            except (RuntimeError, ConnectionError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)

        if path == "/api/presets":
            visible_presets = filter_presets_for_scope(read_presets_store(), active_scope)
            return _json_response({"presets": visible_presets})

        if path == "/api/templates":
            templates = list_templates(owner_scope=active_scope)
            first_template = None
            if templates:
                try:
                    first_template = load_template_file(templates[0]["filename"], owner_scope=active_scope)
                except (FileNotFoundError, PermissionError, ValueError, json.JSONDecodeError):
                    first_template = None
            return _json_response({"templates": templates, "firstTemplate": first_template})

        tpl_match = re.match(r"^/api/templates/([^/]+)$", path)
        if tpl_match:
            filename = urllib.parse.unquote(tpl_match.group(1))
            try:
                return _json_response(load_template_file(filename, owner_scope=active_scope))
            except FileNotFoundError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.NOT_FOUND)
            except PermissionError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.FORBIDDEN)
            except (ValueError, json.JSONDecodeError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        return _json_response({"error": "Not found"}, HTTPStatus.NOT_FOUND)

    if upper_method == "POST":
        if path == "/api/subscription/admin/update":
            if active_scope != "*" or subscriptions.is_remote_client_mode():
                return _json_response(
                    {"error": "Admin subscription controls are only available to master login on the authority server."},
                    HTTPStatus.FORBIDDEN,
                )
            try:
                body = _parse_json_body(raw_body)
                cid = str(body.get("cinemaId") or "").strip()
                meta = resolve_cinema(cid) if cid else None
                if meta is None:
                    return _json_response({"error": "Unknown cinemaId."}, HTTPStatus.BAD_REQUEST)
                updated = subscriptions.admin_update_subscription(
                    cinema_id=meta["id"],
                    cinema_name=str(meta.get("name") or meta["id"]),
                    sub_path=SUBSCRIPTIONS_PATH,
                    enabled=body["enabled"] if "enabled" in body else None,
                    remaining_days=int(body["remainingDays"]) if body.get("remainingDays") is not None else None,
                    extend_days=int(body["extendDays"]) if body.get("extendDays") else None,
                    set_expires_at=body.get("setExpiresAt"),
                    amount_inr=int(body["amountInr"]) if body.get("amountInr") is not None else None,
                    plan_days=int(body["planDays"]) if body.get("planDays") is not None else None,
                    is_trial=bool(body["isTrial"]) if "isTrial" in body else None,
                    trial_days=int(body["trialDays"]) if body.get("trialDays") is not None else None,
                    start_trial=bool(body.get("startTrial")),
                    note=body.get("note"),
                )
                return _json_response(
                    {
                        "ok": True,
                        "subscription": updated,
                        "subscriptions": list_all_cinema_subscriptions(),
                        "rawJson": subscriptions.export_synced_subscriptions_json(
                            get_cinema_registry(), SUBSCRIPTIONS_PATH
                        ),
                    }
                )
            except (ValueError, KeyError, TypeError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        if path == "/api/subscription/admin/json":
            if active_scope != "*" or subscriptions.is_remote_client_mode():
                return _json_response(
                    {"error": "Admin subscription controls are only available to master login on the authority server."},
                    HTTPStatus.FORBIDDEN,
                )
            try:
                body = _parse_json_body(raw_body)
                raw_obj = body.get("data") if isinstance(body.get("data"), dict) else body
                saved_store = subscriptions.save_raw_subscriptions_json(
                    raw_obj,
                    get_cinema_registry(),
                    SUBSCRIPTIONS_PATH,
                )
                return _json_response(
                    {
                        "ok": True,
                        "rawJson": saved_store,
                        "subscriptions": list_all_cinema_subscriptions(),
                    }
                )
            except (ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        if path == "/api/config":
            try:
                body = _parse_json_body(raw_body)
                api_key = str(body.get("apiKey") or "").strip()
                persist = bool(body.get("persistToEnv", True))
                if not api_key:
                    return _json_response({"error": "API key cannot be empty."}, HTTPStatus.BAD_REQUEST)
                tmdb_request("/configuration", api_key)
                if persist:
                    save_tmdb_key_to_env(api_key)
                else:
                    os.environ["TMDB_API_KEY"] = api_key
                return _json_response({"ok": True, "savedToEnv": persist})
            except ValueError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            except (RuntimeError, ConnectionError) as exc:
                return _json_response({"error": f"Key validation failed: {exc}"}, HTTPStatus.BAD_REQUEST)

        if path == "/api/presets":
            try:
                body = _parse_json_body(raw_body)
                name = str(body.get("name") or "").strip()
                payload = body.get("data")
                if not name or not isinstance(payload, dict):
                    return _json_response({"error": "Preset name and data object are required."}, HTTPStatus.BAD_REQUEST)
                presets = read_presets_store()
                explicit_id = str(body.get("id") or "").strip()
                base_slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "preset"

                if active_scope and active_scope != "*":
                    if explicit_id:
                        preset_id = explicit_id
                        existing_idx = next((i for i, p in enumerate(presets) if p.get("id") == preset_id), None)
                        if existing_idx is not None and get_preset_owner(presets[existing_idx]) != active_scope:
                            return _json_response(
                                {"error": "You do not have permission to modify this preset."},
                                HTTPStatus.FORBIDDEN,
                            )
                    else:
                        preset_id = base_slug if base_slug == active_scope else f"{active_scope}--{base_slug}"
                        existing_idx = next((i for i, p in enumerate(presets) if p.get("id") == preset_id), None)
                    entry: dict[str, Any] = {"id": preset_id, "name": name, "owner": active_scope, "data": payload}
                else:
                    preset_id = explicit_id or base_slug
                    existing_idx = next((i for i, p in enumerate(presets) if p.get("id") == preset_id), None)
                    owner_val = str(
                        body.get("owner")
                        or (presets[existing_idx].get("owner") if existing_idx is not None else "")
                        or ""
                    ).strip()
                    entry = {"id": preset_id, "name": name, "data": payload}
                    if owner_val:
                        entry["owner"] = owner_val

                if existing_idx is not None:
                    entry["userModified"] = True
                    presets[existing_idx] = entry
                else:
                    entry["userModified"] = True
                    presets.insert(0, entry)
                presets = presets[:100]
                write_presets_store(presets)
                remote_sync = push_sync_action_to_remote(
                    {
                        "action": "save_preset",
                        "scope": active_scope or "*",
                        "preset": entry,
                    }
                )
                visible_presets = filter_presets_for_scope(presets, active_scope)
                res_payload: dict[str, Any] = {"ok": True, "preset": entry, "presets": visible_presets}
                if remote_sync.get("attempted"):
                    res_payload["remoteSync"] = remote_sync
                return _json_response(res_payload)
            except ValueError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        if path == "/api/bookmyshow/import":
            if active_scope not in ("raghavendra-cinemas", "*"):
                return _json_response(
                    {"error": "BookMyShow import is only enabled for Raghavendra Cinemas."},
                    HTTPStatus.FORBIDDEN,
                )
            try:
                body = _parse_json_body(raw_body)
                raw_input = str(body.get("rawInput") or "")
                initial_state = body.get("initialState") if isinstance(body.get("initialState"), dict) else None
                html_str = str(body.get("html") or "")
                page_text = str(body.get("pageText") or "")
                req_date = str(body.get("date") or "").strip() or None
                bms_url = str(body.get("url") or "")
                if bool(body.get("fetchUrl")) and not any([raw_input.strip(), initial_state, html_str.strip(), page_text.strip()]):
                    try:
                        bms_url, html_str = bookmyshow_import.fetch_raghavendra_bms_html(requested_date=req_date)
                    except (RuntimeError, ConnectionError, OSError) as exc:
                        return _json_response({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)
                parsed = bookmyshow_import.parse_bookmyshow_payload(
                    raw_input=raw_input,
                    initial_state=initial_state,
                    html=html_str,
                    page_text=page_text,
                    requested_date=req_date,
                    url=bms_url,
                )
                tmdb_keys = get_tmdb_key_candidates(_get_header(req_headers, "X-TMDB-Key"))
                enriched = enrich_ticketnew_schedule_with_tmdb(parsed, tmdb_keys)
                _sort_ticketnew_movies(enriched.get("movies") or [])
                return _json_response(enriched)
            except ValueError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        if path == "/api/templates/pull-remote":
            try:
                result = sync_templates_from_remote_server(owner_scope=active_scope)
                return _json_response(result)
            except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, OSError) as exc:
                return _json_response(
                    {"error": f"Could not reach PythonAnywhere template server: {exc}"},
                    HTTPStatus.BAD_GATEWAY,
                )
            except ValueError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        if path == "/api/templates/push-remote":
            try:
                result = push_all_local_to_remote_server(owner_scope=active_scope)
                return _json_response(result)
            except (RuntimeError, PermissionError, ValueError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)

        if path == "/api/templates/sync-header-footer":
            try:
                body = _parse_json_body(raw_body) if raw_body else {}
                source_filename = str(body.get("sourceFilename") or "").strip() or None
                result = sync_header_footer_from_template(
                    owner_scope=active_scope,
                    source_filename=source_filename,
                )
                remote_sync = push_sync_action_to_remote(
                    {
                        "action": "sync_header_footer",
                        "scope": active_scope or "*",
                        "sourceFilename": source_filename or "",
                    }
                )
                if remote_sync.get("attempted"):
                    result["remoteSync"] = remote_sync
                return _json_response(result)
            except FileNotFoundError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.NOT_FOUND)
            except PermissionError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.FORBIDDEN)
            except (ValueError, json.JSONDecodeError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        if path == "/api/templates":
            try:
                body = _parse_json_body(raw_body)
                filename = str(body.get("filename") or body.get("name") or "template.json")
                raw_content = body.get("content") if "content" in body else body.get("data")
                if raw_content is None:
                    return _json_response({"error": "Template content or data is required."}, HTTPStatus.BAD_REQUEST)
                saved = save_template_file(filename, raw_content, owner_scope=active_scope)
                remote_sync = push_sync_action_to_remote(
                    {
                        "action": "save_template",
                        "scope": active_scope or "*",
                        "filename": saved["filename"],
                        "raw": json.loads((TEMPLATE_DIR / saved["filename"]).read_text(encoding="utf-8")),
                    }
                )
                res_payload: dict[str, Any] = {
                    "ok": True,
                    "template": saved,
                    "templates": list_templates(owner_scope=active_scope),
                }
                if remote_sync.get("attempted"):
                    res_payload["remoteSync"] = remote_sync
                return _json_response(res_payload)
            except (ValueError, json.JSONDecodeError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        return _json_response({"error": "Not found"}, HTTPStatus.NOT_FOUND)

    if upper_method == "DELETE":
        preset_match = re.match(r"^/api/presets/([a-zA-Z0-9_-]+)$", path)
        if preset_match:
            preset_id = preset_match.group(1)
            all_presets = read_presets_store()
            target_preset = next((p for p in all_presets if p.get("id") == preset_id), None)
            if target_preset is not None and active_scope and active_scope != "*":
                if get_preset_owner(target_preset) != active_scope:
                    return _json_response(
                        {"error": "You do not have permission to delete this preset."},
                        HTTPStatus.FORBIDDEN,
                    )
            presets = [p for p in all_presets if p.get("id") != preset_id]
            write_presets_store(presets)
            remote_sync = push_sync_action_to_remote(
                {
                    "action": "delete_preset",
                    "scope": active_scope or "*",
                    "presetId": preset_id,
                }
            )
            visible_presets = filter_presets_for_scope(presets, active_scope)
            res_payload: dict[str, Any] = {"ok": True, "presets": visible_presets}
            if remote_sync.get("attempted"):
                res_payload["remoteSync"] = remote_sync
            return _json_response(res_payload)

        tpl_match = re.match(r"^/api/templates/([^/]+)$", path)
        if tpl_match:
            filename = urllib.parse.unquote(tpl_match.group(1))
            try:
                delete_template_file(filename, owner_scope=active_scope)
                remote_sync = push_sync_action_to_remote(
                    {
                        "action": "delete_template",
                        "scope": active_scope or "*",
                        "filename": filename,
                    }
                )
                res_payload = {"ok": True, "templates": list_templates(owner_scope=active_scope)}
                if remote_sync.get("attempted"):
                    res_payload["remoteSync"] = remote_sync
                return _json_response(res_payload)
            except FileNotFoundError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.NOT_FOUND)
            except PermissionError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.FORBIDDEN)
            except ValueError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        return _json_response({"error": "Not found"}, HTTPStatus.NOT_FOUND)

    return _json_response({"error": "Method not allowed"}, HTTPStatus.METHOD_NOT_ALLOWED)


class MovieScheduleHandler(BaseHTTPRequestHandler):
    """HTTP request handler for MovieSchedule Web App."""

    server_version = "MovieScheduleStudio/1.0"

    def _handle(self, method: str) -> None:
        parsed = urllib.parse.urlparse(self.path)
        try:
            length = int(self.headers.get("Content-Length") or "0")
        except ValueError:
            length = 0
        if length > MAX_REQUEST_BODY_BYTES:
            status, resp_headers, body = _json_response(
                {"error": "Uploaded file is too large (max 64 MB)."},
                HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
                extra_headers=[("Connection", "close")],
            )
            self.send_response(status)
            for hk, hv in resp_headers:
                self.send_header(hk, hv)
            self.end_headers()
            self.wfile.write(body)
            return
        raw_body = self.rfile.read(length) if length > 0 else b""
        headers = {k: v for k, v in self.headers.items()}
        status, resp_headers, body = dispatch_request(method, parsed.path, parsed.query, headers, raw_body)
        self.send_response(status)
        for hk, hv in resp_headers:
            self.send_header(hk, hv)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        self._handle("GET")

    def do_POST(self) -> None:
        self._handle("POST")

    def do_DELETE(self) -> None:
        self._handle("DELETE")


def create_server(host: str = "127.0.0.1", port: int = 8000) -> ThreadingHTTPServer:
    """Create and configure the ThreadingHTTPServer instance."""
    load_dotenv()
    try:
        merge_missing_default_presets()
    except OSError:
        pass
    return ThreadingHTTPServer((host, port), MovieScheduleHandler)


def main() -> None:
    load_dotenv()
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "8000"))
    server = create_server(host=host, port=port)
    print(f"MovieSchedule Studio running at http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down MovieSchedule Studio.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
