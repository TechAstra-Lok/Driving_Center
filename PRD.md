# Product Requirements Document (PRD)

**Product:** New Ilam Panchthar Motor Driving Center — Digital Platform  
**Nepali Name:** न्यू इलाम पाँचथर ड्राइभिङ सेन्टर  
**Owner:** Nanda Kumar Prasai  
**Location:** Birtamode-1, Ramchowk, North Devi Panchakanya Planning Road No. 3, West of Shiva Statue, Jhapa, Nepal  
**Trial Ground:** Behind Balmiki Lincoln College (New Building)  
**Official Contact:** 9817964414, 9842762568 | ilampanchtardriving@gmail.com  
**Primary Timezone:** Asia/Kathmandu (UTC+05:45)  
**Languages:** English (`en`) and नेपाली (`ne`)

---

## 1. Project Overview

A bilingual, responsive, installable Progressive Web Application (PWA) paired with a Python-managed CMS/administration backend and a standalone Three.js 3D Virtual Trial Simulator for New Ilam Panchthar Motor Driving Center in Birtamode, Jhapa, Nepal.

## 2. Business Objectives

- Provide accurate, up-to-date bilingual training information for prospective learners across Jhapa and eastern Nepal.
- Manage all website content (posts, notices, offers, services, vehicles, business settings, translations, simulator rules) from a single centralized Python backend and database — one publish updates both English and Nepali.
- Prevent date conversion errors by pairing Gregorian (AD) dates with verified Bikram Sambat (BS) calendar dates anchored to `Asia/Kathmandu`.
- Allow students to submit inquiries online with validation, spam/duplicate protection, and admin follow-up tracking.
- Offer an independent browser-based 3D Virtual Trial Simulator for practice without slowing down the main marketing site.

## 3. Target Users & Personas

1. **Prospective Learner (Birtamode / Jhapa):** Uses a mid-range Android phone, prefers Nepali or English, wants training categories, location, trial ground details, active offers, and a fast inquiry form.
2. **Trial Candidate:** Practices Figure-8, Ramp, Hump, Narrow Plank, Bumpy Track, and Garage Parking maneuvers in the Virtual Trial Simulator before taking a real driving test.
3. **Center Owner / Super Administrator (Nanda Kumar Prasai):** Updates business settings, phone numbers, trial ground info, publishes bilingual notices and offers, manages inquiries, staff accounts, and simulator configurations.
4. **Content Administrator / Staff:** Publishes bilingual posts, follows up on inquiries (New → Contacted → Interested → Enrolled → Closed).

## 4. Functional Requirements

### 4.1 Public Website (Pure HTML5 + CSS3 + Vanilla JS ES6+)
- Pages: Home (`/`), About (`/pages/about.html`), Posts (`/pages/posts.html`), Offers (`/pages/offers.html`), Services (`/pages/services.html`), Contact (`/pages/contact.html`), Admin (`/pages/admin.html`), Offline fallback (`/offline.html`).
- Separate standalone Simulator app (`/simulator/index.html`) isolated from main site JS/CSS bundles.
- Header navigation with consistent links, bilingual language switcher (`English` / `नेपाली`), and responsive mobile navigation drawer.
- Display live Nepal time (`Asia/Kathmandu`) and verified BS/AD date on homepage and relevant notices.
- Light and dark mode toggle persisted in `localStorage`.

### 4.2 Bilingual System
- Centralized translation dictionaries (`public/locales/en.json` and `public/locales/ne.json`) plus database-backed editable content records containing `_en` and `_ne` fields in one unified row.
- Fallback behavior: when a translation field is empty in the selected language, render the alternate language with a subtle fallback marker instead of blank space.
- High-legibility Devanagari typography (`Noto Sans Devanagari`) with proper Unicode shaping, line-height, and optional Nepali numeral formatting.

### 4.3 Bikram Sambat Calendar & Timezone
- Uses the verified `nepali-date-converter` lookup dataset (2000 BS – 2090 BS) on the frontend AND exports that exact same month-length table to `backend/data/bs_calendar_table.json` for Python backend conversion — zero improvised arithmetic.
- Displays both BS (e.g., `१३ पुष २०८३` / `13 Poush 2083 BS`) and AD equivalents.
- Stores date-only fields as explicit `YYYY-MM-DD` (AD) + `bs_date` strings to eliminate UTC off-by-one shifts.
- Admin forms provide synchronized AD and BS date pickers with bidirectional live conversion and validation.
- All scheduling and timestamps operate in `Asia/Kathmandu` (UTC+05:45).

### 4.4 Training Categories (Exact Business Nomenclature)
- **CATEGORY B:** Car, Jeep, Delivery Van, Scorpio
- **CATEGORY A/K:** Bike, Motorcycle, Scooty
- **CATEGORY G:** Bus, Truck, Lorry
- **CATEGORY F:** Mini Bus, Hiace, EV Micro
*(Presented strictly as supplied by the business without asserting statutory licensing changes.)*

