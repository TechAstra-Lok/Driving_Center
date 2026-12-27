"""Secure authentication, scrypt password hashing, sessions, and RBAC."""
from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import os
import secrets
import sqlite3
from http.cookies import SimpleCookie

from bs_calendar import now_utc_iso

COOKIE_NAME = "nip_session"
SESSION_TTL_HOURS = max(1, min(168, int(os.environ.get("SESSION_TTL_HOURS", "12"))))

# scrypt parameters tuned for strong security + fast preview latency
SCRYPT_N = 16384
SCRYPT_R = 8
SCRYPT_P = 1


def hash_password(password: str, salt_hex: str | None = None) -> tuple[str, str]:
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    dk = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=32,
    )
    return dk.hex(), salt.hex()


def verify_password(password: str, expected_hash_hex: str, salt_hex: str) -> bool:
    try:
        candidate, _ = hash_password(password, salt_hex)
        return hmac.compare_digest(candidate, expected_hash_hex)
    except Exception:
        return False


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_session(conn: sqlite3.Connection, user_id: int, ip: str, user_agent: str) -> tuple[str, str]:
    raw_token = secrets.token_urlsafe(32)
    token_hash = _hash_token(raw_token)
    created = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    expires = created + dt.timedelta(hours=SESSION_TTL_HOURS)
    expires_iso = expires.isoformat().replace("+00:00", "Z")
    conn.execute(
        """
        INSERT INTO sessions (token_hash, user_id, expires_at_utc, created_at_utc, ip_address, user_agent)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (token_hash, user_id, expires_iso, created.isoformat().replace("+00:00", "Z"), ip[:64], user_agent[:240]),
    )
    conn.execute("UPDATE users SET last_login_utc = ? WHERE id = ?", (now_utc_iso(), user_id))
    # Cleanup expired sessions opportunistically
    conn.execute("DELETE FROM sessions WHERE expires_at_utc < ?", (now_utc_iso(),))
    return raw_token, expires_iso


def extract_token(headers) -> str | None:
    auth_header = headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
        if token:
            return token
    raw_cookie = headers.get("Cookie", "")
    if raw_cookie:
        cookie = SimpleCookie()
        try:
            cookie.load(raw_cookie)
            if COOKIE_NAME in cookie:
                return cookie[COOKIE_NAME].value
        except Exception:
            return None
    return None


def get_session_user(conn: sqlite3.Connection, headers) -> dict | None:
    raw_token = extract_token(headers)
    if not raw_token:
        return None
    token_hash = _hash_token(raw_token)
    row = conn.execute(
        """
        SELECT u.id, u.full_name, u.email, u.is_active, r.name AS role_name,
               r.label_en AS role_label_en, r.label_ne AS role_label_ne,
               s.expires_at_utc
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        JOIN roles r ON r.id = u.role_id
        WHERE s.token_hash = ?
        """,
        (token_hash,),
    ).fetchone()
    if not row:
        return None
    if row["expires_at_utc"] < now_utc_iso() or not row["is_active"]:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))
        return None
    perms = [
        p["code"]
        for p in conn.execute(
            """
            SELECT p.code FROM role_permissions rp
            JOIN permissions p ON p.id = rp.permission_id
            JOIN roles r ON r.id = rp.role_id
            WHERE r.name = ?
            """,
            (row["role_name"],),
        ).fetchall()
    ]
    return {
        "id": row["id"],
        "full_name": row["full_name"],
        "email": row["email"],
        "role": row["role_name"],
        "role_label_en": row["role_label_en"],
        "role_label_ne": row["role_label_ne"],
        "permissions": perms,
    }


def delete_session(conn: sqlite3.Connection, headers) -> None:
    raw_token = extract_token(headers)
    if raw_token:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_hash_token(raw_token),))


def has_permission(user: dict | None, permission: str) -> bool:
    if not user:
        return False
    return user.get("role") == "super_admin" or permission in user.get("permissions", [])


def env_admin_configured() -> bool:
    return bool(os.environ.get("ADMIN_INITIAL_PASSWORD", "").strip())


def needs_first_run_setup(conn: sqlite3.Connection) -> bool:
    if env_admin_configured():
        return False
    count = conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
    return count == 0


def build_session_cookie(raw_token: str, is_https: bool, clear: bool = False) -> str:
    max_age = 0 if clear else SESSION_TTL_HOURS * 3600
    value = "" if clear else raw_token
    if is_https:
        return f"{COOKIE_NAME}={value}; Path=/; Max-Age={max_age}; HttpOnly; Secure; SameSite=None; Partitioned"
    return f"{COOKIE_NAME}={value}; Path=/; Max-Age={max_age}; HttpOnly; SameSite=Lax"
