"""MovieSchedule Web App Server.

Serves the Theater Showtime Studio frontend, proxies TMDB movie searches/details,
and caches/proxies TMDB poster images over same-origin HTTP so HTML5 Canvas 4:5
PNG/JPG exports never encounter cross-origin taint issues.
"""

from __future__ import annotations

import json
import mimetypes
import os
import re
import threading
import urllib.error
import urllib.parse
import urllib.request
from collections import OrderedDict
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
ENV_PATH = BASE_DIR / ".env"
DATA_DIR = BASE_DIR / "data"
PRESETS_PATH = DATA_DIR / "presets.json"

TMDB_API_BASE = "https://api.themoviedb.org/3"
TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p"
ALLOWED_IMAGE_SIZES = {"w185", "w342", "w500", "w780", "original"}
POSTER_PATH_RE = re.compile(r"^/[a-zA-Z0-9._-]+$")
MAX_IMAGE_CACHE_ITEMS = 120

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


class MovieScheduleHandler(BaseHTTPRequestHandler):
    """HTTP request handler for MovieSchedule Web App."""

    server_version = "MovieScheduleStudio/1.0"

    def log_message(self, format: str, *args: Any) -> None:
        # Keep console output tidy while preserving request visibility.
        super().log_message(format, *args)

    def _send_json(self, payload: Any, status: int = HTTPStatus.OK) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _send_bytes(
        self,
        data: bytes,
        content_type: str,
        status: int = HTTPStatus.OK,
        cache_control: str = "no-cache",
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache_control)
        self.end_headers()
        self.wfile.write(data)

    def _read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length") or "0")
        if length <= 0 or length > 20 * 1024 * 1024:
            raise ValueError("Invalid request body size.")
        raw = self.rfile.read(length).decode("utf-8")
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError("Expected JSON object.")
        return data

    def _serve_static(self, rel_path: str) -> None:
        clean_rel = rel_path.lstrip("/") or "index.html"
        target = (STATIC_DIR / clean_rel).resolve()
        if not str(target).startswith(str(STATIC_DIR.resolve())) or not target.is_file():
            self._send_json({"error": "File not found"}, HTTPStatus.NOT_FOUND)
            return

        content_type, _ = mimetypes.guess_type(str(target))
        if not content_type:
            content_type = "application/octet-stream"
        if content_type.startswith("text/") or content_type == "application/javascript":
            content_type = f"{content_type}; charset=utf-8"

        self._send_bytes(target.read_bytes(), content_type, cache_control="no-cache")

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        if path == "/":
            self._serve_static("index.html")
            return
        if path.startswith("/static/"):
            self._serve_static(path[len("/static/") :])
            return

        if path == "/api/health":
            self._send_json({"status": "ok"})
            return

        if path == "/api/config":
            server_key = os.environ.get("TMDB_API_KEY") or os.environ.get("TMDB_READ_ACCESS_TOKEN") or ""
            self._send_json(
                {
                    "hasServerKey": bool(server_key.strip()),
                    "keySource": "env" if server_key.strip() else "none",
                }
            )
            return

        if path == "/api/tmdb/search":
            q = (query.get("query") or [""])[0].strip()
            page = (query.get("page") or ["1"])[0]
            if not q:
                self._send_json({"results": [], "totalResults": 0})
                return
            api_key = get_effective_tmdb_key(self.headers.get("X-TMDB-Key"))
            try:
                data = tmdb_request(
                    "/search/movie",
                    api_key,
                    {"query": q, "page": page, "include_adult": "false", "language": "en-US"},
                )
                results = [normalize_movie_summary(item) for item in data.get("results", [])]
                self._send_json(
                    {
                        "results": results,
                        "page": data.get("page", 1),
                        "totalPages": data.get("total_pages", 1),
                        "totalResults": data.get("total_results", len(results)),
                    }
                )
            except PermissionError as exc:
                self._send_json({"error": str(exc), "code": "NO_API_KEY"}, HTTPStatus.UNAUTHORIZED)
            except (RuntimeError, ConnectionError) as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)
            return

        if path == "/api/tmdb/now-playing":
            page = (query.get("page") or ["1"])[0]
            api_key = get_effective_tmdb_key(self.headers.get("X-TMDB-Key"))
            try:
                data = tmdb_request(
                    "/movie/now_playing",
                    api_key,
                    {"page": page, "language": "en-US"},
                )
                results = [normalize_movie_summary(item) for item in data.get("results", [])]
                self._send_json({"results": results})
            except PermissionError as exc:
                self._send_json({"error": str(exc), "code": "NO_API_KEY"}, HTTPStatus.UNAUTHORIZED)
            except (RuntimeError, ConnectionError) as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)
            return

        movie_match = re.match(r"^/api/tmdb/movie/(\d+)$", path)
        if movie_match:
            movie_id = movie_match.group(1)
            api_key = get_effective_tmdb_key(self.headers.get("X-TMDB-Key"))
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
                            }
                        )
                    if len(posters) >= 18:
                        break

                runtime = details.get("runtime") or 0
                runtime_str = f"{runtime // 60}h {runtime % 60}m" if runtime > 0 else ""
                genres = [g.get("name") for g in details.get("genres", []) if g.get("name")][:2]
                self._send_json(
                    {
                        "id": details.get("id"),
                        "title": details.get("title") or "Untitled",
                        "year": (details.get("release_date") or "")[:4],
                        "language": resolve_language_name(details.get("original_language")),
                        "runtime": runtime_str,
                        "certification": extract_certification(details),
                        "genres": genres,
                        "posters": posters,
                    }
                )
            except PermissionError as exc:
                self._send_json({"error": str(exc), "code": "NO_API_KEY"}, HTTPStatus.UNAUTHORIZED)
            except (RuntimeError, ConnectionError) as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)
            return

        if path == "/api/tmdb/image":
            img_path = (query.get("path") or [""])[0]
            size = (query.get("size") or ["w780"])[0]
            try:
                data, content_type = fetch_tmdb_image(img_path, size=size)
                self._send_bytes(data, content_type, cache_control="public, max-age=86400")
            except ValueError as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            except (RuntimeError, ConnectionError) as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)
            return

        if path == "/api/presets":
            self._send_json({"presets": read_presets_store()})
            return

        self._send_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/config":
            try:
                body = self._read_json_body()
                api_key = str(body.get("apiKey") or "").strip()
                persist = bool(body.get("persistToEnv", True))
                if not api_key:
                    self._send_json({"error": "API key cannot be empty."}, HTTPStatus.BAD_REQUEST)
                    return
                # Verify the key quickly against TMDB configuration endpoint
                tmdb_request("/configuration", api_key)
                if persist:
                    save_tmdb_key_to_env(api_key)
                else:
                    os.environ["TMDB_API_KEY"] = api_key
                self._send_json({"ok": True, "savedToEnv": persist})
            except ValueError as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            except (RuntimeError, ConnectionError) as exc:
                self._send_json({"error": f"Key validation failed: {exc}"}, HTTPStatus.BAD_REQUEST)
            return

        if path == "/api/presets":
            try:
                body = self._read_json_body()
                name = str(body.get("name") or "").strip()
                payload = body.get("data")
                if not name or not isinstance(payload, dict):
                    self._send_json({"error": "Preset name and data object are required."}, HTTPStatus.BAD_REQUEST)
                    return
                presets = read_presets_store()
                preset_id = str(body.get("id") or re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "preset")
                existing_idx = next((i for i, p in enumerate(presets) if p.get("id") == preset_id), None)
                entry = {"id": preset_id, "name": name, "data": payload}
                if existing_idx is not None:
                    presets[existing_idx] = entry
                else:
                    presets.insert(0, entry)
                write_presets_store(presets[:25])
                self._send_json({"ok": True, "preset": entry, "presets": presets[:25]})
            except ValueError as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            return

        self._send_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)

    def do_DELETE(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        preset_match = re.match(r"^/api/presets/([a-zA-Z0-9_-]+)$", parsed.path)
        if preset_match:
            preset_id = preset_match.group(1)
            presets = [p for p in read_presets_store() if p.get("id") != preset_id]
            write_presets_store(presets)
            self._send_json({"ok": True, "presets": presets})
            return
        self._send_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)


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
