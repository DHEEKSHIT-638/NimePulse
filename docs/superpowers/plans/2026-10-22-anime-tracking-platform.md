# Anime Tracking & Release Intelligence Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a production-grade, highly reliable, data-driven anime tracking and release intelligence platform ("ChronoAnime") that features accurate live episode schedules, honest certainty states, persistent library tracking, automated background synchronization, and a high-end dark UI.

**Architecture:** Next.js (App Router) full-stack web application with SQLite persistent storage (via `better-sqlite3`), a multi-tiered provider adapter layer (AniList GraphQL primary + Kitsu fallback + offline mock catalog), background synchronization engine with idempotency and provenance tracking, and a client-side reactive timezone/countdown UI.

**Tech Stack:** Next.js 15+, React 19, TypeScript (strict), Tailwind CSS, Lucide-React, better-sqlite3, date-fns, Vitest for automated testing.

**Spec:** Defined in USER_REQUEST and `docs/research/DATA_ECOSYSTEM_ASSESSMENT.md`.

## Global Constraints
- Strictly zero manufactured certainty: if episode count is unannounced, display "TBD / Unannounced"; never fabricate a countdown for an unconfirmed schedule.
- All stored schedule timestamps must be UTC Unix seconds; timezone transformations must be computed on demand.
- Mobile and desktop responsive layouts with WCAG AA contrast (minimum 4.5:1 text contrast).
- Upstream provider failures or rate limits must degrade gracefully using cached data and visible provenance badges.
- All code strictly typed with TypeScript without using `any`.

## Review Focus
1. **Unannounced Episode Total:** When a provider returns null or 0 for total episodes, the system must not default to 12/24 or break remaining episode calculations.
2. **Overdue / Airing Transition:** When an episode's countdown reaches zero, the badge must transition to "Airing Now / Verifying Release" instead of counting into negative numbers.
3. **Timezone Roll-over & Late Night JST:** A 25:00 JST broadcast on Friday night must correctly map to Saturday 01:00 JST and convert into the user's Thursday/Friday local date without day shifts.
4. **Provider Rate Limiting & Network Outage:** When AniList or external APIs return 429 or timeout, cached data must be served seamlessly with an updated freshness/stale warning indicator.
5. **Background Refresh Idempotency:** Concurrent refresh calls must lock or deduplicate execution to prevent duplicate notifications or database write races.

---

### Task 1: Project Scaffolding & Core Dependencies

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `next.config.mjs`
- Create: `tailwind.config.ts`
- Create: `postcss.config.mjs`
- Create: `vitest.config.ts`
- Create: `.env.example`
- Create: `.env.local`
- Modify: `GEMINI.md`

- [ ] **Step 1: Initialize package.json with dependencies**
  Include `next`, `react`, `react-dom`, `better-sqlite3`, `@types/better-sqlite3`, `date-fns`, `date-fns-tz`, `lucide-react`, `clsx`, `tailwind-merge`, `vitest`, `typescript`, `@types/node`, `@types/react`, `tailwindcss`, `postcss`, `autoprefixer`.
- [ ] **Step 2: Install dependencies**
  Run: `npm install`
- [ ] **Step 3: Setup configuration files (tsconfig, next.config, tailwind.config, vitest.config)**
- [ ] **Step 4: Verify test runner works**
  Run: `npx vitest run --passWithNoTests`
  Expected: PASS

---

### Task 2: Data Models, Types, Database Schema & Migrations

**Files:**
- Create: `src/lib/types/anime.ts`
- Create: `src/lib/types/library.ts`
- Create: `src/lib/types/schedule.ts`
- Create: `src/lib/db/index.ts`
- Create: `src/lib/db/schema.sql`
- Create: `src/lib/db/migrations.ts`
- Test: `tests/db/database.test.ts`

- [ ] **Step 1: Define canonical domain types in `src/lib/types/anime.ts`**
  Types: `AnimeWork`, `SeasonInfo`, `EpisodeItem`, `ScheduleCertainty`, `AiringStatus`, `ProvenanceInfo`, `FormatType`.
- [ ] **Step 2: Write database schema and repository logic in `src/lib/db/index.ts`**
  SQLite tables: `anime`, `episodes`, `user_library`, `user_settings`, `notifications`, `sync_logs`.
- [ ] **Step 3: Write tests for database operations**
  Verify inserting anime, updating tracking progress, inserting episodes, fetching with relations.
