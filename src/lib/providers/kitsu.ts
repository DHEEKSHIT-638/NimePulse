import { AnimeWork, AiringStatus, AnimeFormat, ScheduleCertainty } from '../types/anime';
import { AnimeProvider, ProviderScheduleOptions, ProviderSearchOptions } from './types';

const KITSU_URL = process.env.KITSU_API_URL || 'https://kitsu.io/api/edge';

export function normalizeKitsuMedia(item: any): AnimeWork {
  const attr = item.attributes;
  const isUnannounced = !attr.episodeCount || attr.episodeCount === 0;

  let status: AiringStatus = 'FINISHED';
  if (attr.status === 'current') status = 'RELEASING';
  else if (attr.status === 'upcoming') status = 'NOT_YET_RELEASED';

  const canonicalTitle = attr.canonicalTitle || attr.titles?.en || attr.titles?.en_jp || 'Unknown Anime';

  return {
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
    episodesAnnounced: isUnannounced ? null : attr.episodeCount,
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
  };
}

export class KitsuProvider implements AnimeProvider {
  public name: 'kitsu' = 'kitsu';

  public async search(options: ProviderSearchOptions): Promise<AnimeWork[]> {
    const url = `${KITSU_URL}/anime?filter[text]=${encodeURIComponent(options.query)}&page[limit]=${options.limit || 10}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/vnd.api+json' },
        signal: controller.signal
      });

      if (!res.ok) throw new Error(`Kitsu error: ${res.status}`);
      const json = await res.json();
      return (json.data || []).map(normalizeKitsuMedia);
    } finally {
      clearTimeout(timeout);
    }
  }

  public async getById(id: string): Promise<AnimeWork | null> {
    const cleanId = id.startsWith('kt-') ? id.replace('kt-', '') : id;
    const url = `${KITSU_URL}/anime/${cleanId}`;
    const res = await fetch(url, { headers: { Accept: 'application/vnd.api+json' } });
    if (!res.ok) return null;
    const json = await res.json();
    return json.data ? normalizeKitsuMedia(json.data) : null;
  }

  public async getEpisodes(): Promise<any[]> {
    return [];
  }

  public async getAiringSchedule(): Promise<AnimeWork[]> {
    return [];
  }

  public async getSeasonal(): Promise<AnimeWork[]> {
    return [];
  }
}
