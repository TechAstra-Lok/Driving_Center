# Development Task Tracker (`TASKS.md`)

Statuses: `NOT_STARTED` | `IN_PROGRESS` | `BLOCKED` | `IMPLEMENTED` | `TESTING` | `VERIFIED`

## Milestone 1: Discovery & Mandatory Documentation

| ID | Task | Priority | Deps | Status | Test Status | Acceptance Criteria |
|---|---|---|---|---|---|---|
| M1-01 | Inspect workspace, runtime & uploaded attachment | High | — | VERIFIED | VERIFIED | Python 3.11, SQLite 3.40, Node/Vite confirmed; missing binary PDF/banner noted honestly |
| M1-02 | Install `three`, `@types/three`, `nepali-date-converter` | High | M1-01 | VERIFIED | VERIFIED | Packages installed in `package.json` |
| M1-03 | Generate cohesive site imagery | High | M1-01 | VERIFIED | VERIFIED | 5 high-res assets saved in `/src/assets/images/` |
| M1-04 | Create 7 mandatory Markdown docs | High | M1-01 | VERIFIED | VERIFIED | All 7 root Markdown files present & aligned |

## Milestone 2: Bikram Sambat Calendar & Python Backend

| ID | Task | Priority | Deps | Status | Test Status | Acceptance Criteria |
|---|---|---|---|---|---|---|
| M2-01 | Export verified BS lookup table from `nepali-date-converter` | High | M1-02 | VERIFIED | VERIFIED | Shared table exported for Python & frontend (2000–2090 BS) |
| M2-02 | Create normalized SQLite schema & migration (`001_initial.sql`) | High | M1-04 | VERIFIED | VERIFIED | All entities with FKs, indexes, bilingual columns |
| M2-03 | Build Python backend (`server.py`, `db.py`, `auth.py`, `bs_calendar.py`, `validators.py`) | High | M2-01, M2-02 | VERIFIED | VERIFIED | Full REST v1 API, RBAC, scrypt auth, CSRF, rate limiting |
| M2-04 | Build Express gateway (`server.ts`) spawning Python API on internal port | High | M2-03 | VERIFIED | TESTING | `/api/*` proxied cleanly on port 3000 (starts with dev server) |
| M2-05 | Write & execute Python backend automated tests (`test_api.py`) | High | M2-03 | VERIFIED | VERIFIED | 6/6 tests pass (BS/AD, auth, setup lock, CRUD, inquiries, upload sniff) |

## Milestone 3: Design System & Bilingual Public Website

| ID | Task | Priority | Deps | Status | Test Status | Acceptance Criteria |
|---|---|---|---|---|---|---|
| M3-01 | CSS design tokens, light/dark themes, responsive & accessible styles | High | M1-04 | IMPLEMENTED | VERIFIED | Built cleanly via Vite MPA; WCAG AA tokens, Devanagari font |
| M3-02 | Centralized EN/NE dictionaries (`locales/en.json`, `ne.json`) & `i18n.js` | High | M1-04 | IMPLEMENTED | VERIFIED | Both locale dictionaries bundled in `dist/locales/` |
| M3-03 | Shared JS modules (`api.js`, `calendar.js`, `dom.js`, `layout.js`, `theme.js`) | High | M2-01, M3-02 | VERIFIED | VERIFIED | BS calendar JS roundtrip verified; safe DOM builders only |
| M3-04 | Build public pages (`index`, `about`, `posts`, `offers`, `services`, `contact`) | High | M3-01, M3-03 | IMPLEMENTED | VERIFIED | All HTML entry points compiled in `dist/` |
| M3-05 | SEO metadata, `sitemap.xml`, `robots.txt`, JSON-LD `DrivingSchool` schema | Medium | M3-04 | VERIFIED | VERIFIED | Accurate local Birtamode metadata, no fake claims |

## Milestone 4: Administration Dashboard & PWA

