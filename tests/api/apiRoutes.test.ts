import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { AnimeDatabase } from '@/lib/db';
import { ProviderAggregator } from '@/lib/providers/aggregator';
import { MOCK_ANIME_CATALOG } from '@/lib/providers/mockCatalog';

const TEST_DB_PATH = path.resolve(process.cwd(), 'data/test_api_db.json');

describe('API Route Logic & Integration Handlers', () => {
  let db: AnimeDatabase;
  let aggregator: ProviderAggregator;

  beforeEach(() => {
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
    db = new AnimeDatabase(TEST_DB_PATH);
    aggregator = new ProviderAggregator({ offlineFallbackOnly: true });

    // Seed test anime
    for (const anime of MOCK_ANIME_CATALOG) {
      db.anime.upsert(anime);
    }
  });

  afterEach(() => {
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
  });

  it('performs anime search across remote and local catalog', async () => {
    const results = await aggregator.search({ query: 'Apothecary' });
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].canonicalTitle).toContain('Apothecary');
  });

  it('executes full library lifecycle (add, update progress, status change, delete)', () => {
    const anime = db.anime.get('al-195516')!;
    expect(anime).toBeDefined();

    // 1. Add to library
    db.library.upsert({
      id: 'track-test-1',
      userId: 'local_user',
      animeId: anime.id,
      status: 'WATCHING',
      episodesWatched: 0,
      userScore: null,
      notes: '',
      startedAt: '2026-10-22',
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    let entry = db.library.get('local_user', anime.id);
    expect(entry).toBeDefined();
    expect(entry?.episodesWatched).toBe(0);

    // 2. Increment episode progress to 4
    db.library.updateProgress('local_user', anime.id, 4);
    entry = db.library.get('local_user', anime.id);
    expect(entry?.episodesWatched).toBe(4);
    expect(entry?.status).toBe('WATCHING');

    // 3. Mark completed by watching all 12 announced episodes
    db.library.updateProgress('local_user', anime.id, 12);
    entry = db.library.get('local_user', anime.id);
    expect(entry?.episodesWatched).toBe(12);
    expect(entry?.status).toBe('COMPLETED');
    expect(entry?.completedAt).toBeDefined();

    // 4. Remove from library
    const deleted = db.library.delete('local_user', anime.id);
    expect(deleted).toBe(true);
    expect(db.library.get('local_user', anime.id)).toBeNull();
  });

  it('exports and restores library backup cleanly', () => {
    // Add two tracked items
    db.library.upsert({
      id: 't-1',
      userId: 'local_user',
      animeId: 'al-195516',
      status: 'WATCHING',
      episodesWatched: 3,
      userScore: 9,
      notes: 'Love Maomao',
      startedAt: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    db.library.upsert({
      id: 't-2',
      userId: 'local_user',
      animeId: 'al-21',
      status: 'WATCHING',
      episodesWatched: 1100,
      userScore: 10,
      notes: 'Epic journey',
      startedAt: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    const exportData = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: db.settings.get('local_user'),
      library: db.library.getAll('local_user')
    };

    expect(exportData.library.length).toBe(2);

    // Wipe db and import
    const newDb = new AnimeDatabase(path.resolve(process.cwd(), 'data/test_import_db.json'));
    for (const item of exportData.library) {
      newDb.library.upsert(item);
    }

    const restored = newDb.library.getAll('local_user');
    expect(restored.length).toBe(2);
    expect(restored.find((r) => r.animeId === 'al-21')?.episodesWatched).toBe(1100);

    // Clean up
    if (fs.existsSync(path.resolve(process.cwd(), 'data/test_import_db.json'))) {
      fs.unlinkSync(path.resolve(process.cwd(), 'data/test_import_db.json'));
    }
  });

  it('ensures multi-user library and settings isolation for anonymous deployed sessions', () => {
    const userA = 'usr_alice_123';
    const userB = 'usr_bob_456';

    // Alice tracks Apothecary Diaries
    db.library.upsert({
      id: 'alice-track-1',
      userId: userA,
      animeId: 'al-195516',
      status: 'WATCHING',
      episodesWatched: 5,
      userScore: 9,
      notes: 'Alice notes',
      startedAt: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    // Bob tracks One Piece
    db.library.upsert({
      id: 'bob-track-1',
      userId: userB,
      animeId: 'al-21',
      status: 'PLANNING',
      episodesWatched: 0,
      userScore: null,
      notes: 'Bob notes',
      startedAt: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    // Verify isolation
    const aliceLibrary = db.library.getAll(userA);
    const bobLibrary = db.library.getAll(userB);

    expect(aliceLibrary.length).toBe(1);
    expect(aliceLibrary[0].animeId).toBe('al-195516');
    expect(aliceLibrary[0].episodesWatched).toBe(5);

    expect(bobLibrary.length).toBe(1);
    expect(bobLibrary[0].animeId).toBe('al-21');
    expect(bobLibrary[0].status).toBe('PLANNING');

    // Setting isolation
    db.settings.update(userA, { preferredTimezone: 'Asia/Tokyo' });
    db.settings.update(userB, { preferredTimezone: 'America/New_York' });

    expect(db.settings.get(userA).preferredTimezone).toBe('Asia/Tokyo');
    expect(db.settings.get(userB).preferredTimezone).toBe('America/New_York');
  });

  it('supports exploring trending, airing now, and genre filtered anime', async () => {
    const trending = await aggregator.getExplore({ category: 'trending' });
    expect(trending.length).toBeGreaterThan(0);

    const airing = await aggregator.getExplore({ category: 'airing_now' });
    expect(airing.length).toBeGreaterThan(0);
    expect(airing.every((a) => a.status === 'RELEASING')).toBe(true);

    const action = await aggregator.getExplore({ category: 'trending', genre: 'Action' });
    expect(action.length).toBeGreaterThan(0);
    expect(action.every((a) => a.genres.includes('Action'))).toBe(true);
  });
});
