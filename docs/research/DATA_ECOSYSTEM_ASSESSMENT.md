# Technical Assessment: Anime Tracking Data Sources & Ecosystem

**Date:** October 2026  
**Author:** Platform Architect & Data Engineering Team  
**System:** KuroiSchedule / ChronoAnime Release Intelligence Platform  

---

## 1. Executive Summary

A successful anime tracking and release intelligence platform relies on three critical pillars:
1. **Accurate, timely airing schedules:** Exact timestamps for upcoming broadcasts rather than coarse calendar days.
2. **Truthful uncertainty:** Distinguishing officially announced episode totals from speculative numbers, and honest countdowns backed by verifiable dates.
3. **High availability & graceful degradation:** Resilient multi-tier provider strategy where upstream network hiccups or rate limits never produce a broken UI or blank screen.

Based on live connectivity and payload testing from our production environment, **AniList GraphQL** is selected as the **Primary Provider**, complemented by **Kitsu JSON:API** for cross-validation and fallback metadata, supported by an intelligent **Caching, Synchronization & Provenance Engine**.

---

## 2. Comparative Analysis of Data Providers

| Dimension | AniList GraphQL API | Jikan v4 (MyAnimeList) | Kitsu API v3 | TVmaze / TheTVDB |
| :--- | :--- | :--- | :--- | :--- |
| **Endpoint** | `https://graphql.anilist.co` | `https://api.jikan.moe/v4` | `https://kitsu.io/api/edge` | `https://api.tvmaze.com` |
| **Authentication** | Free, No API key required for public queries | Free, No API key required | Free, No API key required | Free tier / Key required for TVDB |
| **Rate Limit** | 90 req/minute, standard headers returned | 3 req/sec, 60 req/min (Cloudflare protected) | High (~300 req/min) | Rate limited |
| **Live Airing Timestamps** | **Outstanding**: Unix UTC timestamps (`airingAt`) for past and future episodes (`AiringSchedule`) | Broadcast text (e.g. "Fridays at 23:00 JST") requiring heuristic timezone parsing | Episode release dates (YYYY-MM-DD), but lacks exact minute broadcasts | Western TV oriented, anime numbering often collates multi-cours irregularly |
| **Episode Count Precision** | Returns exact integer when confirmed, `null` when unannounced. `nextAiringEpisode` has episode number and countdown | `episodes: null` or number; broadcast string | `episodeCount: null` or number | Variable |
| **Multilingual Titles** | Native Japanese, Romaji, English, and synonyms array | Japanese, English, Title synonyms | Canonical title, English, Japanese, Romanized | English primary |
| **Relations & Seasons** | Structured `relations` edge (`PREQUEL`, `SEQUEL`, `PARENT`, `SIDE_STORY`, `ALTERNATIVE`) | `relations` list with MAL IDs | `mediaRelationships` | Complex season groupings |
| **Uptime & Latency** | ~1.5s responsive GraphQL queries | Prone to connect timeouts (`UND_ERR_CONNECT_TIMEOUT`) / 429 | Responsive (~300ms) | Responsive |

---

## 3. Data Strategy & Architectural Decisions

### 3.1 Primary Source: AniList GraphQL
- **Justification:** AniList provides the most granular, real-time schedule information in the anime ecosystem. Their `AiringSchedule` model tracks episode-by-episode release seconds, accounting for mid-season hiatuses, broadcast preemptions, and hour shifts.
- **Title Search:** Single query searches across Romaji, English, Japanese native characters, and community synonyms, returning distinct season IDs, format (`TV`, `TV_SHORT`, `MOVIE`, `OVA`), and current airing status (`RELEASING`, `NOT_YET_RELEASED`, `FINISHED`, `CANCELLED`, `HIATUS`).

### 3.2 Secondary Source & Cross-Validation: Kitsu
- Used to verify metadata consistency, provide alternative synopses, and serve as immediate fallback if AniList experiences transient rate limiting.

### 3.3 Tertiary / Fallback: Deterministic Offline & Local Cache
- To fulfill the non-negotiable requirement that missing internet or provider outages never yield a broken application, our backend maintains an SQLite-backed normalized store with intelligent caching.
- Stale-while-revalidate policy: cached records are served immediately with a visible provenance badge (`freshness_label`), while background refresh tasks asynchronously verify and update records.

---

## 4. Truth in Data & Non-Manufactured Certainty

1. **Episode Count Policy:**
   - If provider returns `null` or `0`, status is explicitly marked `STATUS: UNANNOUNCED`.
   - The UI displays `"TBD / Unannounced"` with an informational badge. We never infer 12 or 24 episodes.
2. **Next Episode Countdown Policy:**
   - Countdowns are only displayed when `airing_at` is an authenticated future Unix timestamp.
   - If an episode's scheduled time passes without confirmed release or status update, its state transitions to `OVERDUE / VERIFYING RELEASE` rather than continuing to count down into negative seconds or falsely claiming it is in the future.
3. **Timezone Policy:**
   - All internal schedules are strictly stored in UTC Unix seconds.
   - Display layer renders conversions into:
     - User's selected/detected local timezone (e.g., `America/New_York`, `Asia/Tokyo`, `Europe/London`).
     - Original Japanese Standard Time (JST / UTC+9) broadcast notation (handling "late night 25:00" conventions where 01:00 AM the next day is clarified).
