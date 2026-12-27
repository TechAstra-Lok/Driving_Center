# System Architecture

## 1. High-Level Architecture

The platform separates three distinct runtime surfaces while uniting all business content in one central bilingual database powered by Python.

```mermaid
flowchart TB
  subgraph Client["Browser / Installable PWA"]
    WEB["Main Website\nHTML5 + CSS3 + Vanilla JS ES6+\n(Zero 3D Dependencies)"]
    ADMIN["Admin Dashboard\n/pages/admin.html"]
    SIM["Standalone 3D Simulator\n/simulator/index.html\n(Three.js + Ackermann Physics)"]
    SW["Service Worker\npublic/sw.js (Versioned Cache)"]
  end

  subgraph Edge["Port 3000 Gateway (server.ts)"]
    GW["Express Gateway\nVite Dev Middleware / dist Static\n/api/* Reverse Proxy"]
  end

  subgraph Backend["Python 3.11 Backend (backend/server.py)"]
    API["REST API v1\nThreadingHTTPServer"]
    AUTH["Auth & RBAC\nscrypt + Sessions + Origin CSRF"]
    BS["BS Calendar Engine\nVerified Lookup Table\n(Asia/Kathmandu)"]
    VAL["Validators & Rate Limiter"]
  end

  subgraph Storage["Persistent Data"]
    DB[("SQLite 3 (WAL Mode)\nCentral Bilingual DB\nbackend/data/driving_center.db")]
    UPLOADS["Validated Media Uploads\nbackend/uploads/"]
  end

  WEB --> SW
  WEB --> GW
  ADMIN --> GW
  SIM --> GW
  GW -->|/api/*| API
  API --> AUTH
  API --> BS
  API --> VAL
  AUTH --> DB
  API --> DB
  API --> UPLOADS
```

## 2. Frontend Architecture

- **Stack:** Pure HTML5, CSS3 (CSS custom properties design tokens), and native Vanilla JavaScript ES6+ modules (`<script type="module">`). No React, Vue, Angular, Svelte, or JSX.
- **Multi-Page Build (Vite MPA):**
  - `/` (`index.html`) — Home page
  - `/pages/about.html` — About the center, owner, mission, vision, training philosophy
  - `/pages/posts.html` — Bilingual posts, notices, search, category filters, pagination
  - `/pages/offers.html` — Bilingual promotional offers with AD/BS validity badges
  - `/pages/services.html` — Categories B, A/K, G, F and vehicle catalog
  - `/pages/contact.html` — Official contact info, trial ground location, student inquiry form
  - `/pages/admin.html` — Role-protected CMS, inquiry tracker, settings, calendar & simulator config
  - `/offline.html` — Offline PWA fallback
  - `/simulator/index.html` — **Isolated** 3D Virtual Trial Simulator bundle
- **Shared Vanilla JS Modules (`public/js/`):**
  - `config.js` — API base path (`/api/v1`), default timezone (`Asia/Kathmandu`)
  - `api.js` — Fetch wrapper with timeout, JSON error normalization, optional Bearer memory token, `credentials: "same-origin"`
  - `i18n.js` — Centralized EN/NE dictionary loader (`public/locales/en.json`, `ne.json`), DOM `data-i18n` hydration, Nepali numeral formatter, fallback helper
  - `calendar.js` — Wraps the verified `nepali-date-converter` dataset (loaded via `public/js/bs-engine.js` built from the npm package lookup table) for zero-drift AD↔BS conversion and `Asia/Kathmandu` clock display
  - `theme.js` — Light/Dark theme persistence via `html.dark` class
  - `pwa.js` — Service worker registration, update prompt, `beforeinstallprompt` install button, iOS guide modal, online/offline indicator
  - `layout.js` — Shared semantic header (3-zone contract + mobile drawer), language switcher, footer populated dynamically from centralized `business_settings` API (never hardcoded phone duplication)
  - `dom.js` — XSS-safe DOM creation helpers (`el()`, `text()`, safe URL validation blocking `javascript:`/`data:`)

## 3. Standalone Simulator Architecture (`/simulator/`)

Completely decoupled from the main website bundles so Three.js (~600 KB) is never downloaded by normal visitors.

