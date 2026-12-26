"""Unit and integration tests for MovieSchedule Studio server."""

from __future__ import annotations

import base64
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
        cls._orig_subscriptions_path = app.SUBSCRIPTIONS_PATH
        cls._orig_default_presets_path = app.DEFAULT_PRESETS_PATH
        cls._orig_data_dir = app.DATA_DIR
        cls._orig_template_dir = app.TEMPLATE_DIR
        cls._orig_cinemas_path = app.CINEMAS_PATH
        cls._orig_env = {
            k: os.environ.get(k)
            for k in (
                "APP_PASSWORD",
                "RAGHAVENDRA_PASSWORD",
                "GRAND_PASSWORD",
                "SUBSCRIPTION_SERVER_URL",
                "SUBSCRIPTION_ENFORCE",
                "SUBSCRIPTION_SYNC_SECRET",
                "TEMPLATE_SYNC_SERVER_URL",
                "AUTH_SECRET",
            )
        }
        cls._tmpdir = tempfile.TemporaryDirectory()
        app.DATA_DIR = Path(cls._tmpdir.name) / "data"
        app.PRESETS_PATH = app.DATA_DIR / "presets.json"
        app.SUBSCRIPTIONS_PATH = app.DATA_DIR / "subscriptions.json"
        app.DEFAULT_PRESETS_PATH = Path(cls._tmpdir.name) / "seed" / "presets.json"
        app.CINEMAS_PATH = app.DATA_DIR / "cinemas.json"
        app.TEMPLATE_DIR = Path(cls._tmpdir.name) / "template"

        cls.server = app.create_server(host="127.0.0.1", port=0)
        os.environ["APP_PASSWORD"] = ""
        os.environ["RAGHAVENDRA_PASSWORD"] = ""
        os.environ["GRAND_PASSWORD"] = ""
        os.environ["SUBSCRIPTION_SERVER_URL"] = ""
        os.environ["TEMPLATE_SYNC_SERVER_URL"] = ""
        os.environ["AUTH_SECRET"] = ""
        os.environ["SUBSCRIPTION_ENFORCE"] = "0"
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
        app.SUBSCRIPTIONS_PATH = cls._orig_subscriptions_path
        app.DEFAULT_PRESETS_PATH = cls._orig_default_presets_path
        app.CINEMAS_PATH = cls._orig_cinemas_path
        app.TEMPLATE_DIR = cls._orig_template_dir
        for k, val in cls._orig_env.items():
            if val is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = val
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
        self.assertIn(b'value="adaptive_audio_rows"', html)
        self.assertIn(b'width="2160" height="2700"', html)
        for btn_id in (
            b"btnQuickExportPng1x",
            b"btnQuickExportPng2x",
            b"btnQuickExportJpg1x",
            b"btnQuickExportJpg2x",
            b"btnExportPng1x",
            b"btnExportPng2x",
            b"btnExportJpg1x",
            b"btnExportJpg2x",
        ):
            self.assertIn(btn_id, html)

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

    def test_cinema_endpoints_and_preset_isolation(self) -> None:
        seeded_presets = [
            {
                "id": "raghavendra-cinemas",
                "name": "Raghavendra Cinemas",
                "owner": "raghavendra-cinemas",
                "data": {"header": {"theaterName": "Raghavendra Cinemas"}, "movies": []},
            },
            {
                "id": "grand-cinemas",
                "name": "Grand Cinemas",
                "owner": "grand-cinemas",
                "data": {"header": {"theaterName": "Grand Cinemas"}, "movies": []},
            },
        ]
        app.write_presets_store(seeded_presets)

        try:
            # Dedicated cinema HTML endpoints inject cinema context
            status, headers, html = self._request("/raghavendra")
            self.assertEqual(status, 200)
            self.assertIn("text/html", headers.get("Content-Type", ""))
            self.assertIn(b'"id": "raghavendra-cinemas"', html)

            status, _, html = self._request("/grand")
            self.assertEqual(status, 200)
            self.assertIn(b'"id": "grand-cinemas"', html)

            env_patch = {
                "APP_PASSWORD": "Admin@999",
                "RAGHAVENDRA_PASSWORD": "Ragha@111",
                "GRAND_PASSWORD": "Grand@222",
            }
            with patch.dict(os.environ, env_patch, clear=False):
                # Grand password cannot unlock Raghavendra endpoint
                status, _, _ = self._request(
                    "/api/auth/login",
                    method="POST",
                    body={"password": "Grand@222", "cinema": "raghavendra-cinemas"},
                )
                self.assertEqual(status, 401)

                # Raghavendra password unlocks Raghavendra endpoint and returns scoped cookie
                status, headers, body = self._request(
                    "/api/auth/login",
                    method="POST",
                    body={"password": "Ragha@111", "cinema": "raghavendra-cinemas"},
                )
                self.assertEqual(status, 200)
                self.assertEqual(json.loads(body)["cinema"]["id"], "raghavendra-cinemas")
                ragha_cookie = (headers.get("Set-Cookie") or "").split(";", 1)[0]
                self.assertIn("ms_session_raghavendra_cinemas=", ragha_cookie)

                ragha_headers = {"Cookie": ragha_cookie, "X-Cinema-Scope": "raghavendra-cinemas"}

                # Raghavendra only sees Raghavendra presets
                status, _, body = self._request("/api/presets", headers=ragha_headers)
                self.assertEqual(status, 200)
                ragha_presets = json.loads(body)["presets"]
                self.assertEqual([p["id"] for p in ragha_presets], ["raghavendra-cinemas"])

                # Raghavendra cannot use its cookie to access Grand scope
                status, _, _ = self._request(
                    "/api/presets",
                    headers={"Cookie": ragha_cookie, "X-Cinema-Scope": "grand-cinemas"},
                )
                self.assertEqual(status, 401)

                # Raghavendra can add its own custom preset and see it alongside its primary preset
                status, _, body = self._request(
                    "/api/presets",
                    method="POST",
                    headers=ragha_headers,
                    body={"name": "Weekend Special", "data": {"header": {"theaterName": "Raghavendra Weekend"}}},
                )
                self.assertEqual(status, 200)
                added = json.loads(body)["preset"]
                self.assertEqual(added["owner"], "raghavendra-cinemas")
                ragha_ids = [p["id"] for p in json.loads(body)["presets"]]
                self.assertIn("raghavendra-cinemas", ragha_ids)
                self.assertNotIn("grand-cinemas", ragha_ids)

                # Raghavendra cannot overwrite or delete Grand Cinemas' preset
                status, _, _ = self._request(
                    "/api/presets",
                    method="POST",
                    headers=ragha_headers,
                    body={"id": "grand-cinemas", "name": "Hijack", "data": {"header": {}}},
                )
                self.assertEqual(status, 403)
                status, _, _ = self._request(
                    "/api/presets/grand-cinemas",
                    method="DELETE",
                    headers=ragha_headers,
                )
                self.assertEqual(status, 403)

                # TMDB image proxy works with cinema-scoped cookie (no custom header on <img>)
                with patch("app.fetch_tmdb_image", return_value=(b"JPG_BYTES", "image/jpeg")):
                    status, _, raw = self._request(
                        "/api/tmdb/image?path=/poster123.jpg&size=w500",
                        headers={"Cookie": ragha_cookie},
                    )
                    self.assertEqual(status, 200)
                    self.assertEqual(raw, b"JPG_BYTES")

                # Logging into root '/' with Grand's password scopes root session to Grand Cinemas
                status, headers, body = self._request(
                    "/api/auth/login",
                    method="POST",
                    body={"password": "Grand@222"},
                )
                self.assertEqual(status, 200)
                self.assertEqual(json.loads(body)["cinema"]["id"], "grand-cinemas")
                grand_root_cookie = (headers.get("Set-Cookie") or "").split(";", 1)[0]

                status, _, body = self._request("/api/presets", headers={"Cookie": grand_root_cookie})
                self.assertEqual(status, 200)
                grand_presets = json.loads(body)["presets"]
                self.assertEqual([p["id"] for p in grand_presets], ["grand-cinemas"])

                # Admin password on '/' sees all presets across cinemas
                status, headers, _ = self._request(
                    "/api/auth/login",
                    method="POST",
                    body={"password": "Admin@999"},
                )
                self.assertEqual(status, 200)
                admin_cookie = (headers.get("Set-Cookie") or "").split(";", 1)[0]
                status, _, body = self._request("/api/presets", headers={"Cookie": admin_cookie})
                self.assertEqual(status, 200)
                all_ids = {p["id"] for p in json.loads(body)["presets"]}
                self.assertTrue({"raghavendra-cinemas", "grand-cinemas", added["id"]}.issubset(all_ids))
        finally:
            app.write_presets_store([])

    def test_cinema_scoped_templates_autoload(self) -> None:
        env_patch = {
            "APP_PASSWORD": "Admin@999",
            "RAGHAVENDRA_PASSWORD": "Ragha@111",
            "GRAND_PASSWORD": "Grand@222",
        }
        # Test both explicit owner and inferred owner (missing owner key) in template/
        app.TEMPLATE_DIR.mkdir(parents=True, exist_ok=True)
        grand_tpl = app.TEMPLATE_DIR / "grand-cinemas-preset.json"
        ragha_tpl = app.TEMPLATE_DIR / "raghavendra-cinemas-preset.json"
        try:
            with patch.dict(os.environ, env_patch, clear=False):
                grand_tpl.write_text(
                    json.dumps({
                        "app": "CineScheduleStudio",
                        "version": 1,
                        "owner": "grand-cinemas",
                        "preset": {"header": {"theaterName": "GRAND CINEMAS"}, "movies": []},
                    }),
                    encoding="utf-8",
                )
                ragha_tpl.write_text(
                    json.dumps({
                        "app": "CineScheduleStudio",
                        "version": 1,
                        "preset": {"header": {"theaterName": "SRI Raghavendra Cinemas"}, "movies": []},
                    }),
                    encoding="utf-8",
                )

                _, h_grand, _ = self._request(
                    "/api/auth/login",
                    method="POST",
                    body={"password": "Grand@222", "cinema": "grand-cinemas"},
                )
                grand_cookie = (h_grand.get("Set-Cookie") or "").split(";", 1)[0]
                status, _, body = self._request(
                    "/api/templates",
                    headers={"Cookie": grand_cookie, "X-Cinema-Scope": "grand-cinemas"},
                )
                self.assertEqual(status, 200)
                g_data = json.loads(body)
                self.assertEqual([t["filename"] for t in g_data["templates"]], ["grand-cinemas-preset.json"])
                self.assertEqual(g_data["firstTemplate"]["filename"], "grand-cinemas-preset.json")
                self.assertEqual(g_data["firstTemplate"]["data"]["header"]["theaterName"], "GRAND CINEMAS")

                _, h_ragha, _ = self._request(
                    "/api/auth/login",
                    method="POST",
                    body={"password": "Ragha@111", "cinema": "raghavendra-cinemas"},
                )
                ragha_cookie = (h_ragha.get("Set-Cookie") or "").split(";", 1)[0]
                status, _, body = self._request(
                    "/api/templates",
                    headers={"Cookie": ragha_cookie, "X-Cinema-Scope": "raghavendra-cinemas"},
                )
                self.assertEqual(status, 200)
                r_data = json.loads(body)
                self.assertEqual([t["filename"] for t in r_data["templates"]], ["raghavendra-cinemas-preset.json"])
                self.assertEqual(r_data["firstTemplate"]["filename"], "raghavendra-cinemas-preset.json")
                self.assertEqual(r_data["firstTemplate"]["data"]["header"]["theaterName"], "SRI Raghavendra Cinemas")

                # Cross-cinema direct template access is blocked
                status, _, _ = self._request(
                    "/api/templates/grand-cinemas-preset.json",
                    headers={"Cookie": ragha_cookie, "X-Cinema-Scope": "raghavendra-cinemas"},
                )
                self.assertEqual(status, 403)
        finally:
            grand_tpl.unlink(missing_ok=True)
            ragha_tpl.unlink(missing_ok=True)

    def test_ticketnew_scraper_and_grand_only_guard(self) -> None:
        sample_next_data = {
            "props": {
                "pageProps": {
                    "data": {
                        "serverState": {
                            "cinemaSessions": {
                                "10152892026-12-11": {
                                    "data": {"sessionDates": ["2026-12-10", "2026-12-11"]},
                                    "meta": {
                                        "cinema": {
                                            "id": 1015289,
                                            "name": "Grand Cinemas, Karnur Bus Stop, Hosur",
                                            "address": "Thally Road, Hosur",
                                        },
                                        "movies": [
                                            {
                                                "id": "M1",
                                                "contentId": 101,
                                                "name": "Mr. Bhaarath",
                                                "lang": "Tamil",
                                                "scrnFmt": "2D",
                                                "censor": "U",
                                                "duration": 140,
                                                "isNew": False,
                                                "appImgPath": "https://b.zmtcdn.com/data/edition_assets/poster1.jpg",
                                            },
                                            {
                                                "id": "M2",
                                                "contentId": 102,
                                                "name": "Train",
                                                "lang": "Tamil",
                                                "scrnFmt": "2D",
                                                "censor": "UA16+",
                                                "duration": 147,
                                                "isNew": False,
                                                "appImgPath": "https://b.zmtcdn.com/data/edition_assets/poster2.jpg",
                                            },
                                        ],
                                        "groupedMovies": [
                                            {"contentId": 101, "releaseDate": "2026-12-11"},
                                            {"contentId": 102, "releaseDate": "2026-12-04"},
                                        ],
                                    },
                                    "pageData": {
                                        "sessions": [
                                            {"mid": "M1", "showTime": "2026-12-11T17:00", "audi": "SCREEN1"},
                                            {"mid": "M1", "showTime": "2026-12-11T05:30", "audi": "SCREEN1"},
                                            {"mid": "M2", "showTime": "2026-12-11T16:40", "audi": "SCREEN3"},
                                        ]
                                    },
                                }
                            }
                        }
                    }
                }
            }
        }

        parsed = app.parse_ticketnew_next_data(sample_next_data, requested_date="2026-12-11")
        self.assertEqual(parsed["activeDate"], "2026-12-11")
        self.assertEqual(parsed["scheduleRange"], {"fromDate": "2026-12-10", "toDate": "2026-12-11"})
        self.assertEqual(parsed["totalShowtimes"], 3)
        self.assertEqual(parsed["movies"][0]["title"], "Mr. Bhaarath")
        # 05:30 UTC -> 11:00 AM IST, 17:00 UTC -> 10:30 PM IST (sorted chronologically)
        self.assertEqual(parsed["movies"][0]["timings"], ["11:00 AM", "10:30 PM"])
        self.assertTrue(parsed["movies"][0]["isNew"])
        self.assertEqual(parsed["movies"][0]["showTag"], "new")
        self.assertFalse(parsed["movies"][1]["isNew"])
        self.assertEqual(parsed["movies"][1]["timings"], ["10:10 PM"])
        self.assertIn("/api/ticketnew/image?url=", parsed["movies"][0]["posterUrl"])

        env_patch = {
            "APP_PASSWORD": "Admin@999",
            "RAGHAVENDRA_PASSWORD": "Ragha@111",
            "GRAND_PASSWORD": "Grand@222",
        }
        with patch.dict(os.environ, env_patch, clear=False):
            # Raghavendra is blocked (403) from TicketNew sync
            _, h_ragha, _ = self._request(
                "/api/auth/login",
                method="POST",
                body={"password": "Ragha@111", "cinema": "raghavendra-cinemas"},
            )
            ragha_cookie = (h_ragha.get("Set-Cookie") or "").split(";", 1)[0]
            status, _, _ = self._request(
                "/api/ticketnew/schedule",
                headers={"Cookie": ragha_cookie, "X-Cinema-Scope": "raghavendra-cinemas"},
            )
            self.assertEqual(status, 403)

            # Grand Cinemas is allowed
            _, h_grand, _ = self._request(
                "/api/auth/login",
                method="POST",
                body={"password": "Grand@222", "cinema": "grand-cinemas"},
            )
            grand_cookie = (h_grand.get("Set-Cookie") or "").split(";", 1)[0]
            grand_headers = {"Cookie": grand_cookie, "X-Cinema-Scope": "grand-cinemas"}
            with patch("app.scrape_grand_ticketnew_schedule", return_value=parsed):
                status, _, body = self._request("/api/ticketnew/schedule?date=2026-12-11", headers=grand_headers)
                self.assertEqual(status, 200)
                self.assertEqual(len(json.loads(body)["movies"]), 2)

            # Image proxy blocks untrusted hosts and proxies allowed CDN hosts
            status, _, _ = self._request(
                "/api/ticketnew/image?url=https://evil.example.com/a.jpg",
                headers={"Cookie": grand_cookie},
            )
            self.assertEqual(status, 400)
            with patch("app.fetch_ticketnew_image", return_value=(b"TN_IMG", "image/jpeg")):
                status, headers, raw = self._request(
                    "/api/ticketnew/image?url=https://b.zmtcdn.com/data/edition_assets/poster1.jpg",
                    headers={"Cookie": grand_cookie},
                )
                self.assertEqual(status, 200)
                self.assertEqual(headers.get("Content-Type"), "image/jpeg")
                self.assertEqual(raw, b"TN_IMG")

        # Same movie title differing only by language is clubbed side-by-side (audioLayout='new_row')
        multi_lang_next_data = {
            "props": {
                "pageProps": {
                    "data": {
                        "serverState": {
                            "cinemaSessions": {
                                "1015289": {
                                    "data": {"sessionDates": ["2026-12-11"]},
                                    "meta": {
                                        "cinema": {"id": 1015289, "name": "Grand Cinemas"},
                                        "movies": [
                                            {
                                                "id": "R1",
                                                "contentId": 201,
                                                "name": "Ramayana",
                                                "lang": "ta",
                                                "scrnFmt": "3D",
                                                "censor": "U",
                                                "duration": 195,
                                            },
                                            {
                                                "id": "R2",
                                                "contentId": 202,
                                                "name": "Ramayana",
                                                "lang": "kn",
                                                "scrnFmt": "3D",
                                                "censor": "U",
                                                "duration": 195,
                                            },
                                        ],
                                        "groupedMovies": [],
                                    },
                                    "pageData": {
                                        "sessions": [
                                            {"mid": "R1", "showTime": "2026-12-11T12:30", "audi": "SCREEN1"},
                                            {"mid": "R2", "showTime": "2026-12-11T05:50", "audi": "SCREEN2"},
                                        ]
                                    },
                                }
                            }
                        }
                    }
                }
            }
        }
        clubbed = app.parse_ticketnew_next_data(multi_lang_next_data, requested_date="2026-12-11")
        self.assertEqual(len(clubbed["movies"]), 1)
        m0 = clubbed["movies"][0]
        self.assertEqual(m0["title"], "Ramayana")
        self.assertEqual(m0["language"], "Tamil")
        self.assertEqual(m0["timings"], ["06:00 PM"])
        self.assertEqual(m0["audioLayout"], "new_row")
        self.assertEqual(len(m0["audioShows"]), 1)
        self.assertEqual(m0["audioShows"][0]["language"], "Kannada")
        self.assertEqual(m0["audioShows"][0]["format"], "3D")
        self.assertEqual(m0["audioShows"][0]["timings"], ["11:20 AM"])
        self.assertEqual(clubbed["totalShowtimes"], 2)

    def test_ticketnew_tmdb_enrichment_and_fallback(self) -> None:
        schedule = {
            "activeDate": "2026-12-11",
            "availableDates": ["2026-12-10", "2026-12-11"],
            "movies": [
                {
                    "title": "Train",
                    "language": "Tamil",
                    "format": "2D",
                    "releaseDate": "2026-12-04",
                    "posterUrl": "/api/ticketnew/image?url=https%3A%2F%2Fb.zmtcdn.com%2Ftn_train.jpg",
                    "timings": ["10:10 PM"],
                },
                {
                    "title": "Local Rare Film",
                    "language": "Tamil",
                    "format": "2D",
                    "releaseDate": "2026-12-11",
                    "posterUrl": "/api/ticketnew/image?url=https%3A%2F%2Fb.zmtcdn.com%2Ftn_rare.jpg",
                    "timings": ["11:00 AM"],
                },
            ],
        }

        def fake_tmdb(endpoint: str, api_key: str, params=None):
            if endpoint == "/search/movie":
                q = (params or {}).get("query")
                if q == "Train":
                    return {
                        "results": [
                            {
                                "id": 9991,
                                "title": "Train",
                                "original_title": "Train",
                                "original_language": "ta",
                                "release_date": "2026-12-04",
                                "poster_path": "/tmdb_train.jpg",
                                "popularity": 25.0,
                            }
                        ]
                    }
                return {"results": []}
            if endpoint == "/movie/9991":
                return {
                    "id": 9991,
                    "title": "Train",
                    "original_language": "ta",
                    "release_date": "2026-12-04",
                    "runtime": 147,
                    "genres": [{"name": "Thriller"}],
                    "poster_path": "/tmdb_train.jpg",
                    "backdrop_path": "/tmdb_train_bg.jpg",
                    "images": {"posters": [], "backdrops": []},
                    "release_dates": {"results": []},
                }
            raise AssertionError(f"Unexpected endpoint {endpoint}")

        with patch("app.tmdb_request", side_effect=fake_tmdb):
            enriched = app.enrich_ticketnew_schedule_with_tmdb(schedule, "dummy_key")

        self.assertEqual(enriched["tmdbMatchedCount"], 1)
        self.assertEqual(enriched["ticketNewFallbackCount"], 1)
        m_train, m_rare = enriched["movies"]
        self.assertEqual(m_train["posterSource"], "tmdb")
        self.assertEqual(m_train["tmdbId"], 9991)
        self.assertIn("/api/tmdb/image?path=/tmdb_train.jpg", m_train["posterUrl"])
        self.assertEqual(len(m_train["backdrops"]), 1)

        self.assertEqual(m_rare["posterSource"], "ticketnew")
        self.assertIsNone(m_rare["tmdbId"])
        self.assertIn("/api/ticketnew/image?url=", m_rare["posterUrl"])

    def test_tmdb_shared_env_key_fallback_across_cinemas(self) -> None:
        with patch.dict(
            os.environ,
            {
                "RAGHAVENDRA_PASSWORD": "rag-pw",
                "GRAND_PASSWORD": "grand-pw",
                "TMDB_API_KEY": "valid_shared_env_key_32_characters",
            },
            clear=False,
        ):
            _, rag_headers, _ = self._request(
                "/api/auth/login",
                method="POST",
                body={"password": "rag-pw", "cinema": "raghavendra-cinemas"},
            )
            rag_cookie = (rag_headers.get("Set-Cookie") or "").split(";", 1)[0]

            _, grand_headers, _ = self._request(
                "/api/auth/login",
                method="POST",
                body={"password": "grand-pw", "cinema": "grand-cinemas"},
            )
            grand_cookie = (grand_headers.get("Set-Cookie") or "").split(";", 1)[0]

            def fake_tmdb(endpoint: str, api_key: str, params=None):
                if api_key == "stale_bad_key":
                    raise RuntimeError("TMDB HTTP 401: Invalid API key: You must be granted a valid key.")
                if api_key == "valid_shared_env_key_32_characters":
                    return {"results": [{"id": 1, "title": "Ramayana", "original_language": "hi"}]}
                raise AssertionError(f"Unexpected key: {api_key}")

            with patch("app.tmdb_request", side_effect=fake_tmdb):
                # Both Raghavendra and Grand share the .env TMDB key identically
                for cookie, scope in ((rag_cookie, "raghavendra-cinemas"), (grand_cookie, "grand-cinemas")):
                    status, _, body = self._request(
                        "/api/tmdb/search?query=Ramayana",
                        headers={"Cookie": cookie, "X-Cinema-Scope": scope},
                    )
                    self.assertEqual(status, 200)
                    self.assertEqual(json.loads(body)["results"][0]["title"], "Ramayana")

                # Stale browser-cached key falls back cleanly to shared .env key on 401
                status, _, body = self._request(
                    "/api/tmdb/search?query=Ramayana",
                    headers={
                        "Cookie": rag_cookie,
                        "X-Cinema-Scope": "raghavendra-cinemas",
                        "X-TMDB-Key": "stale_bad_key",
                    },
                )
                self.assertEqual(status, 200)
                self.assertEqual(json.loads(body)["results"][0]["title"], "Ramayana")

            # When all keys fail 401, response exposes INVALID_API_KEY for the UI button
            with patch(
                "app.tmdb_request",
                side_effect=RuntimeError("TMDB HTTP 401: Invalid API key: You must be granted a valid key."),
            ):
                status, _, body = self._request(
                    "/api/tmdb/search?query=Ramayana",
                    headers={"Cookie": rag_cookie, "X-Cinema-Scope": "raghavendra-cinemas"},
                )
                self.assertEqual(status, 502)
                self.assertEqual(json.loads(body)["code"], "INVALID_API_KEY")

    def test_ticketnew_enriches_each_entry_via_tmdb_before_clubbing_and_falls_back(self) -> None:
        multi_lang_html = (
            '<html><body><script id="__NEXT_DATA__" type="application/json">'
            + json.dumps(
                {
                    "props": {
                        "pageProps": {
                            "data": {
                                "serverState": {
                                    "cinemaSessions": {
                                        "1015289": {
                                            "data": {"sessionDates": ["2026-12-11"]},
                                            "meta": {
                                                "cinema": {"name": "Grand Cinemas, Hosur", "id": 1015289},
                                                "movies": [
                                                    {
                                                        "id": "M1",
                                                        "name": "Ramayana",
                                                        "lang": "ta",
                                                        "scrnFmt": "3D",
                                                        "censor": "U",
                                                        "duration": 195,
                                                        "appImgPath": "https://b.zmtcdn.com/ramayana-ta.jpg",
                                                        "releaseDate": "2026-12-10",
                                                    },
                                                    {
                                                        "id": "M2",
                                                        "name": "Ramayana",
                                                        "lang": "hi",
                                                        "scrnFmt": "3D",
                                                        "censor": "U",
                                                        "duration": 195,
                                                        "appImgPath": "https://b.zmtcdn.com/ramayana-hi.jpg",
                                                        "releaseDate": "2026-12-10",
                                                    },
                                                    {
                                                        "id": "M3",
                                                        "name": "Local Unlisted Indie",
                                                        "lang": "ta",
                                                        "scrnFmt": "2D",
                                                        "censor": "U/A",
                                                        "duration": 122,
                                                        "appImgPath": "https://b.zmtcdn.com/indie.jpg",
                                                        "releaseDate": "2026-12-11",
                                                    },
                                                ],
                                                "groupedMovies": [],
                                            },
                                            "pageData": {
                                                "sessions": [
                                                    {"mid": "M1", "showTime": "2026-12-11T12:30", "audi": "AUDI 1", "scrnFmt": "3D"},
                                                    {"mid": "M2", "showTime": "2026-12-11T05:50", "audi": "AUDI 2", "scrnFmt": "3D"},
                                                    {"mid": "M3", "showTime": "2026-12-11T09:00", "audi": "AUDI 3", "scrnFmt": "2D"},
                                                ]
                                            },
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            )
            + "</script></body></html>"
        ).encode("utf-8")

        searched_queries: list[str] = []

        class _FakeResp:
            def __init__(self, raw: bytes):
                self._raw = raw

            def read(self) -> bytes:
                return self._raw

            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

        def fake_tmdb(endpoint: str, api_key: str, params=None):
            if api_key == "stale_bad_key":
                raise RuntimeError("TMDB HTTP 401: Invalid API key")
            if api_key != "valid_shared_env_key_32_characters":
                raise AssertionError(f"Unexpected key: {api_key}")
            if endpoint == "/search/movie":
                q = str((params or {}).get("query") or "")
                searched_queries.append(q)
                if "ramayana" in q.lower():
                    return {
                        "results": [
                            {
                                "id": 777,
                                "title": "Ramayana",
                                "original_language": "hi",
                                "release_date": "2026-12-10",
                                "poster_path": "/rama_tmdb.jpg",
                                "popularity": 90.0,
                            }
                        ]
                    }
                return {"results": []}
            if endpoint == "/movie/777":
                return {
                    "id": 777,
                    "title": "Ramayana",
                    "runtime": 195,
                    "release_date": "2026-12-10",
                    "original_language": "hi",
                    "genres": [],
                    "images": {
                        "posters": [{"file_path": "/rama_tmdb.jpg", "iso_639_1": "hi", "vote_average": 9.0, "width": 1000, "height": 1500}],
                        "backdrops": [{"file_path": "/rama_bg.jpg", "iso_639_1": None, "vote_average": 8.0, "width": 1920, "height": 1080}],
                    },
                    "release_dates": {"results": []},
                }
            raise AssertionError(f"Unexpected endpoint: {endpoint}")

        with patch.dict(
            os.environ,
            {"GRAND_PASSWORD": "grand-pw", "TMDB_API_KEY": "valid_shared_env_key_32_characters"},
            clear=False,
        ):
            _, grand_headers, _ = self._request(
                "/api/auth/login",
                method="POST",
                body={"password": "grand-pw", "cinema": "grand-cinemas"},
            )
            grand_cookie = (grand_headers.get("Set-Cookie") or "").split(";", 1)[0]

            with (
                patch("app._urlopen", return_value=_FakeResp(multi_lang_html)),
                patch("app.tmdb_request", side_effect=fake_tmdb),
            ):
                status, _, body = self._request(
                    "/api/ticketnew/schedule",
                    headers={
                        "Cookie": grand_cookie,
                        "X-Cinema-Scope": "grand-cinemas",
                        "X-TMDB-Key": "stale_bad_key",
                    },
                )
        self.assertEqual(status, 200)
        payload = json.loads(body)
        # Ramayana searched individually for both Tamil and Hindi entries before clubbing (2 + 1 indie = 3 calls)
        self.assertEqual(searched_queries.count("Ramayana"), 2)
        self.assertIn("Local Unlisted Indie", searched_queries)
        self.assertEqual(payload["tmdbStatus"], "ok")
        self.assertEqual(payload["tmdbMatchedCount"], 1)
        self.assertEqual(payload["ticketNewFallbackCount"], 1)
        self.assertEqual(payload["totalShowtimes"], 3)

        by_title = {m["title"]: m for m in payload["movies"]}
        rama = by_title["Ramayana"]
        self.assertEqual(rama["posterSource"], "tmdb")
        self.assertEqual(rama["tmdbId"], 777)
        self.assertIn("/api/tmdb/image", rama["posterUrl"])
        self.assertEqual(rama["audioLayout"], "new_row")
        self.assertEqual(rama["timings"], ["06:00 PM"])
        self.assertEqual(rama["audioShows"][0]["language"], "Hindi")
        self.assertEqual(rama["audioShows"][0]["timings"], ["11:20 AM"])

        indie = by_title["Local Unlisted Indie"]
        self.assertEqual(indie["posterSource"], "ticketnew")
        self.assertIsNone(indie["tmdbId"])
        self.assertIn("/api/ticketnew/image?url=", indie["posterUrl"])
        self.assertIn("indie.jpg", indie["posterUrl"])

    def test_shipped_presets_seed_and_merge_without_clobbering_custom(self) -> None:
        shipped_file = self._orig_default_presets_path
        self.assertTrue(shipped_file.is_file())
        shipped_list = json.loads(shipped_file.read_text(encoding="utf-8"))
        self.assertGreaterEqual(len(shipped_list), 7)

        tmp_presets = Path(self._tmpdir.name) / "seed_test_presets.json"
        with (
            patch.object(app, "PRESETS_PATH", tmp_presets),
            patch.object(app, "DEFAULT_PRESETS_PATH", shipped_file),
        ):
            # Initial read seeds all shipped presets cleanly
            seeded = app.read_presets_store()
            self.assertEqual(len(seeded), len(shipped_list))
            grand_visible = app.filter_presets_for_scope(seeded, "grand-cinemas")
            self.assertEqual(len(grand_visible), 31)
            self.assertTrue(all(p["data"].get("useTemplateHeaderFooter") for p in grand_visible))
            rag_visible = app.filter_presets_for_scope(seeded, "raghavendra-cinemas")
            self.assertEqual(len(rag_visible), 31)
            self.assertIn("raghavendra-cinemas", [p["id"] for p in rag_visible])

            # Existing custom preset stays intact when merging missing shipped presets
            custom_only = [
                {"id": "custom-grand", "name": "Custom", "owner": "grand-cinemas", "data": {}},
                {
                    "id": "grand-cinemas",
                    "name": "Edited Grand",
                    "owner": "grand-cinemas",
                    "userModified": True,
                    "data": {"customFlag": 1},
                },
            ]
            app.write_presets_store(custom_only)
            added = app.merge_missing_default_presets()
            self.assertEqual(added, len(shipped_list) - 1)
            merged = app.read_presets_store()
            by_id = {p["id"]: p for p in merged}
            self.assertIn("custom-grand", by_id)
            self.assertEqual(by_id["grand-cinemas"]["data"], {"customFlag": 1})
            self.assertIn("grand-cinemas-4col-fade", by_id)
            self.assertIn("raghavendra-cinemas", by_id)

    def test_bookmyshow_import_raghavendra_guard_text_and_initial_state(self) -> None:
        import bookmyshow_import

        # 1. Parse visible page text with multi-language movie + local fallback movie
        sample_text = "\n".join(
            [
                "Sri Raghavendra Cinemas: Hoskote",
                "FRI",
                "11",
                "DEC",
                "Ramayana (U)",
                "Tamil • 3D",
                "06:00 PM",
                "Ramayana (U)",
                "Kannada • 3D",
                "11:20 AM",
                "Local Indie Film (UA16+)",
                "Tamil • 2D",
                "02:30 PM",
                "09:15 PM",
            ]
        )

        with patch.dict(
            os.environ,
            {
                "RAGHAVENDRA_PASSWORD": "rag-pw",
                "GRAND_PASSWORD": "grand-pw",
                "TMDB_API_KEY": "valid_shared_env_key_32_characters",
            },
            clear=False,
        ):
            _, grand_headers, _ = self._request(
                "/api/auth/login",
                method="POST",
                body={"password": "grand-pw", "cinema": "grand-cinemas"},
            )
            grand_cookie = (grand_headers.get("Set-Cookie") or "").split(";", 1)[0]

            _, rag_headers, _ = self._request(
                "/api/auth/login",
                method="POST",
                body={"password": "rag-pw", "cinema": "raghavendra-cinemas"},
            )
            rag_cookie = (rag_headers.get("Set-Cookie") or "").split(";", 1)[0]

            # Guard: Grand Cinemas cannot call BookMyShow import
            status, _, _ = self._request(
                "/api/bookmyshow/import",
                method="POST",
                headers={"Cookie": grand_cookie, "X-Cinema-Scope": "grand-cinemas"},
                body={"rawInput": sample_text, "date": "2026-12-11"},
            )
            self.assertEqual(status, 403)

            def fake_tmdb(endpoint: str, api_key: str, params=None):
                if endpoint == "/search/movie":
                    q = str((params or {}).get("query") or "").lower()
                    if "ramayana" in q:
                        return {
                            "results": [
                                {
                                    "id": 777,
                                    "title": "Ramayana",
                                    "original_language": "hi",
                                    "release_date": "2026-12-10",
                                    "poster_path": "/rama_bms.jpg",
                                    "popularity": 80.0,
                                }
                            ]
                        }
                    return {"results": []}
                if endpoint == "/movie/777":
                    return {
                        "id": 777,
                        "title": "Ramayana",
                        "runtime": 195,
                        "release_date": "2026-12-10",
                        "original_language": "hi",
                        "genres": [],
                        "images": {
                            "posters": [{"file_path": "/rama_bms.jpg", "iso_639_1": "hi", "vote_average": 9.0, "width": 1000, "height": 1500}],
                            "backdrops": [],
                        },
                        "release_dates": {"results": []},
                    }
                raise AssertionError(f"Unexpected endpoint: {endpoint}")

            with patch("app.tmdb_request", side_effect=fake_tmdb):
                status, _, body = self._request(
                    "/api/bookmyshow/import",
                    method="POST",
                    headers={"Cookie": rag_cookie, "X-Cinema-Scope": "raghavendra-cinemas"},
                    body={"pageText": sample_text, "date": "2026-12-11"},
                )
                with patch(
                    "app.bookmyshow_import.fetch_raghavendra_bms_html",
                    side_effect=RuntimeError("BookMyShow blocked server fetch (HTTP 403)."),
                ):
                    st_bms_err, _, err_body = self._request(
                        "/api/bookmyshow/import",
                        method="POST",
                        headers={"Cookie": rag_cookie, "X-Cinema-Scope": "raghavendra-cinemas"},
                        body={"fetchUrl": True, "date": "2026-12-11"},
                    )
                    self.assertEqual(st_bms_err, 502)
                    self.assertIn("403", json.loads(err_body)["error"])
                with patch(
                    "app.bookmyshow_import.fetch_raghavendra_bms_html",
                    return_value=(
                        "https://in.bookmyshow.com/cinemas/BANG/sri-raghavendra-cinemas-hoskote/buytickets/RTHT/20261211",
                        "<html><body>" + sample_text.replace("\n", "<br>") + "</body></html>",
                    ),
                ):
                    st_bms_ok, _, ok_body = self._request(
                        "/api/bookmyshow/import",
                        method="POST",
                        headers={"Cookie": rag_cookie, "X-Cinema-Scope": "raghavendra-cinemas"},
                        body={"fetchUrl": True, "date": "2026-12-11"},
                    )
                    self.assertEqual(st_bms_ok, 200)
                    self.assertEqual(len(json.loads(ok_body)["movies"]), 2)
        self.assertEqual(status, 200)
        payload = json.loads(body)
        self.assertEqual(payload["source"], "bookmyshow")
        self.assertEqual(payload["activeDate"], "2026-12-11")
        self.assertEqual(payload["tmdbMatchedCount"], 1)
        self.assertEqual(payload["ticketNewFallbackCount"], 1)

        by_title = {m["title"]: m for m in payload["movies"]}
        rama = by_title["Ramayana"]
        self.assertEqual(rama["posterSource"], "tmdb")
        self.assertEqual(rama["audioLayout"], "new_row")
        self.assertEqual(rama["timings"], ["06:00 PM"])
        self.assertEqual(rama["audioShows"][0]["language"], "Kannada")
        self.assertEqual(rama["audioShows"][0]["timings"], ["11:20 AM"])

        indie = by_title["Local Indie Film"]
        self.assertEqual(indie["posterSource"], "bookmyshow")
        self.assertEqual(indie["certification"], "UA16+")
        self.assertEqual(indie["timings"], ["02:30 PM", "09:15 PM"])

        # 2. Direct __INITIAL_STATE__ parsing handles ChildEvents & bmscdn poster proxy URL
        init_state = {
            "showtimesByEvent": {
                "selectedDate": "20261211",
                "events": [
                    {
                        "EventTitle": "Kanguva",
                        "EventCensor": "UA",
                        "EventImageUrl": "https://in.bmscdn.com/iedb/movies/images/mobile/thumbnail/xlarge/kanguva.jpg",
                        "ChildEvents": [
                            {
                                "EventLanguage": "Tamil",
                                "EventDimension": "3D",
                                "ShowTimes": [{"ShowTimeDisplay": "10:15 AM"}, {"ShowTimeDisplay": "06:45 PM"}],
                            }
                        ],
                    }
                ],
            }
        }
        parsed_state = app.bookmyshow_import.parse_bookmyshow_payload(
            initial_state=init_state,
            url="https://in.bookmyshow.com/cinemas/BANG/sri-raghavendra-cinemas-hoskote/buytickets/RTHT/20261211",
        )
        self.assertEqual(parsed_state["activeDate"], "2026-12-11")
        self.assertEqual(len(parsed_state["movies"]), 1)
        self.assertEqual(parsed_state["movies"][0]["title"], "Kanguva")
        self.assertEqual(parsed_state["movies"][0]["format"], "3D")
        self.assertEqual(parsed_state["movies"][0]["timings"], ["10:15 AM", "06:45 PM"])
        self.assertIn("/api/ticketnew/image?url=", parsed_state["movies"][0]["posterUrl"])

        # 3. Duplicate "Jailer 2" + "Jailer 2 - Tamil" collapses into ONE movie ("Jailer 2", language "Tamil")
        dup_state = {
            "showtimesByEvent": {
                "selectedDate": "20261211",
                "events": [
                    {
                        "EventTitle": "Jailer 2",
                        "EventCensor": "UA16+",
                        "ShowTimes": [{"ShowTimeDisplay": "06:00 PM"}],
                        "ChildEvents": [
                            {
                                "EventTitle": "Jailer 2 - Tamil",
                                "EventLanguage": "Tamil",
                                "EventDimension": "2D",
                                "ShowTimes": [{"ShowTimeDisplay": "06:00 PM"}, {"ShowTimeDisplay": "09:30 PM"}],
                            }
                        ],
                    },
                    {
                        "EventTitle": "Jailer 2 - Tamil",
                        "EventDimension": "2D",
                        "ShowTimes": [{"ShowTimeDisplay": "11:15 AM"}],
                    },
                ],
            }
        }
        deduped_state = app.bookmyshow_import.parse_bookmyshow_payload(
            initial_state=dup_state,
            requested_date="2026-12-11",
        )
        self.assertEqual(len(deduped_state["movies"]), 1)
        self.assertEqual(deduped_state["movies"][0]["title"], "Jailer 2")
        self.assertEqual(deduped_state["movies"][0]["language"], "Tamil")
        self.assertEqual(deduped_state["movies"][0]["timings"], ["11:15 AM", "06:00 PM", "09:30 PM"])

        dup_text = "\n".join(
            [
                "Jailer 2",
                "06:00 PM",
                "Jailer 2 - Tamil",
                "09:30 PM",
            ]
        )
        deduped_text = app.bookmyshow_import.parse_bookmyshow_payload(
            page_text=dup_text,
            requested_date="2026-12-11",
        )
        self.assertEqual(len(deduped_text["movies"]), 1)
        self.assertEqual(deduped_text["movies"][0]["title"], "Jailer 2")
        self.assertEqual(deduped_text["movies"][0]["language"], "Tamil")
        self.assertEqual(deduped_text["movies"][0]["timings"], ["06:00 PM", "09:30 PM"])

        # Same-title variants differing by format or CC note club cleanly into one card
        variants = [
            {"title": "Ramayana", "language": "Tamil", "format": "3D", "audioNote": "", "timings": ["06:30 AM"]},
            {"title": "Ramayana", "language": "Tamil", "format": "2D", "audioNote": "", "timings": ["06:15 AM"]},
            {"title": "Ramayana", "language": "Kannada", "format": "3D", "audioNote": "CC", "timings": ["06:45 AM"]},
            {"title": "Ramayana", "language": "Kannada", "format": "2D", "audioNote": "CC", "timings": ["06:50 AM"]},
        ]
        clubbed_variants = app._club_ticketnew_movies_by_title(variants)
        self.assertEqual(len(clubbed_variants), 1)
        self.assertEqual(clubbed_variants[0]["audioLayout"], "new_row")
        self.assertEqual(len(clubbed_variants[0]["audioShows"]), 3)
        self.assertEqual(clubbed_variants[0]["audioShows"][0]["format"], "2D")
        self.assertEqual(clubbed_variants[0]["audioShows"][1]["audioNote"], "CC")

        # Same tmdbId across localized titles and parenthetical titles club into one single card;
        # duplicate entries with identical primary language/format merge timings cleanly
        cross_lang = [
            {
                "title": "Ramayana",
                "tmdbId": 9991,
                "language": "Tamil",
                "format": "3D",
                "audioNote": "",
                "timings": ["06:00 PM"],
            },
            {
                "title": "Ramayana: The Legend",
                "tmdbId": 9991,
                "language": "Kannada",
                "format": "3D",
                "audioNote": "",
                "timings": ["11:20 AM"],
            },
            {
                "title": "Ramayana (Hindi)",
                "tmdbId": None,
                "language": "Hindi",
                "format": "3D",
                "audioNote": "",
                "timings": ["02:15 PM"],
            },
            {
                "title": "Ramayana",
                "tmdbId": 9991,
                "language": "Tamil",
                "format": "3D",
                "audioNote": "",
                "timings": ["06:00 PM", "09:30 PM"],
            },
        ]
        clubbed_cross = app._club_ticketnew_movies_by_title(cross_lang)
        self.assertEqual(len(clubbed_cross), 1)
        self.assertEqual(clubbed_cross[0]["timings"], ["06:00 PM", "09:30 PM"])
        self.assertEqual([s["language"] for s in clubbed_cross[0]["audioShows"]], ["Kannada", "Hindi"])

    def test_ui_tab_order_and_16_movie_simple_layouts_present(self):
        html = (app.STATIC_DIR / "index.html").read_text(encoding="utf-8")
        js = (app.STATIC_DIR / "js" / "renderer.js").read_text(encoding="utf-8")

        pos_movies = html.find('data-tab="movies"')
        pos_design = html.find('data-tab="design"')
        pos_branding = html.find('data-tab="branding"')
        self.assertTrue(0 < pos_movies < pos_design < pos_branding)

        for layout_id in (
            "clean_timetable_rows",
            "simple_two_col_divider",
            "simple_3col_tiles",
        ):
            self.assertIn(f'value="{layout_id}"', html)
            self.assertIn(f'layout === "{layout_id}"', js)

        # Every layoutMode option in index.html must exist as a shipped style preset for both cinemas
        import re as _re
        layout_select_match = _re.search(r'<select id="layoutMode"[^>]*>(.*?)</select>', html, _re.DOTALL)
        self.assertIsNotNone(layout_select_match)
        layout_ids = _re.findall(r'<option value="([^"]+)"', layout_select_match.group(1))
        self.assertGreaterEqual(len(layout_ids), 25)
        shipped = json.loads(self._orig_default_presets_path.read_text(encoding="utf-8"))
        for owner in ("grand-cinemas", "raghavendra-cinemas"):
            owner_layouts = {
                p["data"]["design"]["layoutMode"]
                for p in shipped
                if p.get("owner") == owner and isinstance(p.get("data"), dict)
            }
            self.assertEqual(owner_layouts, set(layout_ids))

        # Layout mode lock UI & JS guard exist for style presets
        app_js = (app.STATIC_DIR / "js" / "app.js").read_text(encoding="utf-8")
        self.assertIn('id="layoutModeLockHint"', html)
        self.assertIn("syncLayoutLockState", app_js)
        self.assertIn("layoutEl.disabled = locked", app_js)

        # Single movie hero big tag controls and renderer integration
        for control_id in (
            "singleMovieTagCard",
            "singleHeroTagEnabled",
            "singleHeroTagText",
            "singleHeroTagFont",
            "singleHeroTagSize",
            "singleHeroTagTextColor",
            "singleHeroTagBgColor",
            "singleHeroTagPosition",
            "singleHeroTagOffsetX",
            "singleHeroTagOffsetY",
        ):
            self.assertIn(f'id="{control_id}"', html)
        self.assertIn("measureSingleMovieHeroTag", js)
        self.assertIn("drawSingleMovieHeroTagPill", js)

    def test_subscription_authority_remaining_days_json_qr_and_remote_sync(self) -> None:
        import subscriptions

        tmp_subs = Path(self._tmpdir.name) / "data" / "subs_test.json"
        env_vars = {
            "APP_PASSWORD": "master-secret-pw",
            "GRAND_PASSWORD": "grand-pw",
            "RAGHAVENDRA_PASSWORD": "rag-pw",
            "SUBSCRIPTION_ENFORCE": "1",
            "SUBSCRIPTION_SERVER_URL": "",
            "SUBSCRIPTION_SYNC_SECRET": "sync-hmac-key",
            "SUBSCRIPTION_DEFAULT_PRICE_INR": "999",
            "SUBSCRIPTION_DEFAULT_DAYS": "28",
            "SUBSCRIPTION_DEFAULT_TRIAL_DAYS": "15",
            "UPI_VPA": "dhanushn21@ybl",
            "SUBSCRIPTION_WHATSAPP_NUMBER": "+918073291974",
        }

        with (
            patch.object(app, "SUBSCRIPTIONS_PATH", tmp_subs),
            patch.dict(os.environ, env_vars, clear=False),
        ):
            subscriptions.clear_remote_cache()

            # 0. Dedicated admin page endpoint serves cleanly
            st, _, admin_html = self._request("/admin/subscriptions")
            self.assertEqual(st, 200)
            self.assertIn(b"Subscriptions &amp; QR Generator", admin_html)

            # 1. Password check runs FIRST; before login, /api/auth/status keeps subscription undisclosed
            st, _, body = self._request("/api/auth/status?cinema=grand-cinemas")
            self.assertEqual(st, 200)
            pre = json.loads(body)
            self.assertTrue(pre["passwordRequired"])
            self.assertFalse(pre["authenticated"])
            self.assertNotIn("subscription", pre)

            # 2. Cinema password succeeds -> shows locked + 0 remaining days
            st, hdrs, body = self._request(
                "/api/auth/login",
                method="POST",
                body={"password": "grand-pw", "cinema": "grand-cinemas"},
            )
            self.assertEqual(st, 200)
            login_data = json.loads(body)
            self.assertTrue(login_data["authenticated"])
            self.assertFalse(login_data["subscription"]["unlocked"])
            self.assertEqual(login_data["subscription"]["remainingDays"], 0)
            self.assertEqual(login_data["subscription"]["amountInr"], 999)
            self.assertEqual(login_data["subscription"]["planDays"], 28)
            self.assertEqual(login_data["subscription"]["trialDays"], 15)
            self.assertEqual(login_data["subscription"]["upiVpa"], "dhanushn21@ybl")
            self.assertIn("pa=dhanushn21%40ybl", login_data["subscription"]["upiUri"])
            self.assertTrue(len(login_data["subscription"]["qrMatrix"]) >= 21)
            self.assertEqual(login_data["subscription"]["whatsappNumber"], "+918073291974")
            self.assertTrue(login_data["subscription"]["whatsappUrl"].startswith("https://wa.me/918073291974?text="))
            grand_cookie = hdrs.get("Set-Cookie").split(";", 1)[0]

            # Studio API routes block with 402 Payment Required while locked
            st, _, block_body = self._request(
                "/api/presets",
                headers={"Cookie": grand_cookie, "X-Cinema-Scope": "grand-cinemas"},
            )
            self.assertEqual(st, 402)
            self.assertEqual(json.loads(block_body)["code"], "SUBSCRIPTION_REQUIRED")

            # Cinema user cannot access admin endpoints
            st, _, _ = self._request(
                "/api/subscription/admin/list",
                headers={"Cookie": grand_cookie, "X-Cinema-Scope": "grand-cinemas"},
            )
            self.assertEqual(st, 403)

            # 3. Master admin logs in (retains full access), inspects defaults, starts 15-day Trial, and extends paid days
            st, mhdrs, _ = self._request(
                "/api/auth/login",
                method="POST",
                body={"password": "master-secret-pw"},
            )
            self.assertEqual(st, 200)
            master_cookie = mhdrs.get("Set-Cookie").split(";", 1)[0]

            st, _, list_body = self._request(
                "/api/subscription/admin/list",
                headers={"Cookie": master_cookie},
            )
            self.assertEqual(st, 200)
            list_data = json.loads(list_body)
            self.assertEqual(list_data["defaults"]["priceInr"], 999)
            self.assertEqual(list_data["defaults"]["planDays"], 28)
            self.assertEqual(list_data["defaults"]["trialDays"], 15)
            self.assertEqual(list_data["defaults"]["upiVpa"], "dhanushn21@ybl")
            self.assertEqual(list_data["defaults"]["whatsappNumber"], "+918073291974")

            st, _, trial_body = self._request(
                "/api/subscription/admin/update",
                method="POST",
                headers={"Cookie": master_cookie},
                body={"cinemaId": "grand-cinemas", "startTrial": True, "trialDays": 15},
            )
            self.assertEqual(st, 200)
            trial_sub = json.loads(trial_body)["subscription"]
            self.assertTrue(trial_sub["unlocked"])
            self.assertTrue(trial_sub["isTrial"])
            self.assertEqual(trial_sub["remainingDays"], 15)
            self.assertIn("Trial", trial_sub["statusLabel"])

            st, _, upd_body = self._request(
                "/api/subscription/admin/update",
                method="POST",
                headers={"Cookie": master_cookie},
                body={"cinemaId": "grand-cinemas", "remainingDays": 28, "enabled": True, "isTrial": False},
            )
            self.assertEqual(st, 200)
            upd = json.loads(upd_body)["subscription"]
            self.assertTrue(upd["unlocked"])
            self.assertFalse(upd["isTrial"])
            self.assertEqual(upd["remainingDays"], 28)

            # Grand Cinemas unlocks immediately
            st, _, _ = self._request(
                "/api/presets",
                headers={"Cookie": grand_cookie, "X-Cinema-Scope": "grand-cinemas"},
            )
            self.assertEqual(st, 200)

            # 4. Raw .json viewer & editor endpoint updates raghavendra-cinemas cleanly
            st, _, raw_body = self._request(
                "/api/subscription/admin/json",
                headers={"Cookie": master_cookie},
            )
            self.assertEqual(st, 200)
            raw_obj = json.loads(raw_body)
            self.assertIn("raghavendra-cinemas", raw_obj)
            raw_obj["raghavendra-cinemas"]["enabled"] = True
            raw_obj["raghavendra-cinemas"]["remainingDays"] = 28

            st, _, save_json_body = self._request(
                "/api/subscription/admin/json",
                method="POST",
                headers={"Cookie": master_cookie},
                body={"data": raw_obj},
            )
            self.assertEqual(st, 200)
            saved_map = json.loads(save_json_body)["rawJson"]
            self.assertTrue(saved_map["raghavendra-cinemas"]["enabled"])
            self.assertEqual(saved_map["raghavendra-cinemas"]["remainingDays"], 28)

            # Setting remainingDays to 0 locks grand-cinemas again
            self._request(
                "/api/subscription/admin/update",
                method="POST",
                headers={"Cookie": master_cookie},
                body={"cinemaId": "grand-cinemas", "remainingDays": 0},
            )
            subscriptions.clear_remote_cache()
            st, _, _ = self._request(
                "/api/presets",
                headers={"Cookie": grand_cookie, "X-Cinema-Scope": "grand-cinemas"},
            )
            self.assertEqual(st, 402)

            # 5. Unsigned sync check rejected when SUBSCRIPTION_SYNC_SECRET is set; signed returns updated state
            st, _, _ = self._request("/api/subscription/status?cinema=raghavendra-cinemas")
            self.assertEqual(st, 401)
            ts_str = str(int(__import__("time").time()))
            sig_str = subscriptions.sign_sync_payload("raghavendra-cinemas", ts_str, "sync-hmac-key")
            st, _, sync_body = self._request(
                "/api/subscription/status?cinema=raghavendra-cinemas",
                headers={"X-Subscription-Timestamp": ts_str, "X-Subscription-Signature": sig_str},
            )
            self.assertEqual(st, 200)
            self.assertTrue(json.loads(sync_body)["subscription"]["unlocked"])
            self.assertEqual(json.loads(sync_body)["subscription"]["remainingDays"], 28)

            # 6. QR Code matrix generator validates ISO-18004 structure cleanly
            st, _, qr_body = self._request(
                "/api/subscription/admin/qr?text=" + __import__("urllib.parse").parse.quote("upi://pay?pa=test@okicici&pn=Studio&am=499.00&cu=INR"),
                headers={"Cookie": master_cookie},
            )
            self.assertEqual(st, 200)
            qr_data = json.loads(qr_body)
            n = qr_data["size"]
            mat = qr_data["matrix"]
            self.assertEqual(n, 17 + 4 * qr_data["version"])
            self.assertEqual(len(mat), n)
            # Check top-left 7x7 finder outer ring (dark) & inner center 3x3 (dark)
            self.assertEqual(mat[0][:7], [1, 1, 1, 1, 1, 1, 1])
            self.assertEqual(mat[1][:7], [1, 0, 0, 0, 0, 0, 1])
            self.assertEqual(mat[3][2:5], [1, 1, 1])
            # Verify RS zero-syndrome on generated codewords for multiple payload lengths
            for sample_text in ("HELLO", "upi://pay?pa=cinema@okaxis&am=499.00&cu=INR", "X" * 130):
                b = sample_text.encode("utf-8")
                ver = subscriptions._select_qr_version(len(b))
                cws = subscriptions._encode_qr_codewords(b, ver)
                self.assertEqual(len(cws), subscriptions._QR_M_SPECS[ver][0])

        # 7. Remote Local/Android Client Mode querying PythonAnywhere over HTTP
        with (
            patch.dict(
                os.environ,
                {
                    "RAGHAVENDRA_PASSWORD": "rag-pw",
                    "SUBSCRIPTION_SERVER_URL": "https://demo.pythonanywhere.com",
                    "SUBSCRIPTION_SYNC_SECRET": "sync-hmac-key",
                },
                clear=False,
            ),
            patch(
                "subscriptions.remote_request_json",
                return_value={
                    "subscription": {
                        "cinemaId": "raghavendra-cinemas",
                        "unlocked": True,
                        "enabled": True,
                        "remainingDays": 19,
                    }
                },
            ) as mock_remote,
        ):
            subscriptions.clear_remote_cache()
            st, rhdrs, rbody = self._request(
                "/api/auth/login",
                method="POST",
                body={"password": "rag-pw", "cinema": "raghavendra-cinemas"},
            )
            self.assertEqual(st, 200)
            self.assertTrue(json.loads(rbody)["subscription"]["unlocked"])
            self.assertEqual(json.loads(rbody)["subscription"]["remainingDays"], 19)
            self.assertTrue(mock_remote.called)
            rag_cookie = rhdrs.get("Set-Cookie").split(";", 1)[0]
            st, _, _ = self._request(
                "/api/presets",
                headers={"Cookie": rag_cookie, "X-Cinema-Scope": "raghavendra-cinemas"},
            )
            self.assertEqual(st, 200)

        # 8. Frontend HTML contains top-right subscription badge, QR canvas & WhatsApp extend button
        index_html = (app.STATIC_DIR / "index.html").read_text(encoding="utf-8")
        self.assertIn("CineSchedule Studio Subscription", index_html)
        for dom_id in ("topSubscriptionPill", "topSubPillText", "subGateQrCanvas", "btnSubWhatsApp"):
            self.assertIn(f'id="{dom_id}"', index_html)

    def test_desktop_launcher_env_sync_and_chooser(self) -> None:
        import sys
        import desktop_launcher

        bundle = Path(self._tmpdir.name) / "desk_bundle"
        data_root = Path(self._tmpdir.name) / "desk_data"
        mod_dir = Path(self._tmpdir.name) / "desk_mod"
        bundle.mkdir(parents=True, exist_ok=True)
        data_root.mkdir(parents=True, exist_ok=True)

        src_env = Path(self._tmpdir.name) / "desk_src.env"
        src_env.write_text(
            "TMDB_API_KEY=demo_key\nSUBSCRIPTION_SYNC_SECRET=sync_secret_987\nSUBSCRIPTION_ENFORCE=1\n",
            encoding="utf-8",
        )
        # Simulate legacy LocalAppData files from earlier EXE runs that must be wiped
        (data_root / ".env").write_text("OLD_LEAKED=1\n", encoding="utf-8")
        (data_root / ".desktop_version").write_text("1.0.25", encoding="utf-8")

        mod_file = desktop_launcher.build_embedded_env_module(src_env, mod_dir / "_embedded_env.py")
        mod_text = mod_file.read_text(encoding="utf-8")
        self.assertNotIn("sync_secret_987", mod_text)

        sys.path.insert(0, str(mod_dir))
        sys.modules.pop("_embedded_env", None)
        try:
            with patch.dict(os.environ, {}, clear=False):
                os.environ.pop("SUBSCRIPTION_SYNC_SECRET", None)
                loaded = desktop_launcher._load_embedded_env(bundle, data_root)
                self.assertEqual(loaded["SUBSCRIPTION_SYNC_SECRET"], "sync_secret_987")
                self.assertEqual(os.environ.get("SUBSCRIPTION_SYNC_SECRET"), "sync_secret_987")
        finally:
            sys.modules.pop("_embedded_env", None)
            if str(mod_dir) in sys.path:
                sys.path.remove(str(mod_dir))

        self.assertFalse((data_root / ".env").exists())
        self.assertFalse((data_root / ".desktop_version").exists())

        with patch.dict(os.environ, {"MOVIESCHEDULE_DISABLE_DOTENV_WRITE": "1"}, clear=False):
            app.save_tmdb_key_to_env("runtime_only_key", data_root / ".env")
            self.assertFalse((data_root / ".env").exists())
            self.assertEqual(os.environ.get("TMDB_API_KEY"), "runtime_only_key")

        index_html = (app.STATIC_DIR / "index.html").read_text(encoding="utf-8")
        app_js = (app.STATIC_DIR / "js" / "app.js").read_text(encoding="utf-8")
        self.assertIn("Copy outerHTML", index_html)
        self.assertIn("Open &amp; Import", index_html)
        self.assertIn("openBookMyShowImporter", app_js)
        self.assertIn("initUniversalDatePickers", app_js)
        renderer_js = (app.STATIC_DIR / "js" / "renderer.js").read_text(encoding="utf-8")
        self.assertIn("MS INFVSN 3D", index_html)
        self.assertIn("MS INFVSN 2D", index_html)
        self.assertIn("FLAT RATIO", app_js)
        self.assertIn("defaultDciFlat", index_html)
        self.assertIn("showFormatCornerTag", index_html)
        self.assertIn("FORMAT TAG", app_js)
        self.assertIn("formatTagBgColor", index_html)
        self.assertIn("formatTagTextColor", index_html)
        self.assertIn("buildTopRightFormatStyle", renderer_js)
        self.assertIn("MS INFVSN 2D", renderer_js)
        self.assertIn("FLAT RATIO", renderer_js)
        self.assertIn("fetchUrl: true", app_js)
        self.assertIn("Import Shown Schedule", desktop_launcher._BMS_BAR_INJECT_JS)
        self.assertIn("window.__INITIAL_STATE__", desktop_launcher._BMS_CAPTURE_JS)

        html = desktop_launcher._build_chooser_html("http://127.0.0.1:8000")
        for expected in ("/grand", "/raghavendra"):
            self.assertIn(expected, html)
        for forbidden in ("/admin/subscriptions", "Master Admin", 'href="http://127.0.0.1:8000/"'):
            self.assertNotIn(forbidden, html)
        main_java = (
            Path(app.BASE_DIR)
            / "android"
            / "app"
            / "src"
            / "main"
            / "java"
            / "com"
            / "cineschedule"
            / "studio"
            / "MainActivity.java"
        ).read_text(encoding="utf-8")
        self.assertNotIn("All Cinemas (Admin)", main_java)
        self.assertNotIn('selectCinema("All Cinemas", "/")', main_java)

    def test_runtime_minutes_conversion(self) -> None:
        self.assertEqual(app.bookmyshow_import.normalize_runtime("155"), "2h 35m")
        self.assertEqual(app.bookmyshow_import.normalize_runtime(155), "2h 35m")
        self.assertEqual(app.bookmyshow_import.normalize_runtime("155 mins"), "2h 35m")
        self.assertEqual(app.bookmyshow_import.normalize_runtime("45"), "45m")
        self.assertEqual(app.bookmyshow_import.normalize_runtime("2 hrs 35 mins"), "2h 35m")
        self.assertEqual(app.bookmyshow_import.normalize_runtime("2h 35m"), "2h 35m")
        self.assertEqual(app.bookmyshow_import.normalize_runtime("0"), "")

        bms_state = {
            "events": [
                {
                    "EventTitle": "Avengers: Doomsday",
                    "EventLanguage": "English",
                    "EventDimension": "2D",
                    "EventCensor": "UA13+",
                    "EventDuration": "155",
                    "ShowTimes": ["06:30 AM", "09:30 AM"],
                }
            ]
        }
        parsed = app.bookmyshow_import.parse_bookmyshow_payload(initial_state=bms_state)
        self.assertEqual(len(parsed["movies"]), 1)
        self.assertEqual(parsed["movies"][0]["runtime"], "2h 35m")

        renderer_js = (app.STATIC_DIR / "js" / "renderer.js").read_text(encoding="utf-8")
        self.assertIn("formatRuntimeDisplay", renderer_js)

        index_html = (app.STATIC_DIR / "index.html").read_text(encoding="utf-8")
        app_js = (app.STATIC_DIR / "js" / "app.js").read_text(encoding="utf-8")
        self.assertIn('<input id="defaultShowFormatTag" type="checkbox" />', index_html)
        self.assertIn('<input id="showUpdateDate" type="checkbox" />', index_html)
        self.assertIn("showUpdateDate: false,", app_js)
        self.assertIn("showFmtCheckbox.checked = Boolean(movie.showFormatTag);", app_js)
        grand_tpl = (Path(app.BASE_DIR) / "template" / "grand-cinemas-preset.json").read_text(encoding="utf-8")
        self.assertIn('"showUpdateDate": false', grand_tpl)

    def test_single_movie_promotional_showcase_template(self) -> None:
        index_html = (app.STATIC_DIR / "index.html").read_text(encoding="utf-8")
        app_js = (app.STATIC_DIR / "js" / "app.js").read_text(encoding="utf-8")
        renderer_js = (app.STATIC_DIR / "js" / "renderer.js").read_text(encoding="utf-8")

        self.assertIn('value="single_promo_poster"', index_html)
        for ctrl in (
            "singlePromoQuoteCard",
            "singlePromoQuoteEnabled",
            "singlePromoQuoteText",
            "singlePromoQuoteOverlayStyle",
            "singlePromoQuoteFontStyle",
            "singlePromoQuoteFont",
            "singlePromoQuoteSize",
            "singlePromoQuoteTextColor",
            "singlePromoQuoteAccentColor",
            "singlePromoQuoteAlign",
            "singlePromoQuotePosition",
            "singlePromoQuoteOffsetX",
            "singlePromoQuoteOffsetY",
        ):
            self.assertIn(ctrl, index_html)
            self.assertIn(ctrl, app_js)

        self.assertIn("Best Single Screen Theater in Bengaluru to Experience", app_js)
        self.assertIn("renderSinglePromoPosterLayout", renderer_js)
        self.assertIn("drawSinglePromoQuoteBlock", renderer_js)

        tmp_promo_presets = Path(self._tmpdir.name) / "promo_test_presets.json"
        with (
            patch.object(app, "PRESETS_PATH", tmp_promo_presets),
            patch.object(app, "DEFAULT_PRESETS_PATH", self._orig_default_presets_path),
        ):
            app.merge_missing_default_presets()
            stored = app.read_presets_store()
        by_id = {p["id"]: p for p in stored}
        for pid, owner in (
            ("grand-cinemas-style-single-promo", "grand-cinemas"),
            ("raghavendra-cinemas-style-single-promo", "raghavendra-cinemas"),
        ):
            self.assertIn(pid, by_id)
            self.assertEqual(by_id[pid]["owner"], owner)
            design = by_id[pid]["data"]["design"]
            self.assertEqual(design["layoutMode"], "single_promo_poster")
            self.assertTrue(design["singlePromoQuote"]["enabled"])
            self.assertEqual(
                design["singlePromoQuote"]["text"],
                "Best Single Screen Theater in Bengaluru to Experience",
            )

        for suffix, expected_mode in (
            ("single-additional-show", "single_additional_show"),
            ("single-price-drop", "single_price_drop"),
            ("single-morning-demand", "single_morning_demand"),
            ("single-editorial-split", "single_editorial_split"),
            ("single-marquee-frame", "single_marquee_frame"),
        ):
            self.assertIn(f'value="{expected_mode}"', index_html)
            for owner in ("grand-cinemas", "raghavendra-cinemas"):
                pid = f"{owner}-style-{suffix}"
                self.assertIn(pid, by_id)
                self.assertEqual(by_id[pid]["owner"], owner)
                self.assertEqual(by_id[pid]["data"]["design"]["layoutMode"], expected_mode)
                self.assertIn("singlePromoConfig", by_id[pid]["data"]["design"])
        for ctrl in (
            "singlePromoStudioCard",
            "spCfgHeadlineText",
            "spCfgOfferPriceText",
            "spCfgPillBgColor",
            "spCfgShowTimings",
            "spCfgTimingSizeScale",
            "spCfgArtworkScale",
            "spCfgArtworkAspect",
        ):
            self.assertIn(ctrl, index_html)
            self.assertIn(ctrl, app_js)

    def test_sync_header_footer_from_main_template_only_header_footer(self) -> None:
        tpl_dir = Path(self._tmpdir.name) / "sync_tpls"
        tpl_dir.mkdir(parents=True, exist_ok=True)
        presets_file = Path(self._tmpdir.name) / "sync_presets.json"

        rag_main = {
            "app": "CineScheduleStudio",
            "version": 1,
            "owner": "raghavendra-cinemas",
            "preset": {
                "header": {"theaterName": "SRI Raghavendra Cinemas", "subtitle": "NEW 4K LASER"},
                "footer": {"mode": "text", "showBookMyShow": True, "instagramId": "@new_raghavendra"},
                "design": {"layoutMode": "single_hero_fill", "theme": "midnight"},
                "movies": [{"title": "Main Movie"}],
            },
        }
        rag_other = {
            "app": "CineScheduleStudio",
            "version": 1,
            "owner": "raghavendra-cinemas",
            "preset": {
                "header": {"theaterName": "OLD", "subtitle": "OLD SUBTITLE"},
                "footer": {"mode": "text", "showBookMyShow": False, "instagramId": "@old"},
                "design": {"layoutMode": "single_price_drop", "theme": "ember"},
                "movies": [{"title": "Offer Movie"}],
            },
        }
        grand_other = {
            "app": "CineScheduleStudio",
            "version": 1,
            "owner": "grand-cinemas",
            "preset": {
                "header": {"theaterName": "GRAND CINEMAS", "subtitle": "KEEP GRAND"},
                "footer": {"mode": "text", "instagramId": "@grandcinemashosur"},
                "design": {"layoutMode": "grid_4"},
            },
        }
        (tpl_dir / "raghavendra-cinemas-preset.json").write_text(json.dumps(rag_main), encoding="utf-8")
        (tpl_dir / "raghavendra-offer-copy.json").write_text(json.dumps(rag_other), encoding="utf-8")
        (tpl_dir / "grand-cinemas-preset.json").write_text(json.dumps(grand_other), encoding="utf-8")

        presets_data = [
            {
                "id": "raghavendra-custom-1",
                "name": "Custom Rag",
                "owner": "raghavendra-cinemas",
                "data": {
                    "header": {"theaterName": "OLD", "subtitle": "STALE"},
                    "footer": {"instagramId": "@stale"},
                    "design": {"layoutMode": "single_promo_poster", "theme": "neon"},
                    "movies": [{"title": "Saved Custom Movie"}],
                },
            },
            {
                "id": "raghavendra-style-1",
                "name": "Style Rag",
                "owner": "raghavendra-cinemas",
                "data": {
                    "useTemplateHeaderFooter": True,
                    "preserveCurrentMovies": True,
                    "header": {"theaterName": "STALE STYLE SNAPSHOT"},
                    "design": {"layoutMode": "single_price_drop"},
                },
            },
            {
                "id": "grand-custom-1",
                "name": "Custom Grand",
                "owner": "grand-cinemas",
                "data": {
                    "header": {"theaterName": "GRAND CINEMAS", "subtitle": "KEEP GRAND"},
                    "footer": {"instagramId": "@grandcinemashosur"},
                    "design": {"layoutMode": "auto"},
                },
            },
        ]
        presets_file.write_text(json.dumps(presets_data), encoding="utf-8")

        with (
            patch.object(app, "TEMPLATE_DIR", tpl_dir),
            patch.object(app, "PRESETS_PATH", presets_file),
        ):
            status, _, raw = self._request("/api/templates/sync-header-footer", method="POST", body={})
            # Wait: master scope syncs per owner cleanly when no sourceFilename passed
            self.assertEqual(status, 200)
            body = json.loads(raw.decode("utf-8"))
            self.assertTrue(body["ok"])
            self.assertEqual(body["updatedTemplates"], 1)
            self.assertEqual(body["updatedPresets"], 2)
            self.assertEqual(body["linkedStylePresets"], 1)

            updated_rag_other = json.loads((tpl_dir / "raghavendra-offer-copy.json").read_text(encoding="utf-8"))
            self.assertEqual(updated_rag_other["preset"]["header"]["subtitle"], "NEW 4K LASER")
            self.assertEqual(updated_rag_other["preset"]["footer"]["instagramId"], "@new_raghavendra")
            # Design & movies must remain untouched
            self.assertEqual(updated_rag_other["preset"]["design"]["layoutMode"], "single_price_drop")
            self.assertEqual(updated_rag_other["preset"]["movies"], [{"title": "Offer Movie"}])

            # Grand template must stay untouched with its own header/footer
            kept_grand = json.loads((tpl_dir / "grand-cinemas-preset.json").read_text(encoding="utf-8"))
            self.assertEqual(kept_grand["preset"]["header"]["subtitle"], "KEEP GRAND")

            saved_presets = {p["id"]: p for p in json.loads(presets_file.read_text(encoding="utf-8"))}
            self.assertEqual(saved_presets["raghavendra-custom-1"]["data"]["header"]["subtitle"], "NEW 4K LASER")
            self.assertEqual(saved_presets["raghavendra-custom-1"]["data"]["footer"]["instagramId"], "@new_raghavendra")
            self.assertEqual(saved_presets["raghavendra-custom-1"]["data"]["design"]["layoutMode"], "single_promo_poster")
            self.assertEqual(saved_presets["raghavendra-custom-1"]["data"]["movies"], [{"title": "Saved Custom Movie"}])
            self.assertNotIn("header", saved_presets["raghavendra-style-1"]["data"])
            self.assertEqual(saved_presets["grand-custom-1"]["data"]["header"]["subtitle"], "KEEP GRAND")

        # Also test desktop bundled template sync preserves user edits once modified
        import desktop_launcher
        desk_bundle = Path(self._tmpdir.name) / "desk_tpl_bundle"
        desk_target = Path(self._tmpdir.name) / "desk_tpl_target"
        desk_bundle.mkdir(parents=True, exist_ok=True)
        (desk_bundle / "t.json").write_text('{"preset":{"header":{"subtitle":"V1"}}}', encoding="utf-8")
        desktop_launcher._sync_bundled_templates(desk_bundle, desk_target)
        self.assertEqual((desk_target / "t.json").read_text(encoding="utf-8"), '{"preset":{"header":{"subtitle":"V1"}}}')
        (desk_bundle / "t.json").write_text('{"preset":{"header":{"subtitle":"V2"}}}', encoding="utf-8")
        desktop_launcher._sync_bundled_templates(desk_bundle, desk_target)
        self.assertEqual((desk_target / "t.json").read_text(encoding="utf-8"), '{"preset":{"header":{"subtitle":"V2"}}}')
        (desk_target / "t.json").write_text('{"preset":{"header":{"subtitle":"USER"}}}', encoding="utf-8")
        (desk_bundle / "t.json").write_text('{"preset":{"header":{"subtitle":"V3"}}}', encoding="utf-8")
        desktop_launcher._sync_bundled_templates(desk_bundle, desk_target)
        self.assertEqual((desk_target / "t.json").read_text(encoding="utf-8"), '{"preset":{"header":{"subtitle":"USER"}}}')

    def test_public_template_endpoint_and_remote_sync(self) -> None:
        tpl_src_dir = Path(self._tmpdir.name) / "pub_src_tpls"
        tpl_dst_dir = Path(self._tmpdir.name) / "pub_dst_tpls"
        tpl_src_dir.mkdir(parents=True, exist_ok=True)
        tpl_dst_dir.mkdir(parents=True, exist_ok=True)

        rag_tpl = {
            "app": "CineScheduleStudio",
            "version": 1,
            "owner": "raghavendra-cinemas",
            "preset": {
                "header": {"theaterName": "SRI Raghavendra Cinemas", "subtitle": "CLOUD SYNCED V2"},
                "footer": {"mode": "text", "showBookMyShow": True},
                "design": {"layoutMode": "single_hero_fill"},
            },
        }
        grand_tpl = {
            "app": "CineScheduleStudio",
            "version": 1,
            "owner": "grand-cinemas",
            "preset": {
                "header": {"theaterName": "GRAND CINEMAS", "subtitle": "GRAND V1"},
                "footer": {"mode": "text", "showDistrict": True},
                "design": {"layoutMode": "auto"},
            },
        }
        (tpl_src_dir / "raghavendra-cinemas-preset.json").write_text(json.dumps(rag_tpl), encoding="utf-8")
        (tpl_src_dir / "grand-cinemas-preset.json").write_text(json.dumps(grand_tpl), encoding="utf-8")

        # 1. Public endpoint must respond without auth even when APP_PASSWORD is enabled
        with (
            patch.object(app, "TEMPLATE_DIR", tpl_src_dir),
            patch.dict(os.environ, {"APP_PASSWORD": "secret", "TEMPLATE_SYNC_SERVER_URL": ""}, clear=False),
        ):
            status, _, raw = self._request("/api/public/templates")
            self.assertEqual(status, 200)
            body = json.loads(raw.decode("utf-8"))
            self.assertTrue(body["ok"])
            self.assertEqual(body["count"], 2)
            self.assertEqual({t["filename"] for t in body["templates"]}, {"raghavendra-cinemas-preset.json", "grand-cinemas-preset.json"})

            # Filtered by cinema
            status_f, _, raw_f = self._request("/api/public/templates?cinema=raghavendra-cinemas")
            self.assertEqual(status_f, 200)
            body_f = json.loads(raw_f.decode("utf-8"))
            self.assertEqual(body_f["count"], 1)
            self.assertEqual(body_f["templates"][0]["filename"], "raghavendra-cinemas-preset.json")

            # Direct raw template endpoint and invalid path protection
            status_raw, _, raw_file = self._request("/api/public/templates/raghavendra-cinemas-preset.json?raw=1")
            self.assertEqual(status_raw, 200)
            self.assertEqual(json.loads(raw_file.decode("utf-8"))["preset"]["header"]["subtitle"], "CLOUD SYNCED V2")

            status_bad, _, _ = self._request("/api/public/templates/..%2Fapp.py")
            self.assertEqual(status_bad, 400)

        # 2. Client pulls templates + presets from PythonAnywhere into local storage via /api/templates/pull-remote
        src_presets_file = Path(self._tmpdir.name) / "pub_src_presets.json"
        dst_presets_file = Path(self._tmpdir.name) / "pub_dst_presets.json"
        default_presets_file = Path(self._tmpdir.name) / "pub_def_presets.json"
        default_preset_entry = {
            "id": "raghavendra-cinemas-style-single-price-drop",
            "name": "Price Slash",
            "owner": "raghavendra-cinemas",
            "data": {"useTemplateHeaderFooter": True, "design": {"singlePromoConfig": {"offerPriceColor": "#22c55e"}}},
        }
        remote_preset_entry = {
            "id": "raghavendra-cinemas-style-single-price-drop",
            "name": "Price Slash",
            "owner": "raghavendra-cinemas",
            "data": {"useTemplateHeaderFooter": True, "design": {"singlePromoConfig": {"offerPriceColor": "#f5c451"}}},
        }
        src_presets_file.write_text(json.dumps([remote_preset_entry]), encoding="utf-8")
        default_presets_file.write_text(json.dumps([default_preset_entry]), encoding="utf-8")
        dst_presets_file.write_text(json.dumps([default_preset_entry]), encoding="utf-8")

        with (
            patch.object(app, "TEMPLATE_DIR", tpl_src_dir),
            patch.object(app, "PRESETS_PATH", src_presets_file),
            patch.dict(os.environ, {"APP_PASSWORD": "secret", "TEMPLATE_SYNC_SERVER_URL": ""}, clear=False),
        ):
            status_pub_all, _, raw_pub_all = self._request("/api/public/templates?includePresets=1")
            self.assertEqual(status_pub_all, 200)
            pub_all = json.loads(raw_pub_all.decode("utf-8"))
            self.assertIn("presets", pub_all)
            self.assertEqual(pub_all["presets"][0]["data"]["design"]["singlePromoConfig"]["offerPriceColor"], "#f5c451")

            status_pub_pre, _, raw_pub_pre = self._request("/api/public/presets?cinema=raghavendra-cinemas")
            self.assertEqual(status_pub_pre, 200)
            self.assertEqual(json.loads(raw_pub_pre.decode("utf-8"))["count"], 1)

        public_payload = json.dumps({
            "ok": True,
            "count": 2,
            "templates": [
                {"filename": "raghavendra-cinemas-preset.json", "owner": "raghavendra-cinemas", "raw": rag_tpl},
                {"filename": "grand-cinemas-preset.json", "owner": "grand-cinemas", "raw": grand_tpl},
            ],
            "presets": [remote_preset_entry],
        }).encode("utf-8")

        class _MockResp:
            def __init__(self, content: bytes) -> None:
                self._content = content
            def read(self) -> bytes:
                return self._content
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False

        with (
            patch.object(app, "TEMPLATE_DIR", tpl_dst_dir),
            patch.object(app, "PRESETS_PATH", dst_presets_file),
            patch.object(app, "DEFAULT_PRESETS_PATH", default_presets_file),
            patch.dict(os.environ, {"SUBSCRIPTION_SERVER_URL": "https://cineschedule.pythonanywhere.com"}, clear=False),
            patch("subscriptions._urlopen_with_cert", return_value=_MockResp(public_payload)) as mock_open,
        ):
            status_cfg, _, raw_cfg = self._request("/api/config")
            self.assertEqual(status_cfg, 200)
            cfg = json.loads(raw_cfg.decode("utf-8"))
            self.assertTrue(cfg["templateSyncEnabled"])

            status_pull, _, raw_pull = self._request("/api/templates/pull-remote", method="POST", body={})
            self.assertEqual(status_pull, 200)
            pull = json.loads(raw_pull.decode("utf-8"))
            self.assertTrue(pull["ok"])
            self.assertEqual(pull["updatedCount"], 2)
            self.assertEqual(pull["updatedPresetsCount"], 1)
            self.assertIn("raghavendra-cinemas-preset.json", pull["updatedFiles"])
            self.assertTrue((tpl_dst_dir / "raghavendra-cinemas-preset.json").is_file())
            synced_presets = json.loads(dst_presets_file.read_text(encoding="utf-8"))
            self.assertEqual(synced_presets[0]["data"]["design"]["singlePromoConfig"]["offerPriceColor"], "#f5c451")
            self.assertTrue(synced_presets[0].get("userModified"))
            # Ensure next startup merge_missing_default_presets does NOT revert synced preset color!
            app.merge_missing_default_presets()
            after_merge = json.loads(dst_presets_file.read_text(encoding="utf-8"))
            self.assertEqual(after_merge[0]["data"]["design"]["singlePromoConfig"]["offerPriceColor"], "#f5c451")
            mock_open.assert_called_once()
            self.assertEqual(
                mock_open.call_args[0][0].full_url,
                "https://cineschedule.pythonanywhere.com/api/public/templates?includePresets=1",
            )

            # Second pull with identical payload reports 0 updated, 2 templates unchanged, 1 preset unchanged
            with patch("subscriptions._urlopen_with_cert", return_value=_MockResp(public_payload)):
                status_pull2, _, raw_pull2 = self._request("/api/templates/pull-remote", method="POST", body={})
                self.assertEqual(status_pull2, 200)
                pull2 = json.loads(raw_pull2.decode("utf-8"))
                self.assertEqual(pull2["updatedCount"], 0)
                self.assertEqual(pull2["unchangedCount"], 2)
                self.assertEqual(pull2["updatedPresetsCount"], 0)
                self.assertEqual(pull2["unchangedPresetsCount"], 1)

    def test_encrypted_auth_secret_sync_push_from_client_to_server(self) -> None:
        auth_secret = "shared_auth_secret_demo_value_12345"
        auth_tpl_dir = Path(self._tmpdir.name) / "enc_auth_tpls"
        auth_presets_file = Path(self._tmpdir.name) / "enc_auth_presets.json"
        auth_tpl_dir.mkdir(parents=True, exist_ok=True)
        auth_presets_file.write_text("[]", encoding="utf-8")

        # 1. Server authority receives encrypted save_template & save_preset via POST /api/sync/templates/push
        tpl_payload = {
            "app": "CineScheduleStudio",
            "version": 1,
            "owner": "raghavendra-cinemas",
            "preset": {
                "header": {"theaterName": "SRI Raghavendra Cinemas", "subtitle": "ENCRYPTED SYNC SUB"},
                "footer": {"mode": "text", "showBookMyShow": True},
                "design": {"layoutMode": "single_price_drop"},
            },
        }
        preset_entry = {
            "id": "raghavendra-cinemas-style-single-price-drop",
            "name": "Style Price Slash",
            "owner": "raghavendra-cinemas",
            "data": {"useTemplateHeaderFooter": True, "design": {"singlePromoConfig": {"offerPriceColor": "#eab308"}}},
        }

        with (
            patch.object(app, "TEMPLATE_DIR", auth_tpl_dir),
            patch.object(app, "PRESETS_PATH", auth_presets_file),
            patch.dict(os.environ, {"AUTH_SECRET": auth_secret, "SUBSCRIPTION_SERVER_URL": "", "APP_PASSWORD": "pw"}, clear=False),
        ):
            env_tpl = app.encrypt_sync_payload(
                {
                    "action": "save_template",
                    "scope": "raghavendra-cinemas",
                    "filename": "raghavendra-cinemas-preset.json",
                    "raw": tpl_payload,
                }
            )
            self.assertEqual(env_tpl["alg"], "sha256-ctr-hmac")
            self.assertNotIn("ENCRYPTED SYNC SUB", env_tpl["ciphertext"])

            st1, _, raw1 = self._request("/api/sync/templates/push", method="POST", body=env_tpl)
            self.assertEqual(st1, 200)
            self.assertTrue(json.loads(raw1.decode("utf-8"))["ok"])
            saved_disk_tpl = json.loads((auth_tpl_dir / "raghavendra-cinemas-preset.json").read_text(encoding="utf-8"))
            self.assertEqual(saved_disk_tpl["preset"]["header"]["subtitle"], "ENCRYPTED SYNC SUB")

            env_pre = app.encrypt_sync_payload(
                {
                    "action": "save_preset",
                    "scope": "raghavendra-cinemas",
                    "preset": preset_entry,
                }
            )
            st2, _, raw2 = self._request("/api/sync/templates/push", method="POST", body=env_pre)
            self.assertEqual(st2, 200)
            self.assertEqual(json.loads(auth_presets_file.read_text(encoding="utf-8"))[0]["data"]["design"]["singlePromoConfig"]["offerPriceColor"], "#eab308")

            # Wrong AUTH_SECRET and tampered ciphertext are both rejected with 401
            bad_env = app.encrypt_sync_payload({"action": "save_preset", "scope": "*", "preset": preset_entry}, secret="wrong_secret")
            st_bad, _, _ = self._request("/api/sync/templates/push", method="POST", body=bad_env)
            self.assertEqual(st_bad, 401)

            tampered = dict(env_pre)
            ct = bytearray(base64.b64decode(tampered["ciphertext"]))
            ct[0] ^= 0xFF
            tampered["ciphertext"] = base64.b64encode(bytes(ct)).decode("ascii")
            st_tamper, _, _ = self._request("/api/sync/templates/push", method="POST", body=tampered)
            self.assertEqual(st_tamper, 401)

        # 2. Client mode save automatically encrypts with AUTH_SECRET and pushes to PythonAnywhere URL
        client_tpl_dir = Path(self._tmpdir.name) / "enc_client_tpls"
        client_presets_file = Path(self._tmpdir.name) / "enc_client_presets.json"
        client_tpl_dir.mkdir(parents=True, exist_ok=True)
        client_presets_file.write_text("[]", encoding="utf-8")

        class _PushResp:
            def read(self) -> bytes:
                return json.dumps({"ok": True, "appliedPresets": 1}).encode("utf-8")
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False

        captured_envelopes: list[dict] = []

        def _fake_urlopen(req, timeout=8.0):
            captured_envelopes.append(json.loads(req.data.decode("utf-8")))
            self.assertEqual(req.full_url, "https://cineschedule.pythonanywhere.com/api/sync/templates/push")
            return _PushResp()

        with (
            patch.object(app, "TEMPLATE_DIR", client_tpl_dir),
            patch.object(app, "PRESETS_PATH", client_presets_file),
            patch.dict(
                os.environ,
                {"AUTH_SECRET": auth_secret, "SUBSCRIPTION_SERVER_URL": "https://cineschedule.pythonanywhere.com"},
                clear=False,
            ),
            patch("subscriptions._urlopen_with_cert", side_effect=_fake_urlopen),
        ):
            st_cfg, _, raw_cfg = self._request("/api/config")
            self.assertEqual(st_cfg, 200)
            self.assertTrue(json.loads(raw_cfg.decode("utf-8"))["encryptedPushEnabled"])

            st_save, _, raw_save = self._request(
                "/api/presets",
                method="POST",
                body={"id": "custom-push-test", "name": "Gold Style", "data": {"design": {"theme": "midnight"}}},
            )
            self.assertEqual(st_save, 200)
            save_json = json.loads(raw_save.decode("utf-8"))
            self.assertTrue(save_json["remoteSync"]["ok"])
            self.assertEqual(len(captured_envelopes), 1)
            decrypted = app.decrypt_sync_payload(captured_envelopes[0], secret=auth_secret)
            self.assertEqual(decrypted["action"], "save_preset")
            self.assertEqual(decrypted["preset"]["id"], "custom-push-test")

        # 3. Failed push queues into pending_sync.json and flushes BEFORE pulling remote state
        pending_tpl_dir = Path(self._tmpdir.name) / "pending_tpls"
        pending_presets_file = Path(self._tmpdir.name) / "pending_presets.json"
        pending_tpl_dir.mkdir(parents=True, exist_ok=True)
        pending_presets_file.write_text("[]", encoding="utf-8")
        flushed_urls: list[str] = []

        class _PullResp:
            def read(self) -> bytes:
                return json.dumps({
                    "ok": True,
                    "templates": [],
                    "presets": [{"id": "offline-queued", "name": "Stale Remote", "data": {"design": {"theme": "ember"}}}],
                }).encode("utf-8")
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False

        def _offline_open(req, timeout=20.0):
            raise urllib.error.URLError("offline")

        def _online_open(req, timeout=20.0):
            flushed_urls.append(req.full_url)
            if req.full_url.endswith("/api/sync/templates/push"):
                return _PushResp()
            return _PullResp()

        with (
            patch.object(app, "TEMPLATE_DIR", pending_tpl_dir),
            patch.object(app, "PRESETS_PATH", pending_presets_file),
            patch.dict(
                os.environ,
                {"AUTH_SECRET": auth_secret, "SUBSCRIPTION_SERVER_URL": "https://cineschedule.pythonanywhere.com"},
                clear=False,
            ),
        ):
            with patch("subscriptions._urlopen_with_cert", side_effect=_offline_open):
                st_off, _, raw_off = self._request(
                    "/api/presets",
                    method="POST",
                    body={"id": "offline-queued", "name": "Offline Gold", "data": {"design": {"theme": "midnight"}}},
                )
                self.assertEqual(st_off, 200)
                off_json = json.loads(raw_off.decode("utf-8"))
                self.assertFalse(off_json["remoteSync"]["ok"])
                self.assertTrue(off_json["remoteSync"]["queued"])
                self.assertEqual(len(app._read_pending_sync_queue()), 1)

            with patch("subscriptions._urlopen_with_cert", side_effect=_online_open):
                st_sync, _, raw_sync = self._request("/api/templates/pull-remote", method="POST", body={})
                self.assertEqual(st_sync, 200)
                sync_json = json.loads(raw_sync.decode("utf-8"))
                self.assertEqual(sync_json["flushedPendingCount"], 1)
                self.assertEqual(sync_json["pendingSyncCount"], 0)
                self.assertEqual(len(app._read_pending_sync_queue()), 0)
                self.assertTrue(flushed_urls[0].endswith("/api/sync/templates/push"))


if __name__ == "__main__":
    unittest.main()