- [ ] **Step 4: Run database tests**
  Run: `npx vitest run tests/db/database.test.ts`
  Expected: PASS

---

### Task 3: External Provider Adapters & Normalization Engine

**Files:**
- Create: `src/lib/providers/types.ts`
- Create: `src/lib/providers/anilist.ts`
- Create: `src/lib/providers/kitsu.ts`
- Create: `src/lib/providers/mockCatalog.ts`
- Create: `src/lib/providers/aggregator.ts`
- Test: `tests/providers/normalization.test.ts`

- [ ] **Step 1: Write test for normalizing AniList GraphQL responses**
  Test covers: multilingual titles, null episode counts (unannounced), `nextAiringEpisode` timestamps, relations mapping.
- [ ] **Step 2: Implement AniList GraphQL client with rate limit handling and timeout backoff**
- [ ] **Step 3: Implement Kitsu fallback adapter**
- [ ] **Step 4: Implement offline mock catalog with top ongoing anime fixtures**
- [ ] **Step 5: Implement Provider Aggregator with automatic fallback and circuit-breaking**
- [ ] **Step 6: Run provider normalization tests**
  Run: `npx vitest run tests/providers/normalization.test.ts`
  Expected: PASS

---

### Task 4: Core Domain Logic & Calculations (TDD)

**Files:**
- Create: `src/lib/domain/scheduleCalculator.ts`
- Create: `src/lib/domain/timezone.ts`
- Create: `src/lib/domain/searchMatcher.ts`
- Test: `tests/domain/scheduleCalculator.test.ts`
- Test: `tests/domain/timezone.test.ts`

- [ ] **Step 1: Write tests for countdown and schedule calculation**
  Verify: countdown seconds remaining, overdue detection (>0s past air date with unverified status), episode progress (e.g. 5/12 watched, 7 remaining; or 5 watched with total unknown = "5 watched, ? remaining").
- [ ] **Step 2: Implement `calculateEpisodeState` and `calculateProgress`**
- [ ] **Step 3: Write tests for timezone conversions (JST 25:00 notation, UTC to local offset, DST)**
- [ ] **Step 4: Implement timezone utilities using `date-fns` & `date-fns-tz`**
- [ ] **Step 5: Run domain tests**
  Run: `npx vitest run tests/domain/`
  Expected: PASS

---

### Task 5: Background Synchronization & Notification Engine

**Files:**
- Create: `src/lib/sync/syncEngine.ts`
- Create: `src/lib/notifications/notificationEngine.ts`
- Test: `tests/sync/syncEngine.test.ts`

- [ ] **Step 1: Write test for synchronization idempotency and change detection**
  Verify: Detects episode air date shift, new episode release, new total count announcement, and generates deduplicated notifications.
- [ ] **Step 2: Implement `syncAnimeWork(animeId: string)` and `syncAllTracked()`**
- [ ] **Step 3: Implement notification generator with deduplication**
- [ ] **Step 4: Run sync engine tests**
  Run: `npx vitest run tests/sync/syncEngine.test.ts`
  Expected: PASS

---

### Task 6: Backend API Endpoints

**Files:**
- Create: `src/app/api/anime/search/route.ts`
- Create: `src/app/api/anime/[id]/route.ts`
- Create: `src/app/api/library/route.ts`
- Create: `src/app/api/library/[id]/route.ts`
- Create: `src/app/api/schedule/route.ts`
- Create: `src/app/api/sync/route.ts`
- Create: `src/app/api/notifications/route.ts`
- Create: `src/app/api/settings/route.ts`
- Create: `src/app/api/export/route.ts`
- Create: `src/app/api/import/route.ts`
- Test: `tests/api/apiRoutes.test.ts`

- [ ] **Step 1: Implement search API route supporting search across AniList, Kitsu, and local cache**
- [ ] **Step 2: Implement anime detail API route returning seasons, episodes, and broadcast details**
- [ ] **Step 3: Implement library CRUD API (add, update progress/status/score, remove)**
- [ ] **Step 4: Implement schedule API grouping episodes by date in user's selected timezone**
- [ ] **Step 5: Implement sync, notifications, settings, and import/export API routes**
- [ ] **Step 6: Run API route integration tests**
  Run: `npx vitest run tests/api/apiRoutes.test.ts`
  Expected: PASS

---

### Task 7: UI Foundation, Layout, & Design System Components

