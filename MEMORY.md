# Project Technical Memory (`MEMORY.md`)

> Technical state log for engineers and coding agents. Updated as modules are implemented and verified.

## Project Identity

- **Name:** New Ilam Panchthar Motor Driving Center (न्यू इलाम पाँचथर ड्राइभिङ सेन्टर)
- **Owner:** Nanda Kumar Prasai
- **Address:** Birtamode-1, Ramchowk, North Devi Panchakanya Planning Road No. 3, West of Shiva Statue, Jhapa, Nepal
- **Trial Ground:** Behind Balmiki Lincoln College (New Building)
- **Official Phones:** `9817964414`, `9842762568`
- **Email:** `ilampanchtardriving@gmail.com`
- **Timezone:** `Asia/Kathmandu` (UTC+05:45)
- **Languages:** English (`en`), Nepali (`ne`)

## Current Implementation Status

- **Phase:** Initial Build — Implemented & Verified.
- **Completed:**
  - Inspected workspace and attached master brief (`public/assets/aistudio/Paste_December_27__2026_-_1_48PM_05293ecd`).
  - Installed npm dependencies: `three`, `@types/three`, `nepali-date-converter`.
  - Generated 5 visual assets under `/src/assets/images/`.
  - Authored all 7 mandatory documentation files (`PRD.md`, `ARCHITECTURE.md`, `DESIGN.md`, `RULES.md`, `MEMORY.md`, `TASKS.md`, `DEPLOYMENT.md`).
  - Exported verified Bikram Sambat lookup table (2000–2090 BS, epoch `1943-04-14`) from `nepali-date-converter` into `backend/data/bs_calendar_table.json` and `public/js/bs-data.js`.
  - Generated SVG + PNG PWA icons (`192x192`, `512x512`, padded maskable `512x512`, `apple-touch-icon.png`).
  - Built zero-dependency Python 3.11 REST API (`backend/`) with normalized SQLite WAL schema, scrypt auth, RBAC, CSRF checks, magic-byte image validation, audit logs, and rate limiting.
  - Hardened `ADMIN_INITIAL_PASSWORD` bootstrap in `backend/server.py` so it only creates the first admin account when `users` is empty and never bypasses stored password hashes afterwards.
  - Built Express gateway (`server.ts`) spawning Python API on `127.0.0.1:8001` and proxying `/api/*` alongside Vite MPA build (`dist/`).
  - Built pure HTML5/CSS3/Vanilla JS bilingual public website (`index.html`, `pages/{about,posts,offers,services,contact}.html`), Admin Dashboard (`pages/admin.html`), PWA (`manifest.webmanifest`, `sw.js`, `offline.html`), and standalone 3D Virtual Trial Simulator (`/simulator/`).
- **Verified Checks:**
  - `python3 -m unittest discover -s backend/tests -v`: **8/8 passed** (`0.977s`, covering BS/AD, auth, setup lock, CRUD, inquiries, upload sniff, Featured Posts ordering/scheduling/expiration, `featured_posts_limit`, Likhit meta/rules/102 Qs/`pending_review` gating/`client_uuid` deduplication/JSON export & import, and simulator vehicles/levels CRUD).
  - Node physics sanity test (`PHYSICS_SANITY_OK`): manual gear 1 speed cap, engine stall launching in gear 3, automatic mode D acceleration, and all 5 parking arenas completing hold timer passed.
  - JS BS calendar roundtrip (`2020-04-13`–`2030-05-15`) and connected-loop checks passed.
  - `compile_applet` (Vite MPA build including `pages/likhit.html` and `simulator/`) and `lint_applet` (`tsc --noEmit`): passed with **0 errors**.
  - Live HTTP 200 smoke checks on port 3000 passed for `/`, `/pages/likhit.html`, `/pages/admin.html`, `/simulator/`, `/api/v1/posts?featured=1`, `/api/v1/likhit/meta` (`102` verified), `/api/v1/likhit/questions?mode=mock&category=B` (`25` Qs, pass mark `60`, timer `1800s`), and `/api/v1/simulator/config` (`11` levels, `4` vehicles, `4` layouts).
  - Security scan verified zero `innerHTML`/unsafe DOM interpolation, zero `window.alert`/`window.confirm`/`window.open`, zero hardcoded secrets, zero `localStorage` auth tokens, parameterized SQL with allowlisted columns, and private APIs excluded from `sw.js` (`nip-driving-v3`).
  - Safe online DB upgrade verified: `_ensure_cols` runs before `executescript` indexes so migration `003_addendum_nepali_likhit_sim` upgrades existing SQLite databases cleanly with zero data loss.
