"""Per-cinema remaining-days subscription store, PythonAnywhere sync, and ISO-18004 QR generator."""

from __future__ import annotations

import hashlib
import hmac
import json
import math
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

REMOTE_CHECK_CACHE_TTL_SECONDS = 15.0
_REMOTE_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}

# ISO/IEC 18004 Version 1-10 parameters for Error Correction Level M:
# (total_codewords, data_blocks_spec, ec_codewords_per_block, alignment_coords)
_QR_M_SPECS: dict[int, tuple[int, tuple[tuple[int, int], ...], int, tuple[int, ...]]] = {
    1: (26, ((1, 16),), 10, ()),
    2: (44, ((1, 28),), 16, (6, 18)),
    3: (70, ((1, 44),), 26, (6, 22)),
    4: (100, ((2, 32),), 18, (6, 26)),
    5: (134, ((2, 43),), 24, (6, 30)),
    6: (172, ((4, 27),), 16, (6, 34)),
    7: (196, ((4, 31),), 18, (6, 22, 38)),
    8: (242, ((2, 38), (2, 39)), 22, (6, 24, 42)),
    9: (292, ((3, 36), (2, 37)), 22, (6, 26, 46)),
    10: (346, ((4, 43), (1, 44)), 26, (6, 28, 50)),
}

