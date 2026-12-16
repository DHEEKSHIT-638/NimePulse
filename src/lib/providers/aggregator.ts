import { AnimeRelation, AnimeWork, EpisodeItem } from '../types/anime';
import { AniListProvider } from './anilist';
import { KitsuProvider } from './kitsu';
import { MOCK_ANIME_CATALOG } from './mockCatalog';
import { enrichEnglishTitle, enrichMissingEnglishTitles } from './titleEnricher';
import { reconcileEpisodes } from '../domain/episodeReconciler';
import { needsAnimeMetadataRefresh, reconcileAnimeAiringState } from '../domain/airingStatus';
import { matchesFuzzyAnimeFilter, rankSearchResults } from '../domain/searchMatcher';
import { formatErrorSummary, isProviderInCooldown } from './fetchWithTimeout';
import { getOrFetchShared } from '../cache/redisCache';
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
      return this.searchMockCatalog(options.query).map((a) => reconcileAnimeAiringState(a));
    }

    try {
      // 1. Primary: AniList (instant local synonym enrichment only; never block search on secondary HTTP lookups)
      const results = await this.anilist.search(options);
      if (results.length > 0) {
        return (await enrichMissingEnglishTitles(results, 0)).map((a) => reconcileAnimeAiringState(a));
      }
    } catch (err) {
      console.warn(`[ProviderAggregator] AniList search failed: ${formatErrorSummary(err)}`);
    }

    if (!isProviderInCooldown('kitsu')) {
      try {
        // 2. Secondary: Kitsu fallback
        const kitsuResults = await this.kitsu.search(options);
        if (kitsuResults.length > 0) return kitsuResults.map((a) => reconcileAnimeAiringState(a));
      } catch (err) {
        console.warn(`[ProviderAggregator] Kitsu fallback unavailable, using local catalog (${formatErrorSummary(err)})`);
      }
    }

    // 3. Fallback: Local offline mock catalog
    return this.searchMockCatalog(options.query).map((a) => reconcileAnimeAiringState(a));
  }

  /**
   * Queries primary AniList provider directly for fuzzy candidate expansion
   * without pulling unrelated Kitsu synopsis matches.
   */
  public async searchPrimaryCatalog(options: ProviderSearchOptions): Promise<AnimeWork[]> {
    if (this.options.offlineFallbackOnly) {
      return this.searchMockCatalog(options.query).map((a) => reconcileAnimeAiringState(a));
    }
    try {
      const results = await this.anilist.search(options);
      if (results.length > 0) {
        return (await enrichMissingEnglishTitles(results, 0)).map((a) => reconcileAnimeAiringState(a));
      }
    } catch (err) {
      console.warn(`[ProviderAggregator] Primary expansion search failed: ${formatErrorSummary(err)}`);
    }
    return [];
  }

  public async getById(id: string, bypassCache: boolean = false): Promise<AnimeWork | null> {
    if (this.options.offlineFallbackOnly) {
      const mock = MOCK_ANIME_CATALOG.find((a) => a.id === id) || null;
      return mock ? reconcileAnimeAiringState(mock) : null;
    }

    const result = await getOrFetchShared<AnimeWork | null>(
      `v1:anime:${id}`,
      1800,
      7200,
      async () => {
        try {
          if (id.startsWith('al-') || !id.startsWith('kt-')) {
            const item = await this.anilist.getById(id, true);
            if (item) {
              return reconcileAnimeAiringState(
                await enrichEnglishTitle(item, { allowRemoteLookup: true })
              );
            }
          }
        } catch (err) {
          console.warn('[ProviderAggregator] AniList getById failed:', err);
        }

        try {
          if (id.startsWith('kt-')) {
            const kitsuItem = await this.kitsu.getById(id);
            if (kitsuItem) return reconcileAnimeAiringState(kitsuItem);
          }
        } catch (err) {
          console.warn('[ProviderAggregator] Kitsu getById failed:', err);
        }

        const mock = MOCK_ANIME_CATALOG.find((a) => a.id === id) || null;
        return mock ? reconcileAnimeAiringState(mock) : null;
      },
      { bypassCache }
    );

    if (!result) return null;
    const reconciled = reconcileAnimeAiringState(result);

    // If a cached L1/Redis entry still holds an overdue active broadcast, bypass cache once to fetch current status
    if (!bypassCache && needsAnimeMetadataRefresh(reconciled).bypassCache) {
      return this.getById(id, true);
    }

    return reconciled;
  }

  public async getFranchiseRelations(
    id: string,
    bypassCache: boolean = false
  ): Promise<AnimeRelation[]> {
    if (this.options.offlineFallbackOnly) {
      const mock = MOCK_ANIME_CATALOG.find((a) => a.id === id);
      return mock ? mock.relations : [];
    }

    return getOrFetchShared<AnimeRelation[]>(
      `v1:relations:${id}`,
      3600,
      86400,
      async () => {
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

        const mock = MOCK_ANIME_CATALOG.find((a) => a.id === id);
        return mock ? mock.relations : [];
      },
      { bypassCache, shouldCache: (val) => val.length > 0 }
    );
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

    return getOrFetchShared<EpisodeItem[]>(
      `v1:episodes:${animeId}`,
      600,
      3600,
      async () => {
        const [animeMeta, liveEpisodes] = await Promise.all([
          knownAnime
            ? Promise.resolve(knownAnime)
            : this.getById(animeId, bypassCache).catch(() => null),
          this.anilist.getEpisodes(animeId, bypassCache).catch((err) => {
            console.warn('[ProviderAggregator] Failed to fetch episodes from AniList:', err);
            return [] as EpisodeItem[];
          })
        ]);

        if (animeMeta) {
          return reconcileEpisodes(animeMeta, [...(animeMeta.episodes || []), ...liveEpisodes]);
        }

        if (liveEpisodes.length > 0) return liveEpisodes;

        const mock = MOCK_ANIME_CATALOG.find((a) => a.id === animeId);
        return mock ? reconcileEpisodes(mock, mock.episodes) : [];
      },
      { bypassCache, shouldCache: (val) => val.length > 0 }
    );
  }

  public async getWeeklySchedule(options: ProviderScheduleOptions): Promise<AnimeWork[]> {
    if (this.options.offlineFallbackOnly) {
      return MOCK_ANIME_CATALOG.map((a) => reconcileAnimeAiringState(a)).filter((a) => a.nextEpisode?.airingAtUnix);
    }

    const bucketStart = Math.floor(options.startUnix / 900);
    const bucketEnd = Math.floor(options.endUnix / 900);

    const list = await getOrFetchShared<AnimeWork[]>(
      `v1:sched:${bucketStart}:${bucketEnd}`,
      300,
      1800,
      async () => {
        try {
          const liveSchedule = await this.anilist.getAiringSchedule(options);
          if (liveSchedule.length > 0) return enrichMissingEnglishTitles(liveSchedule, 0);
        } catch (err) {
          console.warn('[ProviderAggregator] Live schedule failed, falling back to mock catalog:', err);
        }

        return MOCK_ANIME_CATALOG.filter((a) => a.nextEpisode?.airingAtUnix);
      },
      { bypassCache: Boolean(options.bypassCache), shouldCache: (val) => val.length > 0 }
    );
    return list.map((a) => reconcileAnimeAiringState(a));
  }

  public async getSeasonal(season: string, year: number): Promise<AnimeWork[]> {
    if (this.options.offlineFallbackOnly) {
      return MOCK_ANIME_CATALOG.map((a) => reconcileAnimeAiringState(a));
    }

    const list = await getOrFetchShared<AnimeWork[]>(
      `v1:seasonal:${season.toUpperCase()}:${year}`,
      900,
      3600,
      async () => {
        try {
          const liveSeasonal = await this.anilist.getSeasonal(season, year);
          if (liveSeasonal.length > 0) return enrichMissingEnglishTitles(liveSeasonal, 0);
        } catch (err) {
          console.warn('[ProviderAggregator] Seasonal query failed, using offline catalog:', err);
        }

        return MOCK_ANIME_CATALOG;
      },
      { shouldCache: (val) => val.length > 0 }
    );
    return list.map((a) => reconcileAnimeAiringState(a));
  }

  public async getExplore(options: ProviderExploreOptions): Promise<AnimeWork[]> {
    if (this.options.offlineFallbackOnly) {
      return this.filterMockCatalog(options).map((a) => reconcileAnimeAiringState(a));
    }

    const key = `v1:explore:${options.category}:${options.genre || 'ALL'}:${options.format || 'ALL'}:${options.season || 'ALL'}:${options.seasonYear || 'ALL'}:${options.page || 1}:${options.limit || 25}`;
    const list = await getOrFetchShared<AnimeWork[]>(
      key,
      300,
      1800,
      async () => {
        try {
          const results = await this.anilist.getExplore(options);
          if (results.length > 0) return enrichMissingEnglishTitles(results, 0);
        } catch (err) {
          console.warn('[ProviderAggregator] AniList explore failed, falling back to mock catalog:', err);
        }

        return this.filterMockCatalog(options);
      },
      { bypassCache: Boolean(options.bypassCache), shouldCache: (val) => val.length > 0 }
    );
    const reconciled = list.map((a) => reconcileAnimeAiringState(a));
    return options.category === 'airing_now'
      ? reconciled.filter((a) => a.status === 'RELEASING')
      : reconciled;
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
