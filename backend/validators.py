"""Server-side validation, sanitization, and rate-limiting utilities."""
from __future__ import annotations

import re
import threading
import time
from urllib.parse import urlparse

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,190}\.[A-Za-z]{2,24}$")
NEPAL_PHONE_RE = re.compile(r"^[0-9+\-\s]{7,20}$")
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

ALLOWED_IMAGE_MAGIC = [
    (b"\xff\xd8\xff", "image/jpeg", ".jpg"),
    (b"\x89PNG\r\n\x1a\n", "image/png", ".png"),
]


class ValidationError(ValueError):
    pass


def clean_str(val: object, field: str, *, required: bool = False, max_len: int = 500, min_len: int = 0) -> str:
    if val is None:
        text = ""
    elif isinstance(val, (str, int, float)):
        text = str(val).strip()
    else:
        raise ValidationError(f"{field} must be text")
    if required and not text:
        raise ValidationError(f"{field} is required")
    if text and len(text) < min_len:
        raise ValidationError(f"{field} must be at least {min_len} characters")
    if len(text) > max_len:
        raise ValidationError(f"{field} must be at most {max_len} characters")
    return text


def clean_email(val: object, field: str = "email", *, required: bool = False) -> str:
    text = clean_str(val, field, required=required, max_len=254)
    if text and not EMAIL_RE.match(text):
        raise ValidationError(f"{field} is not a valid email address")
    return text.lower()


def clean_phone(val: object, field: str = "mobile", *, required: bool = True) -> str:
    text = clean_str(val, field, required=required, max_len=20)
    digits = re.sub(r"\D", "", text)
    if text and (not NEPAL_PHONE_RE.match(text) or len(digits) < 7 or len(digits) > 15):
        raise ValidationError(f"{field} must be a valid phone number")
    return text


def clean_url(val: object, field: str = "url", *, allow_relative: bool = True) -> str:
    text = clean_str(val, field, required=False, max_len=500)
    if not text:
        return ""
    if allow_relative and text.startswith("/") and not text.startswith("//"):
        return text
    parsed = urlparse(text)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        raise ValidationError(f"{field} must be a safe http(s) URL or local path")
    return text


def clean_slug(val: object, field: str = "slug") -> str:
    raw = clean_str(val, field, required=True, max_len=120).lower()
    raw = re.sub(r"[^a-z0-9]+", "-", raw).strip("-")
    if not raw or not SLUG_RE.match(raw):
        raise ValidationError(f"{field} must contain lowercase letters, numbers, or hyphens")
    return raw


def clean_iso_date(val: object, field: str, *, required: bool = True) -> str:
    text = clean_str(val, field, required=required, max_len=10)
    if text and not ISO_DATE_RE.match(text):
        raise ValidationError(f"{field} must be YYYY-MM-DD")
    return text


def clean_optional_float(val: object, field: str, *, min_val: float = 0.0, max_val: float = 10_000_000.0):
    if val is None or val == "":
        return None
    try:
        num = float(val)
    except (TypeError, ValueError):
        raise ValidationError(f"{field} must be a valid number")
    if num < min_val or num > max_val:
        raise ValidationError(f"{field} must be between {min_val} and {max_val}")
    return round(num, 2)


def clean_int(val: object, field: str, *, min_val: int = 0, max_val: int = 100000, default: int = 0) -> int:
    if val is None or val == "":
        return default
    try:
        num = int(val)
    except (TypeError, ValueError):
        raise ValidationError(f"{field} must be a whole number")
    if num < min_val or num > max_val:
        raise ValidationError(f"{field} must be between {min_val} and {max_val}")
    return num


def sniff_image_type(raw_bytes: bytes) -> tuple[str, str] | None:
    """Verify actual image magic bytes instead of trusting client MIME headers."""
    if len(raw_bytes) < 12:
        return None
    for magic, mime, ext in ALLOWED_IMAGE_MAGIC:
        if raw_bytes.startswith(magic):
            return mime, ext
    if raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP":
        return "image/webp", ".webp"
    return None


class SlidingWindowRateLimiter:
    """Simple thread-safe in-memory sliding-window rate limiter."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._hits: dict[str, list[float]] = {}

    def allow(self, key: str, max_hits: int, window_sec: int) -> bool:
        now = time.monotonic()
        cutoff = now - window_sec
        with self._lock:
            bucket = [t for t in self._hits.get(key, []) if t > cutoff]
            if len(bucket) >= max_hits:
                self._hits[key] = bucket
                return False
            bucket.append(now)
            self._hits[key] = bucket
            # Opportunistic cleanup to prevent unbounded memory growth
            if len(self._hits) > 2000:
                stale = [k for k, v in self._hits.items() if not v or v[-1] <= cutoff]
                for k in stale:
                    del self._hits[k]
            return True