```text
simulator/
├── index.html                  # Isolated HTML entry point
├── css/
│   └── simulator.css           # Full-viewport HUD, collapsible bottom dock, touch controls
└── js/
    ├── main.js                 # Single-dropdown category selector, live 3D preview, settings modal, bilingual UI, API sync
    ├── vehicles.js             # Exact 5 fixed SI-unit vehicles (K Scooter, A Honda Shine, B Alto 800, F Hiace, G Bus) w/ LatheGeometry tires & RHD cockpits
    ├── layouts.js              # Annex-2 Two-Wheeler, Annex-3 Four-Wheeler (R=1.5m curved Garage fillets), Mini Bus, Bus layouts
    ├── physics.js              # Deterministic SI-unit Ackermann kinematics, spring-damper suspension (heave/pitch/roll), slope/hump/plank heightfield & footprint collisions
    ├── textures.js             # Deterministic paired PBR CanvasTextures (SRGB map, Sobel normalMap, roughnessMap, sky dome, STOP decals) — zero external 404s
    ├── audio.js                # Procedural Web Audio engine synth (toggleable, muted by default)
    └── engine.js               # Three.js renderer, GPU-recommended graphics profile, RoomEnvironment, sky/fog/ridges/shed/trees, 5 cameras, exam state machine
```

**Physics Note:** A dedicated deterministic SI-unit Ackermann + suspension + heightfield/OBB engine is used instead of WASM physics (`rapier3d`) to guarantee zero WASM loading failures, instant startup on low-end Android devices, exact deterministic boundary checks matching diagram coordinates, and simple Node unit testing. The physics step interface (`step(state, input, dt)`) is isolated so a Rapier WASM backend can be swapped in later if full 3D rigid-body rollover physics are required.

## 4. Python Backend Architecture (`backend/`)

Zero-dependency Python 3.11 standard-library server ensuring deterministic portability with no pip wheel failures:

