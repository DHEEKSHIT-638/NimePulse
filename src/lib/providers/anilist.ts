import {
  AnimeWork,
  EpisodeItem,
  ScheduleCertainty,
  AiringStatus,
  AnimeFormat,
  AnimeRelation,
  ExternalStreamingLink
} from '../types/anime';
import { AnimeProvider, ProviderScheduleOptions, ProviderSearchOptions, ProviderExploreOptions } from './types';
import { globalCache } from '../cache/memoryCache';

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
    const cacheKey = `al:raw:${query.trim()}:${JSON.stringify(variables)}`;
    const cached = globalCache.get(cacheKey);
    if (cached) {
      return cached.data;
    }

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

      // Cache raw response for 5 minutes (300,000ms) with 2-minute stale window
      globalCache.set(cacheKey, json.data, 5 * 60 * 1000, 2 * 60 * 1000);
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
      query GetScheduleRange($start: Int, $end: Int, $page: Int) {
        Page(page: $page, perPage: 100) {
          pageInfo {
            hasNextPage
          }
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

    const mediaMap = new Map<number, any>();

    // Fetch up to 2 pages (up to 200 episodes, ensuring all 7 days are fully populated)
    for (let page = 1; page <= 2; page++) {
      try {
        const data = await this.fetchGraphQL(query, {
          start: options.startUnix,
          end: options.endUnix,
          page
        });

        const schedules = data?.Page?.airingSchedules || [];
        for (const schedule of schedules) {
          if (schedule.media && !mediaMap.has(schedule.media.id)) {
            schedule.media.nextAiringEpisode = {
              episode: schedule.episode,
              airingAt: schedule.airingAt,
              timeUntilAiring: schedule.airingAt - Math.floor(Date.now() / 1000)
            };
            mediaMap.set(schedule.media.id, schedule.media);
          }
        }

        if (!data?.Page?.pageInfo?.hasNextPage) break;
      } catch (err) {
        console.warn(`[AniListProvider] Airing schedule page ${page} error:`, err);
        break;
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

  public async getExplore(options: ProviderExploreOptions): Promise<AnimeWork[]> {
    let sortArray = ['TRENDING_DESC', 'POPULARITY_DESC'];
    let statusFilter: string | undefined = undefined;

    switch (options.category) {
      case 'airing_now':
        statusFilter = 'RELEASING';
        sortArray = ['POPULARITY_DESC'];
        break;
      case 'popular':
        sortArray = ['POPULARITY_DESC'];
        break;
      case 'top_rated':
        sortArray = ['SCORE_DESC'];
        break;
      case 'upcoming':
        statusFilter = 'NOT_YET_RELEASED';
        sortArray = ['POPULARITY_DESC'];
        break;
      case 'trending':
      default:
        sortArray = ['TRENDING_DESC', 'POPULARITY_DESC'];
        break;
    }

    const query = `
      query GetExplore(
        $page: Int,
        $perPage: Int,
        $sort: [MediaSort],
        $status: MediaStatus,
        $genre: String,
        $format: MediaFormat,
        $season: MediaSeason,
        $seasonYear: Int
      ) {
        Page(page: $page, perPage: $perPage) {
          media(
            type: ANIME,
            sort: $sort,
            status: $status,
            genre: $genre,
            format: $format,
            season: $season,
            seasonYear: $seasonYear
          ) {
            ${MEDIA_FIELDS_FRAGMENT}
          }
        }
      }
    `;

    const variables: Record<string, any> = {
      page: options.page || 1,
      perPage: options.limit || 25,
      sort: sortArray
    };

    if (statusFilter) variables.status = statusFilter;
    if (options.genre && options.genre !== 'ALL') variables.genre = options.genre;
    if (options.format && options.format !== 'ALL') variables.format = options.format;
    if (options.season && options.season !== 'ALL') variables.season = options.season.toUpperCase();
    if (options.seasonYear) variables.seasonYear = options.seasonYear;

    const data = await this.fetchGraphQL(query, variables);
    const items = data?.Page?.media || [];
    return items.map(normalizeAniListMedia);
  }
}
