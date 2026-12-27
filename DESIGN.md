# Design System Specification

## 1. Brand Identity

**Brand:** New Ilam Panchthar Motor Driving Center (न्यू इलाम पाँचथर ड्राइभिङ सेन्टर)  
**Visual Character:** Distinctly Nepali modern educational-technology aesthetic combining Nepal's civic identity (blue, crimson, saffron, deep navy), subtle traditional Dhaka textile geometric accent strips, and full-width documentary-style photography — kept clean, readable, and high-contrast. No cartoon illustrations or vector mountain landscape silhouettes are used for primary backgrounds.

## 2. Logo Usage

- Minimal inline geometric road-emblem SVG (`public/icons/icon.svg`): asphalt slate rounded square bearing a crisp curved Figure-8 / highway ribbon in signal crimson and amber.
- In the top navigation bar, render a single concise brand wordmark (`New Ilam Panchthar` / `न्यू इलाम पाँचथर`) with optional small mark — no subtitle chips, phone numbers, or badges attached to the logo.

## 3. Color Palette (Nepali Identity, 60-30-10 Discipline)

### Light Mode (Default)
- **Canvas (60%):** `--bg: #f6f6f3` (warm paper)
- **Surfaces (30%):** `--surface: #ffffff`, `--surface-muted: #eeefe9`, `--border: #dcded6`
- **Primary Ink:** `--text: #0B1D3A` (deep navy), `--text-muted: #4b5563`, `--text-subtle: #64707d`
- **Nepali Accents (10%):** Nepal Blue `#003893`, Crimson `#DC143C`, Saffron/Gold `#D97706` / `#F59E0B`, Deep Navy `#0B1D3A` (`theme-color` across all pages)
- **Semantic (always paired with text labels):** `--success: #15803d`, `--warning: #b45309`, `--danger: #DC143C`, `--info: #003893`

### Dark Mode (`.dark` on `<html>`)
- **Canvas (60%):** `--bg: #0e1116`
- **Surfaces (30%):** `--surface: #151a22`, `--surface-muted: #1c222d`, `--border: #28313e`
- **Primary Ink:** `--text: #f3f5f7`, `--text-muted: #b0b8c4`, `--text-subtle: #8993a1`
- **Accents (10%):** Blue `#3b82f6`, Crimson `#ef4444`, Saffron `#f59e0b`

All foreground/background pairs target ≥ 4.5:1 WCAG AA contrast for body text and ≥ 3:1 for large headings/UI controls. Full-width hero photography uses responsive dark gradient scrims (`.hero-photo-scrim`) so Nepali and English headlines remain crisp over daylight imagery.

## 4. Typography

- **English Display & Body:** `Poppins` (headings) and `Inter` (body)
- **Nepali (Devanagari) Display & Body:** `Noto Sans Devanagari` and `Mukta` — crisp Unicode shaping, never rendered as images.
- **Numeric / Tabular Data (dates, metrics, dimensions, speedometer):** `JetBrains Mono` with `font-variant-numeric: tabular-nums`.
- **Nepali Line Height:** Slightly increased (`1.65–1.75` body, `1.3` headings) when `html[lang="ne"]` so Devanagari matras and conjuncts never clip vertically.
- **Scale:**
  - Hero Headline: `clamp(2rem, 4.2vw, 3.5rem)` with `text-wrap: balance`
  - Section Headings: `clamp(1.5rem, 2.4vw, 2.125rem)`
  - Body Copy: `15px–16px`, max measure `65ch–72ch`
  - Metadata: `12px–13px`, unboxed inline text with `·` separators (zero pill boxes)

## 5. Layout, Spacing & Breakpoints

- Container max-width: `1200px` with `padding-inline: clamp(1rem, 4vw, 2rem)`.
- Single-level card elevation: subtle `1px solid var(--border)` hairline border on clean surface — never nested bordered cards inside cards, never thick `border-l-4` accent stripes.
- Radius tokens: `--r-sm: 6px`, `--r-md: 10px`, `--r-lg: 14px`.
- Breakpoints:
  - Mobile: `< 640px` (single column, touch targets ≥ 44px, slide-out mobile nav drawer)
  - Tablet: `640px – 1023px` (2-column grids)
  - Desktop: `>= 1024px` (full 3-zone header, full-width photographic hero, 2–4 column grids)

## 6. Navigation & Top Bar Contract