_GF_EXP = [0] * 512
_GF_LOG = [0] * 256
_x = 1
for _i in range(255):
    _GF_EXP[_i] = _x
    _GF_LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    _GF_EXP[_i] = _GF_EXP[_i - 255]


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _format_iso_utc(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _parse_iso_dt(raw: str | None) -> datetime | None:
    cleaned = (raw or "").strip()
    if not cleaned:
        return None
    try:
        dt = datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def get_subscription_server_url() -> str:
    """Return configured PythonAnywhere subscription authority base URL (empty if authority itself)."""
    return (os.environ.get("SUBSCRIPTION_SERVER_URL") or "").strip().rstrip("/")


def is_remote_client_mode() -> bool:
    """Return True when this instance fetches subscription access status from PythonAnywhere."""
    return bool(get_subscription_server_url())


def is_subscription_enforced() -> bool:
    """Return True when per-cinema subscription gating should be enforced."""
    raw = (os.environ.get("SUBSCRIPTION_ENFORCE") or "").strip().lower()
    if raw in ("0", "false", "no", "off"):
        return False
    if raw in ("1", "true", "yes", "on"):
        return True
    return is_remote_client_mode()


def get_subscription_sync_secret() -> str:
    """Return shared HMAC secret for local/Android <-> PythonAnywhere sync calls."""
    return (os.environ.get("SUBSCRIPTION_SYNC_SECRET") or "").strip()


def get_default_plan_config() -> tuple[int, int, int]:
    """Return (default_price_inr, default_days, default_trial_days) from environment."""
    try:
        price = max(1, int(float(os.environ.get("SUBSCRIPTION_DEFAULT_PRICE_INR") or "999")))
    except ValueError:
        price = 999
    try:
        days = max(1, int(os.environ.get("SUBSCRIPTION_DEFAULT_DAYS") or "28"))
    except ValueError:
        days = 28
    try:
        trial_days = max(1, int(os.environ.get("SUBSCRIPTION_DEFAULT_TRIAL_DAYS") or "15"))
    except ValueError:
        trial_days = 15
    return price, days, trial_days


def get_payment_contact_config() -> tuple[str, str, str]:
    """Return (upi_vpa, upi_payee_name, whatsapp_number) from environment."""
    vpa = (os.environ.get("UPI_VPA") or "dhanushn21@ybl").strip() or "dhanushn21@ybl"
    payee = (os.environ.get("UPI_PAYEE_NAME") or "CineSchedule Studio").strip() or "CineSchedule Studio"
    wa_raw = (os.environ.get("SUBSCRIPTION_WHATSAPP_NUMBER") or "+918073291974").strip() or "+918073291974"
    return vpa, payee, wa_raw


def build_upi_intent_url(
    cinema_id: str,
    cinema_name: str,
    amount_inr: int | float,
    plan_days: int,
    vpa: str,
    payee_name: str,
) -> str:
    """Build an NPCI-compliant upi://pay deep link for scanning or UPI app launch."""
    params = {
        "pa": vpa,
        "pn": payee_name,
        "am": f"{float(amount_inr):.2f}",
        "cu": "INR",
        "tn": f"CineSchedule {cinema_name or cinema_id} {plan_days}d",
    }
    return f"upi://pay?{urllib.parse.urlencode(params)}"


def build_whatsapp_extend_url(
    whatsapp_number: str,
    cinema_id: str,
    cinema_name: str,
    amount_inr: int | float,
    plan_days: int,
    remaining_days: int,
    is_trial: bool,
) -> str:
    """Build a direct WhatsApp wa.me link prefilled with cinema renewal details."""
    digits = "".join(ch for ch in whatsapp_number if ch.isdigit())
    status_word = "trial" if is_trial else "subscription"
    msg = (
        f"Hi! I want to extend the CineSchedule Studio {status_word} for "
        f"{cinema_name or cinema_id} ({cinema_id}). "
        f"Current remaining days: {remaining_days}. "
        f"Paying ₹{int(amount_inr)} for {plan_days} days — sharing my payment screenshot for manual verification."
    )
    return f"https://wa.me/{digits}?text={urllib.parse.quote(msg)}"


def _attach_payment_and_contact_meta(sub: dict[str, Any]) -> dict[str, Any]:
    default_price, default_days, default_trial_days = get_default_plan_config()
    vpa, payee_name, wa_number = get_payment_contact_config()
    cid = str(sub.get("cinemaId") or "")
    cname = str(sub.get("cinemaName") or cid)
    amount_inr = int(sub.get("amountInr") or default_price)
    plan_days = int(sub.get("planDays") or default_days)
    trial_days = int(sub.get("trialDays") or default_trial_days)
    remaining_days = int(sub.get("remainingDays") or 0)
    is_trial = bool(sub.get("isTrial", False))

    upi_uri = build_upi_intent_url(cid, cname, amount_inr, plan_days, vpa, payee_name)
    try:
        qr_matrix = build_qr_matrix(upi_uri)["matrix"]
    except ValueError:
        qr_matrix = []

    sub["amountInr"] = amount_inr
    sub["planDays"] = plan_days
    sub["trialDays"] = trial_days
    sub["isTrial"] = is_trial
    sub["upiVpa"] = vpa
    sub["upiPayeeName"] = payee_name
    sub["upiUri"] = upi_uri
    sub["qrMatrix"] = qr_matrix
    sub["whatsappNumber"] = wa_number
    sub["whatsappUrl"] = build_whatsapp_extend_url(
        wa_number,
        cid,
        cname,
        amount_inr,
        plan_days,
        remaining_days,
        is_trial,
    )
    return sub


def _urlopen_with_cert(req: urllib.request.Request, timeout: float = 10.0):
    ca_file = (os.environ.get("SSL_CERT_FILE") or "").strip()
    if ca_file:
        import ssl

        ctx = ssl.create_default_context(cafile=ca_file)
        return urllib.request.urlopen(req, timeout=timeout, context=ctx)
    return urllib.request.urlopen(req, timeout=timeout)


def sign_sync_payload(cinema_id: str, timestamp: str, secret: str) -> str:
    """Generate HMAC-SHA256 signature for server-to-server subscription sync."""
    msg = f"{timestamp}:{cinema_id}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def verify_sync_request_headers(
    cinema_id: str,
    timestamp_hdr: str | None,
    signature_hdr: str | None,
    max_skew_seconds: int = 300,
) -> bool:
    """Verify HMAC signature on remote sync requests when SUBSCRIPTION_SYNC_SECRET is set."""
    secret = get_subscription_sync_secret()
    if not secret:
        return True
    ts_str = (timestamp_hdr or "").strip()
    sig = (signature_hdr or "").strip()
    if not ts_str or not sig:
        return False
    try:
        ts_val = int(ts_str)
    except ValueError:
        return False
    if abs(int(time.time()) - ts_val) > max_skew_seconds:
        return False
    expected = sign_sync_payload(cinema_id, ts_str, secret)
    return hmac.compare_digest(sig, expected)


