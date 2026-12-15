"""Per-cinema subscription management, UPI deep-link/UTR flow, Razorpay links & remote sync."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import math
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

UTR_RE = re.compile(r"^[A-Za-z0-9]{8,24}$")
IST_TZ = timezone(timedelta(hours=5, minutes=30))
REMOTE_CHECK_CACHE_TTL_SECONDS = 15.0

_REMOTE_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}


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
    """Return True when this instance checks subscriptions against a remote PythonAnywhere server."""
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


def get_default_plan_config() -> tuple[int, int]:
    """Return (default_price_inr, default_plan_days) from environment."""
    try:
        price = max(1, int(float(os.environ.get("SUBSCRIPTION_DEFAULT_PRICE_INR") or "499")))
    except ValueError:
        price = 499
    try:
        days = max(1, int(os.environ.get("SUBSCRIPTION_DEFAULT_DAYS") or "30"))
    except ValueError:
        days = 30
    return price, days


def get_upi_merchant_config() -> tuple[str, str]:
    """Return (upi_vpa, upi_payee_name) configured in environment."""
    vpa = (os.environ.get("UPI_VPA") or "").strip()
    payee = (os.environ.get("UPI_PAYEE_NAME") or "CineSchedule Studio").strip() or "CineSchedule Studio"
    return vpa, payee


def get_razorpay_credentials() -> tuple[str, str, str]:
    """Return (key_id, key_secret, webhook_secret) from environment."""
    return (
        (os.environ.get("RAZORPAY_KEY_ID") or "").strip(),
        (os.environ.get("RAZORPAY_KEY_SECRET") or "").strip(),
        (os.environ.get("RAZORPAY_WEBHOOK_SECRET") or "").strip(),
    )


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
    """Verify HMAC signature on remote client sync requests when SUBSCRIPTION_SYNC_SECRET is set."""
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
    """Read subscriptions map {cinema_id: record} from disk."""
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
    """Persist subscriptions store JSON to disk."""
    sub_path.parent.mkdir(parents=True, exist_ok=True)
    sub_path.write_text(json.dumps(store, indent=2), encoding="utf-8")


def build_upi_intent_url(
    cinema_id: str,
    cinema_name: str,
    amount_inr: int | float,
    vpa: str,
    payee_name: str,
) -> str:
    """Build an NPCI-compliant upi://pay deep link for mobile UPI apps."""
    if not vpa:
        return ""
    params = {
        "pa": vpa,
        "pn": payee_name,
        "am": f"{float(amount_inr):.2f}",
        "cu": "INR",
        "tn": f"CineSchedule {cinema_name or cinema_id} Monthly",
    }
    return f"upi://pay?{urllib.parse.urlencode(params)}"


