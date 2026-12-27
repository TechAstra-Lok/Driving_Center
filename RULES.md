# Engineering Rules & Standards

These rules are mandatory for all contributors and coding agents working on the New Ilam Panchthar Motor Driving Center platform.

## 1. Security Rules (Non-Negotiable)

- **No hardcoded secrets:** Never embed real passwords, API keys, or session secrets in source code or documentation.
- **No hidden admin accounts or backdoors:** All admin accounts are created through the one-time first-run setup flow, explicit environment variables (`ADMIN_INITIAL_EMAIL`, `ADMIN_INITIAL_PASSWORD`), or by an authenticated Super Admin.
- **No unauthenticated admin endpoints:** Every `/api/v1/admin/*` route enforces server-side session authentication and role authorization.
- **Parameterized SQL only:** Every SQLite query uses `?` placeholders. Never interpolate untrusted values into SQL strings.
- **Password hashing:** Use `hashlib.scrypt` with random 16-byte per-user salts and constant-time verification (`hmac.compare_digest`).
- **XSS prevention:** Escape or render untrusted/user-submitted text using DOM `textContent` / safe helpers in `public/js/dom.js`. Validate URLs to reject `javascript:` and `data:` schemes.
- **CSRF protection:** Verify `Origin` matches `Host`/`X-Forwarded-Host` (or require explicit Bearer token / `X-Requested-With`) on cookie-authenticated mutations.
- **File uploads:** Verify MIME type via magic bytes, restrict allowed formats (`image/jpeg`, `image/png`, `image/webp`), enforce size cap (5 MB max), save under server-generated UUID filenames, reject path traversal (`..`, `/`, `\`).
- **Error sanitization:** Never leak stack traces, SQL errors, or secret values to HTTP clients. Log diagnostics server-side with structured JSON.
- **No private caching:** Service worker must never cache `/api/v1/admin/*`, `/api/v1/auth/*`, or `/api/v1/inquiries*`.

## 2. Frontend Rules

- Pure HTML5 + CSS3 + Vanilla JavaScript ES6+ modules (`<script type="module">`). Do not introduce React, Vue, Angular, Svelte, or JSX for the public website, admin panel, or simulator.
- All user-visible strings must support both English and नेपाली via `locales/*.json` or bilingual DB fields.
- Zero hardcoded duplication of official phone numbers, email, owner, or address across templates — hydrate from `/api/v1/site/bootstrap` with clean defaults in one centralized place.
- Keep the 3D simulator isolated under `/simulator/` — never import `three` from main website modules.
- Semantic HTML landmarks, WCAG AA contrast, single-line nav links, touch targets ≥ 44px on mobile.

## 3. Calendar & Timezone Rules

- **Never** compute Bikram Sambat dates using ad-hoc JavaScript month arithmetic (e.g. fixed 30-day offsets). Always use the verified `nepali-date-converter` lookup dataset (shared by frontend and Python backend via `backend/data/bs_calendar_table.json`).
- All Nepal business dates and schedules use `Asia/Kathmandu` (UTC+05:45).
- Date-only fields (offer expiry, notice date) are stored explicitly as `YYYY-MM-DD` strings to avoid UTC day-shift bugs.

## 4. Truthfulness & Content Integrity Rules

- **No fabricated data:** Never invent prices, discounts, testimonials, reviews, certifications, government affiliations, or unverified contact numbers.
- **No browser dialog popups:** Never use `window.alert`, `window.confirm`, or `window.open`; use accessible inline confirmation UI inside the iframe/app.
- **Simulator disclaimer:** Always distinguish practice simulator scores from official government driving license examination results.
- **Unverified layouts:** Label bus and mini-bus trial layouts as configurable practice layouts until exact official dimensions are verified by the business owner.
- **Likhit data integrity:** Public mock exams and banks must only serve rows with `verification_status = 'verified'`; `pending_review` rows stay admin-only until approved.
- **DB-driven exam rules:** Likhit question count, marks per question, pass mark, timer, and topic distribution must be fetched from `likhit_exam_rules` via `/api/v1/likhit/meta`, never hardcoded in UI.
- **Documentation honesty:** Never mark a task `VERIFIED` without running its verification check. Never fabricate test counts or security audit results.

## 5. Backend & API Rules

- API routes versioned under `/api/v1/`.
- Consistent JSON response envelopes (`{ data: ... }` or `{ error: { code, message } }`).
- Validate every field server-side (types, lengths, enums, numeric ranges).
- Enforce rate limiting on login, setup, inquiry submission, and simulator result logging.
- Deduplicate offline-synced Likhit attempts via `client_uuid` so retries never inflate history.
- Log all administrative mutations to `audit_logs`.

## 6. Testing & Code Review

- Run Python backend unit tests (`python3 -m unittest discover backend/tests`).
- Verify Bikram Sambat round-trip accuracy across multiple years and month boundaries (including 29, 30, 31, and 32-day BS months).
- Verify build & static checks (`npm run build` and `npm run lint`).
- Keep `MEMORY.md` and `TASKS.md` updated after each completed milestone.