def read_subscriptions_store(sub_path: Path) -> dict[str, dict[str, Any]]:
    """Read subscriptions map {cinema_id: record} from JSON file on disk."""
    if not sub_path.is_file():
        return {}
    try:
        raw = json.loads(sub_path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return {}
    if not isinstance(raw, dict):
        return {}
    out: dict[str, dict[str, Any]] = {}
    for cid, rec in raw.items():
        if isinstance(cid, str) and isinstance(rec, dict):
            out[cid] = dict(rec)
    return out


def write_subscriptions_store(sub_path: Path, store: dict[str, dict[str, Any]]) -> None:
    """Persist formatted subscriptions JSON to disk."""
    sub_path.parent.mkdir(parents=True, exist_ok=True)
    sub_path.write_text(json.dumps(store, indent=2), encoding="utf-8")


def ensure_subscriptions_store_seeded(
    cinema_registry: dict[str, dict[str, Any]],
    sub_path: Path,
) -> dict[str, dict[str, Any]]:
    """Ensure every registered cinema exists cleanly inside subscriptions.json."""
    store = read_subscriptions_store(sub_path)
    default_price, default_days, default_trial_days = get_default_plan_config()
    changed = False
    for cid in cinema_registry:
        if cid not in store:
            store[cid] = {
                "cinemaId": cid,
                "enabled": False,
                "isTrial": False,
                "trialDays": default_trial_days,
                "planDays": default_days,
                "expiresAt": None,
                "remainingDays": 0,
                "amountInr": default_price,
                "note": "",
                "updatedAt": _format_iso_utc(_utc_now()),
            }
            changed = True
    if changed or not sub_path.is_file():
        write_subscriptions_store(sub_path, store)
    return store


def _compute_remaining(expires_dt: datetime | None, current: datetime) -> tuple[int, int]:
    if expires_dt is None:
        return 0, 0
    diff_sec = int((expires_dt - current).total_seconds())
    if diff_sec <= 0:
        return 0, 0
    return diff_sec, max(1, math.ceil(diff_sec / 86400))


def evaluate_subscription(
    cinema_id: str,
    cinema_name: str,
    sub_path: Path,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Compute active status, trial flag, and remaining days for a cinema."""
    current = now or _utc_now()
    store = read_subscriptions_store(sub_path)
    default_price, default_days, default_trial_days = get_default_plan_config()
    rec = store.get(cinema_id) or {}

    enabled = bool(rec.get("enabled", False))
    is_trial = bool(rec.get("isTrial", False))
    expires_raw = str(rec.get("expiresAt") or "").strip() or None
    expires_dt = _parse_iso_dt(expires_raw)

    try:
        amount_inr = max(1, int(float(rec.get("amountInr") or default_price)))
    except (TypeError, ValueError):
        amount_inr = default_price
    try:
        plan_days = max(1, int(rec.get("planDays") or default_days))
    except (TypeError, ValueError):
        plan_days = default_days
    try:
        trial_days = max(1, int(rec.get("trialDays") or default_trial_days))
    except (TypeError, ValueError):
        trial_days = default_trial_days

    remaining_seconds, remaining_days = _compute_remaining(expires_dt, current)
    unlocked = bool(enabled and remaining_seconds > 0)

    if unlocked and is_trial:
        status_label = f"Trial Active ({remaining_days} day{'s' if remaining_days != 1 else ''} left)"
    elif unlocked:
        status_label = f"Active ({remaining_days} day{'s' if remaining_days != 1 else ''} left)"
    elif enabled and expires_dt is not None:
        status_label = "Trial Expired" if is_trial else "Subscription Expired"
    elif enabled:
        status_label = "0 Days Left"
    elif remaining_seconds > 0:
        status_label = "Disabled by Admin"
    else:
        status_label = "Trial Expired" if is_trial else "Subscription Inactive"

    return _attach_payment_and_contact_meta(
        {
            "cinemaId": cinema_id,
            "cinemaName": cinema_name or cinema_id,
            "enforced": is_subscription_enforced(),
            "unlocked": unlocked,
            "enabled": enabled,
            "isTrial": is_trial,
            "trialDays": trial_days,
            "planDays": plan_days,
            "expiresAt": _format_iso_utc(expires_dt) if expires_dt else None,
            "remainingDays": remaining_days,
            "remainingSeconds": remaining_seconds,
            "amountInr": amount_inr,
            "note": str(rec.get("note") or ""),
            "updatedAt": str(rec.get("updatedAt") or ""),
            "statusLabel": status_label,
            "source": "authority",
            "reachable": True,
        }
    )


def admin_update_subscription(
    cinema_id: str,
    cinema_name: str,
    sub_path: Path,
    enabled: bool | None = None,
    remaining_days: int | None = None,
    extend_days: int | None = None,
    set_expires_at: str | None = None,
    amount_inr: int | None = None,
    plan_days: int | None = None,
    is_trial: bool | None = None,
    trial_days: int | None = None,
    start_trial: bool = False,
    note: str | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Manually change unlock flag, trial period, exact remaining days, expiry date, or amount."""
    current = now or _utc_now()
    store = read_subscriptions_store(sub_path)
    default_price, default_days, default_trial_days = get_default_plan_config()
    rec = dict(
        store.get(cinema_id)
        or {
            "cinemaId": cinema_id,
            "enabled": False,
            "isTrial": False,
            "trialDays": default_trial_days,
            "planDays": default_days,
            "expiresAt": None,
            "remainingDays": 0,
            "amountInr": default_price,
            "note": "",
        }
    )

    if amount_inr is not None:
        rec["amountInr"] = max(1, int(amount_inr))
    if plan_days is not None:
        rec["planDays"] = max(1, int(plan_days))
    if trial_days is not None:
        rec["trialDays"] = max(1, int(trial_days))
    if note is not None:
        rec["note"] = str(note).strip()

    if set_expires_at is not None:
        cleaned_exp = str(set_expires_at).strip()
        if cleaned_exp:
            parsed_exp = _parse_iso_dt(cleaned_exp)
            if parsed_exp is None:
                raise ValueError("Invalid expiresAt format (expected ISO-8601 date/datetime).")
            rec["expiresAt"] = _format_iso_utc(parsed_exp)
        else:
            rec["expiresAt"] = None

    if start_trial:
        t_days = max(1, int(trial_days or rec.get("trialDays") or default_trial_days))
        rec["trialDays"] = t_days
        rec["isTrial"] = True
        rec["expiresAt"] = _format_iso_utc(current + timedelta(days=t_days))
        if enabled is None:
            rec["enabled"] = True

    if remaining_days is not None:
        days_val = int(remaining_days)
        if days_val <= 0:
            rec["expiresAt"] = _format_iso_utc(current)
            if enabled is None:
                rec["enabled"] = False
        else:
            rec["expiresAt"] = _format_iso_utc(current + timedelta(days=days_val))
            if enabled is None:
                rec["enabled"] = True

    if extend_days is not None and int(extend_days) > 0:
        cur_exp = _parse_iso_dt(rec.get("expiresAt"))
        base = cur_exp if (cur_exp is not None and cur_exp > current) else current
        rec["expiresAt"] = _format_iso_utc(base + timedelta(days=int(extend_days)))
        if is_trial is None:
            rec["isTrial"] = False
        if enabled is None:
            rec["enabled"] = True

    if is_trial is not None:
        rec["isTrial"] = bool(is_trial)

    if enabled is not None:
        rec["enabled"] = bool(enabled)

    _, computed_days = _compute_remaining(_parse_iso_dt(rec.get("expiresAt")), current)
    rec["cinemaId"] = cinema_id
    rec["remainingDays"] = computed_days
    rec.setdefault("planDays", default_days)
    rec.setdefault("trialDays", default_trial_days)
    rec["updatedAt"] = _format_iso_utc(current)

    store[cinema_id] = rec
    write_subscriptions_store(sub_path, store)
    clear_remote_cache(cinema_id)
    return evaluate_subscription(cinema_id, cinema_name, sub_path, now=current)


def export_synced_subscriptions_json(
    cinema_registry: dict[str, dict[str, Any]],
    sub_path: Path,
    now: datetime | None = None,
) -> dict[str, dict[str, Any]]:
    """Return subscriptions.json content with remainingDays refreshed cleanly from expiresAt."""
    current = now or _utc_now()
    store = ensure_subscriptions_store_seeded(cinema_registry, sub_path)
    out: dict[str, dict[str, Any]] = {}
    for cid, rec in store.items():
        item = dict(rec)
        _, rem_days = _compute_remaining(_parse_iso_dt(item.get("expiresAt")), current)
        item["cinemaId"] = cid
        item["remainingDays"] = rem_days
        out[cid] = item
    return out


def save_raw_subscriptions_json(
    raw_data: Any,
    cinema_registry: dict[str, dict[str, Any]],
    sub_path: Path,
    now: datetime | None = None,
) -> dict[str, dict[str, Any]]:
    """Validate and save raw subscriptions JSON edited in the frontend."""
    if not isinstance(raw_data, dict):
        raise ValueError("Subscriptions JSON must be an object keyed by cinema id.")

    current = now or _utc_now()
    existing_store = ensure_subscriptions_store_seeded(cinema_registry, sub_path)
    default_price, default_days, default_trial_days = get_default_plan_config()
    new_store: dict[str, dict[str, Any]] = {}

    for cid, rec in raw_data.items():
        if cid not in cinema_registry:
            raise ValueError(f"Unknown cinema id in JSON: '{cid}'.")
        if not isinstance(rec, dict):
            raise ValueError(f"Entry for '{cid}' must be a JSON object.")

        prev = existing_store.get(cid) or {}
        enabled = bool(rec.get("enabled", prev.get("enabled", False)))
        is_trial = bool(rec.get("isTrial", prev.get("isTrial", False)))

        raw_exp = str(rec.get("expiresAt") or "").strip() or None
        prev_exp = str(prev.get("expiresAt") or "").strip() or None
        exp_dt = _parse_iso_dt(raw_exp)
        if raw_exp and exp_dt is None:
            raise ValueError(f"Invalid expiresAt for '{cid}': '{raw_exp}'.")

        has_rem = "remainingDays" in rec and rec["remainingDays"] is not None
        if has_rem:
            try:
                req_days = int(rec["remainingDays"])
            except (TypeError, ValueError) as exc:
                raise ValueError(f"remainingDays for '{cid}' must be an integer.") from exc
            _, prev_days = _compute_remaining(_parse_iso_dt(prev_exp), current)
            # If user changed remainingDays in JSON without changing expiresAt manually, update expiresAt
            if raw_exp == prev_exp and req_days != prev_days:
                if req_days <= 0:
                    exp_dt = current
                else:
                    exp_dt = current + timedelta(days=req_days)
        elif exp_dt is None:
            req_days = 0

        _, computed_days = _compute_remaining(exp_dt, current)
        try:
            amt = max(1, int(float(rec.get("amountInr") or prev.get("amountInr") or default_price)))
        except (TypeError, ValueError):
            amt = default_price
        try:
            p_days = max(1, int(rec.get("planDays") or prev.get("planDays") or default_days))
        except (TypeError, ValueError):
            p_days = default_days
        try:
            t_days = max(1, int(rec.get("trialDays") or prev.get("trialDays") or default_trial_days))
        except (TypeError, ValueError):
            t_days = default_trial_days

        new_store[cid] = {
            "cinemaId": cid,
            "enabled": enabled,
            "isTrial": is_trial,
            "trialDays": t_days,
            "planDays": p_days,
            "expiresAt": _format_iso_utc(exp_dt) if exp_dt else None,
            "remainingDays": computed_days,
            "amountInr": amt,
            "note": str(rec.get("note") or ""),
            "updatedAt": _format_iso_utc(current),
        }

    for cid, prev in existing_store.items():
        if cid not in new_store:
            new_store[cid] = dict(prev)

    write_subscriptions_store(sub_path, new_store)
    clear_remote_cache()
    return new_store


def clear_remote_cache(cinema_id: str | None = None) -> None:
    """Invalidate cached remote subscription responses."""
    if cinema_id:
        _REMOTE_CACHE.pop(cinema_id, None)
    else:
        _REMOTE_CACHE.clear()


def _signed_remote_headers(cinema_id: str, extra: dict[str, str] | None = None) -> dict[str, str]:
    headers = dict(extra or {})
    secret = get_subscription_sync_secret()
    if secret:
        ts = str(int(time.time()))
        headers["X-Subscription-Timestamp"] = ts
        headers["X-Subscription-Signature"] = sign_sync_payload(cinema_id, ts, secret)
    return headers


def remote_request_json(
    path: str,
    cinema_id: str,
    method: str = "GET",
    body: dict[str, Any] | None = None,
    timeout: float = 8.0,
) -> dict[str, Any]:
    """Send a GET/POST JSON request from local/Android to the PythonAnywhere server."""
    base_url = get_subscription_server_url()
    if not base_url:
        raise RuntimeError("SUBSCRIPTION_SERVER_URL is not configured.")
    url = f"{base_url}{path}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = _signed_remote_headers(
        cinema_id,
        {"Content-Type": "application/json"} if body is not None else {},
    )
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with _urlopen_with_cert(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_remote_subscription_status(
    cinema_id: str,
    cinema_name: str,
    force_refresh: bool = False,
    timeout: float = 8.0,
) -> dict[str, Any]:
    """Query PythonAnywhere server for cinema unlock status & remaining days."""
    now_mono = time.monotonic()
    if not force_refresh and cinema_id in _REMOTE_CACHE:
        cached_at, cached_payload = _REMOTE_CACHE[cinema_id]
        if now_mono - cached_at <= REMOTE_CHECK_CACHE_TTL_SECONDS:
            return dict(cached_payload)

    default_price, default_days, default_trial_days = get_default_plan_config()
    try:
        qs = urllib.parse.urlencode({"cinema": cinema_id})
        payload = remote_request_json(
            f"/api/subscription/status?{qs}",
            cinema_id=cinema_id,
            method="GET",
            timeout=timeout,
        )
        sub = payload.get("subscription") if isinstance(payload.get("subscription"), dict) else payload
        normalized = dict(sub)
        normalized["cinemaId"] = str(normalized.get("cinemaId") or cinema_id)
        normalized["cinemaName"] = str(normalized.get("cinemaName") or cinema_name or cinema_id)
        normalized["enforced"] = is_subscription_enforced()
        normalized["unlocked"] = bool(normalized.get("unlocked"))
        normalized["enabled"] = bool(normalized.get("enabled"))
        normalized["isTrial"] = bool(normalized.get("isTrial", False))
        normalized["trialDays"] = int(normalized.get("trialDays") or default_trial_days)
        normalized["planDays"] = int(normalized.get("planDays") or default_days)
        normalized["remainingDays"] = int(normalized.get("remainingDays") or 0)
        normalized["amountInr"] = int(normalized.get("amountInr") or default_price)
        normalized["source"] = "remote"
        normalized["reachable"] = True
        _attach_payment_and_contact_meta(normalized)
        _REMOTE_CACHE[cinema_id] = (now_mono, dict(normalized))
        return normalized
    except (urllib.error.HTTPError, urllib.error.URLError, ValueError, OSError, TimeoutError) as exc:
        return _attach_payment_and_contact_meta(
            {
                "cinemaId": cinema_id,
                "cinemaName": cinema_name or cinema_id,
                "enforced": is_subscription_enforced(),
                "unlocked": False,
                "enabled": False,
                "isTrial": False,
                "trialDays": default_trial_days,
                "planDays": default_days,
                "expiresAt": None,
                "remainingDays": 0,
                "remainingSeconds": 0,
                "amountInr": default_price,
                "statusLabel": "Verification Server Unreachable",
                "error": f"Could not verify subscription with PythonAnywhere server: {exc}",
                "source": "remote",
                "reachable": False,
            }
        )


# --- Pure-Python ISO/IEC 18004 QR Matrix Encoder (EC Level M, Versions 1-10) ---


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _GF_EXP[_GF_LOG[a] + _GF_LOG[b]]


def _rs_generator_poly(ec_len: int) -> list[int]:
    poly = [1]
    for i in range(ec_len):
        factor = [1, _GF_EXP[i]]
        nxt = [0] * (len(poly) + 1)
        for p_idx, p_val in enumerate(poly):
            for f_idx, f_val in enumerate(factor):
                nxt[p_idx + f_idx] ^= _gf_mul(p_val, f_val)
        poly = nxt
    return poly


def _rs_encode(data: list[int], ec_len: int) -> list[int]:
    gen = _rs_generator_poly(ec_len)
    buf = list(data) + [0] * ec_len
    for i in range(len(data)):
        coef = buf[i]
        if coef != 0:
            for j in range(1, len(gen)):
                buf[i + j] ^= _gf_mul(gen[j], coef)
    return buf[len(data) :]


def _append_bits(bits: list[int], val: int, bit_len: int) -> None:
    for shift in range(bit_len - 1, -1, -1):
        bits.append((val >> shift) & 1)


def _select_qr_version(byte_len: int) -> int:
    for ver in range(1, 11):
        _, blocks_spec, _, _ = _QR_M_SPECS[ver]
        data_cap = sum(n * k for n, k in blocks_spec)
        header_bits = 4 + (8 if ver < 10 else 16)
        usable_bytes = (data_cap * 8 - header_bits) // 8
        if byte_len <= usable_bytes:
            return ver
    raise ValueError("QR content too long (max ~213 bytes).")


def _encode_qr_codewords(payload_bytes: bytes, version: int) -> list[int]:
    _, blocks_spec, ec_len, _ = _QR_M_SPECS[version]
    total_data_cw = sum(n * k for n, k in blocks_spec)

    bits: list[int] = []
    _append_bits(bits, 0b0100, 4)  # Byte mode indicator
    _append_bits(bits, len(payload_bytes), 8 if version < 10 else 16)
    for b in payload_bytes:
        _append_bits(bits, b, 8)

    max_data_bits = total_data_cw * 8
    term_len = min(4, max_data_bits - len(bits))
    bits.extend([0] * term_len)
    while len(bits) % 8 != 0:
        bits.append(0)

    pad_bytes = (0xEC, 0x11)
    pad_idx = 0
    while len(bits) < max_data_bits:
        _append_bits(bits, pad_bytes[pad_idx % 2], 8)
        pad_idx += 1

    data_cw = [0] * total_data_cw
    for i in range(total_data_cw):
        val = 0
        for b_off in range(8):
            val = (val << 1) | bits[i * 8 + b_off]
        data_cw[i] = val

    data_blocks: list[list[int]] = []
    ec_blocks: list[list[int]] = []
    cursor = 0
    for block_count, cw_count in blocks_spec:
        for _ in range(block_count):
            blk = data_cw[cursor : cursor + cw_count]
            cursor += cw_count
            data_blocks.append(blk)
            ec_blocks.append(_rs_encode(blk, ec_len))

    interleaved: list[int] = []
    max_d = max(len(b) for b in data_blocks)
    for col in range(max_d):
        for blk in data_blocks:
            if col < len(blk):
                interleaved.append(blk[col])
    for col in range(ec_len):
        for blk in ec_blocks:
            interleaved.append(blk[col])
    return interleaved


def _compute_bch_format(ec_level_bits: int, mask_id: int) -> int:
    data = ((ec_level_bits & 0b11) << 3) | (mask_id & 0b111)
    rem = data << 10
    for shift in range(14, 9, -1):
        if rem & (1 << shift):
            rem ^= 0x537 << (shift - 10)
    return ((data << 10) | rem) ^ 0x5412


def _compute_bch_version(version: int) -> int:
    rem = version << 12
    for shift in range(17, 11, -1):
        if rem & (1 << shift):
            rem ^= 0x1F25 << (shift - 12)
    return (version << 12) | rem


def _penalty_score(mat: list[list[int]]) -> int:
    n = len(mat)
    score = 0
    # Rule 1: horizontal/vertical runs >= 5
    for line_is_row in (True, False):
        for i in range(n):
            run_val = mat[i][0] if line_is_row else mat[0][i]
            run_len = 1
            for j in range(1, n):
                cur = mat[i][j] if line_is_row else mat[j][i]
                if cur == run_val:
                    run_len += 1
                else:
                    if run_len >= 5:
                        score += 3 + (run_len - 5)
                    run_val = cur
                    run_len = 1
            if run_len >= 5:
                score += 3 + (run_len - 5)
    # Rule 2: 2x2 solid blocks
    for r in range(n - 1):
        for c in range(n - 1):
            v = mat[r][c]
            if mat[r][c + 1] == v and mat[r + 1][c] == v and mat[r + 1][c + 1] == v:
                score += 3
    # Rule 3: finder-like 1:1:3:1:1 patterns
    pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0]
    pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1]
    for r in range(n):
        for c in range(n - 10):
            if mat[r][c : c + 11] == pat1 or mat[r][c : c + 11] == pat2:
                score += 40
    for c in range(n):
        for r in range(n - 10):
            seg = [mat[r + k][c] for k in range(11)]
            if seg == pat1 or seg == pat2:
                score += 40
    # Rule 4: dark ratio balance
    dark = sum(sum(row) for row in mat)
    pct = (dark * 100) / (n * n)
    prev5 = int(abs((int(pct // 5) * 5) - 50) // 5)
    next5 = int(abs(((int(pct // 5) + 1) * 5) - 50) // 5)
    score += min(prev5, next5) * 10
    return score


def build_qr_matrix(text: str) -> dict[str, Any]:
    """Encode UTF-8 text into an ISO/IEC 18004 QR matrix (Level M, Versions 1-10)."""
    cleaned = (text or "").strip()
    if not cleaned:
        raise ValueError("QR content text cannot be empty.")
    raw_bytes = cleaned.encode("utf-8")
    version = _select_qr_version(len(raw_bytes))
    size = 17 + 4 * version
    _, _, _, align_coords = _QR_M_SPECS[version]

    modules = [[-1] * size for _ in range(size)]
    reserved = [[False] * size for _ in range(size)]

    def set_mod(r: int, c: int, val: int, mark_reserved: bool = True) -> None:
        modules[r][c] = val
        if mark_reserved:
            reserved[r][c] = True

    def place_finder(top_r: int, left_c: int) -> None:
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                rr, cc = top_r + dr, left_c + dc
                if not (0 <= rr < size and 0 <= cc < size):
                    continue
                if 0 <= dr <= 6 and 0 <= dc <= 6:
                    dark = dr in (0, 6) or dc in (0, 6) or (2 <= dr <= 4 and 2 <= dc <= 4)
                    set_mod(rr, cc, 1 if dark else 0)
                else:
                    set_mod(rr, cc, 0)

    place_finder(0, 0)
    place_finder(0, size - 7)
    place_finder(size - 7, 0)

    for ar in align_coords:
        for ac in align_coords:
            if (ar == 6 and ac == 6) or (ar == 6 and ac == size - 7) or (ar == size - 7 and ac == 6):
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    dark = max(abs(dr), abs(dc)) != 1
                    set_mod(ar + dr, ac + dc, 1 if dark else 0)

    for i in range(8, size - 8):
        bit = 1 if i % 2 == 0 else 0
        if not reserved[6][i]:
            set_mod(6, i, bit)
        if not reserved[i][6]:
            set_mod(i, 6, bit)

    # Reserve format info & dark module
    set_mod(size - 8, 8, 1)
    for i in range(9):
        if i != 6:
            reserved[8][i] = True
            reserved[i][8] = True
    for i in range(8):
        reserved[8][size - 1 - i] = True
        if i < 7:
            reserved[size - 1 - i][8] = True

    if version >= 7:
        vbits = _compute_bch_version(version)
        for idx in range(18):
            bit = (vbits >> idx) & 1
            r = idx // 3
            c = size - 11 + (idx % 3)
            set_mod(r, c, bit)
            set_mod(c, r, bit)

    codewords = _encode_qr_codewords(raw_bytes, version)
    data_bits: list[int] = []
    for cw in codewords:
        _append_bits(data_bits, cw, 8)

    bit_idx = 0
    col = size - 1
    upward = True
    while col > 0:
        if col == 6:
            col -= 1
        r_iter = range(size - 1, -1, -1) if upward else range(size)
        for r in r_iter:
            for c in (col, col - 1):
                if not reserved[r][c]:
                    val = data_bits[bit_idx] if bit_idx < len(data_bits) else 0
                    modules[r][c] = val
                    bit_idx += 1
        upward = not upward
        col -= 2

    best_score = None
    best_matrix: list[list[int]] = []
    for mask_id in range(8):
        cand = [list(row) for row in modules]
        for r in range(size):
            for c in range(size):
                if reserved[r][c]:
                    continue
                flip = (
                    (mask_id == 0 and (r + c) % 2 == 0)
                    or (mask_id == 1 and r % 2 == 0)
                    or (mask_id == 2 and c % 3 == 0)
                    or (mask_id == 3 and (r + c) % 3 == 0)
                    or (mask_id == 4 and ((r // 2) + (c // 3)) % 2 == 0)
                    or (mask_id == 5 and ((r * c) % 2 + (r * c) % 3) == 0)
                    or (mask_id == 6 and (((r * c) % 2 + (r * c) % 3) % 2) == 0)
                    or (mask_id == 7 and (((r + c) % 2 + (r * c) % 3) % 2) == 0)
                )
                if flip:
                    cand[r][c] ^= 1

        # Level M indicator is 0b00
        fmt_bits = _compute_bch_format(0b00, mask_id)
        for i in range(15):
            bit = (fmt_bits >> i) & 1
            # Copy 1: top-left
            if i < 6:
                cand[8][i] = bit
            elif i == 6:
                cand[8][7] = bit
            elif i == 7:
                cand[8][8] = bit
            elif i == 8:
                cand[7][8] = bit
            else:
                cand[14 - i][8] = bit
            # Copy 2: bottom-left + top-right
            if i < 7:
                cand[size - 1 - i][8] = bit
            else:
                cand[8][size - 15 + i] = bit

        sc = _penalty_score(cand)
        if best_score is None or sc < best_score:
            best_score = sc
            best_matrix = cand

    return {"version": version, "size": size, "matrix": best_matrix}
