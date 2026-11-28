import { describe, it, expect } from 'vitest';
import { isIncompleteEpisodeList, reconcileEpisodes } from '@/lib/domain/episodeReconciler';
import { AnimeWork, EpisodeItem } from '@/lib/types/anime';

const baseAnime: Pick<
  AnimeWork,
  'id' | 'status' | 'episodesAnnounced' | 'latestAiredEpisode' | 'nextEpisode' | 'provenance'
> = {
  id: 'al-195516',
  status: 'RELEASING',
  episodesAnnounced: 12,
  latestAiredEpisode: 8,
  nextEpisode: {
    episodeNumber: 9,
    airingAtUnix: 1795788000,
    certainty: 'CONFIRMED'
  },
  provenance: {
    source: 'anilist',
    externalId: '195516',
    retrievedAt: '2026-11-25T00:00:00.000Z',
    lastVerifiedAt: '2026-11-25T00:00:00.000Z',
    confidence: 'CONFIRMED'
  }
};

describe('episodeReconciler', () => {
  it('flags stale mock episodes and incomplete episode counts', () => {
    const staleMock: EpisodeItem[] = [1, 2, 3, 4, 5].map((n) => ({
      id: `ep-195516-${n}`,
      animeId: 'al-195516',
      episodeNumber: n,
      title: `Mock Ep ${n}`,
      airDateUtc: null,
      airingAtUnix: null,
      isAired: true,
      isSpecial: false,
      provenance: {
        source: 'anilist',
        externalId: `ep${n}`,
        retrievedAt: '2026-11-01T00:00:00.000Z',
        lastVerifiedAt: '2026-11-01T00:00:00.000Z',
        confidence: 'CONFIRMED'
      }
    }));

    expect(isIncompleteEpisodeList(staleMock, baseAnime)).toBe(true);
    expect(
      isIncompleteEpisodeList([], { episodesAnnounced: 24, nextEpisode: null, status: 'FINISHED' })
    ).toBe(true);
  });

  it('fills all announced episodes 1..12 with honest Aired vs Yet to Air states', () => {
    const partial: EpisodeItem[] = [1, 2, 3, 4, 5].map((n) => ({
      id: `ep-195516-${n}`,
      animeId: 'al-195516',
      episodeNumber: n,
      title: `Episode ${n}`,
      airDateUtc: null,
      airingAtUnix: 1790949600 + (n - 1) * 604800,
      isAired: true,
      isSpecial: false,
      provenance: {
        source: 'anilist',
        externalId: `real-${n}`,
        retrievedAt: '2026-11-25T00:00:00.000Z',
        lastVerifiedAt: '2026-11-25T00:00:00.000Z',
        confidence: 'CONFIRMED'
      }
    }));

    const reconciled = reconcileEpisodes(baseAnime, partial, undefined, 1795690000);
    expect(reconciled).toHaveLength(12);
    expect(reconciled.slice(0, 8).every((e) => e.isAired)).toBe(true);
    expect(reconciled[8].episodeNumber).toBe(9);
    expect(reconciled[8].isAired).toBe(false);
    expect(reconciled[8].airingAtUnix).toBe(1795788000);
    expect(reconciled.slice(9).every((e) => !e.isAired)).toBe(true);
  });

  it('populates full episode list as Aired for FINISHED anime with 0 airingSchedule rows', () => {
    const finished: typeof baseAnime = {
      ...baseAnime,
      id: 'al-161645',
      status: 'FINISHED',
      episodesAnnounced: 24,
      latestAiredEpisode: 24,
      nextEpisode: null
    };

    const titles = new Map<number, string>([[1, 'Maomao']]);
    const reconciled = reconcileEpisodes(finished, [], titles);
    expect(reconciled).toHaveLength(24);
    expect(reconciled[0].title).toBe('Maomao');
    expect(reconciled.every((e) => e.isAired)).toBe(true);
  });
});
