import { describe, it, expect, vi, afterEach } from 'vitest';
import { AniListProvider, normalizeAniListMedia } from '@/lib/providers/anilist';
import { ProviderAggregator } from '@/lib/providers/aggregator';
import { MOCK_ANIME_CATALOG } from '@/lib/providers/mockCatalog';

describe('Anime Provider Normalization & Aggregator', () => {
  it('normalizes AniList media with announced episode count and next episode', () => {
    const rawAniList = {
      id: 195516,
      idMal: 59000,
      title: {
        romaji: 'Kusuriya no Hitorigoto 3rd Season',
        english: 'The Apothecary Diaries Season 3',
        native: '薬屋のひとりごと 第3期'
      },
      synonyms: ['Apothecary Diaries 3'],
      format: 'TV',
      status: 'RELEASING',
      description: 'Maomao returns to investigate palace secrets.',
      episodes: 12,
      coverImage: {
        extraLarge: 'https://s4.anilist.co/cover_xl.jpg',
        large: 'https://s4.anilist.co/cover_l.jpg',
        medium: 'https://s4.anilist.co/cover_m.jpg',
        color: '#6366f1'
      },
      bannerImage: 'https://s4.anilist.co/banner.jpg',
      genres: ['Mystery', 'Drama'],
      studios: {
        nodes: [{ name: 'TOHO animation STUDIO' }]
      },
      nextAiringEpisode: {
        episode: 4,
        airingAt: 1792764000,
        timeUntilAiring: 3600
      },
      airingSchedule: {
        nodes: [
          { episode: 1, airingAt: 1792500000 },
          { episode: 2, airingAt: 1792586400 },
          { episode: 3, airingAt: 1792672800 },
          { episode: 4, airingAt: 1792764000 }
        ]
      },
      relations: {
        edges: [
          {
            relationType: 'PREQUEL',
            node: {
              id: 170553,
              title: { romaji: 'Kusuriya no Hitorigoto 2nd Season' },
              format: 'TV',
              status: 'FINISHED'
            }
          }
        ]
      },
      externalLinks: [
        { site: 'Crunchyroll', url: 'https://crunchyroll.com/series/apothecary' }
      ]
    };

    const normalized = normalizeAniListMedia(rawAniList);

    expect(normalized.id).toBe('al-195516');
    expect(normalized.canonicalTitle).toBe('The Apothecary Diaries Season 3');
    expect(normalized.titles.romaji).toBe('Kusuriya no Hitorigoto 3rd Season');
    expect(normalized.episodesAnnounced).toBe(12);
    expect(normalized.episodeCountCertainty).toBe('CONFIRMED');
    expect(normalized.nextEpisode?.episodeNumber).toBe(4);
    expect(normalized.nextEpisode?.airingAtUnix).toBe(1792764000);
    expect(normalized.relations.length).toBe(1);
    expect(normalized.relations[0].relationType).toBe('PREQUEL');
    expect(normalized.studios).toContain('TOHO animation STUDIO');
  });

  it('normalizes unannounced episode count as null with UNANNOUNCED certainty (no manufactured certainty)', () => {
    const unannouncedAniList = {
      id: 21,
      title: { romaji: 'ONE PIECE', english: 'ONE PIECE', native: 'ONE PIECE' },
      synonyms: [],
      format: 'TV',
      status: 'RELEASING',
      description: 'The journey to find the One Piece.',
      episodes: null, // Unannounced total
      coverImage: { large: 'https://s4.anilist.co/op.jpg' },
      bannerImage: null,
      genres: ['Action', 'Adventure'],
      studios: { nodes: [{ name: 'Toei Animation' }] },
      nextAiringEpisode: {
        episode: 1181,
        airingAt: 1798985760,
        timeUntilAiring: 500000
      },
      relations: { edges: [] },
      externalLinks: []
    };

    const normalized = normalizeAniListMedia(unannouncedAniList);

    // Rule check: Never infer 12 or 24 or guess total episodes!
    expect(normalized.episodesAnnounced).toBeNull();
    expect(normalized.episodeCountCertainty).toBe('UNANNOUNCED');
    expect(normalized.nextEpisode?.episodeNumber).toBe(1181);
  });

  it('aggregates search results and falls back to offline catalog if upstream fails', async () => {
    const aggregator = new ProviderAggregator({
      offlineFallbackOnly: true // Force fallback test
    });

    const results = await aggregator.search({ query: 'Frieren' });
    expect(results.length).toBeGreaterThan(0);
    const frieren = results.find((r) => r.canonicalTitle.includes('Frieren'));
    expect(frieren).toBeDefined();
    expect(frieren?.format).toBe('TV');
  });

  it('provides rich offline mock catalog covering diverse states', () => {
    expect(MOCK_ANIME_CATALOG.length).toBeGreaterThanOrEqual(6);

    const releasing = MOCK_ANIME_CATALOG.find((a) => a.status === 'RELEASING');
    expect(releasing).toBeDefined();
    expect(releasing?.nextEpisode).toBeDefined();

    const unannounced = MOCK_ANIME_CATALOG.find((a) => a.episodesAnnounced === null);
    expect(unannounced).toBeDefined();
    expect(unannounced?.episodeCountCertainty).toBe('UNANNOUNCED');

    const finished = MOCK_ANIME_CATALOG.find((a) => a.status === 'FINISHED');
    expect(finished).toBeDefined();
  });

  it('filters out MANGA/NOVEL relations while preserving anime metadata', () => {
    const raw = {
      id: 161645,
      title: { romaji: 'Kusuriya no Hitorigoto', english: 'The Apothecary Diaries' },
      format: 'TV',
      status: 'FINISHED',
      relations: {
        edges: [
          {
            relationType: 'ADAPTATION',
            node: { id: 99026, type: 'MANGA', format: 'NOVEL', status: 'RELEASING', title: { romaji: 'Novel' } }
          },
          {
            relationType: 'SEQUEL',
            node: {
              id: 176301,
              type: 'ANIME',
              format: 'TV',
              status: 'FINISHED',
              seasonYear: 2025,
              episodes: 24,
              title: { romaji: 'Kusuriya 2nd', english: 'The Apothecary Diaries Season 2' }
            }
          }
        ]
      }
    };

    const normalized = normalizeAniListMedia(raw);
    expect(normalized.relations).toHaveLength(1);
    expect(normalized.relations[0].id).toBe('al-176301');
    expect(normalized.relations[0].seasonYear).toBe(2025);
    expect(normalized.relations[0].episodes).toBe(24);
  });

  it('paginates all weekly schedule pages beyond page 2', async () => {
    const fetchMock = vi.fn(async (_url: any, init: any) => {
      const body = JSON.parse(init.body);
      const page = body.variables.page;
      const payloads: Record<number, any> = {
        1: {
          data: {
            Page: {
              pageInfo: { hasNextPage: true },
              airingSchedules: [
                { id: 1, episode: 1, airingAt: 1795600000, media: { id: 101, title: { romaji: 'Day 1 Show' }, format: 'TV', status: 'RELEASING' } }
              ]
            }
          }
        },
        2: {
          data: {
            Page: {
              pageInfo: { hasNextPage: true },
              airingSchedules: [
                { id: 2, episode: 2, airingAt: 1795700000, media: { id: 102, title: { romaji: 'Day 4 Show' }, format: 'TV', status: 'RELEASING' } }
              ]
            }
          }
        },
        3: {
          data: {
            Page: {
              pageInfo: { hasNextPage: false },
              airingSchedules: [
                { id: 3, episode: 3, airingAt: 1796100000, media: { id: 103, title: { romaji: 'Day 7 Show' }, format: 'TV', status: 'RELEASING' } }
              ]
            }
          }
        }
      };
      return new Response(JSON.stringify(payloads[page]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    });

    vi.stubGlobal('fetch', fetchMock);
    try {
      const provider = new AniListProvider();
      const results = await provider.getAiringSchedule({
        startUnix: 1795550000,
        endUnix: 1796150000,
        bypassCache: true
      });
      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect(results.map((r) => r.id)).toEqual(['al-101', 'al-102', 'al-103']);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('derives seasonal episode totals from contiguous 1..N airingSchedule when top-level episodes is null', () => {
    const blackCloverS2 = {
      id: 195604,
      title: { romaji: 'Black Clover 2nd Season', english: 'Black Clover Season 2' },
      format: 'TV',
      status: 'RELEASING',
      episodes: null,
      nextAiringEpisode: { episode: 9, airingAt: 1795874400 },
      airingSchedule: {
        nodes: Array.from({ length: 12 }, (_, idx) => ({
          id: 900 + idx,
          episode: idx + 1,
          airingAt: 1791036000 + idx * 604800
        }))
      }
    };

    const normalized = normalizeAniListMedia(blackCloverS2);
    expect(normalized.episodesAnnounced).toBe(12);
    expect(normalized.episodeCountCertainty).toBe('REPORTED');
    expect(normalized.episodes).toHaveLength(12);
  });

  it('keeps long-runners with partial high-number schedules as UNANNOUNCED', () => {
    const longRunner = {
      id: 235,
      title: { romaji: 'Meitantei Conan', english: 'Detective Conan' },
      format: 'TV',
      status: 'RELEASING',
      episodes: null,
      nextAiringEpisode: { episode: 1222, airingAt: 1795874400 },
      airingSchedule: {
        nodes: Array.from({ length: 25 }, (_, idx) => ({
          id: 100 + idx,
          episode: 1067 + idx,
          airingAt: 1790000000 + idx * 604800
        }))
      }
    };

    const normalized = normalizeAniListMedia(longRunner);
    expect(normalized.episodesAnnounced).toBeNull();
    expect(normalized.episodeCountCertainty).toBe('UNANNOUNCED');
  });
});
