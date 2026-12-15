"""Windows Desktop launcher for CineSchedule Studio.

Starts the embedded local MovieSchedule HTTP server on 127.0.0.1 and opens it
inside an inbuilt Chromium desktop window (Microsoft Edge WebView2 via pywebview),
falling back automatically to Edge/Chrome --app mode if WebView2 is unavailable.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

APP_TITLE = "CineSchedule Studio"
DESKTOP_BUILD_VERSION = "1.0.24"
DEFAULT_PORT = 8000


def _bundle_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS) / "webapp"
    return Path(__file__).resolve().parent


def _user_data_root() -> Path:
    base = os.environ.get("LOCALAPPDATA") or os.environ.get("APPDATA") or str(Path.home())
    root = Path(base) / "CineScheduleStudio"
    (root / "data").mkdir(parents=True, exist_ok=True)
    return root


def _parse_env_pairs(text: str) -> dict[str, str]:
    pairs: dict[str, str] = {}
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        k = key.strip()
        if k:
            pairs[k] = val.strip()
    return pairs


def _sync_default_env(bundle_dir: Path, data_root: Path) -> Path:
    """Ensure writable .env exists under %LOCALAPPDATA%\\CineScheduleStudio and stays synced on app upgrades."""
    dest_env = data_root / ".env"
    default_env = bundle_dir / "env.default"
    if not default_env.is_file():
        fallback_env = bundle_dir / ".env"
        fallback_example = bundle_dir / ".env.example"
        default_env = fallback_env if fallback_env.is_file() else fallback_example

    version_marker = data_root / ".desktop_version"
    prev_version = version_marker.read_text(encoding="utf-8").strip() if version_marker.is_file() else ""
    version_upgraded = prev_version != DESKTOP_BUILD_VERSION

    if default_env.is_file():
        default_text = default_env.read_text(encoding="utf-8")
        if not dest_env.is_file():
            dest_env.write_text(default_text, encoding="utf-8")
        else:
            existing_text = dest_env.read_text(encoding="utf-8")
            existing_pairs = _parse_env_pairs(existing_text)
            default_pairs = _parse_env_pairs(default_text)
            changed = False
            for k, def_val in default_pairs.items():
                if not def_val:
                    continue
                cur_val = existing_pairs.get(k, "")
                if not cur_val or (version_upgraded and cur_val != def_val):
                    existing_pairs[k] = def_val
                    changed = True
            if changed:
                lines = [f"{k}={v}" for k, v in existing_pairs.items()]
                dest_env.write_text("\n".join(lines) + "\n", encoding="utf-8")

    if version_upgraded:
        try:
            version_marker.write_text(DESKTOP_BUILD_VERSION, encoding="utf-8")
        except OSError:
            pass
    return dest_env


def _setup_environment_and_boot_server() -> tuple[object, int, Path]:
    bundle_dir = _bundle_root()
    data_root = _user_data_root()

    try:
        import certifi

        ca_file = certifi.where()
        if ca_file:
            os.environ.setdefault("SSL_CERT_FILE", ca_file)
            os.environ.setdefault("REQUESTS_CA_BUNDLE", ca_file)
    except Exception:
        pass

    env_path = _sync_default_env(bundle_dir, data_root)

    os.environ["MOVIESCHEDULE_STATIC_DIR"] = str(bundle_dir / "static")
    os.environ["MOVIESCHEDULE_TEMPLATE_DIR"] = str(bundle_dir / "template")
    os.environ["MOVIESCHEDULE_DEFAULT_PRESETS_PATH"] = str(bundle_dir / "presets" / "presets.json")
    os.environ["MOVIESCHEDULE_DATA_DIR"] = str(data_root / "data")
    os.environ["MOVIESCHEDULE_ENV_PATH"] = str(env_path)

    import app

    app.load_dotenv(app.ENV_PATH)

    if not app.PRESETS_PATH.is_file():
        try:
            app.merge_missing_default_presets()
        except Exception:
            pass

    server = None
    for port_candidate in (DEFAULT_PORT, 0):
        try:
            server = app.create_server(host="127.0.0.1", port=port_candidate)
            break
        except OSError:
            continue

    if server is None:
        raise RuntimeError("Unable to start local CineSchedule server on 127.0.0.1.")

    port = int(server.server_address[1])
    thread = threading.Thread(target=server.serve_forever, name="CineScheduleDesktopServer", daemon=True)
    thread.start()

    deadline = time.monotonic() + 8.0
    health_url = f"http://127.0.0.1:{port}/api/health"
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(health_url, timeout=1.0) as resp:
                if resp.status == 200:
                    break
        except Exception:
            time.sleep(0.1)

    return server, port, data_root


def _build_chooser_html(base_url: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{APP_TITLE}</title>
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{
      min-height: 100vh;
      background: radial-gradient(circle at top, #182238 0%, #0b0f19 65%);
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 28px;
    }}
    .wrap {{
      width: 100%;
      max-width: 780px;
      background: rgba(17, 24, 39, 0.86);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 20px;
      padding: 36px 32px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
    }}
    .badge {{
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 1.4px;
      text-transform: uppercase;
      color: #f59e0b;
      background: rgba(245, 158, 11, 0.14);
      border: 1px solid rgba(245, 158, 11, 0.35);
      padding: 5px 11px;
      border-radius: 999px;
      margin-bottom: 14px;
    }}
    h1 {{ font-size: 28px; font-weight: 800; margin-bottom: 8px; }}
    .sub {{ color: #94a3b8; font-size: 14px; margin-bottom: 26px; line-height: 1.5; }}
    .grid {{
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 14px;
    }}
    a.card {{
      display: block;
      text-decoration: none;
      color: inherit;
      background: #161f33;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 20px 18px;
      transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
    }}
    a.card:hover {{
      transform: translateY(-2px);
      border-color: #f59e0b;
      background: #1c2842;
    }}
    .card-title {{ font-size: 17px; font-weight: 700; color: #fff; margin-bottom: 6px; }}
    .card-desc {{ font-size: 13px; color: #94a3b8; line-height: 1.45; }}
    .admin-row {{
      margin-top: 20px;
      padding-top: 16px;
      border-top: 1px solid rgba(255, 255, 255, 0.09);
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 12.5px;
      color: #94a3b8;
    }}
    .admin-row a {{
      color: #f59e0b;
      text-decoration: none;
      font-weight: 600;
    }}
    .admin-row a:hover {{ text-decoration: underline; }}
  </style>
</head>
<body>
  <div class="wrap">
    <span class="badge">Desktop Studio v{DESKTOP_BUILD_VERSION}</span>
    <h1>{APP_TITLE}</h1>
    <p class="sub">Choose a cinema workspace to open. Each endpoint uses its own password &amp; active subscription status. You can also switch workspaces anytime from the top <strong>Workspace</strong> menu.</p>
    <div class="grid">
      <a class="card" href="{base_url}/grand">
        <div class="card-title">Grand Cinemas</div>
        <div class="card-desc">Hosur • 4 Screens • TicketNew Auto-Sync &amp; Multi-Layout Schedule Studio</div>
      </a>
      <a class="card" href="{base_url}/raghavendra">
        <div class="card-title">Sri Raghavendra Cinemas</div>
        <div class="card-desc">Hoskote • BookMyShow Import &amp; 4:5 Instagram Poster Studio</div>
      </a>
      <a class="card" href="{base_url}/">
        <div class="card-title">Master Admin Studio</div>
        <div class="card-desc">All presets, templates &amp; full multi-cinema controls</div>
      </a>
    </div>
    <div class="admin-row">
      <span>Local WebServer running at <code>{base_url}</code></span>
      <a href="{base_url}/admin/subscriptions">Subscriptions &amp; QR Generator &rarr;</a>
    </div>
  </div>
</body>
</html>"""