**Files:**
- Create: `src/app/layout.tsx`
- Create: `src/app/globals.css`
- Create: `src/components/layout/Navbar.tsx`
- Create: `src/components/layout/Footer.tsx`
- Create: `src/components/ui/Badge.tsx`
- Create: `src/components/ui/Button.tsx`
- Create: `src/components/ui/Modal.tsx`
- Create: `src/components/ui/CountdownClock.tsx`
- Create: `src/components/ui/CertaintyPill.tsx`
- Create: `src/components/ui/ProgressBar.tsx`

- [ ] **Step 1: Setup global styles with custom dark palette, font imports, and utilities**
- [ ] **Step 2: Implement Navbar with responsive navigation, global search launcher, timezone badge, notification bell**
- [ ] **Step 3: Implement Live `CountdownClock` component that ticks every second and handles overdue transitions**
- [ ] **Step 4: Implement `CertaintyPill` with tooltips showing data source and verification timestamp**

---

### Task 8: Global Search & Anime Explorer

**Files:**
- Create: `src/components/search/SearchModal.tsx`
- Create: `src/components/anime/AnimeCard.tsx`
- Create: `src/app/explore/page.tsx`

- [ ] **Step 1: Implement fast debounce Search Modal with title variants, format tags, and quick-track action**
- [ ] **Step 2: Implement responsive AnimeCard showing cover, title, status, next episode countdown, and library button**
- [ ] **Step 3: Implement Seasonal Explorer page (Current Season, Next Season, Popular, Upcoming)**

---

### Task 9: Personal Library & Progress Tracking

**Files:**
- Create: `src/app/library/page.tsx`
- Create: `src/components/library/LibraryTable.tsx`
- Create: `src/components/library/LibraryCard.tsx`
- Create: `src/components/library/EditTrackModal.tsx`
- Create: `src/components/library/ImportExportModal.tsx`

- [ ] **Step 1: Implement Library page with tab filters (Watching, Completed, Planning, On Hold, Dropped, All)**
- [ ] **Step 2: Implement quick `+1 Episode` watch button with instant feedback**
- [ ] **Step 3: Implement edit dialog for score, status, episode progress, and notes**
- [ ] **Step 4: Implement JSON Export / Import functionality**

---

### Task 10: Schedule & Calendar Intelligence Hub

**Files:**
- Create: `src/app/schedule/page.tsx`
- Create: `src/components/schedule/WeeklyView.tsx`
- Create: `src/components/schedule/DailyView.tsx`
- Create: `src/components/schedule/ScheduleFilterBar.tsx`

- [ ] **Step 1: Implement Weekly schedule matrix grouping releases by day in user's selected timezone**
- [ ] **Step 2: Implement filters: "My Watchlist Only", "All Releases", "Airing Today", "Delayed"**
- [ ] **Step 3: Add timezone toggle bar with instant re-render across timezones**

---

### Task 11: Anime & Season Detail Pages

**Files:**
- Create: `src/app/anime/[id]/page.tsx`
- Create: `src/components/anime/EpisodeScheduleList.tsx`
- Create: `src/components/anime/SeasonSelector.tsx`
- Create: `src/components/anime/ProvenanceCard.tsx`

- [ ] **Step 1: Implement Anime Detail page with banner, poster, synopsis, studio, genres, streaming links**
- [ ] **Step 2: Implement Season selector to switch between seasons without mixing up episode numbering**
- [ ] **Step 3: Implement Episode List table with exact air times, countdowns, and watch state indicators**
- [ ] **Step 4: Display Provenance Card showing source provider, freshness, and certainty status**

---

### Task 12: Notification Center & User Preferences

**Files:**
- Create: `src/components/notifications/NotificationDrawer.tsx`
- Create: `src/app/settings/page.tsx`

- [ ] **Step 1: Implement in-app notification dropdown showing episode airings, schedule changes, and announcements**
- [ ] **Step 2: Implement Settings page with Timezone selector, Preferred Title Language, and sync controls**

---

### Task 13: End-to-End Verification, Performance & Documentation

**Files:**
- Test: `tests/e2e/workflow.test.ts`
- Create: `README.md`
- Create: `docs/USER_GUIDE.md`

- [ ] **Step 1: Run comprehensive automated test suite and achieve 100% pass rate**
- [ ] **Step 2: Build production Next.js bundle and verify zero compile or type errors**
- [ ] **Step 3: Launch dev/production server and verify all workflows live**
- [ ] **Step 4: Document setup, environment variables, API policies, and architecture**
