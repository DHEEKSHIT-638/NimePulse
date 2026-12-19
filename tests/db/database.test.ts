import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { AnimeDatabase } from '@/lib/db';
import { AnimeWork } from '@/lib/types/anime';
import { UserTrackingRecord } from '@/lib/types/library';

const TEST_DB_PATH = path.resolve(process.cwd(), 'data/test_database.json');

describe('AnimeDatabase Persistent Repository', () => {
  let db: AnimeDatabase;

  beforeEach(() => {
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
    db = new AnimeDatabase(TEST_DB_PATH);
  });

  afterEach(() => {
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
  });

  const sampleAnime: AnimeWork = {
    id: 'al-195516',
    externalIds: { anilist: 195516, mal: 59000 },
    canonicalTitle: 'The Apothecary Diaries Season 3',
    titles: {
      romaji: 'Kusuriya no Hitorigoto 3rd Season',
      english: 'The Apothecary Diaries Season 3',
      native: '薬屋のひとりごと 第3期',
      synonyms: ['Apothecary Diaries S3']
    },
    format: 'TV',
    status: 'RELEASING',
    synopsis: 'Maomao returns to the inner court to solve new mysteries.',
    coverImage: {
      large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/b195516.jpg'
    },
    bannerImage: null,
    genres: ['Mystery', 'Drama'],
    studios: ['TOHO animation STUDIO', 'OLM'],
    episodesAnnounced: 12,
    episodeCountCertainty: 'CONFIRMED',
    episodesAiredCount: 3,
    latestAiredEpisode: 3,
    nextEpisode: {
      episodeNumber: 4,
      airingAtUnix: 1792764000,
      certainty: 'CONFIRMED'
    },
    broadcast: {
      dayOfWeek: 'Friday',
      timeJST: '23:00',
      timezone: 'Asia/Tokyo',
      standardAirHour: 23,
      standardAirMinute: 0
    },
    seasons: [],
    episodes: [],
    relations: [],
    externalLinks: [],
    provenance: {
      source: 'anilist',
      externalId: '195516',
      retrievedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      confidence: 'CONFIRMED'
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  it('initializes default user settings correctly', () => {
    const settings = db.settings.get('local_user');
    expect(settings).toBeDefined();
    expect(settings.userId).toBe('local_user');
    expect(settings.titleLanguage).toBe('english');
    expect(settings.preferredTimezone).toBeDefined();
  });

  it('updates and persists user settings', () => {
    db.settings.update('local_user', {
      titleLanguage: 'romaji',
      preferredTimezone: 'Asia/Tokyo'
    });

    const updated = db.settings.get('local_user');
    expect(updated.titleLanguage).toBe('romaji');
    expect(updated.preferredTimezone).toBe('Asia/Tokyo');

    // Test persistence across re-instantiation
    const newDbInstance = new AnimeDatabase(TEST_DB_PATH);
    const reloaded = newDbInstance.settings.get('local_user');
    expect(reloaded.titleLanguage).toBe('romaji');
    expect(reloaded.preferredTimezone).toBe('Asia/Tokyo');
  });

  it('upserts and retrieves anime works', () => {
    db.anime.upsert(sampleAnime);

    const retrieved = db.anime.get('al-195516');
    expect(retrieved).toBeDefined();
    expect(retrieved?.canonicalTitle).toBe('The Apothecary Diaries Season 3');
    expect(retrieved?.episodesAnnounced).toBe(12);
    expect(retrieved?.episodeCountCertainty).toBe('CONFIRMED');
  });

  it('tracks user library records and prevents duplicate entries', () => {
    db.anime.upsert(sampleAnime);

    const record: UserTrackingRecord = {
      id: 'track-1',
      userId: 'local_user',
      animeId: 'al-195516',
      status: 'WATCHING',
      episodesWatched: 2,
      userScore: 9,
      notes: 'Terrific mystery anime',
      startedAt: '2026-10-01',
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    db.library.upsert(record);

    const allTracked = db.library.getAll('local_user');
    expect(allTracked.length).toBe(1);
    expect(allTracked[0].status).toBe('WATCHING');
    expect(allTracked[0].episodesWatched).toBe(2);
    expect(allTracked[0].anime?.canonicalTitle).toBe('The Apothecary Diaries Season 3');

    // Updating progress
    db.library.updateProgress('local_user', 'al-195516', 3);
    const updated = db.library.get('local_user', 'al-195516');
    expect(updated?.episodesWatched).toBe(3);
  });

  it('filters library records by status', () => {
    db.anime.upsert(sampleAnime);
    db.library.upsert({
      id: 'track-1',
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

    const watching = db.library.getByStatus('local_user', 'WATCHING');
    expect(watching.length).toBe(1);

    const completed = db.library.getByStatus('local_user', 'COMPLETED');
    expect(completed.length).toBe(0);
  });

  it('manages notifications and marks them as read', () => {
    db.notifications.add({
      id: 'notif-1',
      userId: 'local_user',
      animeId: 'al-195516',
      animeTitle: 'The Apothecary Diaries Season 3',
      type: 'EPISODE_AIRING',
      title: 'Episode 4 Airing Today',
      message: 'Episode 4 is scheduled to air in 2 hours.',
      episodeNumber: 4,
      isRead: false,
      createdAt: new Date().toISOString()
    });

    const unread = db.notifications.getUnread('local_user');
    expect(unread.length).toBe(1);
    expect(unread[0].isRead).toBe(false);

    db.notifications.markAsRead('notif-1');
    const unreadAfter = db.notifications.getUnread('local_user');
    expect(unreadAfter.length).toBe(0);

    db.notifications.add({
      id: 'notif-2',
      userId: 'local_user',
      animeId: 'al-195517',
      animeTitle: 'Another Show',
      type: 'SERIES_FINISHED',
      title: 'Finished Airing: Another Show',
      message: 'All episodes finished.',
      isRead: false,
      createdAt: new Date().toISOString()
    });
    expect(db.notifications.clearRead('local_user')).toBe(1);
    expect(db.notifications.list('local_user')).toHaveLength(1);
    expect(db.notifications.delete('notif-2', 'local_user')).toBe(true);
    expect(db.notifications.list('local_user')).toHaveLength(0);
  });

  it('creates, resolves, and rotates private vault recovery keys safely', () => {
    const key1 = db.vaults.getOrCreateKey('usr_vault_alpha');
    expect(db.vaults.isValidKeyFormat(key1)).toBe(true);
    expect(db.vaults.getOrCreateKey('usr_vault_alpha')).toBe(key1);
    expect(db.vaults.resolveUserId(key1)).toBe('usr_vault_alpha');

    const rotatedKey = db.vaults.rotateKey('usr_vault_alpha');
    expect(rotatedKey).not.toBe(key1);
    expect(db.vaults.resolveUserId(key1)).toBeNull();
    expect(db.vaults.resolveUserId(rotatedKey)).toBe('usr_vault_alpha');
    expect(db.vaults.resolveUserId('__proto__')).toBeNull();
  });
});
