import { AnimeWork, EpisodeItem } from '../types/anime';
import { AniListProvider } from './anilist';
import { KitsuProvider } from './kitsu';
import { MOCK_ANIME_CATALOG } from './mockCatalog';
import { ProviderExploreOptions, ProviderScheduleOptions, ProviderSearchOptions } from './types';

export interface AggregatorOptions {
  offlineFallbackOnly?: boolean;
}

export class ProviderAggregator {
  private anilist: AniListProvider;
  private kitsu: KitsuProvider;
  private options: AggregatorOptions;

  constructor(options: AggregatorOptions = {}) {
    this.anilist = new AniListProvider();
    this.kitsu = new KitsuProvider();
    this.options = options;
  }

  public async search(options: ProviderSearchOptions): Promise<AnimeWork[]> {
    if (this.options.offlineFallbackOnly) {
      return this.searchMockCatalog(options.query);
    }

    try {
      // 1. Primary: AniList
      const results = await this.anilist.search(options);
      if (results.length > 0) return results;
    } catch (err) {
      console.warn('[ProviderAggregator] AniList search failed, trying Kitsu fallback:', err);
    }

    try {
      // 2. Secondary: Kitsu
      const kitsuResults = await this.kitsu.search(options);
      if (kitsuResults.length > 0) return kitsuResults;
    } catch (err) {
      console.warn('[ProviderAggregator] Kitsu fallback failed, trying local catalog:', err);
    }

    // 3. Fallback: Local offline mock catalog
    return this.searchMockCatalog(options.query);
  }

  public async getById(id: string): Promise<AnimeWork | null> {
    if (this.options.offlineFallbackOnly) {
      return MOCK_ANIME_CATALOG.find((a) => a.id === id) || null;
    }

    // Check mock catalog first if it matches
    const mockMatch = MOCK_ANIME_CATALOG.find((a) => a.id === id);
    if (mockMatch) return mockMatch;

    try {
      if (id.startsWith('al-') || !id.startsWith('kt-')) {
        const item = await this.anilist.getById(id);
        if (item) return item;
      }
    } catch (err) {
      console.warn('[ProviderAggregator] AniList getById failed:', err);
    }

    try {
      if (id.startsWith('kt-')) {
        return await this.kitsu.getById(id);
      }
    } catch (err) {
      console.warn('[ProviderAggregator] Kitsu getById failed:', err);
    }

    return null;
  }

  public async getEpisodes(animeId: string): Promise<EpisodeItem[]> {
    const mock = MOCK_ANIME_CATALOG.find((a) => a.id === animeId);
    if (mock && mock.episodes.length > 0) {
      return mock.episodes;
    }

    if (this.options.offlineFallbackOnly) {
      return [];
    }

    try {
      return await this.anilist.getEpisodes(animeId);
    } catch (err) {
      console.warn('[ProviderAggregator] Failed to fetch episodes from AniList:', err);
      return [];
    }
  }

  public async getWeeklySchedule(options: ProviderScheduleOptions): Promise<AnimeWork[]> {
    if (this.options.offlineFallbackOnly) {
      return MOCK_ANIME_CATALOG.filter((a) => a.nextEpisode?.airingAtUnix);
    }

    try {
      const liveSchedule = await this.anilist.getAiringSchedule(options);
      if (liveSchedule.length > 0) return liveSchedule;
    } catch (err) {
      console.warn('[ProviderAggregator] Live schedule failed, falling back to mock catalog:', err);
    }

    return MOCK_ANIME_CATALOG.filter((a) => a.nextEpisode?.airingAtUnix);
  }

  public async getSeasonal(season: string, year: number): Promise<AnimeWork[]> {
    if (this.options.offlineFallbackOnly) {
      return MOCK_ANIME_CATALOG;
    }

    try {
      const liveSeasonal = await this.anilist.getSeasonal(season, year);
      if (liveSeasonal.length > 0) return liveSeasonal;
    } catch (err) {
      console.warn('[ProviderAggregator] Seasonal query failed, using offline catalog:', err);
    }

    return MOCK_ANIME_CATALOG;
  }

  public async getExplore(options: ProviderExploreOptions): Promise<AnimeWork[]> {
    if (this.options.offlineFallbackOnly) {
      return this.filterMockCatalog(options);
    }

    try {
      const results = await this.anilist.getExplore(options);
      if (results.length > 0) return results;
    } catch (err) {
      console.warn('[ProviderAggregator] AniList explore failed, falling back to mock catalog:', err);
    }

    return this.filterMockCatalog(options);
  }

  private filterMockCatalog(options: ProviderExploreOptions): AnimeWork[] {
    let list = [...MOCK_ANIME_CATALOG];
    if (options.category === 'airing_now') {
      list = list.filter((a) => a.status === 'RELEASING');
    } else if (options.category === 'upcoming') {
      list = list.filter((a) => a.status === 'NOT_YET_RELEASED');
    }
    if (options.genre && options.genre !== 'ALL') {
      list = list.filter((a) => a.genres.includes(options.genre!));
    }
    if (options.format && options.format !== 'ALL') {
      list = list.filter((a) => a.format === options.format);
    }
    return list;
  }

  private searchMockCatalog(query: string): AnimeWork[] {
    const q = query.toLowerCase().trim();
    if (!q) return MOCK_ANIME_CATALOG;
    return MOCK_ANIME_CATALOG.filter(
      (a) =>
        a.canonicalTitle.toLowerCase().includes(q) ||
        a.titles.romaji.toLowerCase().includes(q) ||
        (a.titles.english && a.titles.english.toLowerCase().includes(q)) ||
        (a.titles.native && a.titles.native.includes(q)) ||
        a.titles.synonyms.some((s) => s.toLowerCase().includes(q))
    );
  }
}

let aggregatorInstance: ProviderAggregator | null = null;

export function getProviderAggregator(): ProviderAggregator {
  if (!aggregatorInstance) {
    aggregatorInstance = new ProviderAggregator();
  }
  return aggregatorInstance;
}