| ID | Task | Priority | Deps | Status | Test Status | Acceptance Criteria |
|---|---|---|---|---|---|---|
| M4-01 | Build full bilingual Admin Dashboard (`/pages/admin.html`) | High | M2-03, M3-03 | IMPLEMENTED | TESTING | Setup/login, CRUD, settings, translations, inquiries, sim config, users, audit logs |
| M4-02 | Generate PWA PNG icons (192, 512, maskable 512, apple-touch 180) + SVG | High | M1-04 | VERIFIED | VERIFIED | Separate `any` & padded `maskable` icons present in `dist/icons/` |
| M4-03 | Manifest, Service Worker (`sw.js`), `offline.html`, Install button & Offline banner | High | M4-02 | VERIFIED | VERIFIED | Private APIs excluded from cache; all files present in `dist/` |

## Milestone 5: Standalone 3D Virtual Trial Simulator

| ID | Task | Priority | Deps | Status | Test Status | Acceptance Criteria |
|---|---|---|---|---|---|---|
| M5-01 | Vehicle configs & composite 3D PBR models (Car, Bus, Mini Bus, Motorcycle) | High | M1-02 | IMPLEMENTED | VERIFIED | Bundled separately under `dist/simulator/` |
| M5-02 | Trial layouts (Four-Wheeler, Two-Wheeler, Bus, Mini Bus) | High | M5-01 | IMPLEMENTED | VERIFIED | SI-unit geometry matching brief targets + editable API config |
| M5-03 | Ackermann physics, slope/hump/plank heightfield & boundary checks | High | M5-02 | VERIFIED | VERIFIED | Ramp, plank drop, and rollback assertions passed in Node |
| M5-04 | Three.js renderer, `RoomEnvironment`, software-WebGL guard, cameras, lighting | High | M5-03 | IMPLEMENTED | TESTING | Bundled cleanly; needs interactive browser visual QA |
| M5-05 | Bilingual HUD, collapsible dock, desktop/touch/gamepad controls, scoring & API sync | High | M5-04 | IMPLEMENTED | TESTING | Practice & Exam modes clearly distinguished from govt exam |

## Milestone 6: QA, Security Check & Production Build

| ID | Task | Priority | Deps | Status | Test Status | Acceptance Criteria |
|---|---|---|---|---|---|---|
| M6-01 | Run Python backend unit tests & BS calendar verification | High | M2-05 | VERIFIED | VERIFIED | 6/6 Python tests + JS BS roundtrip passed |
| M6-02 | Run `compile_applet` + `lint_applet` | High | M4-03, M5-05 | VERIFIED | VERIFIED | Zero Vite build or TypeScript errors |
| M6-03 | Live API smoke test & security checklist review | High | M6-02 | VERIFIED | VERIFIED | Auth, CSRF, parameterized SQL, upload magic-bytes, env bootstrap tightened |
| M6-04 | Update `MEMORY.md` & `TASKS.md` with verified results | High | M6-03 | VERIFIED | VERIFIED | Honest final status recorded |

## Milestone 7: Featured Posts, Likhit Exam Practice & Official PDF Simulator

| ID | Task | Priority | Deps | Status | Test Status | Acceptance Criteria |
|---|---|---|---|---|---|---|
| M7-01 | Featured Posts column, API filter, homepage showcase & Admin toggle | High | M2-03, M3-04 | VERIFIED | VERIFIED | Safe online `is_featured` migration, lead card on home, Admin toggle verified |
| M7-02 | Likhit exam-type-only backend (60 bilingual MCQs, DOTM 25-MCQ sampler, attempts, Admin CRUD) | High | M2-03 | VERIFIED | VERIFIED | `GET /api/v1/likhit/questions?count=25`, `POST /attempts`, CRUD tested |
| M7-03 | Likhit mock exam UI (`/pages/likhit.html`) + 16 vector SVG Nepali road signs | High | M7-02 | VERIFIED | VERIFIED | Timed 25/10 MCQ exams, palette, flags, inline confirm, review & local history |
| M7-04 | Upgrade 3D simulator to Annex-2/Annex-3 PDF connected loop & top-down diagram | High | M5-05 | VERIFIED | VERIFIED | Grass/curbs/cones, light behind zebra, striped bumps, ramp STOP + railing, booth, minimap, horn, 4 cams |
| M7-05 | Update nav, EN/NE locales, CSS, Vite MPA config, SW cache `v2`, sitemap & tests | High | M7-01..04 | VERIFIED | VERIFIED | 7/7 Python tests, physics checks, `compile_applet`, `lint_applet`, live HTTP 200 smoke checks |

