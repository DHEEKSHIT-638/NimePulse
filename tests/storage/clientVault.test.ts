import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  readClientLibrary,
  upsertClientTrack,
  removeClientTrack,
  mergeAndHealLibrary,
  getClientTrackedIds
} from '@/lib/storage/clientVault';
import { UserTrackingRecord } from '@/lib/types/library';
import { AnimeWork } from '@/lib/types/anime';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    }
  };
}

function makeAnime(id: string, title = 'Black Clover Season 2'): AnimeWork {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id,
    externalIds: { anilist: 195604 },
    canonicalTitle: title,
    titles: { english: title, romaji: title, native: null, synonyms: [] },
    synopsis: 'Test synopsis',
    format: 'TV',
    status: 'RELEASING',
    coverImage: { large: 'https://example.com/cover.jpg' },
    bannerImage: null,
    genres: ['Action', 'Fantasy'],
    studios: ['Studio Pierrot'],
    episodesAnnounced: 24,
    episodeCountCertainty: 'CONFIRMED',
    episodesAiredCount: 1,
    latestAiredEpisode: 1,
    nextEpisode: null,
    broadcast: {
      dayOfWeek: 'Tuesday',
      timeJST: '18:25',
      timezone: 'Asia/Tokyo',
      standardAirHour: 18,
      standardAirMinute: 25
    },
    seasons: [],
    episodes: [],
    relations: [],
    externalLinks: [],
    provenance: {
      source: 'anilist',
      externalId: id,
      retrievedAt: now,
      lastVerifiedAt: now,
      confidence: 'CONFIRMED'
    },
    createdAt: now,
    updatedAt: now
  };
}

function makeRecord(animeId: string, updatedAt: string, watched = 0): UserTrackingRecord {
  return {
    id: `rec-${animeId}`,
    userId: 'user-test',
    animeId,
    status: 'WATCHING',
    episodesWatched: watched,
    userScore: null,
    notes: '',
    startedAt: null,
    completedAt: null,
    createdAt: updatedAt,
    updatedAt,
    anime: makeAnime(animeId)
  };
}

describe('clientVault persistence and cold-start healing', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const localStorage = createMemoryStorage();
    const sessionStorage = createMemoryStorage();
    const fakeWindow = {
      localStorage,
      sessionStorage,
      dispatchEvent: () => true
    } as unknown as Window & typeof globalThis;

    Object.defineProperty(globalThis, 'window', {
      value: fakeWindow,
      configurable: true,
      writable: true
    });
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      // @ts-expect-error restore node env without window
      delete globalThis.window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true
      });
    }
  });

  it('stores newly tracked anime and reflects it in getClientTrackedIds', () => {
    const rec = makeRecord('al-195604', '2026-01-01T10:00:00.000Z');
    upsertClientTrack(rec, rec.anime);

    expect(readClientLibrary()).toHaveLength(1);
    expect(getClientTrackedIds().has('al-195604')).toBe(true);
  });

  it('heals missing items when ephemeral server returns empty library', () => {
    const rec = makeRecord('al-195604', '2026-01-01T10:00:00.000Z', 3);
    upsertClientTrack(rec, rec.anime);

    const { merged, missingOnServer } = mergeAndHealLibrary([]);
    expect(merged).toHaveLength(1);
    expect(merged[0].animeId).toBe('al-195604');
    expect(merged[0].episodesWatched).toBe(3);
    expect(missingOnServer).toHaveLength(1);
    expect(missingOnServer[0].animeId).toBe('al-195604');
  });

  it('respects explicit deletion tombstones so removed items do not resurrect from server', () => {
    const rec = makeRecord('al-195604', '2026-01-01T10:00:00.000Z');
    upsertClientTrack(rec, rec.anime);
    removeClientTrack('al-195604');

    const { merged, missingOnServer } = mergeAndHealLibrary([rec]);
    expect(merged).toHaveLength(0);
    expect(missingOnServer).toHaveLength(0);
    expect(getClientTrackedIds().has('al-195604')).toBe(false);
  });

  it('preserves newer client timestamp over stale server record', () => {
    const olderServer = makeRecord('al-101280', '2026-01-01T10:00:00.000Z', 1);
    const newerClient = makeRecord('al-101280', '2026-01-01T12:00:00.000Z', 5);
    upsertClientTrack(newerClient, newerClient.anime);

    const { merged, missingOnServer } = mergeAndHealLibrary([olderServer]);
    expect(merged).toHaveLength(1);
    expect(merged[0].episodesWatched).toBe(5);
    expect(missingOnServer).toHaveLength(1);
  });
});