- Strict single-row header: Brand wordmark on left · concise single-line links in center (`Home`, `About`, `Posts`, `Offers`, `Services`, `Likhit`, `Simulator`, `Contact`) · compact language switch (`EN / ने`) + single primary CTA (`Enroll Now`) on right.
- Mobile hamburger drawer exposes all nav links, theme toggle, language switch, and PWA install button.
- Secondary utilities (live Nepal date/time strip, dark mode toggle, PWA install trigger) sit cleanly in a quiet utility strip or footer so header stays crisp and under the 15% mobile sticky cap.

## 7. Zero-Pill & Visual Restraint Rules

- Static metadata (dates, categories, status labels, counts) uses clean inline typography separated by `·`.
- Interactive filter controls use segmented `<button>` tabs with clear active/inactive styling.
- No decorative pulsing dots, no fake status tickers, no code-comment prefixes (`//`), no low-opacity watermark text.

## 8. Accessibility & Motion

- Skip-to-content link, semantic `<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`, proper heading hierarchy (`h1` → `h2` → `h3`), accessible form `<label>` associations and `aria-live` status announcements.
- Visible `:focus-visible` outline rings in `--accent`.
- Transitions ≤ 200ms using `transform`/`opacity` only. Respects `@media (prefers-reduced-motion: reduce)`.

## 9. Image Asset Sources & Licenses

All imagery is stored locally under `/src/assets/images/` (copied to `dist/src/assets` during build; zero external hotlinks). All 6 files below are **generated photorealistic documentary-style visual assets** created for this build — they are **not** camera photographs taken at the center or manufacturer press photos, and can be replaced directly with owner-provided photography:

| File | Subject | Aspect | Notes |
|---|---|---|---|
| `photo_hero_nepal_trial_1798380261782.jpg` | Nepal driving trial ground with white Alto 800, Figure-8, cones, concrete ramp, shed & foothills | 16:9 | Homepage hero (`fetchpriority="high"`) & seeded featured post |
| `photo_cat_b_alto800_1798380262009.jpg` | White Maruti Suzuki Alto 800 on Nepal asphalt track | 4:3 | Category B card & Alto vehicle card |
| `photo_cat_a_honda_shine_1798380264039.jpg` | Red/black Honda Shine motorcycle on concrete narrow plank | 4:3 | Category A/K card & Honda Shine vehicle card |
| `photo_cat_k_scooter_1798380264271.jpg` | White passenger scooter on yellow Figure-8 | 4:3 | Category K Scooty vehicle card (`/pages/services.html`) |
| `photo_cat_f_hiace_1798380266989.jpg` | White Toyota Hiace on Nepal driving yard with cones & fence | 4:3 | Category F card & Hiace vehicle card |
| `photo_cat_g_bus_1798380267054.jpg` | Full-size white/blue Nepali passenger bus on paved track | 4:3 | Category G card & Bus vehicle card |

## 10. Simulator Visual Design & Minimal Single-Dropdown UI

- Full-viewport WebGL canvas (`100dvh`) with morning daylight sky dome gradient, horizon fog, continuous layered foothill ridge rings, `RoomEnvironment` IBL, perimeter concrete base wall + metal fence posts, brick/tin-roof observation shed, `InstancedMesh` subtropical trees, and paired procedural PBR textures (`map` SRGB, Sobel `normalMap` linear, `roughnessMap` linear).
- **Clean Initial Screen:** Live 3D rotating vehicle preview on the matched trial ground behind a single compact bottom card (`.sim-minimal-card`, solid `rgba` background, **no `backdrop-filter`**) containing: title, short subtitle, **EXACTLY ONE** `<select id="category-select">` dropdown with ONLY the 5 fixed categories (`Category K — Scooter`, `Category A — Honda Shine Motorcycle`, `Category B — Maruti Suzuki Alto 800`, `Category F — Toyota Hiace`, `Category G — Bus`), concise SI spec line, `START PRACTICE`, `TRIAL EXAM MODE`, disclaimer, and `Settings` button opening the collapsible settings modal (transmission, controls, handedness, sensitivity, difficulty, graphics, optional drills/5 parking challenges, controls guide, results).
- **Active HUD:** Solid/semi-opaque dark panels pinned to edges (`rear` camera preset added to `third`/`hood`/`cockpit`/`rear`/`top`), rear-view mirror PiP (`.mirror-frame`), blinking turn-indicator chips (`.sig-chip`), engine stall banner, parking hold progress bar, manual gear/clutch controls (disabled for CVT Scooter), left/right-handed mobile touch layout, and offline status badge.

