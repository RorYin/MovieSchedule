"""MovieSchedule Web App Server.

Serves the Theater Showtime Studio frontend, proxies TMDB movie searches/details,
and caches/proxies TMDB poster images over same-origin HTTP so HTML5 Canvas 4:5
PNG/JPG exports never encounter cross-origin taint issues.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import mimetypes
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import OrderedDict
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
ENV_PATH = BASE_DIR / ".env"
DATA_DIR = BASE_DIR / "data"
PRESETS_PATH = DATA_DIR / "presets.json"
TEMPLATE_DIR = BASE_DIR / "template"
TEMPLATE_FILENAME_RE = re.compile(r"^[a-zA-Z0-9._-]+\.json$")

TMDB_API_BASE = "https://api.themoviedb.org/3"
TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p"
ALLOWED_IMAGE_SIZES = {"w185", "w342", "w500", "w780", "w1280", "original"}
POSTER_PATH_RE = re.compile(r"^/[a-zA-Z0-9._-]+$")
MAX_IMAGE_CACHE_ITEMS = 120
MAX_REQUEST_BODY_BYTES = 64 * 1024 * 1024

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


SESSION_COOKIE_NAME = "ms_session"
SESSION_TTL_SECONDS = 7 * 24 * 60 * 60


def get_effective_app_password() -> str:
    """Return configured webapp access password from environment (empty disables lock)."""
    return (os.environ.get("APP_PASSWORD") or "").strip()


def _auth_signing_key(password: str) -> bytes:
    salt = (os.environ.get("AUTH_SECRET") or str(BASE_DIR)).encode("utf-8")
    return hashlib.sha256(b"movieschedule:" + salt + b":" + password.encode("utf-8")).digest()


def _issue_session_token(password: str) -> str:
    exp = int(time.time()) + SESSION_TTL_SECONDS
    payload = f"{exp:x}"
    sig = hmac.new(_auth_signing_key(password), payload.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def _verify_session_token(token: str, password: str) -> bool:
    if not token or "." not in token:
        return False
    payload, sig = token.split(".", 1)
    try:
        exp = int(payload, 16)
    except ValueError:
        return False
    if exp < int(time.time()):
        return False
    expected_sig = hmac.new(_auth_signing_key(password), payload.encode("ascii"), hashlib.sha256).hexdigest()
    return hmac.compare_digest(sig, expected_sig)


def is_request_authenticated(headers: dict[str, str]) -> bool:
    """Check whether request has a valid session cookie when APP_PASSWORD is set."""
    password = get_effective_app_password()
    if not password:
        return True
    raw_cookie = _get_header(headers, "Cookie") or ""
    if not raw_cookie:
        return False
    cookie = SimpleCookie()
    try:
        cookie.load(raw_cookie)
    except Exception:
        return False
    morsel = cookie.get(SESSION_COOKIE_NAME)
    if morsel is None:
        return False
    return _verify_session_token(morsel.value, password)


def _session_cookie_header(value: str, max_age: int) -> tuple[str, str]:
    return (
        "Set-Cookie",
        f"{SESSION_COOKIE_NAME}={value}; Path=/; Max-Age={max_age}; HttpOnly; SameSite=Lax",
    )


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
        with urllib.request.urlopen(req, timeout=timeout) as resp:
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
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            content_type = resp.headers.get("Content-Type", "image/jpeg")
            data = resp.read()
            IMAGE_CACHE.set(cache_key, (data, content_type))
            return data, content_type
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"Failed to load TMDB image (HTTP {exc.code})") from exc
    except urllib.error.URLError as exc:
        raise ConnectionError(f"Network error fetching TMDB image: {exc.reason}") from exc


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


def read_presets_store() -> list[dict[str, Any]]:
    """Read saved theater/schedule presets from disk."""
    if not PRESETS_PATH.is_file():
        return []
    try:
        data = json.loads(PRESETS_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError):
        return []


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


def _sanitize_template_filename(raw_name: str) -> str:
    stem = Path(raw_name.strip()).stem if raw_name.strip() else "template"
    clean_stem = re.sub(r"[^a-zA-Z0-9._-]+", "-", stem).strip(".-") or "template"
    filename = f"{clean_stem}.json"
    if not TEMPLATE_FILENAME_RE.match(filename):
        raise ValueError("Invalid template filename.")
    return filename


def _template_display_name(filename: str, payload: dict[str, Any]) -> str:
    theater = str((payload.get("header") or {}).get("theaterName") or "").strip()
    base = Path(filename).stem
    return f"{base} ({theater})" if theater else base


def list_templates() -> list[dict[str, Any]]:
    """List valid .json templates in the template/ folder, putting template.json first."""
    TEMPLATE_DIR.mkdir(parents=True, exist_ok=True)
    entries: list[dict[str, Any]] = []
    for p in TEMPLATE_DIR.iterdir():
        if not p.is_file() or p.suffix.lower() != ".json":
            continue
        try:
            raw = json.loads(p.read_text(encoding="utf-8"))
            payload = _extract_template_payload(raw)
            entries.append(
                {
                    "filename": p.name,
                    "name": _template_display_name(p.name, payload),
                    "sizeBytes": p.stat().st_size,
                }
            )
        except (OSError, json.JSONDecodeError, ValueError):
            continue

    entries.sort(key=lambda item: (0 if item["filename"].lower() == "template.json" else 1, item["filename"].lower()))
    return entries


def load_template_file(filename: str) -> dict[str, Any]:
    """Load and parse a specific template .json file from template/."""
    if not TEMPLATE_FILENAME_RE.match(filename):
        raise ValueError("Invalid template filename.")
    target = (TEMPLATE_DIR / filename).resolve()
    if target.parent != TEMPLATE_DIR.resolve() or not target.is_file():
        raise FileNotFoundError(f"Template '{filename}' not found.")
    raw = json.loads(target.read_text(encoding="utf-8"))
    payload = _extract_template_payload(raw)
    return {
        "filename": target.name,
        "name": _template_display_name(target.name, payload),
        "data": payload,
    }


def save_template_file(raw_filename: str, raw_json: Any) -> dict[str, Any]:
    """Validate and store an uploaded/saved .json template directly inside template/."""
    TEMPLATE_DIR.mkdir(parents=True, exist_ok=True)
    filename = _sanitize_template_filename(raw_filename)
    parsed = json.loads(raw_json) if isinstance(raw_json, str) else raw_json
    payload = _extract_template_payload(parsed)
    target = (TEMPLATE_DIR / filename).resolve()
    if target.parent != TEMPLATE_DIR.resolve():
        raise ValueError("Invalid template path.")

    wrapped = {
        "app": "CineScheduleStudio",
        "version": 1,
        "preset": payload,
    }
    target.write_text(json.dumps(wrapped, indent=2), encoding="utf-8")
    return {
        "filename": filename,
        "name": _template_display_name(filename, payload),
        "data": payload,
    }


def delete_template_file(filename: str) -> None:
    """Delete a .json template from template/."""
    if not TEMPLATE_FILENAME_RE.match(filename):
        raise ValueError("Invalid template filename.")
    target = (TEMPLATE_DIR / filename).resolve()
    if target.parent != TEMPLATE_DIR.resolve() or not target.is_file():
        raise FileNotFoundError(f"Template '{filename}' not found.")
    target.unlink()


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

    if upper_method == "GET":
        if path == "/":
            return _serve_static_file("index.html")
        if path.startswith("/static/"):
            return _serve_static_file(path[len("/static/") :])

        if path == "/api/health":
            return _json_response({"status": "ok"})

        if path == "/api/auth/status":
            pw = get_effective_app_password()
            return _json_response(
                {
                    "passwordRequired": bool(pw),
                    "authenticated": is_request_authenticated(req_headers),
                }
            )

    if upper_method == "POST":
        if path == "/api/auth/login":
            expected = get_effective_app_password()
            if not expected:
                return _json_response({"ok": True, "authenticated": True, "passwordRequired": False})
            try:
                body = _parse_json_body(raw_body)
            except (ValueError, json.JSONDecodeError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            submitted = str(body.get("password") or "")
            if not hmac.compare_digest(submitted.encode("utf-8"), expected.encode("utf-8")):
                return _json_response({"ok": False, "error": "Incorrect password."}, HTTPStatus.UNAUTHORIZED)
            token = _issue_session_token(expected)
            return _json_response(
                {"ok": True, "authenticated": True, "passwordRequired": True},
                HTTPStatus.OK,
                extra_headers=[_session_cookie_header(token, SESSION_TTL_SECONDS)],
            )

        if path == "/api/auth/logout":
            return _json_response(
                {"ok": True, "authenticated": False},
                HTTPStatus.OK,
                extra_headers=[_session_cookie_header("", 0)],
            )

    if path.startswith("/api/") and not is_request_authenticated(req_headers):
        return _json_response({"error": "Authentication required", "code": "AUTH_REQUIRED"}, HTTPStatus.UNAUTHORIZED)

    if upper_method == "GET":

        if path == "/api/config":
            server_key = os.environ.get("TMDB_API_KEY") or os.environ.get("TMDB_READ_ACCESS_TOKEN") or ""
            return _json_response(
                {
                    "hasServerKey": bool(server_key.strip()),
                    "keySource": "env" if server_key.strip() else "none",
                }
            )

        if path == "/api/tmdb/search":
            q = (query.get("query") or [""])[0].strip()
            page = (query.get("page") or ["1"])[0]
            if not q:
                return _json_response({"results": [], "totalResults": 0})
            api_key = get_effective_tmdb_key(_get_header(req_headers, "X-TMDB-Key"))
            try:
                data = tmdb_request(
                    "/search/movie",
                    api_key,
                    {"query": q, "page": page, "include_adult": "false", "language": "en-US"},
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
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)

        if path == "/api/tmdb/now-playing":
            page = (query.get("page") or ["1"])[0]
            api_key = get_effective_tmdb_key(_get_header(req_headers, "X-TMDB-Key"))
            try:
                data = tmdb_request(
                    "/movie/now_playing",
                    api_key,
                    {"page": page, "language": "en-US"},
                )
                results = [normalize_movie_summary(item) for item in data.get("results", [])]
                return _json_response({"results": results})
            except PermissionError as exc:
                return _json_response({"error": str(exc), "code": "NO_API_KEY"}, HTTPStatus.UNAUTHORIZED)
            except (RuntimeError, ConnectionError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)

        movie_match = re.match(r"^/api/tmdb/movie/(\d+)$", path)
        if movie_match:
            movie_id = movie_match.group(1)
            api_key = get_effective_tmdb_key(_get_header(req_headers, "X-TMDB-Key"))
            try:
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

                runtime = details.get("runtime") or 0
                runtime_str = f"{runtime // 60}h {runtime % 60}m" if runtime > 0 else ""
                genres = [g.get("name") for g in details.get("genres", []) if g.get("name")][:2]
                return _json_response(
                    {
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
                )
            except PermissionError as exc:
                return _json_response({"error": str(exc), "code": "NO_API_KEY"}, HTTPStatus.UNAUTHORIZED)
            except (RuntimeError, ConnectionError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)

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

        if path == "/api/presets":
            return _json_response({"presets": read_presets_store()})

        if path == "/api/templates":
            templates = list_templates()
            first_template = None
            if templates:
                try:
                    first_template = load_template_file(templates[0]["filename"])
                except (FileNotFoundError, ValueError, json.JSONDecodeError):
                    first_template = None
            return _json_response({"templates": templates, "firstTemplate": first_template})

        tpl_match = re.match(r"^/api/templates/([^/]+)$", path)
        if tpl_match:
            filename = urllib.parse.unquote(tpl_match.group(1))
            try:
                return _json_response(load_template_file(filename))
            except FileNotFoundError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.NOT_FOUND)
            except (ValueError, json.JSONDecodeError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        return _json_response({"error": "Not found"}, HTTPStatus.NOT_FOUND)

    if upper_method == "POST":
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
                preset_id = str(body.get("id") or re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "preset")
                existing_idx = next((i for i, p in enumerate(presets) if p.get("id") == preset_id), None)
                entry = {"id": preset_id, "name": name, "data": payload}
                if existing_idx is not None:
                    presets[existing_idx] = entry
                else:
                    presets.insert(0, entry)
                write_presets_store(presets[:25])
                return _json_response({"ok": True, "preset": entry, "presets": presets[:25]})
            except ValueError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        if path == "/api/templates":
            try:
                body = _parse_json_body(raw_body)
                filename = str(body.get("filename") or body.get("name") or "template.json")
                raw_content = body.get("content") if "content" in body else body.get("data")
                if raw_content is None:
                    return _json_response({"error": "Template content or data is required."}, HTTPStatus.BAD_REQUEST)
                saved = save_template_file(filename, raw_content)
                return _json_response({"ok": True, "template": saved, "templates": list_templates()})
            except (ValueError, json.JSONDecodeError) as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        return _json_response({"error": "Not found"}, HTTPStatus.NOT_FOUND)

    if upper_method == "DELETE":
        preset_match = re.match(r"^/api/presets/([a-zA-Z0-9_-]+)$", path)
        if preset_match:
            preset_id = preset_match.group(1)
            presets = [p for p in read_presets_store() if p.get("id") != preset_id]
            write_presets_store(presets)
            return _json_response({"ok": True, "presets": presets})

        tpl_match = re.match(r"^/api/templates/([^/]+)$", path)
        if tpl_match:
            filename = urllib.parse.unquote(tpl_match.group(1))
            try:
                delete_template_file(filename)
                return _json_response({"ok": True, "templates": list_templates()})
            except FileNotFoundError as exc:
                return _json_response({"error": str(exc)}, HTTPStatus.NOT_FOUND)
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
