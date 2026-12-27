"""Zero-dependency Python 3.11 REST API backend for New Ilam Panchthar Motor Driving Center.

Serves all `/api/v1/*` endpoints backed by SQLite (WAL mode), verified Bikram Sambat
calendar conversion anchored to Asia/Kathmandu, scrypt authentication, RBAC, audit logs,
and validated uploads. Optionally serves `STATIC_DIR` when run standalone.
"""
from __future__ import annotations

import base64
import hashlib
import json
import mimetypes
import os
import random
import re
import secrets
import signal
import sqlite3
import sys
import time
import urllib.parse
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# Ensure backend directory is importable regardless of working directory
BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

import auth
import bs_calendar
import db
from validators import (
    SlidingWindowRateLimiter,
    ValidationError,
    clean_email,
    clean_int,
    clean_iso_date,
    clean_optional_float,
    clean_phone,
    clean_slug,
    clean_str,
    clean_url,
    sniff_image_type,
)

RATE_LIMITER = SlidingWindowRateLimiter()
MAX_JSON_BODY = 8 * 1024 * 1024  # 8 MB cap (supports base64 <= 5 MB image uploads)
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
INQUIRY_STATUSES = {"new", "contacted", "interested", "enrolled", "closed"}
POST_STATUSES = {"draft", "published"}
ROLE_NAMES = {"super_admin", "content_admin", "staff"}
LIKHIT_SCOPES = {"ALL", "A_K", "B"}
LIKHIT_TOPICS = {"driving_knowledge", "traffic_signs", "vehicle_rules", "technical", "accident_safety", "environment"}
DOTM_DISTRIBUTION_25 = {
    "driving_knowledge": 6,
    "traffic_signs": 6,
    "vehicle_rules": 5,
    "technical": 3,
    "accident_safety": 3,
    "environment": 2,
}
SAFE_FILENAME_RE = re.compile(r"^[a-f0-9]{32}\.(jpg|png|webp)$")
ALLOWED_STATIC_DIR = os.environ.get("STATIC_DIR", "").strip()


def log_json(level: str, msg: str, **extra) -> None:
    entry = {"ts": bs_calendar.now_utc_iso(), "level": level, "msg": msg, **extra}
    print(json.dumps(entry, ensure_ascii=False), flush=True)


def row_to_dict(row: sqlite3.Row | None) -> dict | None:
    return dict(row) if row is not None else None


def rows_to_list(rows) -> list[dict]:
    return [dict(r) for r in rows]


class APIHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args) -> None:
        # Suppress default noisy stderr logging; we emit structured JSON instead.
        return

    def _client_ip(self) -> str:
        fwd = self.headers.get("X-Forwarded-For", "").split(",")[0].strip()
        return fwd or (self.client_address[0] if self.client_address else "unknown")

    def _is_https(self) -> bool:
        proto = self.headers.get("X-Forwarded-Proto", "").split(",")[0].strip().lower()
        return proto == "https"

    def _security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("X-XSS-Protection", "0")
        self.send_header("Cache-Control", "no-store")

    def _send_json(self, status: int, payload: dict, extra_headers: list[tuple[str, str]] | None = None) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self._security_headers()
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _error(self, status: int, code: str, message: str) -> None:
        self._send_json(status, {"error": {"code": code, "message": message}})

    def _read_json(self) -> dict:
        raw_len = self.headers.get("Content-Length", "0").strip()
        try:
            length = int(raw_len)
        except ValueError:
            raise ValidationError("Invalid Content-Length header")
        if length < 0 or length > MAX_JSON_BODY:
            raise ValidationError("Request payload exceeds allowed size")
        if length == 0:
            return {}
        data = self.rfile.read(length)
        try:
            parsed = json.loads(data.decode("utf-8"))
        except Exception:
            raise ValidationError("Request body must be valid JSON")
        if not isinstance(parsed, dict):
            raise ValidationError("JSON body must be an object")
        return parsed

    def _verify_csrf_for_cookie_mutation(self) -> bool:
        # Bearer-token requests and custom fetch header bypass cookie CSRF risk
        if self.headers.get("Authorization", "").startswith("Bearer "):
            return True
        if not self.headers.get("Cookie", ""):
            return True
        origin = self.headers.get("Origin", "").strip()
        if not origin:
            # Allow same-origin tools that set X-Requested-With
            return self.headers.get("X-Requested-With", "").lower() in ("fetch", "xmlhttprequest")
        parsed = urllib.parse.urlparse(origin)
        req_host = (self.headers.get("X-Forwarded-Host") or self.headers.get("Host") or "").split(",")[0].strip().lower()
        return parsed.netloc.lower() == req_host or (
            parsed.hostname in ("localhost", "127.0.0.1") and req_host.split(":")[0] in ("localhost", "127.0.0.1")
        )

    def _require_auth(self, conn: sqlite3.Connection, permission: str | None = None) -> dict | None:
        user = auth.get_session_user(conn, self.headers)
        if not user:
            self._error(HTTPStatus.UNAUTHORIZED, "UNAUTHORIZED", "Authentication required.")
            return None
        if permission and not auth.has_permission(user, permission):
            self._error(HTTPStatus.FORBIDDEN, "FORBIDDEN", "You do not have permission for this action.")
            return None
        return user

    def _resolve_bs_pair(self, ad_input: str | None, bs_input: str | None, label: str) -> tuple[str, str]:
        if ad_input:
            ad_iso = clean_iso_date(ad_input, f"{label}_ad", required=True)
            conv = bs_calendar.ad_to_bs(ad_iso)
            return conv["ad"], conv["bs"]
        if bs_input:
            bs_iso = clean_iso_date(bs_input, f"{label}_bs", required=True)
            conv = bs_calendar.bs_to_ad(bs_iso)
            return conv["ad"], conv["bs"]
        raise ValidationError(f"Either {label}_ad or {label}_bs is required")

    def _dispatch(self, method: str) -> None:
        start = time.monotonic()
        parsed_url = urllib.parse.urlparse(self.path)
        path = parsed_url.path.rstrip("/") or "/"
        qs = urllib.parse.parse_qs(parsed_url.query)

        def qget(name: str, default: str = "") -> str:
            vals = qs.get(name)
            return vals[0].strip() if vals else default

        try:
            if not path.startswith("/api/"):
                if ALLOWED_STATIC_DIR and method in ("GET", "HEAD"):
                    return self._serve_static(path)
                return self._error(HTTPStatus.NOT_FOUND, "NOT_FOUND", "Endpoint not found.")

            # CSRF protection on cookie-authenticated mutations
            if method in ("POST", "PUT", "PATCH", "DELETE") and path.startswith("/api/v1/admin"):
                if not self._verify_csrf_for_cookie_mutation():
                    return self._error(HTTPStatus.FORBIDDEN, "CSRF_BLOCKED", "Invalid request origin.")

            with db.get_conn() as conn:
                # ── Public Endpoints ──────────────────────────────
                if method == "GET" and path == "/api/v1/health":
                    conn.execute("SELECT 1").fetchone()
                    return self._send_json(200, {"status": "ok", "nepal": bs_calendar.today_nepal()})

                if method == "GET" and path == "/api/v1/calendar/today":
                    return self._send_json(200, {"data": bs_calendar.today_nepal()})

                if method == "GET" and path == "/api/v1/calendar/convert":
                    ad_param = qget("ad")
                    bs_param = qget("bs")
                    if ad_param:
                        return self._send_json(200, {"data": bs_calendar.ad_to_bs(ad_param)})
                    if bs_param:
                        return self._send_json(200, {"data": bs_calendar.bs_to_ad(bs_param)})
                    return self._error(400, "BAD_REQUEST", "Provide either ?ad=YYYY-MM-DD or ?bs=YYYY-MM-DD.")

                if method == "GET" and path == "/api/v1/site/bootstrap":
                    settings = row_to_dict(conn.execute("SELECT * FROM business_settings WHERE id = 1").fetchone())
                    today = bs_calendar.today_nepal()
                    active_offers = conn.execute(
                        "SELECT COUNT(*) AS c FROM offers WHERE is_active = 1 AND valid_from_ad <= ? AND valid_until_ad >= ?",
                        (today["ad"], today["ad"]),
                    ).fetchone()["c"]
                    published_posts = conn.execute("SELECT COUNT(*) AS c FROM posts WHERE status = 'published'").fetchone()["c"]
                    post_cats = rows_to_list(conn.execute("SELECT id, slug, name_en, name_ne FROM post_categories ORDER BY sort_order").fetchall())
                    return self._send_json(200, {
                        "data": {
                            "settings": settings,
                            "nepal": today,
                            "counts": {"active_offers": active_offers, "published_posts": published_posts},
                            "post_categories": post_cats,
                        }
                    })

                if method == "GET" and path == "/api/v1/translations":
                    rows = rows_to_list(conn.execute("SELECT key, namespace, value_en, value_ne FROM translations").fetchall())
                    lang = qget("lang", "")
                    if lang in ("en", "ne"):
                        col = f"value_{lang}"
                        return self._send_json(200, {"data": {r["key"]: r[col] for r in rows}})
                    return self._send_json(200, {"data": rows})

                if method == "GET" and path == "/api/v1/posts":
                    return self._handle_list_posts(conn, qget, public_only=True)

                if method == "GET" and path.startswith("/api/v1/posts/"):
                    slug = path[len("/api/v1/posts/"):]
                    today_ad = bs_calendar.now_nepal().date().isoformat()
                    row = conn.execute(
                        """
                        SELECT p.*, c.slug AS category_slug, c.name_en AS category_name_en,
                               c.name_ne AS category_name_ne, COALESCE(u.full_name, 'Admin') AS author_name
                        FROM posts p
                        JOIN post_categories c ON c.id = p.category_id
                        LEFT JOIN users u ON u.id = p.author_id
                        WHERE p.slug = ? AND p.status = 'published'
                          AND (p.publish_at_ad = '' OR p.publish_at_ad <= ?)
                          AND (p.expire_at_ad = '' OR p.expire_at_ad >= ?)
                        """,
                        (slug, today_ad, today_ad),
                    ).fetchone()
                    if not row:
                        return self._error(404, "NOT_FOUND", "Post not found.")
                    d = dict(row)
                    d["bs_info"] = bs_calendar.ad_to_bs(d["published_date_ad"])
                    return self._send_json(200, {"data": d})

                if method == "GET" and path == "/api/v1/offers":
                    today_ad = bs_calendar.now_nepal().date().isoformat()
                    show_all = qget("include_expired") == "1"
                    if show_all:
                        rows = rows_to_list(conn.execute("SELECT * FROM offers ORDER BY valid_until_ad DESC, id DESC").fetchall())
                    else:
                        rows = rows_to_list(
                            conn.execute(
                                "SELECT * FROM offers WHERE is_active = 1 AND valid_until_ad >= ? ORDER BY valid_from_ad ASC, id DESC",
                                (today_ad,),
                            ).fetchall()
                        )
                    for r in rows:
                        r["from_bs_info"] = bs_calendar.ad_to_bs(r["valid_from_ad"])
                        r["until_bs_info"] = bs_calendar.ad_to_bs(r["valid_until_ad"])
                        r["is_expired"] = r["valid_until_ad"] < today_ad
                        r["is_upcoming"] = r["valid_from_ad"] > today_ad
                    return self._send_json(200, {"data": rows})

                if method == "GET" and path == "/api/v1/services":
                    cats = rows_to_list(conn.execute("SELECT * FROM service_categories ORDER BY sort_order, id").fetchall())
                    vehicles = rows_to_list(conn.execute("SELECT * FROM vehicles WHERE is_active = 1 ORDER BY sort_order, id").fetchall())
                    by_cat: dict[int, list[dict]] = {}
                    for v in vehicles:
                        by_cat.setdefault(v["category_id"], []).append(v)
                    for c in cats:
                        c["vehicles"] = by_cat.get(c["id"], [])
                    return self._send_json(200, {"data": cats})

                if method == "POST" and path == "/api/v1/inquiries":
                    return self._handle_create_inquiry(conn)

                if method == "GET" and path == "/api/v1/simulator/config":
                    sim_vehicles = rows_to_list(conn.execute("SELECT * FROM simulator_vehicles WHERE is_enabled = 1 ORDER BY id").fetchall())
                    layouts = rows_to_list(conn.execute("SELECT * FROM trial_layouts ORDER BY id").fetchall())
                    for lay in layouts:
                        lay["config"] = json.loads(lay["config_json"])
                        del lay["config_json"]
                    levels = rows_to_list(conn.execute("SELECT * FROM simulator_levels WHERE is_enabled = 1 ORDER BY sort_order, code").fetchall())
                    for lv in levels:
                        lv["params"] = json.loads(lv["params_json"] or "{}")
                        del lv["params_json"]
                    scoring = row_to_dict(conn.execute("SELECT * FROM scoring_rules WHERE id = 1").fetchone())
                    return self._send_json(200, {"data": {"vehicles": sim_vehicles, "layouts": layouts, "levels": levels, "scoring": scoring}})

                if method == "POST" and path == "/api/v1/simulator/results":
                    return self._handle_save_sim_result(conn)

                if method == "GET" and path == "/api/v1/simulator/results":
                    rows = rows_to_list(
                        conn.execute(
                            "SELECT id, vehicle_code, layout_code, mode, difficulty, score, passed_practice, mistakes_count, duration_sec, completed_date_ad, completed_date_bs, completed_at_utc FROM simulator_results ORDER BY id DESC LIMIT 25"
                        ).fetchall()
                    )
                    return self._send_json(200, {"data": rows})

                if method == "GET" and path == "/api/v1/likhit/meta":
                    return self._handle_public_likhit_meta(conn)

                if method == "GET" and path == "/api/v1/likhit/questions":
                    return self._handle_public_likhit_questions(conn, qget)

                if method == "POST" and path == "/api/v1/likhit/attempts":
                    return self._handle_save_likhit_attempt(conn)

                if method == "GET" and path.startswith("/api/v1/uploads/"):
                    return self._serve_upload(path[len("/api/v1/uploads/"):])

                # ── Auth Endpoints ────────────────────────────────
                if method == "GET" and path == "/api/v1/auth/status":
                    user = auth.get_session_user(conn, self.headers)
                    return self._send_json(200, {
                        "data": {
                            "needsSetup": auth.needs_first_run_setup(conn),
                            "authenticated": user is not None,
                            "user": user,
                        }
                    })

                if method == "POST" and path == "/api/v1/auth/setup":
                    return self._handle_auth_setup(conn)

                if method == "POST" and path == "/api/v1/auth/login":
                    return self._handle_auth_login(conn)

                if method == "POST" and path == "/api/v1/auth/logout":
                    auth.delete_session(conn, self.headers)
                    return self._send_json(
                        200,
                        {"data": {"ok": True}},
                        extra_headers=[("Set-Cookie", auth.build_session_cookie("", self._is_https(), clear=True))],
                    )

                if method == "GET" and path == "/api/v1/auth/me":
                    user = self._require_auth(conn)
                    if not user:
                        return
                    return self._send_json(200, {"data": user})

                # ── Protected Admin Endpoints ─────────────────────
                if path == "/api/v1/admin/overview" and method == "GET":
                    user = self._require_auth(conn)
                    if not user:
                        return
                    today_ad = bs_calendar.now_nepal().date().isoformat()
                    data = {
                        "total_inquiries": conn.execute("SELECT COUNT(*) AS c FROM inquiries").fetchone()["c"],
                        "new_inquiries": conn.execute("SELECT COUNT(*) AS c FROM inquiries WHERE status = 'new'").fetchone()["c"],
                        "published_posts": conn.execute("SELECT COUNT(*) AS c FROM posts WHERE status = 'published'").fetchone()["c"],
                        "featured_posts": conn.execute("SELECT COUNT(*) AS c FROM posts WHERE status = 'published' AND is_featured = 1").fetchone()["c"],
                        "draft_posts": conn.execute("SELECT COUNT(*) AS c FROM posts WHERE status = 'draft'").fetchone()["c"],
                        "active_offers": conn.execute(
                            "SELECT COUNT(*) AS c FROM offers WHERE is_active = 1 AND valid_until_ad >= ?", (today_ad,)
                        ).fetchone()["c"],
                        "simulator_runs": conn.execute("SELECT COUNT(*) AS c FROM simulator_results").fetchone()["c"],
                        "likhit_questions": conn.execute("SELECT COUNT(*) AS c FROM likhit_questions WHERE is_active = 1").fetchone()["c"],
                        "likhit_attempts": conn.execute("SELECT COUNT(*) AS c FROM likhit_attempts").fetchone()["c"],
                        "nepal": bs_calendar.today_nepal(),
                    }
                    return self._send_json(200, {"data": data})

                if path == "/api/v1/admin/posts":
                    if method == "GET":
                        if not self._require_auth(conn, "manage_content"):
                            return
                        return self._handle_list_posts(conn, qget, public_only=False)
                    if method == "POST":
                        user = self._require_auth(conn, "manage_content")
                        if not user:
                            return
                        return self._handle_upsert_post(conn, user, None)

                if path.startswith("/api/v1/admin/posts/"):
                    post_id = clean_int(path[len("/api/v1/admin/posts/"):], "post_id", min_val=1)
                    if method == "PUT":
                        user = self._require_auth(conn, "manage_content")
                        if not user:
                            return
                        return self._handle_upsert_post(conn, user, post_id)
                    if method == "DELETE":
                        user = self._require_auth(conn, "manage_content")
                        if not user:
                            return
                        conn.execute("DELETE FROM posts WHERE id = ?", (post_id,))
                        db.log_audit(conn, user, "delete", "post", str(post_id), "Deleted post", self._client_ip())
                        return self._send_json(200, {"data": {"deleted": post_id}})

                if path == "/api/v1/admin/likhit":
                    if method == "GET":
                        if not self._require_auth(conn, "manage_content"):
                            return
                        return self._handle_admin_list_likhit(conn, qget)
                    if method == "POST":
                        user = self._require_auth(conn, "manage_content")
                        if not user:
                            return
                        return self._handle_upsert_likhit(conn, user, None)

                if path == "/api/v1/admin/likhit/rules":
                    if method == "GET":
                        if not self._require_auth(conn, "manage_content"):
                            return
                        rules = rows_to_list(conn.execute("SELECT * FROM likhit_exam_rules ORDER BY category_code").fetchall())
                        for r in rules:
                            r["distribution"] = json.loads(r["distribution_json"] or "{}")
                        return self._send_json(200, {"data": rules})
                    if method == "PUT":
                        user = self._require_auth(conn, "manage_content")
                        if not user:
                            return
                        return self._handle_admin_update_likhit_rule(conn, user)

                if path == "/api/v1/admin/likhit/categories":
                    if method == "GET":
                        if not self._require_auth(conn, "manage_content"):
                            return
                        cats = rows_to_list(conn.execute("SELECT * FROM likhit_categories ORDER BY sort_order, code").fetchall())
                        return self._send_json(200, {"data": cats})
                    if method in ("POST", "PUT"):
                        user = self._require_auth(conn, "manage_content")
                        if not user:
                            return
                        return self._handle_admin_upsert_likhit_category(conn, user)

                if path == "/api/v1/admin/likhit/export" and method == "GET":
                    if not self._require_auth(conn, "manage_content"):
                        return
                    rows = [self._format_likhit_row(dict(r)) for r in conn.execute("SELECT * FROM likhit_questions ORDER BY id ASC").fetchall()]
                    return self._send_json(200, {"data": {"version": "1.0", "exported_at_utc": bs_calendar.now_utc_iso(), "count": len(rows), "questions": rows}})

                if path == "/api/v1/admin/likhit/import" and method == "POST":
                    user = self._require_auth(conn, "manage_content")
                    if not user:
                        return
                    return self._handle_admin_import_likhit(conn, user)

                if path.startswith("/api/v1/admin/likhit/"):
                    qid = clean_int(path[len("/api/v1/admin/likhit/"):], "question_id", min_val=1)
                    if method == "PUT":
                        user = self._require_auth(conn, "manage_content")
                        if not user:
                            return
                        return self._handle_upsert_likhit(conn, user, qid)
                    if method == "DELETE":
                        user = self._require_auth(conn, "manage_content")
                        if not user:
                            return
                        conn.execute("DELETE FROM likhit_questions WHERE id = ?", (qid,))
                        db.log_audit(conn, user, "delete", "likhit_question", str(qid), "Deleted Likhit question", self._client_ip())
                        return self._send_json(200, {"data": {"deleted": qid}})

                if path == "/api/v1/admin/offers":
                    if method == "GET":
                        if not self._require_auth(conn, "manage_content"):
                            return
                        rows = rows_to_list(conn.execute("SELECT * FROM offers ORDER BY id DESC").fetchall())
                        return self._send_json(200, {"data": rows})
                    if method == "POST":
                        user = self._require_auth(conn, "manage_content")
                        if not user:
                            return
                        return self._handle_upsert_offer(conn, user, None)

                if path.startswith("/api/v1/admin/offers/"):
                    offer_id = clean_int(path[len("/api/v1/admin/offers/"):], "offer_id", min_val=1)
                    if method == "PUT":
                        user = self._require_auth(conn, "manage_content")
                        if not user:
                            return
                        return self._handle_upsert_offer(conn, user, offer_id)
                    if method == "DELETE":
                        user = self._require_auth(conn, "manage_content")
                        if not user:
                            return
                        conn.execute("DELETE FROM offers WHERE id = ?", (offer_id,))
                        db.log_audit(conn, user, "delete", "offer", str(offer_id), "Deleted offer", self._client_ip())
                        return self._send_json(200, {"data": {"deleted": offer_id}})

                if path == "/api/v1/admin/services":
                    if method == "GET":
                        if not self._require_auth(conn, "manage_services"):
                            return
                        cats = rows_to_list(conn.execute("SELECT * FROM service_categories ORDER BY sort_order, id").fetchall())
                        vehicles = rows_to_list(conn.execute("SELECT * FROM vehicles ORDER BY category_id, sort_order, id").fetchall())
                        return self._send_json(200, {"data": {"categories": cats, "vehicles": vehicles}})

                if path.startswith("/api/v1/admin/services/categories/") and method == "PUT":
                    user = self._require_auth(conn, "manage_services")
                    if not user:
                        return
                    cat_id = clean_int(path[len("/api/v1/admin/services/categories/"):], "category_id", min_val=1)
                    body = self._read_json()
                    conn.execute(
                        """
                        UPDATE service_categories
                        SET name_en=?, name_ne=?, description_en=?, description_ne=?, image_url=?, updated_at_utc=?
                        WHERE id=?
                        """,
                        (
                            clean_str(body.get("name_en"), "name_en", required=True, max_len=120),
                            clean_str(body.get("name_ne"), "name_ne", required=True, max_len=120),
                            clean_str(body.get("description_en"), "description_en", required=True, max_len=1000),
                            clean_str(body.get("description_ne"), "description_ne", required=True, max_len=1000),
                            clean_url(body.get("image_url"), "image_url"),
                            bs_calendar.now_utc_iso(),
                            cat_id,
                        ),
                    )
                    db.log_audit(conn, user, "update", "service_category", str(cat_id), "Updated service category", self._client_ip())
                    return self._send_json(200, {"data": {"updated": cat_id}})

                if path == "/api/v1/admin/services/vehicles" and method == "POST":
                    user = self._require_auth(conn, "manage_services")
                    if not user:
                        return
                    body = self._read_json()
                    cid = clean_int(body.get("category_id"), "category_id", min_val=1)
                    slug = clean_slug(body.get("slug") or body.get("name_en"))
                    conn.execute(
                        """
                        INSERT INTO vehicles (category_id, slug, name_en, name_ne, description_en, description_ne,
                                              training_info_en, training_info_ne, image_url, sort_order, is_active, updated_at_utc)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
                        """,
                        (
                            cid, slug,
                            clean_str(body.get("name_en"), "name_en", required=True, max_len=100),
                            clean_str(body.get("name_ne"), "name_ne", required=True, max_len=100),
                            clean_str(body.get("description_en"), "description_en", required=False, max_len=800),
                            clean_str(body.get("description_ne"), "description_ne", required=False, max_len=800),
                            clean_str(body.get("training_info_en"), "training_info_en", required=False, max_len=800),
                            clean_str(body.get("training_info_ne"), "training_info_ne", required=False, max_len=800),
                            clean_url(body.get("image_url"), "image_url"),
                            clean_int(body.get("sort_order"), "sort_order", min_val=0, max_val=999, default=10),
                            bs_calendar.now_utc_iso(),
                        ),
                    )
                    db.log_audit(conn, user, "create", "vehicle", slug, "Created vehicle entry", self._client_ip())
                    return self._send_json(201, {"data": {"slug": slug}})

                if path.startswith("/api/v1/admin/services/vehicles/"):
                    vid = clean_int(path[len("/api/v1/admin/services/vehicles/"):], "vehicle_id", min_val=1)
                    if method == "PUT":
                        user = self._require_auth(conn, "manage_services")
                        if not user:
                            return
                        body = self._read_json()
                        conn.execute(
                            """
                            UPDATE vehicles
                            SET name_en=?, name_ne=?, description_en=?, description_ne=?,
                                training_info_en=?, training_info_ne=?, image_url=?, is_active=?, updated_at_utc=?
                            WHERE id=?
                            """,
                            (
                                clean_str(body.get("name_en"), "name_en", required=True, max_len=100),
                                clean_str(body.get("name_ne"), "name_ne", required=True, max_len=100),
                                clean_str(body.get("description_en"), "description_en", required=False, max_len=800),
                                clean_str(body.get("description_ne"), "description_ne", required=False, max_len=800),
                                clean_str(body.get("training_info_en"), "training_info_en", required=False, max_len=800),
                                clean_str(body.get("training_info_ne"), "training_info_ne", required=False, max_len=800),
                                clean_url(body.get("image_url"), "image_url"),
                                1 if body.get("is_active", True) else 0,
                                bs_calendar.now_utc_iso(),
                                vid,
                            ),
                        )
                        db.log_audit(conn, user, "update", "vehicle", str(vid), "Updated vehicle", self._client_ip())
                        return self._send_json(200, {"data": {"updated": vid}})
                    if method == "DELETE":
                        user = self._require_auth(conn, "manage_services")
                        if not user:
                            return
                        conn.execute("DELETE FROM vehicles WHERE id = ?", (vid,))
                        db.log_audit(conn, user, "delete", "vehicle", str(vid), "Deleted vehicle", self._client_ip())
                        return self._send_json(200, {"data": {"deleted": vid}})

                if path == "/api/v1/admin/settings":
                    if method == "GET":
                        if not self._require_auth(conn, "manage_settings"):
                            return
                        return self._send_json(200, {"data": row_to_dict(conn.execute("SELECT * FROM business_settings WHERE id = 1").fetchone())})
                    if method == "PUT":
                        user = self._require_auth(conn, "manage_settings")
                        if not user:
                            return
                        return self._handle_update_settings(conn, user)

                if path == "/api/v1/admin/translations":
                    if method == "GET":
                        if not self._require_auth(conn, "manage_settings"):
                            return
                        rows = rows_to_list(conn.execute("SELECT * FROM translations ORDER BY namespace, key").fetchall())
                        return self._send_json(200, {"data": rows})
                    if method == "PUT":
                        user = self._require_auth(conn, "manage_settings")
                        if not user:
                            return
                        body = self._read_json()
                        key = clean_str(body.get("key"), "key", required=True, max_len=120)
                        if not re.match(r"^[a-zA-Z0-9_.\-]+$", key):
                            raise ValidationError("Translation key contains invalid characters")
                        ns = clean_str(body.get("namespace", "common"), "namespace", max_len=50)
                        v_en = clean_str(body.get("value_en"), "value_en", required=True, max_len=1000)
                        v_ne = clean_str(body.get("value_ne"), "value_ne", required=True, max_len=1000)
                        conn.execute(
                            """
                            INSERT INTO translations (key, namespace, value_en, value_ne, updated_at_utc)
                            VALUES (?, ?, ?, ?, ?)
                            ON CONFLICT(key) DO UPDATE SET
                              namespace=excluded.namespace, value_en=excluded.value_en,
                              value_ne=excluded.value_ne, updated_at_utc=excluded.updated_at_utc
                            """,
                            (key, ns, v_en, v_ne, bs_calendar.now_utc_iso()),
                        )
                        db.log_audit(conn, user, "upsert", "translation", key, f"Updated translation {key}", self._client_ip())
                        return self._send_json(200, {"data": {"key": key}})

                if path == "/api/v1/admin/inquiries" and method == "GET":
                    if not self._require_auth(conn, "manage_inquiries"):
                        return
                    status_filter = qget("status")
                    if status_filter and status_filter in INQUIRY_STATUSES:
                        rows = rows_to_list(
                            conn.execute("SELECT * FROM inquiries WHERE status = ? ORDER BY id DESC LIMIT 200", (status_filter,)).fetchall()
                        )
                    else:
                        rows = rows_to_list(conn.execute("SELECT * FROM inquiries ORDER BY id DESC LIMIT 200").fetchall())
                    return self._send_json(200, {"data": rows})

                if path.startswith("/api/v1/admin/inquiries/"):
                    inq_id = clean_int(path[len("/api/v1/admin/inquiries/"):], "inquiry_id", min_val=1)
                    if method == "PATCH":
                        user = self._require_auth(conn, "manage_inquiries")
                        if not user:
                            return
                        body = self._read_json()
                        new_status = clean_str(body.get("status"), "status", required=True, max_len=20).lower()
                        if new_status not in INQUIRY_STATUSES:
                            raise ValidationError("Invalid inquiry status")
                        notes = clean_str(body.get("admin_notes", ""), "admin_notes", max_len=1000)
                        conn.execute(
                            "UPDATE inquiries SET status=?, admin_notes=?, updated_at_utc=? WHERE id=?",
                            (new_status, notes, bs_calendar.now_utc_iso(), inq_id),
                        )
                        db.log_audit(conn, user, "update", "inquiry", str(inq_id), f"Status -> {new_status}", self._client_ip())
                        return self._send_json(200, {"data": {"id": inq_id, "status": new_status}})
                    if method == "DELETE":
                        user = self._require_auth(conn, "manage_content")
                        if not user:
                            return
                        conn.execute("DELETE FROM inquiries WHERE id = ?", (inq_id,))
                        db.log_audit(conn, user, "delete", "inquiry", str(inq_id), "Deleted inquiry", self._client_ip())
                        return self._send_json(200, {"data": {"deleted": inq_id}})

                if path == "/api/v1/admin/simulator/layouts" and method == "GET":
                    if not self._require_auth(conn, "manage_simulator"):
                        return
                    layouts = rows_to_list(conn.execute("SELECT * FROM trial_layouts ORDER BY id").fetchall())
                    for lay in layouts:
                        lay["config"] = json.loads(lay["config_json"])
                    vehicles = rows_to_list(conn.execute("SELECT * FROM simulator_vehicles ORDER BY id").fetchall())
                    levels = rows_to_list(conn.execute("SELECT * FROM simulator_levels ORDER BY sort_order, code").fetchall())
                    for lv in levels:
                        lv["params"] = json.loads(lv["params_json"] or "{}")
                    scoring = row_to_dict(conn.execute("SELECT * FROM scoring_rules WHERE id = 1").fetchone())
                    return self._send_json(200, {"data": {"layouts": layouts, "vehicles": vehicles, "levels": levels, "scoring": scoring}})

                if path.startswith("/api/v1/admin/simulator/vehicles/") and method == "PUT":
                    user = self._require_auth(conn, "manage_simulator")
                    if not user:
                        return
                    code = clean_str(path[len("/api/v1/admin/simulator/vehicles/"):], "code", required=True, max_len=30)
                    body = self._read_json()
                    conn.execute(
                        """
                        UPDATE simulator_vehicles
                        SET name_en=?, name_ne=?, max_speed_kmh=?, max_steer_deg=?,
                            acceleration_ms2=?, braking_ms2=?, turning_radius_m=?,
                            is_enabled=?, updated_at_utc=?
                        WHERE code=?
                        """,
                        (
                            clean_str(body.get("name_en"), "name_en", required=True, max_len=100),
                            clean_str(body.get("name_ne", ""), "name_ne", max_len=100),
                            clean_optional_float(body.get("max_speed_kmh"), "max_speed_kmh", min_val=5, max_val=160) or 30,
                            clean_optional_float(body.get("max_steer_deg"), "max_steer_deg", min_val=10, max_val=55) or 34,
                            clean_optional_float(body.get("acceleration_ms2"), "acceleration_ms2", min_val=0.4, max_val=10) or 2.5,
                            clean_optional_float(body.get("braking_ms2"), "braking_ms2", min_val=1.0, max_val=16) or 6.5,
                            clean_optional_float(body.get("turning_radius_m"), "turning_radius_m", min_val=1.2, max_val=20) or 5.0,
                            1 if body.get("is_enabled", True) else 0,
                            bs_calendar.now_utc_iso(),
                            code,
                        ),
                    )
                    db.log_audit(conn, user, "update", "simulator_vehicle", code, "Updated simulator vehicle config", self._client_ip())
                    return self._send_json(200, {"data": {"code": code}})

                if path.startswith("/api/v1/admin/simulator/levels/") and method == "PUT":
                    user = self._require_auth(conn, "manage_simulator")
                    if not user:
                        return
                    code = clean_str(path[len("/api/v1/admin/simulator/levels/"):], "code", required=True, max_len=40)
                    body = self._read_json()
                    params = body.get("params")
                    if not isinstance(params, dict):
                        params = {}
                    conn.execute(
                        """
                        UPDATE simulator_levels
                        SET name_en=?, name_ne=?, description_en=?, description_ne=?,
                            params_json=?, is_enabled=?, sort_order=?, updated_at_utc=?
                        WHERE code=?
                        """,
                        (
                            clean_str(body.get("name_en"), "name_en", required=True, max_len=120),
                            clean_str(body.get("name_ne", ""), "name_ne", max_len=120),
                            clean_str(body.get("description_en", ""), "description_en", max_len=400),
                            clean_str(body.get("description_ne", ""), "description_ne", max_len=400),
                            json.dumps(params),
                            1 if body.get("is_enabled", True) else 0,
                            clean_int(body.get("sort_order", 10), "sort_order", min_val=0, max_val=999, default=10),
                            bs_calendar.now_utc_iso(),
                            code,
                        ),
                    )
                    db.log_audit(conn, user, "update", "simulator_level", code, "Updated simulator level/challenge", self._client_ip())
                    return self._send_json(200, {"data": {"code": code}})

                if path.startswith("/api/v1/admin/simulator/layouts/") and method == "PUT":
                    user = self._require_auth(conn, "manage_simulator")
                    if not user:
                        return
                    code = clean_str(path[len("/api/v1/admin/simulator/layouts/"):], "code", required=True, max_len=40)
                    body = self._read_json()
                    cfg_obj = body.get("config")
                    if not isinstance(cfg_obj, dict):
                        raise ValidationError("config must be a JSON object")
                    conn.execute(
                        """
                        UPDATE trial_layouts
                        SET name_en=?, name_ne=?, is_official_reference=?,
                            verification_note_en=?, verification_note_ne=?, config_json=?, updated_at_utc=?
                        WHERE code=?
                        """,
                        (
                            clean_str(body.get("name_en"), "name_en", required=True, max_len=120),
                            clean_str(body.get("name_ne"), "name_ne", required=True, max_len=120),
                            1 if body.get("is_official_reference") else 0,
                            clean_str(body.get("verification_note_en", ""), "verification_note_en", max_len=500),
                            clean_str(body.get("verification_note_ne", ""), "verification_note_ne", max_len=500),
                            json.dumps(cfg_obj),
                            bs_calendar.now_utc_iso(),
                            code,
                        ),
                    )
                    db.log_audit(conn, user, "update", "trial_layout", code, "Updated simulator layout config", self._client_ip())
                    return self._send_json(200, {"data": {"code": code}})

                if path == "/api/v1/admin/simulator/scoring" and method == "PUT":
                    user = self._require_auth(conn, "manage_simulator")
                    if not user:
                        return
                    body = self._read_json()
                    conn.execute(
                        """
                        UPDATE scoring_rules
                        SET starting_score=?, pass_threshold=?, line_touch_penalty=?, cone_hit_penalty=?,
                            rollback_penalty=?, plank_drop_penalty=?, garage_outside_penalty=?,
                            disclaimer_en=?, disclaimer_ne=?, updated_at_utc=?
                        WHERE id=1
                        """,
                        (
                            clean_int(body.get("starting_score", 100), "starting_score", min_val=10, max_val=1000, default=100),
                            clean_int(body.get("pass_threshold", 70), "pass_threshold", min_val=1, max_val=1000, default=70),
                            clean_int(body.get("line_touch_penalty", 10), "line_touch_penalty", min_val=0, max_val=100, default=10),
                            clean_int(body.get("cone_hit_penalty", 15), "cone_hit_penalty", min_val=0, max_val=100, default=15),
                            clean_int(body.get("rollback_penalty", 10), "rollback_penalty", min_val=0, max_val=100, default=10),
                            clean_int(body.get("plank_drop_penalty", 25), "plank_drop_penalty", min_val=0, max_val=100, default=25),
                            clean_int(body.get("garage_outside_penalty", 20), "garage_outside_penalty", min_val=0, max_val=100, default=20),
                            clean_str(body.get("disclaimer_en", ""), "disclaimer_en", max_len=400),
                            clean_str(body.get("disclaimer_ne", ""), "disclaimer_ne", max_len=400),
                            bs_calendar.now_utc_iso(),
                        ),
                    )
                    db.log_audit(conn, user, "update", "scoring_rules", "1", "Updated simulator scoring rules", self._client_ip())
                    return self._send_json(200, {"data": {"ok": True}})

                if path == "/api/v1/admin/uploads" and method == "POST":
                    user = self._require_auth(conn, "manage_content")
                    if not user:
                        return
                    return self._handle_upload(conn, user)

                if path == "/api/v1/admin/users":
                    if method == "GET":
                        if not self._require_auth(conn, "manage_users"):
                            return
                        rows = rows_to_list(
                            conn.execute(
                                """
                                SELECT u.id, u.full_name, u.email, u.is_active, u.created_at_utc, u.last_login_utc,
                                       r.name AS role, r.label_en AS role_label_en, r.label_ne AS role_label_ne
                                FROM users u JOIN roles r ON r.id = u.role_id
                                ORDER BY u.id
                                """
                            ).fetchall()
                        )
                        return self._send_json(200, {"data": rows})
                    if method == "POST":
                        user = self._require_auth(conn, "manage_users")
                        if not user:
                            return
                        return self._handle_create_user(conn, user)

                if path == "/api/v1/admin/audit-logs" and method == "GET":
                    if not self._require_auth(conn, "view_audit"):
                        return
                    rows = rows_to_list(conn.execute("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100").fetchall())
                    return self._send_json(200, {"data": rows})

                return self._error(404, "NOT_FOUND", "API endpoint not found.")

        except ValidationError as exc:
            return self._error(400, "VALIDATION_ERROR", str(exc))
        except ValueError as exc:
            return self._error(400, "INVALID_VALUE", str(exc))
        except sqlite3.IntegrityError:
            return self._error(409, "CONFLICT", "A record with this unique identifier already exists.")
        except Exception as exc:
            log_json("error", "unhandled_api_error", path=path, method=method, error=type(exc).__name__, detail=str(exc)[:200])
            return self._error(500, "INTERNAL_ERROR", "An internal server error occurred.")
        finally:
            if path.startswith("/api/"):
                log_json("info", "request", method=method, path=path, ms=round((time.monotonic() - start) * 1000, 1))

    # ── Specific Handlers ────────────────────────────────────────
    def _handle_list_posts(self, conn: sqlite3.Connection, qget, public_only: bool) -> None:
        clauses = []
        params: list = []
        if public_only:
            today_ad = bs_calendar.now_nepal().date().isoformat()
            clauses.append("p.status = 'published'")
            clauses.append("(p.publish_at_ad = '' OR p.publish_at_ad <= ?)")
            clauses.append("(p.expire_at_ad = '' OR p.expire_at_ad >= ?)")
            params.extend([today_ad, today_ad])
        featured = qget("featured")
        if featured == "1":
            clauses.append("p.is_featured = 1")
        cat = qget("category")
        if cat:
            clauses.append("c.slug = ?")
            params.append(cat)
        search = qget("q")
        if search:
            like = f"%{search}%"
            clauses.append("(p.title_en LIKE ? OR p.title_ne LIKE ? OR p.summary_en LIKE ? OR p.summary_ne LIKE ? OR p.content_en LIKE ? OR p.content_ne LIKE ?)")
            params.extend([like, like, like, like, like, like])
        page = max(1, clean_int(qget("page", "1"), "page", min_val=1, max_val=1000, default=1))
        limit = max(1, min(50, clean_int(qget("limit", "9"), "limit", min_val=1, max_val=50, default=9)))
        offset = (page - 1) * limit
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        order_sql = (
            "ORDER BY p.featured_order ASC, p.published_date_ad DESC, p.id DESC"
            if featured == "1"
            else "ORDER BY p.is_featured DESC, p.featured_order ASC, p.published_date_ad DESC, p.id DESC"
        )

        total = conn.execute(
            f"SELECT COUNT(*) AS c FROM posts p JOIN post_categories c ON c.id = p.category_id {where_sql}",
            params,
        ).fetchone()["c"]
        rows = rows_to_list(
            conn.execute(
                f"""
                SELECT p.*, c.slug AS category_slug, c.name_en AS category_name_en,
                       c.name_ne AS category_name_ne, COALESCE(u.full_name, 'Admin') AS author_name
                FROM posts p
                JOIN post_categories c ON c.id = p.category_id
                LEFT JOIN users u ON u.id = p.author_id
                {where_sql}
                {order_sql}
                LIMIT ? OFFSET ?
                """,
                [*params, limit, offset],
            ).fetchall()
        )
        for r in rows:
            try:
                r["bs_info"] = bs_calendar.ad_to_bs(r["published_date_ad"])
            except Exception:
                r["bs_info"] = None
        return self._send_json(200, {
            "data": rows,
            "meta": {"page": page, "limit": limit, "total": total, "pages": max(1, (total + limit - 1) // limit)},
        })

    def _handle_upsert_post(self, conn: sqlite3.Connection, user: dict, post_id: int | None) -> None:
        body = self._read_json()
        title_en = clean_str(body.get("title_en"), "title_en", required=True, max_len=200)
        title_ne = clean_str(body.get("title_ne", ""), "title_ne", max_len=200)
        summary_en = clean_str(body.get("summary_en", ""), "summary_en", max_len=400)
        summary_ne = clean_str(body.get("summary_ne", ""), "summary_ne", max_len=400)
        content_en = clean_str(body.get("content_en"), "content_en", required=True, max_len=20000)
        content_ne = clean_str(body.get("content_ne", ""), "content_ne", max_len=20000)
        featured_image = clean_url(body.get("featured_image", ""), "featured_image")
        status = clean_str(body.get("status", "draft"), "status", required=True, max_len=20).lower()
        if status not in POST_STATUSES:
            raise ValidationError("Status must be 'draft' or 'published'")
        is_featured = 1 if body.get("is_featured") else 0
        featured_order = clean_int(body.get("featured_order", 0), "featured_order", min_val=0, max_val=999, default=0)

        pub_at_ad_in = clean_str(body.get("publish_at_ad", ""), "publish_at_ad", max_len=20)
        pub_at_bs_in = clean_str(body.get("publish_at_bs", ""), "publish_at_bs", max_len=20)
        if pub_at_ad_in or pub_at_bs_in:
            publish_at_ad, publish_at_bs = self._resolve_bs_pair(pub_at_ad_in or None, pub_at_bs_in or None, "publish_at")
        else:
            publish_at_ad, publish_at_bs = "", ""

        exp_at_ad_in = clean_str(body.get("expire_at_ad", ""), "expire_at_ad", max_len=20)
        exp_at_bs_in = clean_str(body.get("expire_at_bs", ""), "expire_at_bs", max_len=20)
        if exp_at_ad_in or exp_at_bs_in:
            expire_at_ad, expire_at_bs = self._resolve_bs_pair(exp_at_ad_in or None, exp_at_bs_in or None, "expire_at")
        else:
            expire_at_ad, expire_at_bs = "", ""

        if publish_at_ad and expire_at_ad and expire_at_ad < publish_at_ad:
            raise ValidationError("expire_at date must be on or after publish_at date")

        cat_slug = clean_str(body.get("category_slug", ""), "category_slug", max_len=80)
        cat_id = body.get("category_id")
        if cat_id:
            cat_row = conn.execute("SELECT id FROM post_categories WHERE id = ?", (clean_int(cat_id, "category_id", min_val=1),)).fetchone()
        elif cat_slug:
            cat_row = conn.execute("SELECT id FROM post_categories WHERE slug = ?", (cat_slug,)).fetchone()
        else:
            cat_row = conn.execute("SELECT id FROM post_categories ORDER BY sort_order LIMIT 1").fetchone()
        if not cat_row:
            raise ValidationError("Selected post category does not exist")

        ad_in = body.get("published_date_ad")
        bs_in = body.get("published_date_bs")
        if not ad_in and not bs_in:
            ad_date = bs_calendar.now_nepal().date().isoformat()
            bs_date = bs_calendar.ad_to_bs(ad_date)["bs"]
        else:
            ad_date, bs_date = self._resolve_bs_pair(ad_in, bs_in, "published_date")

        slug = clean_slug(body.get("slug") or title_en, "slug")
        seo_t_en = clean_str(body.get("seo_title_en", title_en), "seo_title_en", max_len=160)
        seo_t_ne = clean_str(body.get("seo_title_ne", title_ne), "seo_title_ne", max_len=160)
        seo_d_en = clean_str(body.get("seo_desc_en", summary_en), "seo_desc_en", max_len=260)
        seo_d_ne = clean_str(body.get("seo_desc_ne", summary_ne), "seo_desc_ne", max_len=260)
        now_iso = bs_calendar.now_utc_iso()

        if post_id is None:
            cur = conn.execute(
                """
                INSERT INTO posts (
                  slug, category_id, author_id, title_en, title_ne, summary_en, summary_ne,
                  content_en, content_ne, featured_image, status, is_featured, featured_order,
                  publish_at_ad, publish_at_bs, expire_at_ad, expire_at_bs,
                  published_date_ad, published_date_bs, published_at_utc,
                  seo_title_en, seo_title_ne, seo_desc_en, seo_desc_ne,
                  created_at_utc, updated_at_utc
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    slug, cat_row["id"], user["id"], title_en, title_ne, summary_en, summary_ne,
                    content_en, content_ne, featured_image, status, is_featured, featured_order,
                    publish_at_ad, publish_at_bs, expire_at_ad, expire_at_bs,
                    ad_date, bs_date, now_iso if status == "published" else None,
                    seo_t_en, seo_t_ne, seo_d_en, seo_d_ne, now_iso, now_iso,
                ),
            )
            new_id = cur.lastrowid
            db.log_audit(conn, user, "create", "post", str(new_id), f"Created post '{title_en}' ({status}, featured={is_featured}, order={featured_order})", self._client_ip())
            return self._send_json(201, {"data": {"id": new_id, "slug": slug, "is_featured": is_featured, "featured_order": featured_order, "published_date_ad": ad_date, "published_date_bs": bs_date}})

        existing = conn.execute("SELECT id, published_at_utc FROM posts WHERE id = ?", (post_id,)).fetchone()
        if not existing:
            return self._error(404, "NOT_FOUND", "Post not found.")
        pub_utc = existing["published_at_utc"] or (now_iso if status == "published" else None)
        conn.execute(
            """
            UPDATE posts
            SET slug=?, category_id=?, title_en=?, title_ne=?, summary_en=?, summary_ne=?,
                content_en=?, content_ne=?, featured_image=?, status=?, is_featured=?, featured_order=?,
                publish_at_ad=?, publish_at_bs=?, expire_at_ad=?, expire_at_bs=?,
                published_date_ad=?, published_date_bs=?, published_at_utc=?,
                seo_title_en=?, seo_title_ne=?, seo_desc_en=?, seo_desc_ne=?, updated_at_utc=?
            WHERE id=?
            """,
            (
                slug, cat_row["id"], title_en, title_ne, summary_en, summary_ne,
                content_en, content_ne, featured_image, status, is_featured, featured_order,
                publish_at_ad, publish_at_bs, expire_at_ad, expire_at_bs,
                ad_date, bs_date, pub_utc,
                seo_t_en, seo_t_ne, seo_d_en, seo_d_ne, now_iso, post_id,
            ),
        )
        db.log_audit(conn, user, "update", "post", str(post_id), f"Updated post '{title_en}' ({status}, featured={is_featured}, order={featured_order})", self._client_ip())
        return self._send_json(200, {"data": {"id": post_id, "slug": slug, "is_featured": is_featured, "featured_order": featured_order, "published_date_ad": ad_date, "published_date_bs": bs_date}})

    def _handle_upsert_offer(self, conn: sqlite3.Connection, user: dict, offer_id: int | None) -> None:
        body = self._read_json()
        title_en = clean_str(body.get("title_en"), "title_en", required=True, max_len=160)
        title_ne = clean_str(body.get("title_ne", ""), "title_ne", max_len=160)
        desc_en = clean_str(body.get("description_en"), "description_en", required=True, max_len=2000)
        desc_ne = clean_str(body.get("description_ne", ""), "description_ne", max_len=2000)
        terms_en = clean_str(body.get("terms_en", ""), "terms_en", max_len=1500)
        terms_ne = clean_str(body.get("terms_ne", ""), "terms_ne", max_len=1500)
        image_url = clean_url(body.get("image_url", ""), "image_url")
        category = clean_str(body.get("applicable_category", "ALL"), "applicable_category", max_len=20)
        orig_price = clean_optional_float(body.get("original_price"), "original_price")
        disc_price = clean_optional_float(body.get("discounted_price"), "discounted_price")
        if orig_price is not None and disc_price is not None and disc_price > orig_price:
            raise ValidationError("Discounted price cannot exceed original price")

        from_ad, from_bs = self._resolve_bs_pair(body.get("valid_from_ad"), body.get("valid_from_bs"), "valid_from")
        until_ad, until_bs = self._resolve_bs_pair(body.get("valid_until_ad"), body.get("valid_until_bs"), "valid_until")
        if until_ad < from_ad:
            raise ValidationError("valid_until date must be on or after valid_from date")

        is_active = 1 if body.get("is_active", True) else 0
        now_iso = bs_calendar.now_utc_iso()

        if offer_id is None:
            cur = conn.execute(
                """
                INSERT INTO offers (
                  title_en, title_ne, description_en, description_ne, terms_en, terms_ne,
                  image_url, applicable_category, original_price, discounted_price,
                  valid_from_ad, valid_from_bs, valid_until_ad, valid_until_bs,
                  is_active, created_at_utc, updated_at_utc
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (title_en, title_ne, desc_en, desc_ne, terms_en, terms_ne, image_url, category, orig_price, disc_price, from_ad, from_bs, until_ad, until_bs, is_active, now_iso, now_iso),
            )
            new_id = cur.lastrowid
            db.log_audit(conn, user, "create", "offer", str(new_id), f"Created offer '{title_en}'", self._client_ip())
            return self._send_json(201, {"data": {"id": new_id, "valid_from_bs": from_bs, "valid_until_bs": until_bs}})

        conn.execute(
            """
            UPDATE offers
            SET title_en=?, title_ne=?, description_en=?, description_ne=?, terms_en=?, terms_ne=?,
                image_url=?, applicable_category=?, original_price=?, discounted_price=?,
                valid_from_ad=?, valid_from_bs=?, valid_until_ad=?, valid_until_bs=?,
                is_active=?, updated_at_utc=?
            WHERE id=?
            """,
            (title_en, title_ne, desc_en, desc_ne, terms_en, terms_ne, image_url, category, orig_price, disc_price, from_ad, from_bs, until_ad, until_bs, is_active, now_iso, offer_id),
        )
        db.log_audit(conn, user, "update", "offer", str(offer_id), f"Updated offer '{title_en}'", self._client_ip())
        return self._send_json(200, {"data": {"id": offer_id, "valid_from_bs": from_bs, "valid_until_bs": until_bs}})

    def _handle_update_settings(self, conn: sqlite3.Connection, user: dict) -> None:
        body = self._read_json()
        allowed = [
            "business_name_en", "business_name_ne", "owner_name",
            "address_en", "address_ne", "trial_ground_en", "trial_ground_ne",
            "phone_primary", "phone_secondary", "email", "default_language",
            "hero_headline_en", "hero_headline_ne", "hero_subtitle_en", "hero_subtitle_ne",
            "about_intro_en", "about_intro_ne", "mission_en", "mission_ne",
            "vision_en", "vision_ne", "philosophy_en", "philosophy_ne",
            "office_hours_en", "office_hours_ne", "office_notice_en", "office_notice_ne",
            "featured_posts_limit",
        ]
        current = dict(conn.execute("SELECT * FROM business_settings WHERE id = 1").fetchone())
        updates = {}
        for field in allowed:
            if field in body:
                if field == "email":
                    updates[field] = clean_email(body[field], "email", required=True)
                elif field in ("phone_primary", "phone_secondary"):
                    updates[field] = clean_phone(body[field], field, required=True)
                elif field == "featured_posts_limit":
                    updates[field] = clean_int(body[field], field, min_val=1, max_val=6, default=4)
                elif field == "default_language":
                    lang = clean_str(body[field], field, required=True, max_len=2).lower()
                    if lang not in ("en", "ne"):
                        raise ValidationError("default_language must be 'en' or 'ne'")
                    updates[field] = lang
                else:
                    updates[field] = clean_str(body[field], field, required=(field in ("business_name_en", "business_name_ne", "owner_name")), max_len=2000)
        if not updates:
            return self._send_json(200, {"data": current})
        updates["updated_at_utc"] = bs_calendar.now_utc_iso()
        set_sql = ", ".join(f"{k} = ?" for k in updates.keys())
        conn.execute(f"UPDATE business_settings SET {set_sql} WHERE id = 1", list(updates.values()))
        db.log_audit(conn, user, "update", "business_settings", "1", f"Updated fields: {', '.join(updates.keys())}", self._client_ip())
        return self._send_json(200, {"data": row_to_dict(conn.execute("SELECT * FROM business_settings WHERE id = 1").fetchone())})

    def _handle_create_inquiry(self, conn: sqlite3.Connection) -> None:
        ip = self._client_ip()
        if not RATE_LIMITER.allow(f"inq:{ip}", max_hits=6, window_sec=300):
            return self._error(429, "RATE_LIMITED", "Too many inquiries submitted. Please wait a few minutes and try again.")
        body = self._read_json()
        full_name = clean_str(body.get("full_name"), "full_name", required=True, min_len=2, max_len=120)
        mobile = clean_phone(body.get("mobile"), "mobile", required=True)
        email = clean_email(body.get("email", ""), "email", required=False)
        pref_lang = clean_str(body.get("preferred_language", "ne"), "preferred_language", max_len=2).lower()
        if pref_lang not in ("en", "ne"):
            pref_lang = "ne"
        category_code = clean_str(body.get("category_code", ""), "category_code", max_len=20)
        vehicle_type = clean_str(body.get("vehicle_type", ""), "vehicle_type", max_len=80)
        message = clean_str(body.get("message", ""), "message", max_len=2000)

        dedupe_raw = f"{mobile}|{category_code}|{vehicle_type}|{message[:80]}".lower()
        dedupe_hash = hashlib.sha256(dedupe_raw.encode("utf-8")).hexdigest()
        existing = conn.execute(
            "SELECT id, submitted_at_utc FROM inquiries WHERE dedupe_hash = ? ORDER BY id DESC LIMIT 1",
            (dedupe_hash,),
        ).fetchone()
        if existing:
            # 10-minute duplicate guard
            import datetime as dt
            prev_dt = dt.datetime.fromisoformat(existing["submitted_at_utc"].replace("Z", "+00:00"))
            age_sec = (dt.datetime.now(dt.timezone.utc) - prev_dt).total_seconds()
            if age_sec < 600:
                return self._error(409, "DUPLICATE_INQUIRY", "We already received this inquiry moments ago. Our team will contact you soon.")

        today = bs_calendar.today_nepal()
        now_iso = bs_calendar.now_utc_iso()
        cur = conn.execute(
            """
            INSERT INTO inquiries (
              full_name, mobile, email, preferred_language, category_code, vehicle_type,
              message, status, dedupe_hash, submitted_date_ad, submitted_date_bs,
              submitted_at_utc, updated_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?)
            """,
            (full_name, mobile, email, pref_lang, category_code, vehicle_type, message, dedupe_hash, today["ad"], today["bs"], now_iso, now_iso),
        )
        return self._send_json(201, {
            "data": {
                "id": cur.lastrowid,
                "submitted_date_ad": today["ad"],
                "submitted_date_bs": today["bs"],
                "submitted_bs_en": today["formatted_en"],
                "submitted_bs_ne": today["formatted_ne"],
            }
        })

    def _handle_save_sim_result(self, conn: sqlite3.Connection) -> None:
        ip = self._client_ip()
        if not RATE_LIMITER.allow(f"sim:{ip}", max_hits=30, window_sec=300):
            return self._error(429, "RATE_LIMITED", "Too many simulator submissions.")
        body = self._read_json()
        vehicle_code = clean_str(body.get("vehicle_code"), "vehicle_code", required=True, max_len=30)
        layout_code = clean_str(body.get("layout_code"), "layout_code", required=True, max_len=30)
        mode = clean_str(body.get("mode", "practice"), "mode", max_len=20).lower()
        if mode not in ("practice", "exam"):
            raise ValidationError("Invalid simulator mode")
        difficulty = clean_str(body.get("difficulty", "standard"), "difficulty", max_len=20).lower()
        score = clean_int(body.get("score", 0), "score", min_val=0, max_val=1000)
        passed = 1 if body.get("passed_practice") else 0
        duration = clean_optional_float(body.get("duration_sec", 0), "duration_sec", min_val=0, max_val=7200) or 0.0
        mistakes = body.get("mistakes", [])
        if not isinstance(mistakes, list):
            mistakes = []
        safe_mistakes = [str(m)[:120] for m in mistakes[:30]]
        today = bs_calendar.today_nepal()
        now_iso = bs_calendar.now_utc_iso()
        cur = conn.execute(
            """
            INSERT INTO simulator_results (
              vehicle_code, layout_code, mode, difficulty, score, passed_practice,
              mistakes_count, mistakes_json, duration_sec,
              completed_date_ad, completed_date_bs, completed_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (vehicle_code, layout_code, mode, difficulty, score, passed, len(safe_mistakes), json.dumps(safe_mistakes), duration, today["ad"], today["bs"], now_iso),
        )
        return self._send_json(201, {"data": {"id": cur.lastrowid, "completed_date_bs": today["bs"], "completed_bs_en": today["formatted_en"]}})

    def _handle_auth_setup(self, conn: sqlite3.Connection) -> None:
        ip = self._client_ip()
        if not RATE_LIMITER.allow(f"setup:{ip}", max_hits=5, window_sec=300):
            return self._error(429, "RATE_LIMITED", "Too many setup attempts.")
        if not auth.needs_first_run_setup(conn):
            return self._error(403, "SETUP_LOCKED", "Initial administrator account has already been configured.")
        body = self._read_json()
        full_name = clean_str(body.get("full_name"), "full_name", required=True, min_len=2, max_len=120)
        email = clean_email(body.get("email"), "email", required=True)
        password = clean_str(body.get("password"), "password", required=True, min_len=8, max_len=128)
        pw_hash, salt_hex = auth.hash_password(password)
        role_id = conn.execute("SELECT id FROM roles WHERE name = 'super_admin'").fetchone()["id"]
        now_iso = bs_calendar.now_utc_iso()
        cur = conn.execute(
            """
            INSERT INTO users (full_name, email, password_hash, password_salt, role_id, is_active, created_at_utc, updated_at_utc)
            VALUES (?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (full_name, email, pw_hash, salt_hex, role_id, now_iso, now_iso),
        )
        raw_token, _ = auth.create_session(conn, cur.lastrowid, ip, self.headers.get("User-Agent", ""))
        user = {
            "id": cur.lastrowid,
            "full_name": full_name,
            "email": email,
            "role": "super_admin",
            "role_label_en": "Super Administrator",
            "role_label_ne": "सुपर प्रशासक",
        }
        db.log_audit(conn, user, "setup", "user", str(cur.lastrowid), "Initial super administrator claimed", ip)
        return self._send_json(
            201,
            {"data": {"user": user, "token": raw_token}},
            extra_headers=[("Set-Cookie", auth.build_session_cookie(raw_token, self._is_https()))],
        )

    def _handle_auth_login(self, conn: sqlite3.Connection) -> None:
        ip = self._client_ip()
        if not RATE_LIMITER.allow(f"login:{ip}", max_hits=10, window_sec=300):
            return self._error(429, "RATE_LIMITED", "Too many login attempts. Please wait 5 minutes.")
        body = self._read_json()
        email = clean_email(body.get("email"), "email", required=True)
        password = clean_str(body.get("password"), "password", required=True, max_len=128)

        # One-time env-configured super admin bootstrap (only when no users exist yet)
        env_pw = os.environ.get("ADMIN_INITIAL_PASSWORD", "").strip()
        env_email = os.environ.get("ADMIN_INITIAL_EMAIL", "").strip().lower()
        row = conn.execute(
            """
            SELECT u.*, r.name AS role_name, r.label_en AS role_label_en, r.label_ne AS role_label_ne
            FROM users u JOIN roles r ON r.id = u.role_id
            WHERE u.email = ?
            """,
            (email,),
        ).fetchone()

        if env_pw and not row:
            user_count = conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
            if user_count == 0 and (not env_email or email == env_email):
                import hmac as _hmac
                if _hmac.compare_digest(password, env_pw):
                    pw_hash, salt_hex = auth.hash_password(password)
                    role_id = conn.execute("SELECT id FROM roles WHERE name = 'super_admin'").fetchone()["id"]
                    now_iso = bs_calendar.now_utc_iso()
                    cur = conn.execute(
                        "INSERT INTO users (full_name, email, password_hash, password_salt, role_id, is_active, created_at_utc, updated_at_utc) VALUES (?, ?, ?, ?, ?, 1, ?, ?)",
                        ("Administrator", email, pw_hash, salt_hex, role_id, now_iso, now_iso),
                    )
                    user_id = cur.lastrowid
                    raw_token, _ = auth.create_session(conn, user_id, ip, self.headers.get("User-Agent", ""))
                    user = {"id": user_id, "full_name": "Administrator", "email": email, "role": "super_admin", "role_label_en": "Super Administrator", "role_label_ne": "सुपर प्रशासक"}
                    db.log_audit(conn, user, "setup", "auth", str(user_id), "Initial admin bootstrapped from environment", ip)
                    return self._send_json(
                        200,
                        {"data": {"user": user, "token": raw_token}},
                        extra_headers=[("Set-Cookie", auth.build_session_cookie(raw_token, self._is_https()))],
                    )

        if not row or not row["is_active"] or not auth.verify_password(password, row["password_hash"], row["password_salt"]):
            return self._error(401, "INVALID_CREDENTIALS", "Invalid email or password.")

        raw_token, _ = auth.create_session(conn, row["id"], ip, self.headers.get("User-Agent", ""))
        user = {
            "id": row["id"],
            "full_name": row["full_name"],
            "email": row["email"],
            "role": row["role_name"],
            "role_label_en": row["role_label_en"],
            "role_label_ne": row["role_label_ne"],
        }
        db.log_audit(conn, user, "login", "auth", str(row["id"]), "User logged in", ip)
        return self._send_json(
            200,
            {"data": {"user": user, "token": raw_token}},
            extra_headers=[("Set-Cookie", auth.build_session_cookie(raw_token, self._is_https()))],
        )

    def _handle_create_user(self, conn: sqlite3.Connection, actor: dict) -> None:
        body = self._read_json()
        full_name = clean_str(body.get("full_name"), "full_name", required=True, min_len=2, max_len=120)
        email = clean_email(body.get("email"), "email", required=True)
        password = clean_str(body.get("password"), "password", required=True, min_len=8, max_len=128)
        role_name = clean_str(body.get("role", "staff"), "role", required=True, max_len=30)
        if role_name not in ROLE_NAMES:
            raise ValidationError("Role must be super_admin, content_admin, or staff")
        role_id = conn.execute("SELECT id FROM roles WHERE name = ?", (role_name,)).fetchone()["id"]
        pw_hash, salt_hex = auth.hash_password(password)
        now_iso = bs_calendar.now_utc_iso()
        cur = conn.execute(
            "INSERT INTO users (full_name, email, password_hash, password_salt, role_id, is_active, created_at_utc, updated_at_utc) VALUES (?, ?, ?, ?, ?, 1, ?, ?)",
            (full_name, email, pw_hash, salt_hex, role_id, now_iso, now_iso),
        )
        db.log_audit(conn, actor, "create", "user", str(cur.lastrowid), f"Created user {email} ({role_name})", self._client_ip())
        return self._send_json(201, {"data": {"id": cur.lastrowid, "email": email, "role": role_name}})

    def _handle_upload(self, conn: sqlite3.Connection, user: dict) -> None:
        body = self._read_json()
        data_url = clean_str(body.get("data_base64"), "data_base64", required=True, max_len=7_500_000)
        original_name = clean_str(body.get("filename", "image"), "filename", max_len=120)
        if "," in data_url and data_url.startswith("data:"):
            data_url = data_url.split(",", 1)[1]
        try:
            raw = base64.b64decode(data_url, validate=True)
        except Exception:
            raise ValidationError("Invalid base64 image data")
        if len(raw) > MAX_UPLOAD_BYTES:
            raise ValidationError("Image exceeds 5 MB maximum size")
        detected = sniff_image_type(raw)
        if not detected:
            raise ValidationError("Only valid JPEG, PNG, or WebP images are permitted")
        mime_type, ext = detected
        safe_name = f"{secrets.token_hex(16)}{ext}"
        dest = os.path.realpath(os.path.join(db.UPLOADS_DIR, safe_name))
        base = os.path.realpath(db.UPLOADS_DIR)
        if not dest.startswith(base + os.sep):
            raise ValidationError("Invalid upload path")
        with open(dest, "wb") as f:
            f.write(raw)
        conn.execute(
            "INSERT INTO uploads (filename, original_name, mime_type, size_bytes, uploaded_by, created_at_utc) VALUES (?, ?, ?, ?, ?, ?)",
            (safe_name, original_name, mime_type, len(raw), user["id"], bs_calendar.now_utc_iso()),
        )
        db.log_audit(conn, user, "upload", "media", safe_name, f"Uploaded {mime_type} ({len(raw)} bytes)", self._client_ip())
        return self._send_json(201, {"data": {"filename": safe_name, "url": f"/api/v1/uploads/{safe_name}", "mime_type": mime_type}})

    def _serve_upload(self, filename: str) -> None:
        if not SAFE_FILENAME_RE.match(filename):
            return self._error(400, "BAD_FILENAME", "Invalid filename.")
        full = os.path.realpath(os.path.join(db.UPLOADS_DIR, filename))
        base = os.path.realpath(db.UPLOADS_DIR)
        if not full.startswith(base + os.sep) or not os.path.isfile(full):
            return self._error(404, "NOT_FOUND", "File not found.")
        ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
        with open(full, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "public, max-age=86400")
        self.end_headers()
        self.wfile.write(data)

    def _serve_static(self, req_path: str) -> None:
        base = os.path.realpath(ALLOWED_STATIC_DIR)
        rel = req_path.lstrip("/") or "index.html"
        target = os.path.realpath(os.path.join(base, rel))
        if not target.startswith(base + os.sep) and target != base:
            return self._error(403, "FORBIDDEN", "Forbidden.")
        if os.path.isdir(target):
            target = os.path.join(target, "index.html")
        if not os.path.isfile(target):
            return self._error(404, "NOT_FOUND", "Page not found.")
        ctype = mimetypes.guess_type(target)[0] or "application/octet-stream"
        with open(target, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command == "GET":
            self.wfile.write(data)

    # ── Likhit Written Exam Handlers ──────────────────────────────
    def _format_likhit_row(self, row: dict) -> dict:
        try:
            opts_en = json.loads(row.get("options_json_en") or "[]")
        except Exception:
            opts_en = []
        try:
            opts_ne = json.loads(row.get("options_json_ne") or "[]")
        except Exception:
            opts_ne = []
        return {
            "id": row["id"],
            "category_scope": row["category_scope"],
            "topic": row["topic"],
            "sign_code": row["sign_code"],
            "difficulty": row.get("difficulty") or "medium",
            "source_ref": row.get("source_ref") or "DoTM Nepal Official PDF Bank",
            "verification_status": row.get("verification_status") or "verified",
            "last_reviewed_ad": row.get("last_reviewed_ad") or "",
            "question_en": row["question_en"],
            "question_ne": row["question_ne"],
            "options_en": opts_en,
            "options_ne": opts_ne,
            "correct_index": row["correct_index"],
            "explanation_en": row["explanation_en"],
            "explanation_ne": row["explanation_ne"],
            "is_active": row["is_active"],
            "updated_at_utc": row["updated_at_utc"],
        }

    def _get_likhit_rule(self, conn: sqlite3.Connection, category: str) -> dict:
        row = conn.execute("SELECT * FROM likhit_exam_rules WHERE category_code = ?", (category,)).fetchone()
        if not row:
            row = conn.execute("SELECT * FROM likhit_exam_rules WHERE category_code = 'ALL'").fetchone()
        if not row:
            return {
                "category_code": category,
                "question_count": 25,
                "marks_per_question": 4,
                "pass_mark": 60,
                "time_limit_sec": 1800,
                "distribution": dict(DOTM_DISTRIBUTION_25),
                "source_note_en": "",
                "source_note_ne": "",
            }
        d = dict(row)
        try:
            d["distribution"] = json.loads(d.get("distribution_json") or "{}")
        except Exception:
            d["distribution"] = dict(DOTM_DISTRIBUTION_25)
        return d

    def _handle_public_likhit_meta(self, conn: sqlite3.Connection) -> None:
        categories = rows_to_list(conn.execute("SELECT * FROM likhit_categories WHERE is_active = 1 ORDER BY sort_order, code").fetchall())
        rules_rows = rows_to_list(conn.execute("SELECT * FROM likhit_exam_rules ORDER BY category_code").fetchall())
        rules: dict[str, dict] = {}
        for r in rules_rows:
            try:
                r["distribution"] = json.loads(r.get("distribution_json") or "{}")
            except Exception:
                r["distribution"] = dict(DOTM_DISTRIBUTION_25)
            rules[r["category_code"]] = r
        topic_rows = conn.execute(
            "SELECT topic, COUNT(*) AS c FROM likhit_questions WHERE is_active = 1 AND verification_status = 'verified' GROUP BY topic"
        ).fetchall()
        topic_counts = {r["topic"]: r["c"] for r in topic_rows}
        total_verified = sum(topic_counts.values())
        return self._send_json(200, {
            "data": {
                "categories": categories,
                "rules": rules,
                "topic_counts": topic_counts,
                "total_verified": total_verified,
            }
        })

    def _handle_public_likhit_questions(self, conn: sqlite3.Connection, qget) -> None:
        category = qget("category", "ALL").upper()
        rule = self._get_likhit_rule(conn, category)
        mode = qget("mode", "mock").lower()
        topic_filter = qget("topic", "").lower()
        if topic_filter and topic_filter not in LIKHIT_TOPICS:
            topic_filter = ""
        ids_param = qget("ids", "")
        default_count = int(rule["question_count"]) if mode == "mock" and not topic_filter else 10
        count = max(1, min(150, clean_int(qget("count", str(default_count)), "count", min_val=1, max_val=150, default=default_count)))

        # Strictly return only published & verified questions publicly
        clauses = ["is_active = 1", "verification_status = 'verified'"]
        params: list = []

        if mode == "incorrect" and ids_param:
            raw_ids = [int(x) for x in ids_param.split(",") if x.strip().isdigit()][:100]
            if not raw_ids:
                return self._send_json(200, {"data": [], "meta": {"mode": "incorrect", "count": 0, "marks_per_question": rule["marks_per_question"], "pass_mark": 0, "time_limit_sec": 300}})
            placeholders = ",".join("?" for _ in raw_ids)
            clauses.append(f"id IN ({placeholders})")
            params.extend(raw_ids)
        else:
            if category != "ALL" and mode != "bank":
                clauses.append("(category_scope = 'ALL' OR category_scope = ?)")
                params.append(category)
            if topic_filter:
                clauses.append("topic = ?")
                params.append(topic_filter)

        all_rows = [
            self._format_likhit_row(dict(r))
            for r in conn.execute(f"SELECT * FROM likhit_questions WHERE {' AND '.join(clauses)}", params).fetchall()
        ]

        if mode == "bank":
            return self._send_json(200, {
                "data": all_rows,
                "meta": {
                    "mode": "bank",
                    "category": category,
                    "count": len(all_rows),
                    "total_bank": len(all_rows),
                    "marks_per_question": rule["marks_per_question"],
                    "pass_mark": rule["pass_mark"],
                    "time_limit_sec": rule["time_limit_sec"],
                    "distribution": rule["distribution"],
                },
            })

        random.shuffle(all_rows)
        if mode == "mock" and not topic_filter and count == int(rule["question_count"]):
            by_topic: dict[str, list[dict]] = {}
            for q in all_rows:
                by_topic.setdefault(q["topic"], []).append(q)
            selected: list[dict] = []
            used_ids: set[int] = set()
            dist = rule["distribution"] or DOTM_DISTRIBUTION_25
            for t_key, quota in dist.items():
                pool = by_topic.get(t_key, [])
                for item in pool[:int(quota)]:
                    selected.append(item)
                    used_ids.add(item["id"])
            if len(selected) < count:
                for q in all_rows:
                    if q["id"] not in used_ids:
                        selected.append(q)
                        used_ids.add(q["id"])
                        if len(selected) >= count:
                            break
            random.shuffle(selected)
        else:
            selected = all_rows[:count]

        mpq = int(rule["marks_per_question"])
        total_marks = len(selected) * mpq
        pass_ratio = float(rule["pass_mark"]) / max(1, int(rule["question_count"]) * mpq)
        computed_pass = int(rule["pass_mark"]) if len(selected) == int(rule["question_count"]) else max(mpq, round(total_marks * pass_ratio))
        computed_time = int(rule["time_limit_sec"]) if (mode == "mock" and len(selected) == int(rule["question_count"])) else max(300, len(selected) * max(45, int(rule["time_limit_sec"]) // max(1, int(rule["question_count"]))))

        return self._send_json(200, {
            "data": selected,
            "meta": {
                "mode": mode,
                "category": category,
                "topic": topic_filter or "all",
                "count": len(selected),
                "total_bank": len(all_rows),
                "marks_per_question": mpq,
                "total_marks": total_marks,
                "pass_mark": computed_pass,
                "time_limit_sec": computed_time,
                "distribution": rule["distribution"],
                "source_note_en": rule.get("source_note_en", ""),
                "source_note_ne": rule.get("source_note_ne", ""),
            },
        })

    def _handle_save_likhit_attempt(self, conn: sqlite3.Connection) -> None:
        ip = self._client_ip()
        if not RATE_LIMITER.allow(f"likhit:{ip}", max_hits=40, window_sec=300):
            return self._error(429, "RATE_LIMITED", "Too many submissions. Please wait a moment.")
        body = self._read_json()
        client_uuid = clean_str(body.get("client_uuid", ""), "client_uuid", max_len=64)
        if client_uuid:
            dup = conn.execute("SELECT id, score, passed, completed_date_ad, completed_date_bs FROM likhit_attempts WHERE client_uuid = ?", (client_uuid,)).fetchone()
            if dup:
                conv = bs_calendar.ad_to_bs(dup["completed_date_ad"])
                return self._send_json(200, {
                    "data": {
                        "id": dup["id"],
                        "deduplicated": True,
                        "score": dup["score"],
                        "passed": bool(dup["passed"]),
                        "completed_date_ad": dup["completed_date_ad"],
                        "completed_date_bs": dup["completed_date_bs"],
                        "completed_bs_en": conv["formatted_en"],
                    }
                })
        cat = clean_str(body.get("category_scope", "ALL"), "category_scope", max_len=16).upper()
        rule = self._get_likhit_rule(conn, cat)
        mode = clean_str(body.get("mode", "mock"), "mode", max_len=20).lower()
        topic = clean_str(body.get("topic", "all"), "topic", max_len=40).lower()
        q_count = clean_int(body.get("question_count", rule["question_count"]), "question_count", min_val=1, max_val=150, default=25)
        c_count = clean_int(body.get("correct_count", 0), "correct_count", min_val=0, max_val=q_count, default=0)
        mpq = int(rule["marks_per_question"])
        score = c_count * mpq
        pass_ratio = float(rule["pass_mark"]) / max(1, int(rule["question_count"]) * mpq)
        passed = 1 if score >= round(q_count * mpq * pass_ratio) else 0
        duration_sec = float(clean_optional_float(body.get("duration_sec"), "duration_sec", min_val=0, max_val=7200) or 0)
        wrong_ids_in = body.get("wrong_ids", [])
        safe_wrong_ids = [int(x) for x in wrong_ids_in[:100] if isinstance(x, (int, str)) and str(x).isdigit()] if isinstance(wrong_ids_in, list) else []
        today_ad = bs_calendar.now_nepal().date().isoformat()
        conv = bs_calendar.ad_to_bs(today_ad)
        cur = conn.execute(
            """
            INSERT INTO likhit_attempts (
              client_uuid, category_scope, mode, topic, question_count, correct_count, score, passed,
              duration_sec, wrong_ids_json, completed_date_ad, completed_date_bs, completed_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (client_uuid, cat, mode, topic, q_count, c_count, score, passed, duration_sec, json.dumps(safe_wrong_ids), today_ad, conv["bs"], bs_calendar.now_utc_iso()),
        )
        return self._send_json(201, {
            "data": {
                "id": cur.lastrowid,
                "score": score,
                "passed": bool(passed),
                "completed_date_ad": today_ad,
                "completed_date_bs": conv["bs"],
                "completed_bs_en": conv["formatted_en"],
            }
        })

    def _handle_admin_list_likhit(self, conn: sqlite3.Connection, qget) -> None:
        topic_filter = qget("topic", "").lower()
        cat_filter = qget("category", "").upper()
        ver_filter = qget("verification_status", "").lower()
        clauses = []
        params: list = []
        if topic_filter in LIKHIT_TOPICS:
            clauses.append("topic = ?")
            params.append(topic_filter)
        if cat_filter:
            clauses.append("category_scope = ?")
            params.append(cat_filter)
        if ver_filter in ("verified", "pending_review"):
            clauses.append("verification_status = ?")
            params.append(ver_filter)
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        rows = [
            self._format_likhit_row(dict(r))
            for r in conn.execute(f"SELECT * FROM likhit_questions {where_sql} ORDER BY id DESC", params).fetchall()
        ]
        return self._send_json(200, {"data": rows})

    def _handle_upsert_likhit(self, conn: sqlite3.Connection, user: dict, qid: int | None) -> None:
        body = self._read_json()
        cat = clean_str(body.get("category_scope", "ALL"), "category_scope", max_len=16).upper()
        topic = clean_str(body.get("topic", "driving_knowledge"), "topic", max_len=40).lower()
        if topic not in LIKHIT_TOPICS:
            raise ValidationError("Invalid syllabus topic")
        sign_code = clean_str(body.get("sign_code", ""), "sign_code", max_len=40)
        difficulty = clean_str(body.get("difficulty", "medium"), "difficulty", max_len=16).lower()
        if difficulty not in ("easy", "medium", "hard"):
            difficulty = "medium"
        source_ref = clean_str(body.get("source_ref", "DoTM Nepal Official PDF Bank"), "source_ref", max_len=160)
        verification_status = clean_str(body.get("verification_status", "verified"), "verification_status", max_len=24).lower()
        if verification_status not in ("verified", "pending_review"):
            verification_status = "pending_review"
        last_reviewed_ad = clean_str(body.get("last_reviewed_ad", ""), "last_reviewed_ad", max_len=20) or bs_calendar.now_nepal().date().isoformat()
        q_en = clean_str(body.get("question_en"), "question_en", required=True, max_len=500)
        q_ne = clean_str(body.get("question_ne", ""), "question_ne", max_len=500)
        opts_en = body.get("options_en")
        opts_ne = body.get("options_ne")
        if not isinstance(opts_en, list) or len(opts_en) != 4:
            raise ValidationError("options_en must be a list of exactly 4 choices")
        clean_opts_en = [clean_str(x, "option_en", required=True, max_len=240) for x in opts_en]
        if isinstance(opts_ne, list) and len(opts_ne) == 4:
            clean_opts_ne = [clean_str(x, "option_ne", max_len=240) for x in opts_ne]
        else:
            clean_opts_ne = ["", "", "", ""]
        correct_idx = clean_int(body.get("correct_index", 0), "correct_index", min_val=0, max_val=3, default=0)
        exp_en = clean_str(body.get("explanation_en", ""), "explanation_en", max_len=600)
        exp_ne = clean_str(body.get("explanation_ne", ""), "explanation_ne", max_len=600)
        is_active = 1 if body.get("is_active", True) else 0
        now_iso = bs_calendar.now_utc_iso()

        if qid is None:
            cur = conn.execute(
                """
                INSERT INTO likhit_questions (
                  category_scope, topic, sign_code, difficulty, source_ref, verification_status, last_reviewed_ad,
                  question_en, question_ne, options_json_en, options_json_ne, correct_index,
                  explanation_en, explanation_ne, is_active, created_at_utc, updated_at_utc
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    cat, topic, sign_code, difficulty, source_ref, verification_status, last_reviewed_ad,
                    q_en, q_ne,
                    json.dumps(clean_opts_en, ensure_ascii=False),
                    json.dumps(clean_opts_ne, ensure_ascii=False),
                    correct_idx, exp_en, exp_ne, is_active, now_iso, now_iso,
                ),
            )
            db.log_audit(conn, user, "create", "likhit_question", str(cur.lastrowid), f"Added Likhit Q ({topic}, {verification_status})", self._client_ip())
            return self._send_json(201, {"data": {"id": cur.lastrowid}})

        existing = conn.execute("SELECT id FROM likhit_questions WHERE id = ?", (qid,)).fetchone()
        if not existing:
            return self._error(404, "NOT_FOUND", "Question not found.")
        conn.execute(
            """
            UPDATE likhit_questions
            SET category_scope=?, topic=?, sign_code=?, difficulty=?, source_ref=?, verification_status=?, last_reviewed_ad=?,
                question_en=?, question_ne=?, options_json_en=?, options_json_ne=?, correct_index=?,
                explanation_en=?, explanation_ne=?, is_active=?, updated_at_utc=?
            WHERE id=?
            """,
            (
                cat, topic, sign_code, difficulty, source_ref, verification_status, last_reviewed_ad,
                q_en, q_ne,
                json.dumps(clean_opts_en, ensure_ascii=False),
                json.dumps(clean_opts_ne, ensure_ascii=False),
                correct_idx, exp_en, exp_ne, is_active, now_iso, qid,
            ),
        )
        db.log_audit(conn, user, "update", "likhit_question", str(qid), f"Updated Likhit Q ({topic}, {verification_status})", self._client_ip())
        return self._send_json(200, {"data": {"id": qid}})

    def _handle_admin_update_likhit_rule(self, conn: sqlite3.Connection, user: dict) -> None:
        body = self._read_json()
        code = clean_str(body.get("category_code", "ALL"), "category_code", required=True, max_len=16).upper()
        q_count = clean_int(body.get("question_count", 25), "question_count", min_val=5, max_val=100, default=25)
        mpq = clean_int(body.get("marks_per_question", 4), "marks_per_question", min_val=1, max_val=20, default=4)
        max_total = q_count * mpq
        pass_mark = clean_int(body.get("pass_mark", 60), "pass_mark", min_val=1, max_val=max_total, default=min(60, max_total))
        time_sec = clean_int(body.get("time_limit_sec", 1800), "time_limit_sec", min_val=60, max_val=10800, default=1800)
        dist = body.get("distribution")
        if not isinstance(dist, dict):
            dist = dict(DOTM_DISTRIBUTION_25)
        clean_dist = {k: clean_int(v, k, min_val=0, max_val=100, default=0) for k, v in dist.items() if k in LIKHIT_TOPICS}
        note_en = clean_str(body.get("source_note_en", ""), "source_note_en", max_len=400)
        note_ne = clean_str(body.get("source_note_ne", ""), "source_note_ne", max_len=400)
        now_iso = bs_calendar.now_utc_iso()
        conn.execute(
            """
            INSERT INTO likhit_exam_rules (
              category_code, question_count, marks_per_question, pass_mark, time_limit_sec,
              distribution_json, source_note_en, source_note_ne, updated_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(category_code) DO UPDATE SET
              question_count=excluded.question_count,
              marks_per_question=excluded.marks_per_question,
              pass_mark=excluded.pass_mark,
              time_limit_sec=excluded.time_limit_sec,
              distribution_json=excluded.distribution_json,
              source_note_en=excluded.source_note_en,
              source_note_ne=excluded.source_note_ne,
              updated_at_utc=excluded.updated_at_utc
            """,
            (code, q_count, mpq, pass_mark, time_sec, json.dumps(clean_dist), note_en, note_ne, now_iso),
        )
        db.log_audit(conn, user, "update", "likhit_exam_rule", code, f"Rule {q_count}×{mpq}={max_total}, pass {pass_mark}, {time_sec}s", self._client_ip())
        return self._send_json(200, {"data": {"category_code": code, "question_count": q_count, "pass_mark": pass_mark, "time_limit_sec": time_sec}})

    def _handle_admin_upsert_likhit_category(self, conn: sqlite3.Connection, user: dict) -> None:
        body = self._read_json()
        code = clean_str(body.get("code"), "code", required=True, max_len=16).upper()
        if not re.match(r"^[A-Z0-9_]+$", code):
            raise ValidationError("Category code must use uppercase letters, numbers, or underscores")
        name_en = clean_str(body.get("name_en"), "name_en", required=True, max_len=120)
        name_ne = clean_str(body.get("name_ne", ""), "name_ne", max_len=120)
        veh_en = clean_str(body.get("vehicles_en", ""), "vehicles_en", max_len=240)
        veh_ne = clean_str(body.get("vehicles_ne", ""), "vehicles_ne", max_len=240)
        is_active = 1 if body.get("is_active", True) else 0
        sort_order = clean_int(body.get("sort_order", 10), "sort_order", min_val=0, max_val=99, default=10)
        conn.execute(
            """
            INSERT INTO likhit_categories (code, name_en, name_ne, vehicles_en, vehicles_ne, is_active, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(code) DO UPDATE SET
              name_en=excluded.name_en, name_ne=excluded.name_ne,
              vehicles_en=excluded.vehicles_en, vehicles_ne=excluded.vehicles_ne,
              is_active=excluded.is_active, sort_order=excluded.sort_order
            """,
            (code, name_en, name_ne, veh_en, veh_ne, is_active, sort_order),
        )
        db.log_audit(conn, user, "upsert", "likhit_category", code, f"Saved category {code}", self._client_ip())
        return self._send_json(200, {"data": {"code": code}})

    def _handle_admin_import_likhit(self, conn: sqlite3.Connection, user: dict) -> None:
        body = self._read_json()
        items = body.get("questions")
        if not isinstance(items, list) or not items:
            raise ValidationError("Payload must include a non-empty 'questions' array")
        if len(items) > 1000:
            raise ValidationError("Maximum 1000 questions per import batch")
        now_iso = bs_calendar.now_utc_iso()
        today_ad = bs_calendar.now_nepal().date().isoformat()
        existing = {r["question_en"].strip().lower() for r in conn.execute("SELECT question_en FROM likhit_questions").fetchall()}
        inserted = 0
        skipped = 0
        for raw in items:
            if not isinstance(raw, dict):
                skipped += 1
                continue
            q_en = clean_str(raw.get("question_en"), "question_en", required=False, max_len=500)
            q_ne = clean_str(raw.get("question_ne", ""), "question_ne", max_len=500)
            if not q_en:
                skipped += 1
                continue
            key = q_en.strip().lower()
            if key in existing:
                skipped += 1
                continue
            topic = str(raw.get("topic", "driving_knowledge")).lower()
            if topic not in LIKHIT_TOPICS:
                topic = "driving_knowledge"
            cat = str(raw.get("category_scope", "ALL")).upper()
            opts_en = raw.get("options_en")
            if not isinstance(opts_en, list) or len(opts_en) != 4:
                skipped += 1
                continue
            opts_ne = raw.get("options_ne") if isinstance(raw.get("options_ne"), list) and len(raw.get("options_ne")) == 4 else ["", "", "", ""]
            diff = str(raw.get("difficulty", "medium")).lower()
            if diff not in ("easy", "medium", "hard"):
                diff = "medium"
            ver = str(raw.get("verification_status", "pending_review")).lower()
            if ver not in ("verified", "pending_review"):
                ver = "pending_review"
            conn.execute(
                """
                INSERT INTO likhit_questions (
                  category_scope, topic, sign_code, difficulty, source_ref, verification_status, last_reviewed_ad,
                  question_en, question_ne, options_json_en, options_json_ne, correct_index,
                  explanation_en, explanation_ne, is_active, created_at_utc, updated_at_utc
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    cat, topic,
                    clean_str(raw.get("sign_code", ""), "sign_code", max_len=40),
                    diff,
                    clean_str(raw.get("source_ref", "JSON Import"), "source_ref", max_len=160),
                    ver, today_ad,
                    q_en, q_ne,
                    json.dumps([str(x)[:240] for x in opts_en], ensure_ascii=False),
                    json.dumps([str(x)[:240] for x in opts_ne], ensure_ascii=False),
                    max(0, min(3, int(raw.get("correct_index", 0) or 0))),
                    clean_str(raw.get("explanation_en", ""), "explanation_en", max_len=600),
                    clean_str(raw.get("explanation_ne", ""), "explanation_ne", max_len=600),
                    1 if raw.get("is_active", True) else 0,
                    now_iso, now_iso,
                ),
            )
            existing.add(key)
            inserted += 1
        db.log_audit(conn, user, "import", "likhit_question", "batch", f"Imported {inserted}, skipped {skipped}", self._client_ip())
        return self._send_json(200, {"data": {"inserted": inserted, "skipped": skipped}})

    def do_GET(self) -> None:
        self._dispatch("GET")

    def do_HEAD(self) -> None:
        self._dispatch("HEAD")

    def do_POST(self) -> None:
        self._dispatch("POST")

    def do_PUT(self) -> None:
        self._dispatch("PUT")

    def do_PATCH(self) -> None:
        self._dispatch("PATCH")

    def do_DELETE(self) -> None:
        self._dispatch("DELETE")


def main() -> None:
    db.init_db()
    host = os.environ.get("PYTHON_API_HOST", "127.0.0.1")
    port = int(os.environ.get("PYTHON_API_PORT", os.environ.get("PORT", "8001")))
    server = ThreadingHTTPServer((host, port), APIHandler)
    log_json("info", "python_backend_started", host=host, port=port, timezone="Asia/Kathmandu")

    def _shutdown(signum, _frame):
        log_json("info", "python_backend_stopping", signal=signum)
        server.server_close()
        sys.exit(0)

    signal.signal(signal.SIGTERM, _shutdown)
    signal.signal(signal.SIGINT, _shutdown)
    server.serve_forever()


if __name__ == "__main__":
    main()
