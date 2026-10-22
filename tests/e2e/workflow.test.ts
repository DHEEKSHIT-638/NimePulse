import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { AnimeDatabase } from '@/lib/db';
import { ProviderAggregator } from '@/lib/providers/aggregator';
import { SyncEngine } from '@/lib/sync/syncEngine';
import { calculateCountdown, calculateProgress, deriveScheduleState } from '@/lib/domain/scheduleCalculator';
import { formatInTimezone, groupEpisodesByDay } from '@/lib/domain/timezone';
import { ScheduleEvent } from '@/lib/types/schedule';

const TEST_DB_PATH = path.resolve(process.cwd(), 'data/test_e2e_db.json');

describe('End-to-End Anime Tracking & Release Intelligence Workflow', () => {
  let db: AnimeDatabase;
  let aggregator: ProviderAggregator;
  let syncEngine: SyncEngine;

  beforeEach(() => {
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
    db = new AnimeDatabase(TEST_DB_PATH);
    aggregator = new ProviderAggregator({ offlineFallbackOnly: true });
    syncEngine = new SyncEngine(db, aggregator);
  });

  afterEach(() => {
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
  });

  it('completes the entire user journey: search -> track -> progress -> sync -> notify -> export', async () => {
    // 1. Search for anime
    const searchResults = await aggregator.search({ query: 'The Apothecary Diaries' });
    expect(searchResults.length).toBeGreaterThan(0);
    const selectedAnime = searchResults[0];
    expect(selectedAnime.canonicalTitle).toBe('The Apothecary Diaries Season 3');
    expect(selectedAnime.episodesAnnounced).toBe(12);
    expect(selectedAnime.episodeCountCertainty).toBe('CONFIRMED');

    // 2. Cache in database and track in user's library
    db.anime.upsert(selectedAnime);
    db.library.upsert({
      id: 'track-e2e-1',
      userId: 'local_user',
      animeId: selectedAnime.id,
      status: 'WATCHING',
      episodesWatched: 2,
      userScore: 9,
      notes: 'Outstanding mystery series',
      startedAt: '2026-10-22',
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    const tracked = db.library.get('local_user', selectedAnime.id);
    expect(tracked).toBeDefined();
    expect(tracked?.episodesWatched).toBe(2);
    expect(tracked?.status).toBe('WATCHING');

    // 3. Increment episode progress
    db.library.updateProgress('local_user', selectedAnime.id, 3);
    const afterIncrement = db.library.get('local_user', selectedAnime.id);
    expect(afterIncrement?.episodesWatched).toBe(3);

    // 4. Test live schedule countdown and timezone projection
    const nextEp = selectedAnime.nextEpisode;
    expect(nextEp).toBeDefined();
    const countdown = calculateCountdown(nextEp!.airingAtUnix);
    expect(countdown.isOverdue).toBe(false);
    expect(countdown.formattedString).toBeDefined();

    // Verify timezone conversion in Tokyo (JST) vs New York (EDT)
    const tokyoTime = formatInTimezone(nextEp!.airingAtUnix, 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
    const nyTime = formatInTimezone(nextEp!.airingAtUnix, 'America/New_York', 'yyyy-MM-dd HH:mm');
    expect(tokyoTime).not.toBe(nyTime);

    // 5. Progress calculation
    const progress = calculateProgress(afterIncrement!.episodesWatched, selectedAnime.episodesAnnounced);
    expect(progress.isComplete).toBe(false);
    expect(progress.progressPercent).toBe(25);
    expect(progress.displayText).toBe('3 / 12 eps');

    // 6. Trigger background synchronization
    const syncRes = await syncEngine.syncSingle(selectedAnime.id);
    expect(syncRes.success).toBe(true);

    const syncLogs = db.syncLogs.getRecent(1);
    expect(syncLogs.length).toBe(1);
    expect(syncLogs[0].animeId).toBe(selectedAnime.id);

    // 7. Complete series by watching all episodes
    db.library.updateProgress('local_user', selectedAnime.id, 12);
    const completedTrack = db.library.get('local_user', selectedAnime.id);
    expect(completedTrack?.status).toBe('COMPLETED');
    expect(completedTrack?.completedAt).toBeDefined();

    // 8. Export library backup and verify integrity
    const exportedItems = db.library.getAll('local_user');
    expect(exportedItems.length).toBe(1);
    expect(exportedItems[0].status).toBe('COMPLETED');
    expect(exportedItems[0].episodesWatched).toBe(12);
  });
});