def _find_chromium_app_browser() -> str | None:
    candidates = [
        shutil.which("msedge"),
        shutil.which("chrome"),
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        str(Path(os.environ.get("LOCALAPPDATA", "")) / "Google" / "Chrome" / "Application" / "chrome.exe"),
    ]
    for path_str in candidates:
        if path_str and Path(path_str).is_file():
            return path_str
    return None


def _launch_with_pywebview(base_url: str, data_root: Path, icon_path: Path | None) -> bool:
    try:
        import webview
        from webview.menu import Menu, MenuAction
    except Exception:
        return False

    webview.settings["ALLOW_DOWNLOADS"] = True
    webview.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = True

    chooser_html = _build_chooser_html(base_url)
    win_ref: dict[str, object] = {}

    def _go(route: str) -> None:
        win = win_ref.get("window")
        if win is not None:
            win.load_url(f"{base_url}{route}")

    def _go_chooser() -> None:
        win = win_ref.get("window")
        if win is not None:
            win.load_html(chooser_html)

    def _reload() -> None:
        win = win_ref.get("window")
        if win is not None:
            win.evaluate_js("window.location.reload()")

    menu_items = [
        Menu(
            "Workspace",
            [
                MenuAction("Cinema Chooser", _go_chooser),
                MenuAction("Grand Cinemas (/grand)", lambda: _go("/grand")),
                MenuAction("Sri Raghavendra Cinemas (/raghavendra)", lambda: _go("/raghavendra")),
                MenuAction("Master Admin Studio (/)", lambda: _go("/")),
                MenuAction("Subscriptions Admin (/admin/subscriptions)", lambda: _go("/admin/subscriptions")),
                MenuAction("Reload Page", _reload),
            ],
        )
    ]

    window = webview.create_window(
        APP_TITLE,
        html=chooser_html,
        width=1360,
        height=860,
        min_size=(960, 640),
        background_color="#0b0f19",
        text_select=True,
        zoomable=True,
        menu=menu_items,
    )
    win_ref["window"] = window

    profile_dir = data_root / "webview_profile"
    profile_dir.mkdir(parents=True, exist_ok=True)
    try:
        webview.start(
            gui="edgechromium",
            private_mode=False,
            storage_path=str(profile_dir),
            icon=str(icon_path) if icon_path and icon_path.is_file() else None,
        )
        return True
    except Exception:
        return False


def _launch_with_browser_app_mode(base_url: str, data_root: Path) -> None:
    browser_exe = _find_chromium_app_browser()
    profile_dir = data_root / "browser_profile"
    profile_dir.mkdir(parents=True, exist_ok=True)

    if browser_exe:
        proc = subprocess.Popen(
            [
                browser_exe,
                f"--app={base_url}",
                f"--user-data-dir={profile_dir}",
                "--new-window",
            ]
        )
        proc.wait()
        return

    webbrowser.open(base_url)
    # Fallback keep-alive if neither WebView2 nor Chrome/Edge app executable was found
    try:
        while True:
            time.sleep(1.0)
    except KeyboardInterrupt:
        pass


def main() -> int:
    server, port, data_root = _setup_environment_and_boot_server()
    base_url = f"http://127.0.0.1:{port}"
    icon_candidates = [
        _bundle_root() / "desktop_icon.ico",
        Path(__file__).resolve().parent / "build" / "desktop_icon.ico",
    ]
    icon_path = next((p for p in icon_candidates if p.is_file()), None)

    try:
        launched = _launch_with_pywebview(base_url, data_root, icon_path)
        if not launched:
            _launch_with_browser_app_mode(base_url, data_root)
    finally:
        try:
            server.shutdown()
            server.server_close()
        except Exception:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
