import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  FINALE_SETTLE_GRACE_SEC,
  findUpcomingSequel,
  isAnimeCompletelyAired,
  needsAnimeMetadataRefresh,
  pickFresherAnimeMetadata,
  reconcileAnimeAiringState
} from '@/lib/domain/airingStatus';
import { mergeAndHealLibrary, writeClientLibrary } from '@/lib/storage/clientVault';
import { AnimeDatabase } from '@/lib/db';
import { refreshStaleLibraryAnime } from '@/lib/db/libraryHydrator';
import { ProviderAggregator } from '@/lib/providers/aggregator';
import { AnimeWork } from '@/lib/types/anime';

function makeAnime(overrides: Partial<AnimeWork> = {}): AnimeWork {
  return {
    id: 'al-212888',
    externalIds: { anilist: 212888 },
    canonicalTitle: 'Overgeared',
    titles: {
      romaji: 'Tempal: Item no Chikara',
      english: 'Overgeared',
      native: null,
      synonyms: []
    },
    format: 'TV',
    status: 'RELEASING',
    synopsis: null,
    coverImage: { large: 'https://s4.anilist.co/cover.jpg', color: '#06b6d4' },
    bannerImage: null,
    genres: ['Action', 'Fantasy'],
    studios: [],
    episodesAnnounced: 12,
    episodeCountCertainty: 'CONFIRMED',
    episodesAiredCount: 11,
    latestAiredEpisode: 11,
    nextEpisode: null,
    broadcast: {
      dayOfWeek: 'Sunday',
      timeJST: '23:30',
      timezone: 'Asia/Tokyo',
      standardAirHour: 23,
      standardAirMinute: 30
    },
    seasons: [],
    episodes: [],
    relations: [],
    externalLinks: [],
    provenance: {
      source: 'anilist',
      externalId: '212888',
      retrievedAt: '2026-12-10T00:00:00.000Z',
      lastVerifiedAt: '2026-12-10T00:00:00.000Z',
      confidence: 'CONFIRMED'
    },
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    ...overrides
  };
}

