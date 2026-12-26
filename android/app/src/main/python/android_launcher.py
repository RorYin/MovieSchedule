"""Chaquopy Android launcher for CineSchedule Studio."""

from __future__ import annotations

import os
import threading
from pathlib import Path

_LOCK = threading.Lock()
_SERVER = None
_PORT: int = 0


def start_server(webapp_dir: str, preferred_port: int = 8000) -> int:
    """Start the local MovieSchedule HTTP server once in a daemon thread and return its port."""
    global _SERVER, _PORT
    with _LOCK:
        if _SERVER is not None and _PORT > 0:
            return _PORT

        try:
            import certifi

            ca_path = certifi.where()
            if ca_path:
                os.environ.setdefault("SSL_CERT_FILE", ca_path)
                os.environ.setdefault("REQUESTS_CA_BUNDLE", ca_path)
        except Exception:
            pass

        root = Path(webapp_dir)
        os.environ["MOVIESCHEDULE_STATIC_DIR"] = str(root / "static")
        os.environ["MOVIESCHEDULE_TEMPLATE_DIR"] = str(root / "template")
        os.environ["MOVIESCHEDULE_DATA_DIR"] = str(root / "data")
        os.environ["MOVIESCHEDULE_DEFAULT_PRESETS_PATH"] = str(root / "presets" / "presets.json")
        os.environ["MOVIESCHEDULE_ENV_PATH"] = str(root / ".env")

        import app

        app.load_dotenv(app.ENV_PATH)

        seed_marker = root / "data" / ".seed_presets_pending"
        if seed_marker.is_file() or not app.PRESETS_PATH.is_file():
            try:
                app.merge_missing_default_presets()
            except Exception:
                pass
            if seed_marker.is_file():
                try:
                    seed_marker.unlink()
                except OSError:
                    pass

        server = None
        for port_candidate in (preferred_port, 0):
            try:
                server = app.create_server(host="127.0.0.1", port=port_candidate)
                break
            except OSError:
                continue

        if server is None:
            raise RuntimeError("Could not bind local CineSchedule server port.")

        _SERVER = server
        _PORT = int(server.server_address[1])
        t = threading.Thread(target=server.serve_forever, name="CineScheduleServer", daemon=True)
        t.start()

        if app.is_template_sync_client_mode():
            def _bg_sync_templates() -> None:
                try:
                    app.sync_templates_from_remote_server()
                except Exception:
                    pass

            threading.Thread(
                target=_bg_sync_templates,
                name="CineScheduleAndroidTemplateSync",
                daemon=True,
            ).start()

        return _PORT
