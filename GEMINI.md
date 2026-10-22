# ChronoAnime / KuroiSchedule - Engineering & Design System Standards

## 1. Project Overview
A production-grade, data-driven anime tracking and release intelligence platform that delivers accurate live episode schedules, honest certainty states, persistent library tracking, automated background synchronization, and a high-end responsive UI.

## 2. Design System & Visual Identity (UI/UX Pro Max Certified)
- **Visual Aesthetic:** High-density, refined dark intelligence dashboard ("Chrono Dark") with glowing status accents.
- **Color Palette:**
  - Background (App): `#08090D` (Deep void black)
  - Surface / Panels: `#0F121C` (Charcoal indigo slate)
  - Card Border / Dividers: `#1F263B` (Subtle boundary)
  - Primary Accent: `#6366F1` (Electric Indigo) / `#8B5CF6` (Vivid Violet)
  - Live / Countdown Indicator: `#06B6D4` (Cyan neon) / `#10B981` (Emerald pulse)
  - Warning / Rescheduled: `#F59E0B` (Amber)
  - Text Primary: `#F8FAFC` (Slate 50, crisp contrast > 12:1)
  - Text Secondary: `#94A3B8` (Slate 400, contrast > 4.5:1)
  - Text Muted: `#64748B` (Slate 500)
- **Typography:**
  - Display / Headings: `Plus Jakarta Sans`, sans-serif (clean, modern, legible)
  - Numbers / Timestamps / Countdowns / Codes: `JetBrains Mono` or `Fira Code`, monospace
- **Iconography:** Lucide-React exclusively (clean SVG, no raw emojis as icons).
- **Motion & Micro-interactions:**
  - 150-250ms ease-out transitions for cards and buttons.
  - Smooth live countdown clock ticking every second without layout shifts.
  - Animated progress bars for watch tracking.
  - Skeletons for zero-layout-shift loading states.

## 3. Engineering & Architectural Standards
- **Framework:** Next.js 15+ (App Router), React 19, TypeScript (strict mode, zero `any`).
- **Styling:** Tailwind CSS with custom semantic design tokens.
- **Database:** Persistent SQLite (via `better-sqlite3` or SQLite file with optimized WAL mode), ensuring zero external DB dependency while guaranteeing full local persistence, transactional integrity, and easy migration/export.
- **Data Reliability & Provenance:**
  - Stored fields record external provider, external ID, last verified timestamp, and confidence level (`CONFIRMED`, `REPORTED`, `ESTIMATED`, `UNANNOUNCED`, `DELAYED`).
  - Strict UTC storage for all schedule dates; real-time client conversion to user's chosen timezone.
  - Stale-while-revalidate background refresh scheduler.
- **Testing Standard:** Unit tests and integration tests covering episode calculations, timezone conversions, countdown boundary conditions, duplicate detection, and fallback resolution.
