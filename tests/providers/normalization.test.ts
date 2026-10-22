import { describe, it, expect, vi } from 'vitest';
import { normalizeAniListMedia } from '@/lib/providers/anilist';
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
});
