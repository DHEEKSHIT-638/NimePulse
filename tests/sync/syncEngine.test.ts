import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { AnimeDatabase } from '@/lib/db';
import { ProviderAggregator } from '@/lib/providers/aggregator';
import { SyncEngine } from '@/lib/sync/syncEngine';
import { AnimeWork } from '@/lib/types/anime';

const TEST_DB_PATH = path.resolve(process.cwd(), 'data/test_sync_db.json');

describe('Background Synchronization & Change Detection Engine', () => {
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

  it('synchronizes a tracked anime and records sync log', async () => {
    // Seed initial anime in library
    const initialAnime: AnimeWork = {
      id: 'al-195516',
      externalIds: { anilist: 195516 },
      canonicalTitle: 'The Apothecary Diaries Season 3',
      titles: { romaji: 'Kusuriya no Hitorigoto 3rd Season', english: 'The Apothecary Diaries Season 3', native: null, synonyms: [] },
      format: 'TV',
      status: 'RELEASING',
      synopsis: 'Old synopsis',
      coverImage: { large: '' },
      bannerImage: null,
      genres: ['Mystery'],
      studios: ['OLM'],
      episodesAnnounced: 12,
      episodeCountCertainty: 'CONFIRMED',
      episodesAiredCount: 2,
      latestAiredEpisode: 2,
      nextEpisode: {
        episodeNumber: 3,
        airingAtUnix: 1792600000,
        certainty: 'CONFIRMED'
      },
      broadcast: { dayOfWeek: 'Friday', timeJST: '23:00', timezone: 'Asia/Tokyo', standardAirHour: 23, standardAirMinute: 0 },
      seasons: [],
      episodes: [],
      relations: [],
      externalLinks: [],
      provenance: { source: 'anilist', externalId: '195516', retrievedAt: new Date().toISOString(), lastVerifiedAt: new Date().toISOString(), confidence: 'CONFIRMED' },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    db.anime.upsert(initialAnime);
    db.library.upsert({
      id: 't-1',
      userId: 'local_user',
      animeId: 'al-195516',
      status: 'WATCHING',
      episodesWatched: 2,
      userScore: null,
      notes: '',
      startedAt: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    const result = await syncEngine.syncSingle('al-195516');
    expect(result.success).toBe(true);

    // Verify sync log was added
    const logs = db.syncLogs.getRecent(5);
    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0].animeId).toBe('al-195516');
  });

  it('detects schedule changes and creates notification for tracked users', async () => {
    // Initial anime with an old scheduled air time
    const initialAnime: AnimeWork = {
      id: 'al-195516',
      externalIds: { anilist: 195516 },
      canonicalTitle: 'The Apothecary Diaries Season 3',
      titles: { romaji: 'Kusuriya 3', english: 'The Apothecary Diaries Season 3', native: null, synonyms: [] },
      format: 'TV',
      status: 'RELEASING',
      synopsis: null,
      coverImage: { large: '' },
      bannerImage: null,
      genres: [],
      studios: [],
      episodesAnnounced: 12,
      episodeCountCertainty: 'CONFIRMED',
      episodesAiredCount: 3,
      latestAiredEpisode: 3,
      nextEpisode: {
        episodeNumber: 5,
        airingAtUnix: 1700000000, // Old timestamp
        certainty: 'CONFIRMED'
      },
      broadcast: { dayOfWeek: null, timeJST: null, timezone: 'Asia/Tokyo', standardAirHour: null, standardAirMinute: null },
      seasons: [],
      episodes: [],
      relations: [],
      externalLinks: [],
      provenance: { source: 'anilist', externalId: '195516', retrievedAt: new Date().toISOString(), lastVerifiedAt: new Date().toISOString(), confidence: 'CONFIRMED' },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    db.anime.upsert(initialAnime);
    db.library.upsert({
      id: 't-1',
      userId: 'local_user',
      animeId: 'al-195516',
      status: 'WATCHING',
      episodesWatched: 3,
      userScore: null,
      notes: '',
      startedAt: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    await syncEngine.syncSingle('al-195516');

    // Notification generated for schedule update
    const notifs = db.notifications.list('local_user');
    expect(notifs.length).toBeGreaterThan(0);
  });

  it('prevents concurrent sync executions with synchronization lock', async () => {
    // Seed tracked anime so sync job performs async work
    db.library.upsert({
      id: 't-lock-test',
      userId: 'local_user',
      animeId: 'al-195516',
      status: 'WATCHING',
      episodesWatched: 1,
      userScore: null,
      notes: '',
      startedAt: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    expect(syncEngine.isSyncing()).toBe(false);

    // Run sync all concurrently
    const p1 = syncEngine.syncAllTracked();
    const p2 = syncEngine.syncAllTracked();

    const [res1, res2] = await Promise.all([p1, p2]);
    // One should succeed, the other should report skipped due to active lock
    expect(res1.skippedDueToLock || res2.skippedDueToLock).toBe(true);
  });
});
