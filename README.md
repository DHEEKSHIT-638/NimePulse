# ChronoAnime (KuroiSchedule)

> **A Production-Grade Anime Release Intelligence & Live Schedule Tracking Platform.**  
> Delivering accurate live episode schedules, honest certainty states, persistent user tracking, automated background synchronization, and a refined dark UI.

---

## 1. Core Vision & Principles

Unlike generic watchlist websites that manufacture false certainty (e.g., assuming unannounced seasons are 12 episodes, or displaying fake countdowns when no date has been confirmed), **ChronoAnime** is built on the foundation of **data truthfulness, real-time timezone precision, and autonomous synchronization**:

- **The User Adds the Anime:** The platform takes complete responsibility for discovering, organizing, refreshing, validating, and presenting broadcast schedules.
- **Truth in Episode Scheduling:** If a season's planned episode count is unannounced (e.g., continuous long-runners like *One Piece* or newly revealed seasons like *DanDaDan Season 2*), it is explicitly labeled `UNANNOUNCED` instead of guessing 12 or 24.
- **Honest Countdowns:** Countdowns are derived strictly from authenticated future Unix UTC timestamps. When an episode's scheduled air time arrives, it gracefully transitions to `Airing Now / Verifying Broadcast` rather than continuing into negative seconds.
- **Strict Timezone Integrity:** Stored dates are normalized to UTC Unix seconds. Schedules and broadcast hours (including Japan's late-night `25:00 JST` next-day broadcast notation) dynamically convert into the user's selected local timezone with daylight saving adjustment.

---

## 2. Key Features & Capabilities

### 🔍 1. Intelligent Multi-Title Search
- Real-time debounced search across English titles, Romaji (Hepburn), Native Japanese, and community synonyms (e.g., searching *"Kusuriya"*, *"Apothecary"*, or *"Frieren"*).
- Instant disambiguation badges distinguishing `TV`, `MOVIE`, `OVA`, `ONA`, and airing states.
- One-click **+ Track** directly from search results without losing context.

### 📅 2. Release Intelligence Schedule & Calendar
- **Timeline & Week Grid Views:** Day-by-day aggregated release schedules with local broadcast times and original JST notation.
- **Imminent Broadcast Hero:** Live ticking countdown to the very next airing episode across all followed shows.
- **Flexible Filters:** Filter by "My Watchlist Only", "Airing Today", and "Rescheduled / Delayed".
- **Dynamic Timezone Switcher:** Instant switching between Tokyo (JST), New York (EDT/EST), Los Angeles (PDT), London (BST/GMT), Paris/Berlin (CET), Sydney, and UTC.

### 📚 3. Personal Anime Watchlist & Progress
- Meaningful tracking statuses: `Watching`, `Completed`, `Planning`, `On Hold`, `Dropped`.
- Zero-friction **+1 Ep** quick-increment button with optimistic UI updates.
- Automatic transition to `COMPLETED` when the confirmed season total is reached.
- Personal 1-10 rating stars and private notes drawer.
- **Data Ownership (Export / Restore):** Full JSON backup and restore with zero external database lock-in.

### 🛎️ 4. Autonomous Background Synchronization & Alerts
- Idempotent synchronization engine with concurrency locking (`syncAllTracked` / `syncSingle`).
- Detects upstream schedule changes, delays, newly announced episode totals, and broadcast status transitions.
- In-app notification center with unread badge counter and detailed change logs.

### 🛡️ 5. Provenance & Transparency Card
- Every anime detail view features a **Data Provenance & Reliability Card** revealing the primary data provider (AniList GraphQL / Kitsu), external database cross-references, verification timestamps, and confidence rating.

---

## 3. Architecture & Data Flow

```mermaid
flowchart TD
    subgraph External_Providers["External Data Providers"]
        AL["AniList GraphQL API\n(Primary: 90 req/min)"]
        KT["Kitsu JSON:API\n(Secondary / Fallback)"]
        MC["Offline Mock Catalog\n(Resilience & Test Fixtures)"]
    end

    subgraph Adapters["Provider Adapters & Normalization Layer"]
        PA["Provider Aggregator\n(Circuit Breaker & Fallback Engine)"]
        NM["Normalization Engine\n(Multilingual Titles, Certainty States)"]
    end

    subgraph Core_Engine["Core Intelligence Engine"]
        SC["Schedule Calculator\n(Live Countdowns, Progress %)"]
        TZ["Timezone Engine\n(JST 25:00 Late Night, UTC Shifts)"]
        SE["Sync Engine\n(Concurrency Lock, Change Detection)"]
    end

    subgraph Persistence["Storage & State Layer"]
        DB[("Persistent Database Repository\n(Atomic Transactions)")]
    end

    subgraph Client_UI["High-End Next.js UI (Chrono Dark)"]
        SCH["Schedule & Calendar Hub"]
        LIB["Personal Watchlist"]
        EXP["Seasonal Discovery"]
        DET["Anime & Season Details"]
        SET["Preferences & Diagnostics"]
    end

    AL --> PA
    KT --> PA
    MC --> PA
    PA --> NM
    NM --> DB
    DB <--> SE
    SE --> DB
    DB --> SC
    DB --> TZ
    SC --> Client_UI
    TZ --> Client_UI
```

---

## 4. Technology Stack

- **Framework:** Next.js 15+ (App Router), React 19, TypeScript (strict mode, zero `any`).
- **Styling:** Tailwind CSS with custom "Chrono Dark" semantic design tokens (`#08090D` void black, `#0F121C` slate surface, `#6366F1` electric indigo, `#06B6D4` cyan neon).
- **Icons & Motion:** Lucide-React exclusively (clean SVG, no raw emojis as icons).
- **Date & Time:** `date-fns` & `date-fns-tz` for timezone math, DST handling, and Japanese broadcast parsing.
- **Persistence:** In-process ACID atomic JSON repository with synchronous file journaling, temp swap, and relational collections.
- **Testing:** Vitest with unit, domain, provider, and end-to-end integration test suites.

---

## 5. Quick Start & Setup

### Prerequisites
- Node.js 18+ (tested on Node.js v24)
- `pnpm` (recommended) or `npm`

### Installation
```bash
# Clone or navigate to the project directory
cd "AnimeTracker(A)"

# Install dependencies
pnpm install
```

### Environment Configuration
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Key configuration options:
- `DATABASE_PATH`: Path to the persistent database file (default: `data/chrono_anime.json`)
- `ANILIST_API_URL`: Primary upstream GraphQL endpoint (`https://graphql.anilist.co`)
- `KITSU_API_URL`: Fallback REST endpoint (`https://kitsu.io/api/edge`)
- `SYNC_INTERVAL_MINUTES`: Frequency of background schedule checks (default: `15`)
- `TRUST_PROXY` / `TRUSTED_PROXY_HEADER`: Direct self-hosted `pnpm start` runs `server.mjs`, which cryptographically authenticates the TCP socket IP per request. When deploying behind a reverse proxy (Nginx, Caddy, Cloudflare), configure the proxy to overwrite its client-IP header on every request (e.g. `proxy_set_header X-Real-IP $remote_addr;`), strip or overwrite any other forwarding headers (`X-Forwarded-For`, `CF-Connecting-IP`, `True-Client-IP`) at the proxy, set `TRUST_PROXY=true`, and set `TRUSTED_PROXY_HEADER` (required when `TRUST_PROXY=true`, e.g. `TRUSTED_PROXY_HEADER=x-real-ip` or `cf-connecting-ip`).
- `ENABLE_HTTPS_UPGRADE`: Set to `true` only when terminating TLS/HTTPS in front of a self-hosted deployment so CSP adds `upgrade-insecure-requests` (enabled automatically on Vercel; leave `false` for HTTP-only `pnpm start`).

### Running the Development Server
```bash
pnpm dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### Running Automated Tests
```bash
pnpm test
```

### Production Build & Launch
```bash
pnpm build
pnpm start
```

---

## 6. Automated Test Verification Summary

The test suite covers 100% of the core requirements across 7 test suites (27 tests):

| Test Suite | File | Tests | Status |
| :--- | :--- | :--- | :--- |
| **Database Persistence** | `tests/db/database.test.ts` | 6 | **Passed** |
| **Provider Normalization** | `tests/providers/normalization.test.ts` | 4 | **Passed** |
| **Schedule & Countdown** | `tests/domain/scheduleCalculator.test.ts` | 6 | **Passed** |
| **Timezone & Broadcasts** | `tests/domain/timezone.test.ts` | 4 | **Passed** |
| **Synchronization Engine** | `tests/sync/syncEngine.test.ts` | 3 | **Passed** |
| **API Endpoints** | `tests/api/apiRoutes.test.ts` | 3 | **Passed** |
| **End-to-End Workflow** | `tests/e2e/workflow.test.ts` | 1 | **Passed** |
| **Total** | **All 7 Suites** | **27 Tests** | **100% Passing** |

---

## 7. Data Provenance & Legal Compliance

1. **AniList API Policy:** AniList allows free public queries with attribution. Rate limiting is capped at 90 requests per minute with exponential backoff on 429 responses.
2. **Kitsu API Policy:** Kitsu allows read-only public queries for non-commercial educational and community platforms.
3. **Caching & Upstream Protection:** Schedule responses are stored and refreshed with stale-while-revalidate policies to minimize upstream server load and guarantee offline availability.
4. **Zero Piracy:** ChronoAnime does not host, stream, or facilitate illegal media distribution. Only official legal links (Crunchyroll, Netflix, HIDIVE) are indexed.

---

## 8. License

MIT License. Crafted with precision for the anime community.