- **Milestone 9 — Real Photography Hero, Exact 5 Vehicles & Single-Dropdown Simulator (Verified):**
  - Migration `004_real_photos_five_vehicles` updates `service_categories.image_url`, updates seeded hero post image, deletes any `simulator_vehicles` outside `('scooter','motorcycle','car','minibus','bus')`, and upserts all 5 exact vehicles with real-world SI specs.
  - Replaced split hero with full-width photographic hero (`photo_hero_nepal_trial_1798380261782.jpg`) + dark contrast scrim; removed `.himalayan-divider` SVG landscape silhouette; mapped individual vehicle photos on `/pages/services.html` including Category K scooter (`photo_cat_k_scooter_1798380264271.jpg`).
  - Rebuilt simulator `/simulator/js/{textures,vehicles,physics,engine,main}.js` with deterministic paired PBR textures (`map` SRGB, Sobel `normalMap`, `roughnessMap`), sky dome gradient + fog + layered foothill ridge rings + brick/tin shed + perimeter wall/fence + `InstancedMesh` trees, suspension heave/pitch/roll + rotating steering wheel, real `R=1.5m` Garage T-Bay fillets, `rear` camera mode, GPU-recommended graphics profile, live 3D vehicle preview, and single minimal 5-option category `<select>` dropdown (`returnToMenu` restores live preview; CVT Scooter locked to Auto).
  - Fixed TDZ initialization of `selectedGraphics` in `/simulator/js/main.js`, removed unused `makeStripedBumpTexture`, and fixed a closing brace in `/public/js/pages/services.js`.
  - **Verified Checks:** `python3 -m unittest discover -s backend/tests -v` (**8/8 passed, 0.967s**), Node physics sanity checks (exact 5 vehicles, accel squat / brake dive / cornering roll, ramp gravity rollback, bumpy `maxY=0.150m` heave), `compile_applet` (success), `lint_applet` (`tsc --noEmit` 0 errors), and live port 3000 smoke checks (`/`, `/simulator/`, `/pages/services.html`, photo assets, `/api/v1/simulator/config` returning exact 5 vehicles, `/api/v1/services` returning matching `photo_cat_*.jpg` URLs).

## Key Architecture Decisions

1. **Python Backend (Zero External Pip Dependencies):**
   - Verified runtime has `python3` 3.11.2 (`sqlite3` 3.40.1, `zoneinfo`, `hashlib.scrypt`), with no `pip` installed.
   - Decision: Build `backend/server.py` using Python 3.11 stdlib (`ThreadingHTTPServer` + `sqlite3` WAL mode). Works out-of-the-box with zero pip failures.
   - Port 3000 Gateway: `server.ts` (Express + Vite dev middleware / `dist` static) spawns `python3 backend/server.py` on `127.0.0.1:8001` and proxies `/api/*` to it.
2. **Verified Bikram Sambat Conversion Library:**
   - Frontend uses `nepali-date-converter` (real lookup table, 2000–2090 BS).
   - Export script writes the exact verified month-length map from `nepali-date-converter` to `backend/data/bs_calendar_table.json` and `public/js/bs-data.js` so Python and browser always agree identically.
3. **Pure HTML5 + CSS3 + Vanilla JS Frontend:**
   - Strict compliance with brief: Vite Multi-Page App serving semantic HTML + ES6+ modules (`public/js/*`, `public/css/*`, `pages/*.html`). No React/Vue/Angular/JSX.
4. **Separate Standalone 3D Simulator (`/simulator/`):**
   - Dedicated entry point `simulator/index.html` + `simulator/js/*` with Three.js + deterministic SI-unit Ackermann/heightfield/suspension/collision physics engine (exact 5 vehicles, manual/auto transmission + clutch/stall, 5 control modes, 4 training modes, 11 levels including 5 parking challenges).
   - Main site pages load zero Three.js code.
