"""WSGI entry point for PythonAnywhere and standard WSGI servers."""

from __future__ import annotations

from http import HTTPStatus
from typing import Callable, Iterable

import app

app.load_dotenv()
_WSGI_SEEDED = False


def application(
    environ: dict,
    start_response: Callable[[str, list[tuple[str, str]]], None],
) -> Iterable[bytes]:
    """Standard PEP 3333 WSGI callable."""
    global _WSGI_SEEDED
    if not _WSGI_SEEDED:
        _WSGI_SEEDED = True
        try:
            app.merge_missing_default_presets()
        except OSError:
            pass
    method = environ.get("REQUEST_METHOD", "GET")
    path = environ.get("PATH_INFO", "/") or "/"
    query_string = environ.get("QUERY_STRING", "")

    headers: dict[str, str] = {}
    for key, value in environ.items():
        if key.startswith("HTTP_"):
            header_name = key[5:].replace("_", "-")
            headers[header_name] = str(value)
    if "CONTENT_TYPE" in environ:
        headers["Content-Type"] = str(environ["CONTENT_TYPE"])

    try:
        content_length = int(environ.get("CONTENT_LENGTH") or "0")
    except ValueError:
        content_length = 0

    raw_body = b""
    if content_length > 0 and content_length <= app.MAX_REQUEST_BODY_BYTES:
        wsgi_input = environ.get("wsgi.input")
        if wsgi_input is not None:
            raw_body = wsgi_input.read(content_length)

    status_code, resp_headers, body = app.dispatch_request(
        method=method,
        path=path,
        query_string=query_string,
        headers=headers,
        raw_body=raw_body,
    )

    try:
        phrase = HTTPStatus(status_code).phrase
    except ValueError:
        phrase = "OK"

    start_response(f"{status_code} {phrase}", resp_headers)
    return [body]
