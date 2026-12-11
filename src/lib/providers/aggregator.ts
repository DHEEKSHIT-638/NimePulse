import { AnimeRelation, AnimeWork, EpisodeItem } from '../types/anime';
import { AniListProvider } from './anilist';
import { KitsuProvider } from './kitsu';
import { MOCK_ANIME_CATALOG } from './mockCatalog';
import { enrichEnglishTitle, enrichMissingEnglishTitles } from './titleEnricher';
import { reconcileEpisodes } from '../domain/episodeReconciler';
import { matchesFuzzyAnimeFilter, rankSearchResults } from '../domain/searchMatcher';
import { formatErrorSummary, isProviderInCooldown } from './fetchWithTimeout';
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
      if (results.length > 0) return enrichMissingEnglishTitles(results, 3);
    } catch (err) {
      console.warn(`[ProviderAggregator] AniList search failed: ${formatErrorSummary(err)}`);
    }

    if (!isProviderInCooldown('kitsu')) {
      try {
        // 2. Secondary: Kitsu fallback
        const kitsuResults = await this.kitsu.search(options);
        if (kitsuResults.length > 0) return kitsuResults;
      } catch (err) {
        console.warn(`[ProviderAggregator] Kitsu fallback unavailable, using local catalog (${formatErrorSummary(err)})`);
      }
    }

    // 3. Fallback: Local offline mock catalog
    return this.searchMockCatalog(options.query);
  }

  /**
   * Queries primary AniList provider directly for fuzzy candidate expansion
   * without pulling unrelated Kitsu synopsis matches.
   */
  public async searchPrimaryCatalog(options: ProviderSearchOptions): Promise<AnimeWork[]> {
    if (this.options.offlineFallbackOnly) {
      return this.searchMockCatalog(options.query);
    }
    try {
      const results = await this.anilist.search(options);
      if (results.length > 0) return enrichMissingEnglishTitles(results, 3);
    } catch (err) {
      console.warn(`[ProviderAggregator] Primary expansion search failed: ${formatErrorSummary(err)}`);
    }
    return [];
  }

  public async getById(id: string, bypassCache: boolean = false): Promise<AnimeWork | null> {
    if (this.options.offlineFallbackOnly) {
      return MOCK_ANIME_CATALOG.find((a) => a.id === id) || null;
    }

    // 1. Always fetch live upstream data first so cover/banner/schedule stay accurate
    try {
      if (id.startsWith('al-') || !id.startsWith('kt-')) {
        const item = await this.anilist.getById(id, bypassCache);
        if (item) {
          return enrichEnglishTitle(item, { allowRemoteLookup: true });
        }
      }
    } catch (err) {
      console.warn('[ProviderAggregator] AniList getById failed:', err);
    }

    try {
      if (id.startsWith('kt-')) {
        const kitsuItem = await this.kitsu.getById(id);
        if (kitsuItem) return kitsuItem;
      }
    } catch (err) {
      console.warn('[ProviderAggregator] Kitsu getById failed:', err);
    }

    // 2. Offline fallback to mock catalog if upstream failed
    return MOCK_ANIME_CATALOG.find((a) => a.id === id) || null;
  }

  public async getFranchiseRelations(
    id: string,
    bypassCache: boolean = false
  ): Promise<AnimeRelation[]> {
    if (!this.options.offlineFallbackOnly) {
      try {
        if (id.startsWith('al-') || !id.startsWith('kt-')) {
          const liveRelations = await this.anilist.getFranchiseRelations(id, bypassCache);
          if (liveRelations.length > 0) {
            return liveRelations;
          }
        }
      } catch (err) {
        console.warn('[ProviderAggregator] getFranchiseRelations failed:', err);
      }
    }

    const mock = MOCK_ANIME_CATALOG.find((a) => a.id === id);
    return mock ? mock.relations : [];
  }

  public async getEpisodes(
    animeId: string,
    bypassCache: boolean = false,
    knownAnime?: AnimeWork
  ): Promise<EpisodeItem[]> {
    if (this.options.offlineFallbackOnly) {
      const mock = knownAnime || MOCK_ANIME_CATALOG.find((a) => a.id === animeId);
      return mock ? reconcileEpisodes(mock, mock.episodes || []) : [];
    }

    let animeMeta: AnimeWork | null = knownAnime || null;
    if (!animeMeta) {
      try {
        animeMeta = await this.getById(animeId, bypassCache);
      } catch {
        // ignore; try getEpisodes directly
      }
    }

    let liveEpisodes: EpisodeItem[] = [];
    try {
      liveEpisodes = await this.anilist.getEpisodes(animeId, bypassCache);
    } catch (err) {
      console.warn('[ProviderAggregator] Failed to fetch episodes from AniList:', err);
    }

    if (animeMeta) {
      return reconcileEpisodes(animeMeta, [...(animeMeta.episodes || []), ...liveEpisodes]);
    }

    if (liveEpisodes.length > 0) return liveEpisodes;

    const mock = MOCK_ANIME_CATALOG.find((a) => a.id === animeId);
    return mock ? reconcileEpisodes(mock, mock.episodes) : [];
  }

  public async getWeeklySchedule(options: ProviderScheduleOptions): Promise<AnimeWork[]> {
    if (this.options.offlineFallbackOnly) {
      return MOCK_ANIME_CATALOG.filter((a) => a.nextEpisode?.airingAtUnix);
    }

    try {
      const liveSchedule = await this.anilist.getAiringSchedule(options);
      if (liveSchedule.length > 0) return enrichMissingEnglishTitles(liveSchedule, 4);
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
      if (liveSeasonal.length > 0) return enrichMissingEnglishTitles(liveSeasonal, 3);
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
      if (results.length > 0) return enrichMissingEnglishTitles(results, 4);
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
    const matched = MOCK_ANIME_CATALOG.filter((a) => matchesFuzzyAnimeFilter(a, q));
    return rankSearchResults(matched, q);
  }
}

let aggregatorInstance: ProviderAggregator | null = null;

export function getProviderAggregator(): ProviderAggregator {
  if (!aggregatorInstance) {
    aggregatorInstance = new ProviderAggregator();
  }
  return aggregatorInstance;
}