5. **First-Run Admin Claim Flow:**
   - No hardcoded passwords. When `users` table is empty and `ADMIN_INITIAL_PASSWORD` env var is unset, `/pages/admin.html` renders a one-time setup form backed by `POST /api/v1/auth/setup` that hashes the password with `scrypt` and locks itself immediately.

## Official Reference Material & Asset Disclosure

- Attached 13-page official regulation PDF (`public/assets/aistudio/driving_regulation_1d9906f4.pdf`) and top-down circuit image (`public/assets/aistudio/image_ee2fa67b.png`) are integrated via migrations `002_featured_likhit_pdf_layouts`, `003_addendum_nepali_likhit_sim`, and `004_real_photos_five_vehicles`:
  - **Annex-2 (Two-Wheeler):** Figure-8 (6m/3m dia, 4.5m c/c, 1.5m track), Narrow Plank (10m×0.50m×0.05m w/ 0.10m ramps), Bumpy platform (5m×2m +0.10m w/ 0.15m ramps, 6 bumps 0.30×0.05m @ 1.0m c/c), Ramp (15m: 6m/3m/6m, 1.0m high, 3m wide, 0.70m railing), Zebra (3.0m, 5 bars, light behind zebra), U-turn (2.0m lane).
  - **Annex-3 (Four-Wheeler):** Figure-8 (12m/6m dia, 9.0m c/c, 3.0m track), Hump (16m×4m, 5 arched humps 1.0×0.10m @ 4.0m c/c), Ramp (23m: 8.5m/6m/8.5m, 1.5m high, 5m wide, 0.70m railing), Garage T-Bay (20m×3m main, 8.5m×3m bay, **real R=1.5m rounded corners** via `THREE.Shape.absarc`), Zebra (4.5m, 5 bars, light behind zebra), U-turn (4.0m lane).
- **Mini Bus (Category F — Toyota Hiace) & Bus (Category G — Bus)** remain clearly marked as scaled configurable practice layouts until official government dimensions for those categories are provided.
- **Image Asset Disclosure:** The 6 site photographs under `/src/assets/images/photo_*.jpg` (`photo_hero_nepal_trial_1798380261782.jpg`, `photo_cat_b_alto800_1798380262009.jpg`, `photo_cat_a_honda_shine_1798380264039.jpg`, `photo_cat_k_scooter_1798380264271.jpg`, `photo_cat_f_hiace_1798380266989.jpg`, `photo_cat_g_bus_1798380267054.jpg`) are **generated photorealistic documentary-style visual assets**, NOT real camera photographs taken at the center or manufacturer press photos. Zero external hotlinks are used; owners can swap them directly with real camera photos via asset replacement or Admin uploads.
- **Likhit Mock Exam** (`/pages/likhit.html`) is strictly exam-type practice only aligned to the verified DoTM page-67 blueprints (25 MCQs × 4 marks = 100, 60 pass, 30 min timer; distribution `{driving_knowledge: 6, vehicle_rules: 5, technical: 3, environment: 2, accident_safety: 3, traffic_signs: 6}`). **102 verified bilingual questions** and **32 vector SVG road signs** are seeded; additional questions from the 500-Q PDFs can be bulk imported anytime via **Admin → Likhit Bank → Import Questions JSON**.

## Important File Paths

- Docs: `/PRD.md`, `/ARCHITECTURE.md`, `/DESIGN.md`, `/RULES.md`, `/MEMORY.md`, `/TASKS.md`, `/DEPLOYMENT.md`
- Backend: `/backend/server.py`, `/backend/db.py`, `/backend/auth.py`, `/backend/bs_calendar.py`, `/backend/validators.py`, `/backend/migrations/001_initial.sql`, `/backend/tests/test_api.py`
- Gateway: `/server.ts`
- Main Site: `/index.html`, `/pages/*.html`, `/offline.html`, `/public/css/*`, `/public/js/*`, `/public/locales/{en,ne}.json`
- PWA: `/public/manifest.webmanifest`, `/public/sw.js`, `/public/icons/*`
- Simulator: `/simulator/index.html`, `/simulator/css/simulator.css`, `/simulator/js/*`