- `backend/server.py` — `ThreadingHTTPServer` serving `/api/v1/*`, security headers, structured JSON logging, health check (`/api/v1/health`), graceful shutdown, and optional static serving when run standalone.
- `backend/db.py` — SQLite 3 connection factory (`PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, `busy_timeout = 5000`), automatic schema migration runner (`001_initial.sql`, `002_featured_likhit_pdf_layouts`, `003_addendum_nepali_likhit_sim`, `004_real_photos_five_vehicles` with `_ensure_cols` before index creation), and idempotent seeding of official business info, 102 bilingual Likhit questions (including `backend/likhit_extra.py`), `likhit_categories`, `likhit_exam_rules`, exact 5 `simulator_vehicles`, and 11 `simulator_levels`.
- `backend/likhit_extra.py` — 42 additional verified bilingual Likhit MCQs bringing the seeded bank to **102 verified questions**.
- `backend/auth.py` — `hashlib.scrypt` password hashing (random 16-byte salt, constant-time `hmac.compare_digest`), opaque random session tokens stored as SHA-256 hashes in SQLite, role/permission checks, first-run bootstrap claim lock, login throttling.
- `backend/bs_calendar.py` — Exact AD↔BS converter reading `backend/data/bs_calendar_table.json` exported from the npm `nepali-date-converter` package so backend and frontend share one verified lookup table. Uses `zoneinfo.ZoneInfo("Asia/Kathmandu")`.
- `backend/validators.py` — Strict input validation, length limits, phone/email/URL checks, filename sanitization, MIME magic-byte verification for uploads.
- `backend/tests/test_api.py` — Automated `unittest` suite (8 tests covering BS/AD conversion, auth setup/login/RBAC, CRUD persistence, inquiries validation/rate limiting, upload protections, featured posts scheduling/ordering, Likhit meta/rules/dedup/export/import, and exact 5 simulator vehicles/levels).

## 5. Central Bilingual Database Schema

All content tables store English and Nepali columns side-by-side in one authoritative record:

- **Identity & RBAC:** `roles`, `permissions`, `role_permissions`, `users`, `sessions`, `audit_logs`
- **Settings & i18n:** `business_settings` (singleton/key-value bilingual, includes `featured_posts_limit`), `translations` (`key`, `value_en`, `value_ne`, `namespace`)
- **CMS:** `post_categories`, `posts` (`title_*`, `summary_*`, `content_*`, `is_featured`, `featured_order`, `publish_at_ad`/`bs`, `expire_at_ad`/`bs`, `published_at_utc`, `published_date_ad`/`bs`, `status`, `seo_title_*`, `seo_desc_*`)
- **Promotions:** `offers` (`title_*`, `desc_*`, `terms_*`, `original_price`, `discounted_price`, `valid_from_ad`/`bs`, `valid_until_ad`/`bs`, `status`)
- **Services:** `service_categories`, `vehicles`
- **Admissions:** `inquiries` (`full_name`, `mobile`, `email`, `preferred_language`, `category_code`, `vehicle_type`, `message`, `status`, `submitted_at_utc`, `submitted_date_bs`, `dedupe_hash`)
- **Likhit Preparation:** `likhit_questions` (bilingual prompt/options, `topic`, `sign_code`, `difficulty`, `source_ref`, `verification_status`), `likhit_categories`, `likhit_exam_rules` (DB-driven page-67 blueprint per category), `likhit_attempts` (with `client_uuid` deduplication)
- **Simulator:** `simulator_vehicles`, `trial_layouts`, `simulator_levels` (11 levels including 5 parking challenges), `trial_obstacles`, `scoring_rules`, `simulator_sessions`, `simulator_results`
- **Media:** `uploads` (metadata + verified MIME type + server-generated UUID filename)

## 6. REST API v1 Surface

- **Public:**
  - `GET /api/v1/health`
  - `GET /api/v1/site/bootstrap` (public business settings, live Nepal time/BS date, active offer count, categories)
  - `GET /api/v1/translations?lang=en|ne`
  - `GET /api/v1/calendar/today`
  - `GET /api/v1/calendar/convert?ad=YYYY-MM-DD` or `?bs=YYYY-MM-DD`
  - `GET /api/v1/posts` (supports `?featured=1&limit=`, filters unpublished/scheduled/expired), `GET /api/v1/posts/:slug`
  - `GET /api/v1/offers`, `GET /api/v1/services`
  - `POST /api/v1/inquiries` (rate-limited + duplicate-protected)
  - `GET /api/v1/likhit/meta` (DB-driven rules dict keyed by `category_code`, categories, `total_verified` count)
  - `GET /api/v1/likhit/questions` (verified-only public mock/bank sampling)
  - `POST /api/v1/likhit/attempts` (idempotent `client_uuid` deduplication)
  - `GET /api/v1/simulator/config` (vehicles, layouts, 11 levels, obstacles, scoring rules)
  - `POST /api/v1/simulator/results` (rate-limited practice history recording)
  - `GET /api/v1/uploads/:filename` (safe serving with nosniff)
- **Authentication:**
  - `GET /api/v1/auth/status`, `POST /api/v1/auth/setup`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
- **Protected Administration (`/api/v1/admin/*` — RBAC enforced server-side):**
  - `GET /api/v1/admin/overview`
  - `GET/POST/PUT/DELETE /api/v1/admin/posts`, `/offers`, `/services`, `/vehicles`
  - `GET/PUT /api/v1/admin/settings`, `/translations`
  - `GET/PATCH/DELETE /api/v1/admin/inquiries`
  - `GET/POST/PUT/DELETE /api/v1/admin/likhit`
  - `GET/PUT /api/v1/admin/likhit/rules`, `/categories`
  - `GET /api/v1/admin/likhit/export`, `POST /api/v1/admin/likhit/import`
  - `GET/PUT /api/v1/admin/simulator/layouts`, `/scoring`, `/vehicles/:code`, `/levels/:code`
  - `GET/POST/PUT/DELETE /api/v1/admin/users` (Super Admin only)
  - `GET /api/v1/admin/audit-logs` (Super Admin only)
  - `POST /api/v1/admin/uploads` (validated image upload)

**Offline Cache (`public/sw.js` `nip-driving-v3`):** Precaches main shell, `/simulator/`, `/api/v1/likhit/meta`, and the verified Likhit question bank for offline mock practice while keeping `/api/v1/admin/*`, `/api/v1/auth/*`, and `/api/v1/inquiries*` strictly Network-Only. Road signs are rendered as **32 crisp inline SVG symbols** (`public/js/road-signs.js`).

## 7. Security Boundaries & Data Flow

1. **Port 3000 Gateway → Python API:** Only `/api/*` is proxied; SQLite file and `backend/` source are never exposed as static assets.
2. **Auth Boundary:** Every `/api/v1/admin/*` route verifies a valid session token from SQLite, checks expiry, and checks role permissions before touching data.
3. **CSRF Protection:** Cookie-authenticated mutating requests verify `Origin` matches request host / `X-Forwarded-Host` (or require explicit `X-Requested-With: fetch` / `Authorization: Bearer` header).
4. **PWA Cache Boundary:** `public/sw.js` uses Network-Only for `/api/v1/admin/*`, `/api/v1/auth/*`, and `/api/v1/inquiries*` so private student PII is never cached publicly.
5. **Backup & Recovery:** SQLite WAL safe online backup via `sqlite3 .backup` documented in `DEPLOYMENT.md`.