### 4.5 Posts & Announcements
- Categories: Driving Tips, License Notices, Trial Updates, Training Announcements, Student Information, Road Safety, General News.
- Bilingual title, summary, body, SEO metadata, featured image, author, draft/published status, AD publication timestamp, BS date display, search, category filter, and pagination.

### 4.6 Offers & Promotions
- Bilingual title, description, terms, category, optional original/discounted price (never fabricated; blank allowed if inquiry-based), AD & BS validity dates (`valid_from` / `valid_until`), image, active/expired status computed in `Asia/Kathmandu`.

### 4.7 Student Inquiry System
- Fields: Full name, mobile number, email (optional), preferred language, training category, vehicle type, message, submission timestamp (AD UTC + BS Nepal date).
- Rate limiting, duplicate submission window check, server-side validation, clear EN/NE feedback.
- Admin workflow statuses: `New`, `Contacted`, `Interested`, `Enrolled`, `Closed`.

### 4.8 Standalone 3D Virtual Trial Simulator (`/simulator/`)
- Product name: **New Ilam Panchthar Virtual Trial Simulator**.
- **Exact 5 Fixed Vehicles** (single `<select>` dropdown on initial menu, no extra vehicles):
  - `scooter` → **Category K — Scooter** (1.833m × 0.697m × 1.156m, WB 1.260m, 106kg, R=0.225m, CVT Auto only)
  - `motorcycle` → **Category A — Honda Shine Motorcycle** (2.046m × 0.737m × 1.116m, WB 1.285m, 114kg, R=0.295m)
  - `car` → **Category B — Maruti Suzuki Alto 800** (3.445m × 1.490m × 1.475m, WB 2.360m, 730kg, R=0.275m, RHD)
  - `minibus` → **Category F — Toyota Hiace** (5.380m × 1.880m × 2.285m, WB 3.110m, 2050kg, R=0.340m, RHD)
  - `bus` → **Category G — Bus** (9.400m × 2.480m × 3.100m, WB 4.950m, 8200kg, R=0.480m, dual rear wheels, RHD)
- **Dimensional Validation (Official Annex-2 / Annex-3 PDF vs Simulator):**
  | Element | Annex PDF Spec | Simulator Geometry | Match |
  |---|---|---|---|
  | 2W Figure-8 | R1.5m inner / R3.0m outer, 4.5m c/c, 1.5m lane | R1.5m / R3.0m, 2.25m offset (4.5m c/c), 1.5m lane | Exact |
  | 2W Narrow Plank | 10.0m × 0.50m × 0.05m, 0.10m ramps | 10.0m × 0.50m × 0.05m extruded + 0.10m ramps | Exact |
  | 2W Bumpy Test | 5.0m × 2.0m (+0.10m, 0.15m ramps), 6 bumps 0.30×0.05m @ 1.0m c/c | 5.0m × 2.0m (+0.10m, 0.15m ramps), 6 rounded bumps | Exact |
  | 2W Ramp | 15.0m (6/3/6m), 1.0m high, 3.0m wide, 0.70m rail | 15.0m (6/3/6m), 1.0m high, 3.0m wide, 0.70m rail | Exact |
  | 2W Zebra & Light | 3.0m, 5 bars, signal pole behind crossing | 3.0m, 5 bars, signal pole behind crossing | Exact |
  | 4W Figure-8 | R3.0m inner / R6.0m outer, 9.0m c/c, 3.0m lane | R3.0m / R6.0m, 4.5m offset (9.0m c/c), 3.0m lane | Exact |
  | 4W Garage T-Bay | 20×3m main, 8.5×3m bay, **R=1.5m rounded fillets** | 20×3m main, 8.5×3m bay, `Shape.absarc` **R=1.5m fillets** | Exact |
  | 4W Hump Test | 16.0m × 4.0m, 5 humps 1.0×0.10m @ 4.0m c/c | 16.0m × 4.0m, 5 arched humps 1.0×0.10m @ 4.0m c/c | Exact |
  | 4W Ramp | 23.0m (8.5/6/8.5m), 1.5m high, 5.0m wide, 0.70m rail | 23.0m (8.5/6/8.5m), 1.5m high, 5.0m wide, 0.70m rail | Exact |
  | 4W Zebra & Light | 4.5m, 5 bars, signal pole behind crossing | 4.5m, 5 bars, signal pole behind crossing | Exact |
  | Mini Bus / Bus | No official PDF specs attached | Scaled configurable practice layouts | Clearly disclosed |
- **Top-View Comparison Note:** Both official layouts follow the attached connected-loop CCW circuit (`image_ee2fa67b.png`), with yellow curbs, traffic cones, observation shed beside the ramp, and signal pole positioned behind the zebra crossing.
- **Minimal UI & Modes:** Live 3D vehicle preview on startup with a single 5-option category dropdown, `START PRACTICE`, `TRIAL EXAM MODE`, and collapsible `Settings` modal containing transmission, 5 control modes, handedness, steering sensitivity, difficulty, graphics profile (GPU-auto-recommended), optional drills & 5 parking challenges, controls guide, and results.
- Cameras: Third-person chase, Hood, Cockpit (RHD with rotating steering wheel), Rear, and Top-down.
- Persistent history: Local browser history + backend sync (`POST /api/v1/simulator/results`).

