# ChronoAnime User & Administrator Guide

## 1. Getting Started

### 1.1 First Launch
When you open ChronoAnime at `http://localhost:3000`, you will be automatically directed to the **Release Intelligence Schedule**.
- The top hero card prominently highlights the very next broadcast airing in your detected timezone.
- The schedule is organized into chronological days with local times, Japanese Standard Time broadcast equivalents, and honest certainty status badges.

### 1.2 Setting Your Timezone
Click on the **Timezone Indicator** in the top navigation bar or go to **Settings** (`/settings`):
- Select your primary viewing timezone (e.g. `America/New_York`, `Asia/Tokyo`, `Europe/London`, `UTC`).
- The entire schedule and countdowns will immediately recalculate into your chosen timezone without page refreshes.

---

## 2. Searching & Adding Anime to Your Watchlist

### 2.1 Fast Global Search (`Ctrl+K` or `⌘K`)
Press `Ctrl+K` on Windows/Linux or `⌘K` on Mac (or click the search bar in the top navigation):
- Type any English title (e.g. *"Apothecary"*), Romaji title (*"Kusuriya no Hitorigoto"*), Japanese characters (*"薬屋のひとりごと"*), or abbreviations (*"OP"*, *"Dandadan"*).
- The search modal displays the canonical title, format (`TV`, `MOVIE`, `OVA`), season certainty badge, and next scheduled broadcast.
- Click **Track** to immediately add the anime to your personal library without leaving the search view.

---

## 3. Managing Your Personal Watchlist

Go to **My Library** (`/library`):
- Filter by status tabs: `All`, `Watching`, `Completed`, `Planning`, `On Hold`, `Dropped`.
- **+1 Ep Quick Increment:** Click the `+ 1 Ep` button next to any anime to log that you've watched an episode with instantaneous visual feedback.
- **Auto-Completion:** If an anime has an officially confirmed total episode count (e.g. 12 or 24 episodes), logging the final episode will automatically update its status to `COMPLETED` and timestamp the completion date.
- **Editing Details:** Click the edit icon to adjust status, exact episode progress, 1-10 star rating, and private notes.

---

## 4. Understanding Truthful Certainty Badges

ChronoAnime refuses to manufacture false certainty. Every schedule and episode count field displays an explicit certainty badge:

| Badge | Meaning | Behavior |
| :--- | :--- | :--- |
| **Confirmed** (Green Shield) | Officially announced by broadcaster or production committee | Verified exact airing timestamp; live ticking countdown enabled |
| **Reported** (Cyan Info) | Listed by trusted community provider (AniList / MAL) | Broadcast schedule reported; subject to minor studio adjustments |
| **Estimated** (Amber Clock) | Inferred from regular weekly cadence | Approximate timing; will update when official schedule locks |
| **Unannounced** (Slate Question) | Season total is officially unknown | UI displays `Total TBD`; the platform **never** guesses 12 or 24 |
| **Rescheduled / Delayed** (Amber Alert) | Broadcast preempted or postponed | Alert banner triggered; countdown paused until revised time is confirmed |

---

## 5. Backup & Data Ownership

Your watchlist data is completely owned by you. In **My Library** (`/library`):
1. Click **Backup & Restore (JSON)**.
2. Click **Export JSON** to save a complete backup of your watchlist, episode progress, ratings, and notes.
3. To restore or migrate to another device, upload or paste the JSON text and click **Restore Library**.

---

## 6. Upstream Synchronization & Alerts

- **Automatic Background Sync:** Checks for schedule changes, delays, and newly announced episode counts every 15 minutes.
- **Manual Sync:** Click the circular refresh icon in the top navigation at any time to query upstream providers immediately.
- **Alert Drawer:** Click the bell icon to review detected broadcast changes, delays, and episode release notifications.
