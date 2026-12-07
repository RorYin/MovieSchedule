"""Unit and integration tests for MovieSchedule Studio server."""

from __future__ import annotations

import json
import os
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest.mock import patch

import app


class MovieScheduleServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._orig_presets_path = app.PRESETS_PATH
        cls._orig_data_dir = app.DATA_DIR
        cls._orig_template_dir = app.TEMPLATE_DIR
        cls._orig_app_password = os.environ.get("APP_PASSWORD")
        cls._tmpdir = tempfile.TemporaryDirectory()
        app.DATA_DIR = Path(cls._tmpdir.name) / "data"
        app.PRESETS_PATH = app.DATA_DIR / "presets.json"
        app.TEMPLATE_DIR = Path(cls._tmpdir.name) / "template"

        cls.server = app.create_server(host="127.0.0.1", port=0)
        os.environ["APP_PASSWORD"] = ""
        cls.port = cls.server.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()
        app.DATA_DIR = cls._orig_data_dir
        app.PRESETS_PATH = cls._orig_presets_path
        app.TEMPLATE_DIR = cls._orig_template_dir
        if cls._orig_app_password is None:
            os.environ.pop("APP_PASSWORD", None)
        else:
            os.environ["APP_PASSWORD"] = cls._orig_app_password
        cls._tmpdir.cleanup()

    def _request(self, path: str, method: str = "GET", body: dict | None = None, headers: dict | None = None):
        data = None
        req_headers = dict(headers or {})
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            req_headers["Content-Type"] = "application/json"
        req = urllib.request.Request(f"{self.base_url}{path}", data=data, headers=req_headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                return resp.status, resp.headers, resp.read()
        except urllib.error.HTTPError as exc:
            return exc.code, exc.headers, exc.read()

    def test_health_and_static_index(self) -> None:
        status, _, body = self._request("/api/health")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["status"], "ok")

        status, headers, html = self._request("/")
        self.assertEqual(status, 200)
        self.assertIn("text/html", headers.get("Content-Type", ""))
        self.assertIn(b"CineSchedule Studio", html)

    def test_static_path_traversal_blocked(self) -> None:
        status, _, _ = self._request("/static/../app.py")
        self.assertEqual(status, 404)

    def test_tmdb_search_requires_key_when_missing(self) -> None:
        with patch.dict(os.environ, {"TMDB_API_KEY": "", "TMDB_READ_ACCESS_TOKEN": ""}, clear=False):
            status, _, body = self._request("/api/tmdb/search?query=Dune")
            self.assertEqual(status, 401)
            payload = json.loads(body)
            self.assertEqual(payload["code"], "NO_API_KEY")

    def test_tmdb_search_and_details_mocked(self) -> None:
        sample_search = {
            "page": 1,
            "total_pages": 1,
            "total_results": 1,
            "results": [
                {
                    "id": 693134,
                    "title": "Dune: Part Two",
                    "original_title": "Dune: Part Two",
                    "release_date": "2024-02-27",
                    "original_language": "en",
                    "overview": "Follow the mythic journey of Paul Atreides.",
                    "vote_average": 8.2,
                    "poster_path": "/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",
                }
            ],
        }
        with patch("app.tmdb_request", return_value=sample_search):
            status, _, body = self._request("/api/tmdb/search?query=Dune", headers={"X-TMDB-Key": "dummy_v3_key"})
            self.assertEqual(status, 200)
            data = json.loads(body)
            self.assertEqual(len(data["results"]), 1)
            self.assertEqual(data["results"][0]["title"], "Dune: Part Two")
            self.assertEqual(data["results"][0]["language"], "English")
            self.assertEqual(app.resolve_language_name("ta"), "Tamil")
            self.assertEqual(app.resolve_language_name("te"), "Telugu")
            self.assertIn("/api/tmdb/image?path=", data["results"][0]["posterUrl"])

    def test_tmdb_movie_details_includes_backdrops(self) -> None:
        sample_details = {
            "id": 693134,
            "title": "Dune: Part Two",
            "release_date": "2024-02-27",
            "original_language": "en",
            "runtime": 166,
            "genres": [{"name": "Sci-Fi"}],
            "poster_path": "/poster_main.jpg",
            "backdrop_path": "/backdrop_main.jpg",
            "images": {
                "posters": [{"file_path": "/poster_alt.jpg", "iso_639_1": "en", "aspect_ratio": 0.667}],
                "backdrops": [{"file_path": "/backdrop_alt.jpg", "iso_639_1": None, "aspect_ratio": 1.778}],
            },
            "release_dates": {"results": []},
        }
        with patch("app.tmdb_request", return_value=sample_details):
            status, _, body = self._request("/api/tmdb/movie/693134", headers={"X-TMDB-Key": "dummy_v3_key"})
            self.assertEqual(status, 200)
            data = json.loads(body)
            self.assertEqual(len(data["posters"]), 2)
            self.assertEqual(len(data["backdrops"]), 2)
            self.assertIn("size=w1280", data["backdrops"][0]["url"])
            self.assertEqual(data["backdrops"][0]["aspectRatio"], 1.78)

    def test_tmdb_image_validation_and_cache(self) -> None:
        status, _, _ = self._request("/api/tmdb/image?path=/../../etc/passwd&size=w500")
        self.assertEqual(status, 400)

        status, _, _ = self._request("/api/tmdb/image?path=/valid.jpg&size=invalidsize")
        self.assertEqual(status, 400)

        with patch("app.fetch_tmdb_image", return_value=(b"PNG_BYTES", "image/png")):
            status, headers, raw = self._request("/api/tmdb/image?path=/abc123.png&size=w500")
            self.assertEqual(status, 200)
            self.assertEqual(headers.get("Content-Type"), "image/png")
            self.assertEqual(raw, b"PNG_BYTES")

    def test_presets_crud(self) -> None:
        status, _, body = self._request(
            "/api/presets",
            method="POST",
            body={"name": "Weekend Showtimes", "data": {"header": {"theaterName": "Grand"}}},
        )
        self.assertEqual(status, 200)
        created = json.loads(body)
        self.assertTrue(created["ok"])
        preset_id = created["preset"]["id"]

        status, _, body = self._request("/api/presets")
        self.assertEqual(status, 200)
        listed = json.loads(body)["presets"]
        self.assertTrue(any(p["id"] == preset_id for p in listed))

        status, _, body = self._request(f"/api/presets/{preset_id}", method="DELETE")
        self.assertEqual(status, 200)
        remaining = json.loads(body)["presets"]
        self.assertFalse(any(p["id"] == preset_id for p in remaining))

    def test_wsgi_application(self) -> None:
        from wsgiref.util import setup_testing_defaults
        import wsgi

        captured: dict = {}

        def start_response(status: str, headers: list[tuple[str, str]]) -> None:
            captured["status"] = status
            captured["headers"] = dict(headers)

        environ: dict = {}
        setup_testing_defaults(environ)
        environ["REQUEST_METHOD"] = "GET"
        environ["PATH_INFO"] = "/api/health"

        body = b"".join(wsgi.application(environ, start_response))
        self.assertEqual(captured["status"], "200 OK")
        self.assertEqual(json.loads(body)["status"], "ok")

        environ2: dict = {}
        setup_testing_defaults(environ2)
        environ2["REQUEST_METHOD"] = "GET"
        environ2["PATH_INFO"] = "/"
        html = b"".join(wsgi.application(environ2, start_response))
        self.assertEqual(captured["status"], "200 OK")
        self.assertIn(b"CineSchedule Studio", html)

    def test_template_folder_lifecycle(self) -> None:
        # Initially empty -> no firstTemplate
        status, _, body = self._request("/api/templates")
        self.assertEqual(status, 200)
        payload = json.loads(body)
        self.assertEqual(payload["templates"], [])
        self.assertIsNone(payload["firstTemplate"])

        # Upload a secondary template first
        status, _, body = self._request(
            "/api/templates",
            method="POST",
            body={
                "filename": "alpha.json",
                "content": json.dumps({"header": {"theaterName": "Alpha Cinema"}, "movies": []}),
            },
        )
        self.assertEqual(status, 200)
        self.assertTrue((app.TEMPLATE_DIR / "alpha.json").is_file())

        # Upload template.json -> should be sorted first automatically
        status, _, body = self._request(
            "/api/templates",
            method="POST",
            body={
                "filename": "template.json",
                "data": {"header": {"theaterName": "Main Template Theater"}, "movies": []},
            },
        )
        self.assertEqual(status, 200)

        status, _, body = self._request("/api/templates")
        self.assertEqual(status, 200)
        listed = json.loads(body)
        self.assertEqual([t["filename"] for t in listed["templates"]], ["template.json", "alpha.json"])
        self.assertEqual([t["name"] for t in listed["templates"]], ["Main Template Theater", "Alpha Cinema"])
        self.assertEqual(listed["firstTemplate"]["filename"], "template.json")
        self.assertEqual(listed["firstTemplate"]["data"]["header"]["theaterName"], "Main Template Theater")

        # Load specific template
        status, _, body = self._request("/api/templates/alpha.json")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["data"]["header"]["theaterName"], "Alpha Cinema")

        # Path traversal blocked
        status, _, _ = self._request("/api/templates/..%2Fapp.py")
        self.assertEqual(status, 400)

        # Delete templates
        status, _, body = self._request("/api/templates/template.json", method="DELETE")
        self.assertEqual(status, 200)
        self.assertEqual([t["filename"] for t in json.loads(body)["templates"]], ["alpha.json"])
        self._request("/api/templates/alpha.json", method="DELETE")

    def test_password_auth_blocks_and_unlocks_with_session_cookie(self) -> None:
        with patch.dict(os.environ, {"APP_PASSWORD": "Test@123"}, clear=False):
            # Status indicates password is required and session is unauthenticated
            status, _, body = self._request("/api/auth/status")
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(body), {"passwordRequired": True, "authenticated": False})

            # Protected endpoints return 401 before login
            for protected in ("/api/config", "/api/templates", "/api/presets"):
                status, _, body = self._request(protected)
                self.assertEqual(status, 401)
                self.assertEqual(json.loads(body)["code"], "AUTH_REQUIRED")

            # Wrong password fails with 401
            status, _, body = self._request("/api/auth/login", method="POST", body={"password": "wrong"})
            self.assertEqual(status, 401)
            self.assertFalse(json.loads(body)["ok"])

            # Correct password succeeds and issues HttpOnly session cookie
            status, headers, body = self._request("/api/auth/login", method="POST", body={"password": "Test@123"})
            self.assertEqual(status, 200)
            self.assertTrue(json.loads(body)["authenticated"])
            set_cookie = headers.get("Set-Cookie") or ""
            self.assertIn("ms_session=", set_cookie)
            cookie_pair = set_cookie.split(";", 1)[0]

            # Protected endpoints succeed with valid cookie
            status, _, body = self._request("/api/auth/status", headers={"Cookie": cookie_pair})
            self.assertEqual(status, 200)
            self.assertTrue(json.loads(body)["authenticated"])

            status, _, _ = self._request("/api/templates", headers={"Cookie": cookie_pair})
            self.assertEqual(status, 200)

            # Logout clears cookie
            status, headers, _ = self._request("/api/auth/logout", method="POST", headers={"Cookie": cookie_pair})
            self.assertEqual(status, 200)
            self.assertIn("Max-Age=0", headers.get("Set-Cookie") or "")

    def test_import_exported_wrapped_preset_json(self) -> None:
        exported_wrapped = {
            "app": "CineScheduleStudio",
            "version": 1,
            "exportedAt": "2026-12-05T00:00:00.000Z",
            "preset": {
                "header": {"theaterName": "Raghavendra Exported"},
                "design": {"theme": "crimson_marquee", "layoutMode": "poster_fade_rows"},
                "movies": [{"title": "Vrushakarma", "timings": ["10:00 AM"]}],
            },
        }
        status, _, body = self._request(
            "/api/templates",
            method="POST",
            body={"filename": "raghavendra-exported-preset.json", "data": exported_wrapped},
        )
        self.assertEqual(status, 200)
        res = json.loads(body)
        self.assertTrue(res["ok"])
        self.assertEqual(res["template"]["filename"], "raghavendra-exported-preset.json")
        self.assertEqual(res["template"]["data"]["header"]["theaterName"], "Raghavendra Exported")
        self._request("/api/templates/raghavendra-exported-preset.json", method="DELETE")


if __name__ == "__main__":
    unittest.main()
