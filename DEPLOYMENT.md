# Deployment & Operations Guide

## 1. Prerequisites

- **Node.js** 20+ (LTS) with `npm` (or `bun`)
- **Python** 3.11+ (uses standard library only: `sqlite3`, `zoneinfo`, `hashlib.scrypt`, `http.server` — no pip packages required)
- **TZ Data:** `tzdata` system package with `Asia/Kathmandu`
- **Browser Support:** Modern Chromium, Firefox, Safari, Edge (WebGL2 optional for simulator with graceful fallback)

## 2. Environment Configuration

Copy `.env.example` to `.env` (never commit `.env` with real secrets):

```bash
cp .env.example .env
```

Variables:
- `PORT` — Public HTTP port (default `3000`)
- `PYTHON_API_PORT` — Internal loopback port for Python API (default `8001`)
- `DATABASE_PATH` — SQLite DB path (default `backend/data/driving_center.db`)
- `ADMIN_INITIAL_EMAIL` — Optional initial Super Admin email
- `ADMIN_INITIAL_PASSWORD` — Optional initial Super Admin password (leave blank to use the one-time browser setup form on `/pages/admin.html`)
- `SESSION_TTL_HOURS` — Admin session timeout in hours (default `12`)

## 3. Dependency Installation & Build

```bash
npm install
node scripts/export-bs-calendar.mjs
npm run build
```

## 4. Database Initialization & Migrations

The Python backend automatically applies `backend/migrations/001_initial.sql`, `002_featured_likhit_pdf_layouts`, and `003_addendum_nepali_likhit_sim` (using `_ensure_cols` for safe zero-downtime column upgrades before creating indexes), and idempotently seeds official business settings, training categories, vehicles, **102 verified bilingual Likhit questions** (including `backend/likhit_extra.py`), `likhit_categories`, `likhit_exam_rules`, and **11 `simulator_levels`**. No manual DB step is required.

To run the migration check explicitly:

```bash
python3 -c "import sys; sys.path.insert(0, 'backend'); import db; db.init_db(); print('DB initialized')"
```

**Likhit Bank Bulk Backup / Expansion:** Administrators can export the full question bank or bulk-import additional verified bilingual questions (e.g., expanding toward 500+ official PDF questions) directly from `/pages/admin.html` → **Likhit Bank** using **Export Bank JSON** and **Import Questions JSON**.

## 5. Local Development & Verification

```bash
# Run Python API tests
python3 -m unittest discover -s backend/tests -v

# Start full-stack dev gateway (Express + Vite + spawned Python API on port 8001)
npm run dev
```

Or run the Python backend standalone (after `npm run build`):

```bash
STATIC_DIR=dist PORT=8000 python3 backend/server.py
```

## 6. Production Deployment Checklist

1. Build static frontend + standalone simulator bundles: `npm run build`.
2. Set `NODE_ENV=production`, strong `ADMIN_INITIAL_PASSWORD` (or claim via first-run setup immediately before exposing publicly), and persistent disk volume for `backend/data/` and `backend/uploads/`.
3. Put behind HTTPS reverse proxy (Caddy, Nginx, or Cloud Run TLS termination) so `Secure` cookies, PWA installability, and Service Worker function properly.
4. Ensure `X-Forwarded-Proto: https` and `X-Forwarded-Host` are forwarded so Origin CSRF checks work reliably.
5. Verify `/api/v1/health` returns HTTP 200.
6. Verify `/simulator/` loads independently and `sw.js` does not cache `/api/v1/admin/*` or `/api/v1/inquiries*`.

## 7. Backups & Restoration

Online-safe SQLite backup (while server is running in WAL mode):

```bash
sqlite3 backend/data/driving_center.db ".backup 'backups/driving_center_$(date +%Y%m%d_%H%M%S).db'"
tar -czf backups/uploads_$(date +%Y%m%d).tar.gz backend/uploads/
```

Encrypt backups before off-site storage (`gpg --symmetric --cipher-algo AES256 <backup>`).

To restore:

```bash
# Stop server first
cp backups/driving_center_YYYYMMDD_HHMMSS.db backend/data/driving_center.db
rm -f backend/data/driving_center.db-wal backend/data/driving_center.db-shm
# Restart server
```

## 8. Rollback & Monitoring

- Monitor `/api/v1/health` (checks DB read/write readiness and Nepal clock).
- Server logs emit structured JSON lines (`timestamp`, `level`, `method`, `path`, `status`, `duration_ms`) with zero secrets or PII.
- Rollback by redeploying the previous `dist/` + `backend/` image while keeping the persistent volume; schema migrations are additive.

## 9. Troubleshooting

- **Admin setup locked:** Delete only if resetting a brand-new environment, or have an existing Super Admin manage users inside `/pages/admin.html`.
- **BS date range error:** Lookup dataset covers `2000 BS – 2090 BS` (from `nepali-date-converter`). Update via `node scripts/export-bs-calendar.mjs` after upgrading the package.
- **Python backend unreachable:** Check `PYTHON_API_PORT` availability and confirm `python3` is on `PATH`.