describe('Airing Status Lifecycle & Stale Releasing Resolution', () => {
  const TEST_DB_PATH = path.resolve(process.cwd(), 'data/test_airing_status_db.json');

  beforeEach(() => {
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      dispatchEvent: vi.fn(),
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, val: string) => void store.set(key, val),
        removeItem: (key: string) => void store.delete(key)
      }
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
  });

  it('transitions RELEASING anime to FINISHED when the final announced episode broadcast has settled', () => {
    const finaleAirUnix = 1797172200;
    const nowUnix = finaleAirUnix + FINALE_SETTLE_GRACE_SEC + 300;
    const staleOvergeared = makeAnime({
      status: 'RELEASING',
      episodesAnnounced: 12,
      nextEpisode: {
        episodeNumber: 12,
        airingAtUnix: finaleAirUnix,
        certainty: 'CONFIRMED'
      }
    });

    const reconciled = reconcileAnimeAiringState(staleOvergeared, nowUnix);
    expect(reconciled.status).toBe('FINISHED');
    expect(reconciled.nextEpisode).toBeNull();
    expect(reconciled.episodesAiredCount).toBe(12);
    expect(reconciled.latestAiredEpisode).toBe(12);
  });

  it('keeps RELEASING status during the finale broadcast window (< 6h) and for mid-season / unannounced series', () => {
    const finaleAirUnix = 1797172200;
    // Only 30 minutes after Ep 12 scheduled airtime
    const duringWindow = makeAnime({
      status: 'RELEASING',
      episodesAnnounced: 12,
      nextEpisode: { episodeNumber: 12, airingAtUnix: finaleAirUnix, certainty: 'CONFIRMED' }
    });
    expect(reconcileAnimeAiringState(duringWindow, finaleAirUnix + 1800).status).toBe('RELEASING');

    // Mid-season episode (Ep 10 of 12) must NEVER auto-close as FINISHED
    const midSeason = makeAnime({
      status: 'RELEASING',
      episodesAnnounced: 12,
      nextEpisode: { episodeNumber: 10, airingAtUnix: finaleAirUnix - 86400 * 14, certainty: 'CONFIRMED' }
    });
    expect(reconcileAnimeAiringState(midSeason, finaleAirUnix).status).toBe('RELEASING');

    // Unannounced long-runner (One Piece / Shinja Zero) must NEVER auto-close as FINISHED
    const unannounced = makeAnime({
      status: 'RELEASING',
      episodesAnnounced: null,
      nextEpisode: { episodeNumber: 10, airingAtUnix: finaleAirUnix - 86400, certainty: 'CONFIRMED' }
    });
    expect(reconcileAnimeAiringState(unannounced, finaleAirUnix).status).toBe('RELEASING');
  });

  it('clears stale nextEpisode metadata on already FINISHED series', () => {
    const brokenFinished = makeAnime({
      status: 'FINISHED',
      episodesAnnounced: 12,
      episodesAiredCount: 11,
      nextEpisode: { episodeNumber: 12, airingAtUnix: 1797172200, certainty: 'CONFIRMED' }
    });

    const fixed = reconcileAnimeAiringState(brokenFinished);
    expect(fixed.status).toBe('FINISHED');
    expect(fixed.nextEpisode).toBeNull();
    expect(fixed.episodesAiredCount).toBe(12);
    expect(fixed.latestAiredEpisode).toBe(12);
  });

  it('flags finite-count RELEASING anime for bypassed refresh once overdue or stale', () => {
    const airUnix = 1797172200;
    const finiteOverdue = makeAnime({
      status: 'RELEASING',
      episodesAnnounced: 12,
      nextEpisode: { episodeNumber: 12, airingAtUnix: airUnix, certainty: 'CONFIRMED' },
      updatedAt: new Date((airUnix - 600) * 1000).toISOString()
    });

    const overdueDecision = needsAnimeMetadataRefresh(finiteOverdue, (airUnix + 120) * 1000);
    expect(overdueDecision).toEqual({
      refresh: true,
      bypassCache: true,
      reason: 'overdue'
    });

    // Recently checked (2 min ago) after air time waits out the 5-min cooldown
    const checkedRecently = makeAnime({
      ...finiteOverdue,
      updatedAt: new Date((airUnix + 180) * 1000).toISOString()
    });
    expect(needsAnimeMetadataRefresh(checkedRecently, (airUnix + 300) * 1000).refresh).toBe(false);

    // Concluded series does not require live refresh
    const finished = makeAnime({ status: 'FINISHED', nextEpisode: null });
    expect(needsAnimeMetadataRefresh(finished).refresh).toBe(false);
  });

  it('prefers fresher server metadata over stale RELEASING clientVault anime when merging newer client progress', () => {
    const oldClientAnime = makeAnime({
      status: 'RELEASING',
      nextEpisode: { episodeNumber: 12, airingAtUnix: 1797172200, certainty: 'CONFIRMED' },
      updatedAt: '2026-12-10T00:00:00.000Z'
    });
    const freshServerAnime = makeAnime({
      status: 'FINISHED',
      nextEpisode: null,
      episodesAiredCount: 12,
      latestAiredEpisode: 12,
      updatedAt: '2026-12-16T00:00:00.000Z'
    });

    writeClientLibrary([
      {
        id: 'track-1',
        userId: 'usr_1',
        animeId: 'al-212888',
        status: 'WATCHING',
        episodesWatched: 5,
        userScore: null,
        notes: '',
        startedAt: null,
        completedAt: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-16T12:00:00.000Z', // Client edited progress MORE recently than server tracking record
        anime: oldClientAnime
      }
    ]);

    const { merged } = mergeAndHealLibrary([
      {
        id: 'track-1',
        userId: 'usr_1',
        animeId: 'al-212888',
        status: 'WATCHING',
        episodesWatched: 4,
        userScore: null,
        notes: '',
        startedAt: null,
        completedAt: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-15T12:00:00.000Z',
        anime: freshServerAnime
      }
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0].episodesWatched).toBe(5);
    expect(merged[0].anime?.status).toBe('FINISHED');
    expect(merged[0].anime?.nextEpisode).toBeNull();
    expect(pickFresherAnimeMetadata(freshServerAnime, oldClientAnime)?.status).toBe('FINISHED');
  });

  it('refreshes overdue finite-count RELEASING library entries via ProviderAggregator and persists FINISHED state', async () => {
    const db = new AnimeDatabase(TEST_DB_PATH);
    const staleOvergeared = makeAnime({
      status: 'RELEASING',
      episodesAnnounced: 12,
      nextEpisode: { episodeNumber: 12, airingAtUnix: 1797172200, certainty: 'CONFIRMED' },
      updatedAt: '2026-12-10T00:00:00.000Z'
    });
    db.anime.upsert(staleOvergeared);
    // Simulate older DB updatedAt predating the final episode
    const stored = db.anime.get('al-212888')!;
    stored.updatedAt = '2026-12-10T00:00:00.000Z';

    db.library.upsert({
      id: 'track-overgeared',
      userId: 'usr_lib_test',
      animeId: 'al-212888',
      status: 'WATCHING',
      episodesWatched: 0,
      userScore: null,
      notes: '',
      startedAt: null,
      completedAt: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z'
    });

    const spy = vi.spyOn(ProviderAggregator.prototype, 'getById').mockResolvedValue(
      makeAnime({
        status: 'FINISHED',
        episodesAnnounced: 12,
        episodesAiredCount: 12,
        latestAiredEpisode: 12,
        nextEpisode: null,
        updatedAt: '2026-12-16T12:00:00.000Z'
      })
    );

    const { records, refreshedCount } = await refreshStaleLibraryAnime(db, 'usr_lib_test');
    expect(spy).toHaveBeenCalledWith('al-212888', true);
    expect(refreshedCount).toBe(1);
    expect(records[0].anime?.status).toBe('FINISHED');
    expect(records[0].anime?.nextEpisode).toBeNull();
    expect(db.anime.get('al-212888')?.status).toBe('FINISHED');

    // Also emits a deduplicated SERIES_FINISHED notification for the tracker
    const notifs = db.notifications.list('usr_lib_test');
    expect(notifs.some((n) => n.type === 'SERIES_FINISHED' && n.animeId === 'al-212888')).toBe(true);
    expect(isAnimeCompletelyAired(records[0].anime)).toBe(true);
  });

  it('identifies completely aired anime accurately via isAnimeCompletelyAired', () => {
    const finaleAirUnix = 1797172200;
    expect(isAnimeCompletelyAired(null)).toBe(false);
    expect(
      isAnimeCompletelyAired(
        makeAnime({
          status: 'RELEASING',
          episodesAnnounced: 12,
          nextEpisode: { episodeNumber: 12, airingAtUnix: finaleAirUnix, certainty: 'CONFIRMED' }
        }),
        finaleAirUnix + FINALE_SETTLE_GRACE_SEC + 60
      )
    ).toBe(true);
    expect(
      isAnimeCompletelyAired(
        makeAnime({
          status: 'RELEASING',
          episodesAnnounced: 12,
          nextEpisode: { episodeNumber: 8, airingAtUnix: finaleAirUnix, certainty: 'CONFIRMED' }
        }),
        finaleAirUnix
      )
    ).toBe(false);
    expect(isAnimeCompletelyAired(makeAnime({ status: 'FINISHED', nextEpisode: null }))).toBe(true);
    expect(isAnimeCompletelyAired(makeAnime({ status: 'CANCELLED', nextEpisode: null }))).toBe(false);
  });

  it('detects announced or airing direct sequels via findUpcomingSequel', () => {
    expect(findUpcomingSequel(null)).toBeNull();
    expect(
      findUpcomingSequel(
        makeAnime({
          status: 'FINISHED',
          relations: [
            { id: 'al-1', relationType: 'PREQUEL', title: 'S0', format: 'TV', status: 'FINISHED' },
            { id: 'al-2', relationType: 'SEQUEL', title: 'S2', format: 'TV', status: 'FINISHED' }
          ]
        })
      )
    ).toBeNull();
    const found = findUpcomingSequel(
      makeAnime({
        status: 'FINISHED',
        relations: [
          { id: 'al-3', relationType: 'SEQUEL', title: 'Overgeared Season 2', format: 'TV', status: 'NOT_YET_RELEASED' }
        ]
      })
    );
    expect(found?.id).toBe('al-3');
    expect(found?.title).toBe('Overgeared Season 2');
  });
});