### 4.9 Administration Dashboard (`/pages/admin.html`)
- Protected by server-side authentication (`scrypt` password hashing, HttpOnly session cookie / Bearer memory token, CSRF origin verification) and RBAC (`super_admin`, `content_admin`, `staff`).
- First-run setup flow when no admin exists and `ADMIN_INITIAL_PASSWORD` is unset.
- Modules: Overview Dashboard, Posts CRUD (featured flag, custom `featured_order`, `publish_at`/`expire_at` scheduling), Offers CRUD, Services & Vehicles CRUD, Business Settings & Contact Info (including `featured_posts_limit` 1–6), Translations Editor, Student Inquiries Tracker, Likhit Bank (verification status filter, source ref, difficulty, 32 sign codes, JSON Import/Export), Likhit Rules & Categories editor, Simulator Vehicles/Layouts/Levels/Scoring Rules, User & Role Management, Audit Logs.

### 4.10 Master Prompt Addendum Capabilities
- **Nepali Cultural Identity:** Balanced palette inspired by Nepal (blue `#003893`, crimson `#DC143C`, saffron `#D97706`/`#F59E0B`, deep navy `#0B1D3A`), subtle Dhaka geometric border strip, Himalayan silhouette divider, `Inter`/`Poppins` (EN) + `Noto Sans Devanagari`/`Mukta` (NE), light/dark themes.
- **Featured Updates (Homepage):** Dedicated bilingual section (`Featured Updates` / `विशेष सूचनाहरू तथा अपडेटहरू`), configurable `featured_posts_limit` (1–6), custom `featured_order`, scheduled publish/expiration dates (`publish_at_ad`/`bs`, `expire_at_ad`/`bs`), and honest empty fallback.
- **Likhit Examination Preparation (`/pages/likhit.html`):** Strictly exam-type practice only (7-tile dashboard) aligned to the verified DoTM page-67 blueprint (25 Qs × 4 marks = 100, pass 60, 30 min timer; distribution: driving knowledge 6, vehicle rules 5, technical 3, environment 2, accident safety 3, traffic signs 6). Seeds **102 verified bilingual questions**, **32 vector SVG road signs**, DB-driven rules, Nepali numeral toggle, offline caching, and `client_uuid` attempt deduplication.
- **Advanced 3D Driving Trial Simulator (`/simulator/`):** Manual & Automatic transmission with clutch and engine stall physics, turn indicators (`Q/E`), headlights (`L`) with beams, brake lights, horn (`H`), rear-view mirror PiP (`V`), obstacle AABB collision detection, 5 control modes (touch buttons, draggable virtual steering wheel, tilt `DeviceOrientationEvent`, keyboard, Gamepad API), left/right-handed touch toggle, steering sensitivity slider (`0.5–1.8×`), 4 training modes (Guided Practice, Free Practice, Trial Exam, Individual Obstacle/Parking Challenges), 11 configurable levels including 5 parking challenges (`parallel`, `reverse`, `garage`, `obstacles`, `tight`), and offline indicator.

## 5. Non-Functional Requirements

- **Performance:** Main website pages ship zero Three.js code; images sized appropriately; font-display swap; lazy loading for below-the-fold media.
- **Security:** Parameterized SQLite queries, scrypt password hashing, login rate limiting, Origin/CSRF check, XSS-safe DOM text rendering, strict upload MIME/size validation, no hardcoded secrets or hidden accounts.
- **Accessibility:** Semantic HTML5 landmarks, keyboard navigation, visible focus outlines, WCAG AA contrast in light & dark mode, `prefers-reduced-motion`, touch targets ≥ 44px on mobile.
- **PWA:** Valid Web App Manifest (`any` + separate `maskable` PNG icons), service worker (`nip-driving-v3`) with offline fallback and precached simulator/Likhit bank, strict exclusion of private admin/inquiry API responses from public cache, in-app install button (Chromium + iOS guide).
- **SEO:** Titles, meta descriptions, Open Graph tags, `sitemap.xml`, `robots.txt`, JSON-LD `DrivingSchool` schema using only verified supplied business data.

## 6. Project Limitations & Reference Notes

- Official 13-page Annex-2/Annex-3 driving regulation PDF dimensions and top-down circuit image are integrated into the Two-Wheeler and Four-Wheeler connected-loop simulator layouts. Bus and Mini Bus layouts remain configurable practice grounds and must not be claimed as official government trial layouts until measured and approved by the owner.
- Likhit Mock Exam & 3D Simulator are strictly personal practice tools distinct from official DoTM examinations. **102 verified bilingual questions** are seeded from the official syllabus; additional questions (up to 500+) can be uploaded anytime via the Admin JSON Import tool.
- No fabricated prices, testimonials, certifications, or extra phone numbers are seeded.