def evaluate_subscription(
    cinema_id: str,
    cinema_name: str,
    sub_path: Path,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Compute active status, remaining days, and payment options for a cinema."""
    current = now or _utc_now()
    store = read_subscriptions_store(sub_path)
    default_price, default_days = get_default_plan_config()
    rec = store.get(cinema_id) or {}

    enabled = bool(rec.get("enabled", False))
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

    remaining_seconds = 0
    remaining_days = 0
    if expires_dt is not None:
        diff_sec = int((expires_dt - current).total_seconds())
        if diff_sec > 0:
            remaining_seconds = diff_sec
            remaining_days = max(1, math.ceil(diff_sec / 86400))

    unlocked = bool(enabled and remaining_seconds > 0)
    if unlocked:
        status_label = f"Active ({remaining_days} day{'s' if remaining_days != 1 else ''} left)"
    elif enabled and expires_dt is not None:
        status_label = "Expired"
    elif enabled:
        status_label = "No Expiry Set"
    elif remaining_seconds > 0:
        status_label = "Disabled by Admin"
    else:
        status_label = "Subscription Required"

    vpa, payee_name = get_upi_merchant_config()
    rz_key_id, rz_secret, _ = get_razorpay_credentials()
    razorpay_enabled = bool(rz_key_id and rz_secret)

    payments = rec.get("payments") if isinstance(rec.get("payments"), list) else []
    recent_payments = [
        {
            "id": p.get("id", ""),
            "provider": p.get("provider", ""),
            "amountInr": p.get("amountInr", amount_inr),
            "days": p.get("days", plan_days),
            "utr": p.get("utr", ""),
            "status": p.get("status", ""),
            "paymentLinkUrl": p.get("paymentLinkUrl", ""),
            "submittedAt": p.get("submittedAt", ""),
            "resolvedAt": p.get("resolvedAt", ""),
        }
        for p in payments[:10]
        if isinstance(p, dict)
    ]

    return {
        "cinemaId": cinema_id,
        "cinemaName": cinema_name or cinema_id,
        "enforced": is_subscription_enforced(),
        "unlocked": unlocked,
        "enabled": enabled,
        "expiresAt": _format_iso_utc(expires_dt) if expires_dt else None,
        "remainingDays": remaining_days,
        "remainingSeconds": remaining_seconds,
        "amountInr": amount_inr,
        "planDays": plan_days,
        "note": str(rec.get("note") or ""),
        "updatedAt": str(rec.get("updatedAt") or ""),
        "statusLabel": status_label,
        "upiVpa": vpa,
        "upiPayeeName": payee_name,
        "upiUri": build_upi_intent_url(cinema_id, cinema_name, amount_inr, vpa, payee_name),
        "razorpayEnabled": razorpay_enabled,
        "recentPayments": recent_payments,
        "source": "authority",
        "reachable": True,
    }


def _apply_extension_days(current_expires: datetime | None, add_days: int, now: datetime) -> datetime:
    base = current_expires if (current_expires is not None and current_expires > now) else now
    return base + timedelta(days=max(1, add_days))


def admin_update_subscription(
    cinema_id: str,
    cinema_name: str,
    sub_path: Path,
    enabled: bool | None = None,
    extend_days: int | None = None,
    set_expires_at: str | None = None,
    amount_inr: int | None = None,
    plan_days: int | None = None,
    note: str | None = None,
    approve_payment_id: str | None = None,
    reject_payment_id: str | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Update unlock flag, expiry date, pricing, or UTR approvals for a cinema on the authority."""
    current = now or _utc_now()
    store = read_subscriptions_store(sub_path)
    default_price, default_days = get_default_plan_config()
    rec = dict(
        store.get(cinema_id)
        or {
            "cinemaId": cinema_id,
            "enabled": False,
            "expiresAt": None,
            "planDays": default_days,
            "amountInr": default_price,
            "note": "",
            "payments": [],
        }
    )
    payments = list(rec.get("payments") or [])

    if amount_inr is not None:
        rec["amountInr"] = max(1, int(amount_inr))
    if plan_days is not None:
        rec["planDays"] = max(1, int(plan_days))
    if note is not None:
        rec["note"] = str(note).strip()

    if set_expires_at is not None:
        cleaned_exp = str(set_expires_at).strip()
        if cleaned_exp:
            parsed_exp = _parse_iso_dt(cleaned_exp)
            if parsed_exp is None:
                raise ValueError("Invalid expiresAt timestamp format (expected ISO-8601 date/datetime).")
            rec["expiresAt"] = _format_iso_utc(parsed_exp)
        else:
            rec["expiresAt"] = None

    if extend_days is not None and int(extend_days) > 0:
        cur_exp = _parse_iso_dt(rec.get("expiresAt"))
        new_exp = _apply_extension_days(cur_exp, int(extend_days), current)
        rec["expiresAt"] = _format_iso_utc(new_exp)
        if enabled is None:
            rec["enabled"] = True

    if enabled is not None:
        rec["enabled"] = bool(enabled)

    if approve_payment_id:
        for p in payments:
            if isinstance(p, dict) and p.get("id") == approve_payment_id:
                if p.get("status") != "approved":
                    days_to_add = int(p.get("days") or rec.get("planDays") or default_days)
                    cur_exp = _parse_iso_dt(rec.get("expiresAt"))
                    rec["expiresAt"] = _format_iso_utc(_apply_extension_days(cur_exp, days_to_add, current))
                    rec["enabled"] = True
                    p["status"] = "approved"
                    p["resolvedAt"] = _format_iso_utc(current)
                break

    if reject_payment_id:
        for p in payments:
            if isinstance(p, dict) and p.get("id") == reject_payment_id:
                p["status"] = "rejected"
                p["resolvedAt"] = _format_iso_utc(current)
                break

    rec["payments"] = payments[:50]
    rec["updatedAt"] = _format_iso_utc(current)
    store[cinema_id] = rec
    write_subscriptions_store(sub_path, store)
    clear_remote_cache(cinema_id)
    return evaluate_subscription(cinema_id, cinema_name, sub_path, now=current)


def submit_upi_utr(
    cinema_id: str,
    cinema_name: str,
    utr: str,
    sub_path: Path,
    now: datetime | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Record a submitted UPI UTR / reference ID awaiting admin confirmation."""
    cleaned_utr = re.sub(r"\s+", "", (utr or "").strip()).upper()
    if not UTR_RE.match(cleaned_utr):
        raise ValueError("Enter a valid 8–24 character UPI Reference / 12-digit UTR number.")

    current = now or _utc_now()
    store = read_subscriptions_store(sub_path)
    default_price, default_days = get_default_plan_config()
    rec = dict(
        store.get(cinema_id)
        or {
            "cinemaId": cinema_id,
            "enabled": False,
            "expiresAt": None,
            "planDays": default_days,
            "amountInr": default_price,
            "note": "",
            "payments": [],
        }
    )
    payments = list(rec.get("payments") or [])
    for existing in payments:
        if isinstance(existing, dict) and str(existing.get("utr") or "").upper() == cleaned_utr:
            raise ValueError("This UPI Reference / UTR has already been submitted.")

    payment_entry = {
        "id": f"utr_{uuid.uuid4().hex[:10]}",
        "provider": "upi_direct",
        "amountInr": int(rec.get("amountInr") or default_price),
        "days": int(rec.get("planDays") or default_days),
        "utr": cleaned_utr,
        "status": "pending",
        "submittedAt": _format_iso_utc(current),
        "resolvedAt": "",
    }
    payments.insert(0, payment_entry)
    rec["payments"] = payments[:50]
    rec["updatedAt"] = _format_iso_utc(current)
    store[cinema_id] = rec
    write_subscriptions_store(sub_path, store)
    clear_remote_cache(cinema_id)
    return payment_entry, evaluate_subscription(cinema_id, cinema_name, sub_path, now=current)


def create_razorpay_payment_link(
    cinema_id: str,
    cinema_name: str,
    sub_path: Path,
    callback_url: str = "",
    now: datetime | None = None,
) -> dict[str, Any]:
    """Create a hosted Razorpay UPI/Card Payment Link for monthly cinema activation."""
    key_id, key_secret, _ = get_razorpay_credentials()
    if not key_id or not key_secret:
        raise ValueError("Razorpay is not configured on this server (missing RAZORPAY_KEY_ID/SECRET).")

    current = now or _utc_now()
    status = evaluate_subscription(cinema_id, cinema_name, sub_path, now=current)
    amount_paise = max(100, int(status["amountInr"]) * 100)
    plan_days = int(status["planDays"])
    ref_id = f"cs_{cinema_id}_{int(current.timestamp())}_{uuid.uuid4().hex[:6]}"

    payload: dict[str, Any] = {
        "amount": amount_paise,
        "currency": "INR",
        "accept_partial": False,
        "description": f"{cinema_name or cinema_id} — {plan_days} Days Studio Subscription",
        "reference_id": ref_id,
        "notes": {
            "cinemaId": cinema_id,
            "planDays": str(plan_days),
        },
        "notify": {"sms": False, "email": False},
    }
    if callback_url:
        payload["callback_url"] = callback_url
        payload["callback_method"] = "get"

    auth_token = base64.b64encode(f"{key_id}:{key_secret}".encode("utf-8")).decode("ascii")
    req = urllib.request.Request(
        "https://api.razorpay.com/v1/payment_links",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Basic {auth_token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with _urlopen_with_cert(req, timeout=15.0) as resp:
            resp_data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Razorpay HTTP {exc.code}: {err_body[:200]}") from exc
    except urllib.error.URLError as exc:
        raise ConnectionError(f"Could not reach Razorpay: {exc.reason}") from exc

    short_url = str(resp_data.get("short_url") or "")
    plink_id = str(resp_data.get("id") or ref_id)
    if not short_url:
        raise RuntimeError("Razorpay did not return a payment link URL.")

    store = read_subscriptions_store(sub_path)
    default_price, default_days = get_default_plan_config()
    rec = dict(
        store.get(cinema_id)
        or {
            "cinemaId": cinema_id,
            "enabled": False,
            "expiresAt": None,
            "planDays": default_days,
            "amountInr": default_price,
            "note": "",
            "payments": [],
        }
    )
    payments = list(rec.get("payments") or [])
    payments.insert(
        0,
        {
            "id": plink_id,
            "provider": "razorpay",
            "amountInr": int(status["amountInr"]),
            "days": plan_days,
            "utr": ref_id,
            "status": "pending",
            "paymentLinkUrl": short_url,
            "submittedAt": _format_iso_utc(current),
            "resolvedAt": "",
        },
    )
    rec["payments"] = payments[:50]
    rec["updatedAt"] = _format_iso_utc(current)
    store[cinema_id] = rec
    write_subscriptions_store(sub_path, store)
    clear_remote_cache(cinema_id)

    return {
        "paymentLinkId": plink_id,
        "referenceId": ref_id,
        "shortUrl": short_url,
        "amountInr": int(status["amountInr"]),
        "planDays": plan_days,
    }


def verify_and_apply_razorpay_webhook(
    raw_body: bytes,
    signature_header: str | None,
    sub_path: Path,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Verify Razorpay webhook HMAC-SHA256 signature and activate cinema subscription idempotently."""
    _, _, webhook_secret = get_razorpay_credentials()
    if not webhook_secret:
        raise PermissionError("RAZORPAY_WEBHOOK_SECRET is not configured.")
    sig = (signature_header or "").strip()
    expected = hmac.new(webhook_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    if not sig or not hmac.compare_digest(sig, expected):
        raise PermissionError("Invalid Razorpay webhook signature.")

    event = json.loads(raw_body.decode("utf-8"))
    event_name = str(event.get("event") or "")
    if event_name not in ("payment_link.paid", "payment.captured", "order.paid"):
        return {"ok": True, "ignored": True, "event": event_name}

    payload_obj = event.get("payload") or {}
    plink_entity = (payload_obj.get("payment_link") or {}).get("entity") or {}
    pay_entity = (payload_obj.get("payment") or {}).get("entity") or {}
    order_entity = (payload_obj.get("order") or {}).get("entity") or {}

    notes = (
        plink_entity.get("notes")
        or pay_entity.get("notes")
        or order_entity.get("notes")
        or {}
    )
    cinema_id = str(notes.get("cinemaId") or "").strip()
    if not cinema_id:
        ref = str(plink_entity.get("reference_id") or "")
        match = re.match(r"^cs_([a-z0-9-]+)_\d+", ref)
        if match:
            cinema_id = match.group(1)
    if not cinema_id:
        return {"ok": True, "ignored": True, "reason": "no_cinema_id"}

    ext_id = str(plink_entity.get("id") or pay_entity.get("id") or "").strip()
    current = now or _utc_now()
    store = read_subscriptions_store(sub_path)
    default_price, default_days = get_default_plan_config()
    try:
        plan_days = max(1, int(notes.get("planDays") or default_days))
    except (TypeError, ValueError):
        plan_days = default_days

    rec = dict(
        store.get(cinema_id)
        or {
            "cinemaId": cinema_id,
            "enabled": False,
            "expiresAt": None,
            "planDays": plan_days,
            "amountInr": default_price,
            "note": "",
            "payments": [],
        }
    )
    payments = list(rec.get("payments") or [])
    matched_entry = next(
        (p for p in payments if isinstance(p, dict) and p.get("id") == ext_id),
        None,
    )
    if matched_entry and matched_entry.get("status") == "paid":
        return {"ok": True, "duplicate": True, "cinemaId": cinema_id}

    cur_exp = _parse_iso_dt(rec.get("expiresAt"))
    rec["expiresAt"] = _format_iso_utc(_apply_extension_days(cur_exp, plan_days, current))
    rec["enabled"] = True
    rec["updatedAt"] = _format_iso_utc(current)

    rz_pay_id = str(pay_entity.get("id") or ext_id)
    if matched_entry is not None:
        matched_entry["status"] = "paid"
        matched_entry["utr"] = rz_pay_id or matched_entry.get("utr", "")
        matched_entry["resolvedAt"] = _format_iso_utc(current)
    else:
        payments.insert(
            0,
            {
                "id": ext_id or f"rzp_{uuid.uuid4().hex[:8]}",
                "provider": "razorpay",
                "amountInr": int(round(int(pay_entity.get("amount") or (default_price * 100)) / 100)),
                "days": plan_days,
                "utr": rz_pay_id,
                "status": "paid",
                "submittedAt": _format_iso_utc(current),
                "resolvedAt": _format_iso_utc(current),
            },
        )
    rec["payments"] = payments[:50]
    store[cinema_id] = rec
    write_subscriptions_store(sub_path, store)
    clear_remote_cache(cinema_id)
    return {"ok": True, "cinemaId": cinema_id, "activatedDays": plan_days}


def clear_remote_cache(cinema_id: str | None = None) -> None:
    """Invalidate cached remote subscription responses (all or single cinema)."""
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
    """Send a GET/POST JSON request from local/Android to the PythonAnywhere subscription server."""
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

    default_price, default_days = get_default_plan_config()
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
        normalized["remainingDays"] = int(normalized.get("remainingDays") or 0)
        normalized["source"] = "remote"
        normalized["reachable"] = True
        _REMOTE_CACHE[cinema_id] = (now_mono, dict(normalized))
        return normalized
    except (urllib.error.HTTPError, urllib.error.URLError, ValueError, OSError, TimeoutError) as exc:
        return {
            "cinemaId": cinema_id,
            "cinemaName": cinema_name or cinema_id,
            "enforced": is_subscription_enforced(),
            "unlocked": False,
            "enabled": False,
            "expiresAt": None,
            "remainingDays": 0,
            "remainingSeconds": 0,
            "amountInr": default_price,
            "planDays": default_days,
            "statusLabel": "Verification Server Unreachable",
            "error": f"Could not verify subscription with PythonAnywhere server: {exc}",
            "upiVpa": "",
            "upiUri": "",
            "razorpayEnabled": False,
            "recentPayments": [],
            "source": "remote",
            "reachable": False,
        }
