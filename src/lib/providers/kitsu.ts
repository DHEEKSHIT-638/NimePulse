import { AnimeWork, AiringStatus, AnimeFormat, EpisodeItem, ScheduleCertainty } from '../types/anime';
import { AnimeProvider, ProviderSearchOptions } from './types';
import { globalCache } from '../cache/memoryCache';
import { fetchWithTimeout, isProviderInCooldown, markProviderFailure } from './fetchWithTimeout';
import { reconcileAnimeAiringState } from '../domain/airingStatus';

const KITSU_URL = process.env.KITSU_API_URL || 'https://kitsu.io/api/edge';

interface KitsuRawItem {
  id: string;
  attributes: {
    episodeCount?: number | null;
    status?: string;
    canonicalTitle?: string;
    titles?: { en?: string; en_jp?: string; ja_jp?: string };
    abbreviatedTitles?: string[];
    subtype?: string;
    synopsis?: string;
    posterImage?: { large?: string; medium?: string };
    coverImage?: { large?: string };
  };
}

export function normalizeKitsuMedia(item: KitsuRawItem): AnimeWork {
  const attr = item.attributes;
  const isUnannounced = !attr.episodeCount || attr.episodeCount === 0;

  let status: AiringStatus = 'FINISHED';
  if (attr.status === 'current') status = 'RELEASING';
  else if (attr.status === 'upcoming') status = 'NOT_YET_RELEASED';

  const canonicalTitle = attr.canonicalTitle || attr.titles?.en || attr.titles?.en_jp || 'Unknown Anime';

  return reconcileAnimeAiringState({
    id: `kt-${item.id}`,
    externalIds: {
      kitsu: parseInt(item.id, 10)
    },
    canonicalTitle,
    titles: {
      romaji: attr.titles?.en_jp || canonicalTitle,
      english: attr.titles?.en || null,
      native: attr.titles?.ja_jp || null,
      synonyms: attr.abbreviatedTitles || []
    },
    format: (attr.subtype?.toUpperCase() || 'TV') as AnimeFormat,
    status,
    synopsis: attr.synopsis || null,
    coverImage: {
      large: attr.posterImage?.large || attr.posterImage?.medium || 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=500&auto=format&fit=crop',
      medium: attr.posterImage?.medium,
      color: '#6366f1'
    },
    bannerImage: attr.coverImage?.large || null,
    genres: [],
    studios: [],
    episodesAnnounced: isUnannounced ? null : (attr.episodeCount ?? null),
    episodeCountCertainty: (isUnannounced ? 'UNANNOUNCED' : 'REPORTED') as ScheduleCertainty,
    episodesAiredCount: status === 'FINISHED' ? attr.episodeCount || 0 : 0,
    latestAiredEpisode: status === 'FINISHED' ? attr.episodeCount || null : null,
    nextEpisode: null,
    broadcast: {
      dayOfWeek: null,
      timeJST: null,
      timezone: 'Asia/Tokyo',
      standardAirHour: null,
      standardAirMinute: null
    },
    seasons: [],
    episodes: [],
    relations: [],
    externalLinks: [],
    provenance: {
      source: 'kitsu',
      externalId: String(item.id),
      retrievedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      confidence: 'REPORTED'
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
}

export class KitsuProvider implements AnimeProvider {
  public readonly name = 'kitsu' as const;

  public async search(options: ProviderSearchOptions): Promise<AnimeWork[]> {
    const cacheKey = `kt:search:${options.query.toLowerCase().trim()}:${options.limit || 10}`;
    if (!options.bypassCache) {
      const cached = globalCache.get<AnimeWork[]>(cacheKey);
      if (cached) return cached.data;
    }

    if (isProviderInCooldown('kitsu')) {
      return [];
    }

    const url = `${KITSU_URL}/anime?filter[text]=${encodeURIComponent(options.query)}&page[limit]=${options.limit || 10}`;
    try {
      const res = await fetchWithTimeout(url, {
        headers: { Accept: 'application/vnd.api+json' },
        timeoutMs: 5000,
        retries: 1,
        label: 'Kitsu'
      });

      if (!res.ok) throw new Error(`Kitsu error: HTTP ${res.status}`);
      const json = await res.json();
      const mapped = (json.data || []).map(normalizeKitsuMedia);
      globalCache.set(cacheKey, mapped, 5 * 60 * 1000, 2 * 60 * 1000);
      return mapped;
    } catch (err) {
      markProviderFailure('kitsu', 45_000);
      throw err;
    }
  }

  public async getById(id: string): Promise<AnimeWork | null> {
    const cleanId = id.startsWith('kt-') ? id.replace('kt-', '') : id;
    const cacheKey = `kt:id:${cleanId}`;
    const cached = globalCache.get<AnimeWork | null>(cacheKey);
    if (cached) return cached.data;

    if (isProviderInCooldown('kitsu')) {
      return null;
    }

    const url = `${KITSU_URL}/anime/${encodeURIComponent(cleanId)}`;
    try {
      const res = await fetchWithTimeout(url, {
        headers: { Accept: 'application/vnd.api+json' },
        timeoutMs: 5000,
        retries: 1,
        label: 'Kitsu'
      });
      if (!res.ok) return null;
      const json = await res.json();
      const normalized = json.data ? normalizeKitsuMedia(json.data) : null;
      if (normalized) {
        globalCache.set(cacheKey, normalized, 10 * 60 * 1000);
      }
      return normalized;
    } catch {
      markProviderFailure('kitsu', 45_000);
      return null;
    }
  }

  public async getEpisodes(): Promise<EpisodeItem[]> {
    return [];
  }

  public async getAiringSchedule(): Promise<AnimeWork[]> {
    return [];
  }

  public async getSeasonal(): Promise<AnimeWork[]> {
    return [];
  }
}