## Milestone 8: Master Prompt Addendum (Nepali Identity, Likhit Blueprint & Advanced 3D Simulator)

| ID | Task | Priority | Deps | Status | Test Status | Acceptance Criteria |
|---|---|---|---|---|---|---|
| M8-01 | Nepali cultural UI/UX identity (palette, Dhaka strip, Himalayan divider, fonts, `#0B1D3A` theme) | High | M3-01 | VERIFIED | VERIFIED | Applied across `index.html`, all `/pages/*.html`, and `/simulator/` |
| M8-02 | Featured Updates scheduling, `featured_order`, `featured_posts_limit` (1–6) & empty fallback | High | M7-01 | VERIFIED | VERIFIED | Tested in `test_08_addendum_features` (ordering, future hide, expiry hide) |
| M8-03 | Likhit page-67 DB-driven rules, `likhit_extra.py` (102 verified Qs), 32 SVG signs & `client_uuid` dedup | High | M7-02 | VERIFIED | VERIFIED | `GET /api/v1/likhit/meta` verified (`102` Qs, 25×4=100, pass 60, 1800s) |
| M8-04 | Advanced 3D simulator (manual/auto + clutch/stall, lights/indicators/mirror, 5 controls, 4 modes, 5 parking arenas) | High | M7-04 | VERIFIED | VERIFIED | `PHYSICS_SANITY_OK` (gear cap, stall, auto accel, 5 parking holds) + live HTTP 200 |
| M8-05 | Admin upgrades (Likhit Rules tab, JSON Export/Import, verification filter, Sim Vehicles & 11 Levels CRUD) | High | M8-02..04 | VERIFIED | VERIFIED | Tested in `test_08_addendum_features` + live `/pages/admin.html` HTTP 200 |
| M8-06 | SW `nip-driving-v3`, build, lint, 8/8 Python tests, live smoke checks & 7 root docs sync | High | M8-01..05 | VERIFIED | VERIFIED | 8/8 Python tests, `compile_applet`, `lint_applet`, live HTTP 200 checks passed |

## Milestone 9: Final Visual & Simulator Requirements (Documentary Photography, Exact 5 Vehicles, PBR Trial Ground & Single-Dropdown UI)

| ID | Task | Priority | Deps | Status | Test Status | Acceptance Criteria |
|---|---|---|---|---|---|---|
| M9-01 | Generate 6 documentary-style photorealistic assets (`photo_*.jpg`) | High | M8-06 | VERIFIED | VERIFIED | Hero + Alto 800, Honda Shine, Scooter, Toyota Hiace, Bus saved in `/src/assets/images/` (zero hotlinks) |
| M9-02 | Full-width photographic hero + remove `.himalayan-divider` SVG + vehicle thumbnails | High | M9-01 | VERIFIED | VERIFIED | Updated `index.html`, `public/css/main.css`, and `public/js/pages/services.js` |
| M9-03 | Migration `004_real_photos_five_vehicles` enforcing exact 5 vehicles (`K, A, B, F, G`) | High | M9-01 | VERIFIED | VERIFIED | Live `/api/v1/simulator/config` returns exact 5 vehicles with SI specs; `/api/v1/services` updated |
| M9-04 | Paired procedural PBR textures, sky dome, foothills, brick/tin shed, R=1.5m Garage fillets & trees | High | M8-04 | VERIFIED | VERIFIED | `textures.js` Sobel normals + `engine.js` Annex-2/Annex-3 geometry + `rear` camera mode |
| M9-05 | Rebuild exact 5 realistic 3D vehicles + spring-damper suspension & rotating steering wheel | High | M9-03, M9-04 | VERIFIED | VERIFIED | `LatheGeometry` tires, dual rear Bus wheels, `suspPitch`/`suspRoll`/`suspY` verified in Node |
| M9-06 | Minimal single-dropdown UI (`Select Driving Category`) + live 3D vehicle preview + Settings modal | High | M9-05 | VERIFIED | VERIFIED | Fixed TDZ `selectedGraphics`, `returnToMenu` restores preview, CVT Scooter locked to Auto |
| M9-07 | Python tests (8/8), Node physics checks, `compile_applet`, `lint_applet`, live smoke & docs sync | High | M9-02..06 | VERIFIED | VERIFIED | All checks passed cleanly on port 3000 with 0 errors |

