import {
  AnimeWork,
  EpisodeItem,
  ScheduleCertainty,
  AiringStatus,
  AnimeFormat,
  AnimeRelation,
  ExternalStreamingLink
} from '../types/anime';
import { AnimeProvider, ProviderScheduleOptions, ProviderSearchOptions } from './types';

const ANILIST_URL = process.env.ANILIST_API_URL || 'https://graphql.anilist.co';

export function normalizeAniListMedia(media: any): AnimeWork {
  const isUnannounced = media.episodes === null || media.episodes === undefined || media.episodes === 0;
  const certainty: ScheduleCertainty = isUnannounced ? 'UNANNOUNCED' : 'CONFIRMED';

  const canonicalTitle = media.title?.english || media.title?.romaji || 'Unknown Anime';

  // Broadcast schedule parsing
  let dayOfWeek: string | null = null;
  let timeJST: string | null = null;
  let standardAirHour: number | null = null;
  let standardAirMinute: number | null = null;

  if (media.nextAiringEpisode?.airingAt) {
    const airDate = new Date(media.nextAiringEpisode.airingAt * 1000);
    // Convert to JST (UTC+9)
    const jstDate = new Date(airDate.getTime() + 9 * 3600 * 1000);
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    dayOfWeek = days[jstDate.getUTCDay()];
    standardAirHour = jstDate.getUTCHours();
    standardAirMinute = jstDate.getUTCMinutes();
    timeJST = `${String(standardAirHour).padStart(2, '0')}:${String(standardAirMinute).padStart(2, '0')}`;
  }

  // Relations mapping
  const relations: AnimeRelation[] = (media.relations?.edges || []).map((edge: any) => ({
    id: `al-${edge.node.id}`,
    relationType: edge.relationType,
    title: edge.node.title?.english || edge.node.title?.romaji || 'Related Title',
    format: (edge.node.format || 'TV') as AnimeFormat,
    status: (edge.node.status || 'FINISHED') as AiringStatus
  }));

  // Streaming links mapping
  const externalLinks: ExternalStreamingLink[] = (media.externalLinks || [])
    .filter((l: any) => l.site && l.url)
    .map((l: any) => ({
      site: l.site,
      url: l.url
    }));

  // Episodes array from historical airingSchedule if present
  const episodes: EpisodeItem[] = (media.airingSchedule?.nodes || []).map((node: any) => ({
    id: `ep-${media.id}-${node.episode}`,
    animeId: `al-${media.id}`,
    episodeNumber: node.episode,
    title: `Episode ${node.episode}`,
    airDateUtc: node.airingAt ? new Date(node.airingAt * 1000).toISOString() : null,
    airingAtUnix: node.airingAt || null,
    isAired: Boolean(node.airingAt && node.airingAt < Math.floor(Date.now() / 1000)),
    isSpecial: false,
    provenance: {
      source: 'anilist',
      externalId: String(node.id || node.episode),
      retrievedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      confidence: 'CONFIRMED'
    }
  }));

  // Calculate episodes aired so far
  let latestAired: number | null = null;
  let airedCount = 0;

  if (episodes.length > 0) {
    const airedEpisodes = episodes.filter((e) => e.isAired);
    airedCount = airedEpisodes.length;
    latestAired = airedEpisodes.length > 0 ? Math.max(...airedEpisodes.map((e) => e.episodeNumber)) : null;
  } else if (media.nextAiringEpisode?.episode) {
    latestAired = Math.max(0, media.nextAiringEpisode.episode - 1);
    airedCount = latestAired;
  } else if (media.status === 'FINISHED' && media.episodes) {
    latestAired = media.episodes;
    airedCount = media.episodes;
  }

  // Next episode schedule
  let nextEpisode = null;
  if (media.nextAiringEpisode) {
    const nowUnix = Math.floor(Date.now() / 1000);
    const isOverdue = media.nextAiringEpisode.airingAt < nowUnix;
    nextEpisode = {
      episodeNumber: media.nextAiringEpisode.episode,
      airingAtUnix: media.nextAiringEpisode.airingAt,
      timeUntilAiringSec: media.nextAiringEpisode.timeUntilAiring,
      certainty: 'CONFIRMED' as ScheduleCertainty,
      isOverdue,
      sourceNote: isOverdue ? 'Airing time has passed; awaiting provider broadcast verification' : undefined
    };
  }

  const studios = (media.studios?.nodes || []).map((s: any) => s.name);

  return {
    id: `al-${media.id}`,
    externalIds: {
      anilist: media.id,
      mal: media.idMal || undefined
    },
    canonicalTitle,
    titles: {
      romaji: media.title?.romaji || canonicalTitle,
      english: media.title?.english || null,
      native: media.title?.native || null,
      synonyms: media.synonyms || []
    },
    format: (media.format || 'TV') as AnimeFormat,
    status: (media.status || 'RELEASING') as AiringStatus,
    synopsis: media.description ? media.description.replace(/<[^>]*>?/gm, '').trim() : null,
    coverImage: {
      extraLarge: media.coverImage?.extraLarge,
      large: media.coverImage?.large || 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=500&auto=format&fit=crop',
      medium: media.coverImage?.medium,
      color: media.coverImage?.color || '#6366f1'
    },
    bannerImage: media.bannerImage || null,
    genres: media.genres || [],
    studios,
    episodesAnnounced: isUnannounced ? null : media.episodes,
    episodeCountCertainty: certainty,
    episodesAiredCount: airedCount,
    latestAiredEpisode: latestAired,
    nextEpisode,
    broadcast: {
      dayOfWeek,
      timeJST,
      timezone: 'Asia/Tokyo',
      standardAirHour,
      standardAirMinute
    },
    seasons: [],
    episodes,
    relations,
    externalLinks,
    provenance: {
      source: 'anilist',
      externalId: String(media.id),
      retrievedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      confidence: 'CONFIRMED'
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

const MEDIA_FIELDS_FRAGMENT = `
  id
  idMal
  title {
    romaji
    english
    native
  }
  synonyms
  format
  status
  description(asHtml: false)
  episodes
  coverImage {
    extraLarge
    large
    medium
    color
  }
  bannerImage
  genres
  studios(isMain: true) {
    nodes {
      name
    }
  }
  nextAiringEpisode {
    episode
    airingAt
    timeUntilAiring
  }
  airingSchedule(notYetAired: false, perPage: 50) {
    nodes {
      id
      episode
      airingAt
    }
  }
  relations {
    edges {
      relationType
      node {
        id
        title {
          romaji
          english
        }
        format
        status
      }
    }
  }
  externalLinks {
    site
    url
  }
`;

export class AniListProvider implements AnimeProvider {
  public name: 'anilist' = 'anilist';

  private async fetchGraphQL(query: string, variables: Record<string, any> = {}): Promise<any> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(ANILIST_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({ query, variables }),
        signal: controller.signal
      });

      if (!response.ok) {
        if (response.status === 429) {
          throw new Error('AniList API rate limit reached (HTTP 429)');
        }
        throw new Error(`AniList API returned HTTP ${response.status}`);
      }

      const json = await response.json();
      if (json.errors && json.errors.length > 0) {
        throw new Error(`AniList GraphQL error: ${json.errors[0].message}`);
      }

      return json.data;
    } finally {
      clearTimeout(timeout);
    }
  }

  public async search(options: ProviderSearchOptions): Promise<AnimeWork[]> {
    const query = `
      query SearchAnime($search: String, $perPage: Int) {
        Page(page: 1, perPage: $perPage) {
          media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
            ${MEDIA_FIELDS_FRAGMENT}
          }
        }
      }
    `;

    const data = await this.fetchGraphQL(query, {
      search: options.query,
      perPage: options.limit || 15
    });

    const items = data?.Page?.media || [];
    return items.map(normalizeAniListMedia);
  }

  public async getById(id: string): Promise<AnimeWork | null> {
    const cleanId = id.startsWith('al-') ? id.replace('al-', '') : id;
    const query = `
      query GetAnimeById($id: Int) {
        Media(id: $id, type: ANIME) {
          ${MEDIA_FIELDS_FRAGMENT}
        }
      }
    `;

    const data = await this.fetchGraphQL(query, { id: parseInt(cleanId, 10) });
    if (!data?.Media) return null;
    return normalizeAniListMedia(data.Media);
  }

  public async getEpisodes(animeId: string): Promise<EpisodeItem[]> {
    const cleanId = animeId.startsWith('al-') ? animeId.replace('al-', '') : animeId;
    const query = `
      query GetAiringSchedule($mediaId: Int) {
        Page(page: 1, perPage: 100) {
          airingSchedules(mediaId: $mediaId) {
            id
            episode
            airingAt
          }
        }
      }
    `;

    const data = await this.fetchGraphQL(query, { mediaId: parseInt(cleanId, 10) });
    const schedules = data?.Page?.airingSchedules || [];
    const nowUnix = Math.floor(Date.now() / 1000);

    return schedules.map((item: any) => ({
      id: `ep-${cleanId}-${item.episode}`,
      animeId,
      episodeNumber: item.episode,
      title: `Episode ${item.episode}`,
      airDateUtc: new Date(item.airingAt * 1000).toISOString(),
      airingAtUnix: item.airingAt,
      isAired: item.airingAt < nowUnix,
      isSpecial: false,
      provenance: {
        source: 'anilist',
        externalId: String(item.id),
        retrievedAt: new Date().toISOString(),
        lastVerifiedAt: new Date().toISOString(),
        confidence: 'CONFIRMED'
      }
    }));
  }

  public async getAiringSchedule(options: ProviderScheduleOptions): Promise<AnimeWork[]> {
    const query = `
      query GetScheduleRange($start: Int, $end: Int) {
        Page(page: 1, perPage: 50) {
          airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
            id
            episode
            airingAt
            media {
              ${MEDIA_FIELDS_FRAGMENT}
            }
          }
        }
      }
    `;

    const data = await this.fetchGraphQL(query, {
      start: options.startUnix,
      end: options.endUnix
    });

    const schedules = data?.Page?.airingSchedules || [];
    const mediaMap = new Map<number, any>();

    for (const schedule of schedules) {
      if (schedule.media && !mediaMap.has(schedule.media.id)) {
        // Set the specific schedule instance as nextAiringEpisode
        schedule.media.nextAiringEpisode = {
          episode: schedule.episode,
          airingAt: schedule.airingAt,
          timeUntilAiring: schedule.airingAt - Math.floor(Date.now() / 1000)
        };
        mediaMap.set(schedule.media.id, schedule.media);
      }
    }

    return Array.from(mediaMap.values()).map(normalizeAniListMedia);
  }

  public async getSeasonal(season: string, year: number): Promise<AnimeWork[]> {
    const query = `
      query GetSeasonal($season: MediaSeason, $year: Int) {
        Page(page: 1, perPage: 30) {
          media(season: $season, seasonYear: $year, type: ANIME, sort: POPULARITY_DESC) {
            ${MEDIA_FIELDS_FRAGMENT}
          }
        }
      }
    `;

    const data = await this.fetchGraphQL(query, {
      season: season.toUpperCase(),
      year
    });

    const items = data?.Page?.media || [];
    return items.map(normalizeAniListMedia);
  }
}
