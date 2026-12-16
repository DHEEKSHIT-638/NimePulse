import {
  AnimeWork,
  EpisodeItem,
  ScheduleCertainty,
  AiringStatus,
  AnimeFormat,
  AnimeRelation,
  AnimeRelationType,
  ExternalStreamingLink
} from '../types/anime';
import { AnimeProvider, ProviderScheduleOptions, ProviderSearchOptions, ProviderExploreOptions } from './types';
import { globalCache } from '../cache/memoryCache';
import { extractEnglishFromSynonyms } from '../domain/titleResolver';
import { reconcileEpisodes } from '../domain/episodeReconciler';
import { reconcileAnimeAiringState } from '../domain/airingStatus';
import { fetchWithTimeout } from './fetchWithTimeout';
import { sanitizeHexColor } from '../security/validators';

const ANILIST_URL = process.env.ANILIST_API_URL || 'https://graphql.anilist.co';
const FALLBACK_POSTER_URL = 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx195516-MJpUZlOberqH.jpg';

const ALLOWED_NON_ANIME_FORMATS = new Set(['MANGA', 'NOVEL', 'ONE_SHOT']);

interface AniListTitle {
  romaji?: string | null;
  english?: string | null;
  native?: string | null;
}

interface AniListScheduleNode {
  id?: number;
  episode: number;
  airingAt?: number | null;
}

interface AniListRelationEdge {
  relationType?: string;
  node?: {
    id: number;
    type?: string;
    title?: AniListTitle | null;
    synonyms?: string[] | null;
    format?: string | null;
    status?: string | null;
    seasonYear?: number | null;
    episodes?: number | null;
    coverImage?: { large?: string | null; medium?: string | null; color?: string | null } | null;
  } | null;
}

interface AniListRawMedia {
  id: number;
  idMal?: number | null;
  type?: string;
  format?: string | null;
  status?: string | null;
  episodes?: number | null;
  description?: string | null;
  seasonYear?: number | null;
  popularity?: number | null;
  averageScore?: number | null;
  genres?: string[];
  title?: AniListTitle | null;
  synonyms?: string[] | null;
  coverImage?: { extraLarge?: string | null; large?: string | null; medium?: string | null; color?: string | null } | null;
  bannerImage?: string | null;
  nextAiringEpisode?: { episode: number; airingAt: number; timeUntilAiring?: number } | null;
  airingSchedule?: { nodes?: AniListScheduleNode[] | null } | null;
  streamingEpisodes?: Array<{ title?: string | null }> | null;
  studios?: { nodes?: Array<{ name: string }> | null } | null;
  relations?: { edges?: AniListRelationEdge[] | null } | null;
  externalLinks?: Array<{ site?: string | null; url?: string | null }> | null;
}

interface AniListGraphQLData {
  Media?: AniListRawMedia;
  Page?: {
    pageInfo?: { hasNextPage?: boolean };
    media?: AniListRawMedia[];
    airingSchedules?: Array<{
      id: number;
      episode: number;
      airingAt: number;
      media?: AniListRawMedia;
    }>;
  };
}

function mapAniListRelationEdge(edge: AniListRelationEdge, isDirectRelation: boolean = true): AnimeRelation {
  const node = edge.node!;
  const relSynonyms: string[] = Array.isArray(node.synonyms) ? node.synonyms : [];
  const relEnglish =
    node.title?.english?.trim() ||
    extractEnglishFromSynonyms(relSynonyms, node.title?.romaji ?? undefined) ||
    null;

  return {
    id: `al-${node.id}`,
    relationType: (edge.relationType || 'OTHER') as AnimeRelationType,
    title: relEnglish || node.title?.romaji || 'Related Title',
    titles: {
      romaji: node.title?.romaji || undefined,
      english: relEnglish,
      native: node.title?.native || null,
      synonyms: relSynonyms
    },
    format: (node.format || 'TV') as AnimeFormat,
    status: (node.status || 'FINISHED') as AiringStatus,
    seasonYear: node.seasonYear || null,
    episodes: node.episodes || null,
    coverImage: node.coverImage?.large || node.coverImage?.medium || null,
    accentColor: node.coverImage?.color ? sanitizeHexColor(node.coverImage.color, '#06B6D4') : null,
    isDirectRelation
  };
}

function deriveScheduledSeasonTotal(media: AniListRawMedia): number | null {
  const nodes: AniListScheduleNode[] = media.airingSchedule?.nodes || [];
  if (nodes.length < 4 || nodes.length >= 50) return null;

  const epNumbers = nodes
    .map((n) => Number(n?.episode))
    .filter((n) => Number.isInteger(n) && n > 0);
  if (epNumbers.length < 4) return null;

  const minEp = Math.min(...epNumbers);
  const maxEp = Math.max(...epNumbers);
  // Seasonal cours with omitted top-level `episodes` still list 1..maxEp contiguously in airingSchedule.
  // True long-runners (One Piece, Detective Conan, Shin Chan) start at ep >> 1 and hit the 50-row cap.
  if (minEp !== 1 || maxEp >= 50 || epNumbers.length < maxEp) return null;

  const nextEp = Number(media.nextAiringEpisode?.episode || 0);
  if (nextEp > maxEp) return null;

  return maxEp;
}

export function normalizeAniListMedia(media: AniListRawMedia): AnimeWork {
  const scheduledTotal =
    media.episodes === null || media.episodes === undefined || media.episodes === 0
      ? deriveScheduledSeasonTotal(media)
      : null;
  const resolvedEpisodesCount =
    typeof media.episodes === 'number' && media.episodes > 0
      ? media.episodes
      : scheduledTotal;
  const isUnannounced = resolvedEpisodesCount === null;
  const certainty: ScheduleCertainty =
    typeof media.episodes === 'number' && media.episodes > 0
      ? 'CONFIRMED'
      : scheduledTotal !== null
      ? 'REPORTED'
      : 'UNANNOUNCED';

  const synonyms: string[] = Array.isArray(media.synonyms) ? media.synonyms : [];
  const resolvedEnglish =
    media.title?.english?.trim() ||
    extractEnglishFromSynonyms(synonyms, media.title?.romaji ?? undefined) ||
    null;
  const canonicalTitle = resolvedEnglish || media.title?.romaji || 'Unknown Anime';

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

  // Relations mapping (filter to ANIME only so users never hit broken manga links)
  const relations: AnimeRelation[] = (media.relations?.edges || [])
    .filter((edge) => {
      if (!edge?.node) return false;
      if (edge.node.type && edge.node.type !== 'ANIME') return false;
      if (edge.node.format && ALLOWED_NON_ANIME_FORMATS.has(edge.node.format)) return false;
      return true;
    })
    .map((edge) => mapAniListRelationEdge(edge, true));

  // Streaming links mapping
  const externalLinks: ExternalStreamingLink[] = (media.externalLinks || [])
    .filter((l): l is { site: string; url: string } => Boolean(l.site && l.url))
    .map((l) => ({
      site: l.site,
      url: l.url
    }));

  // Streaming episode titles (e.g. "Episode 1 - The Journey's End")
  const streamingTitles = new Map<number, string>();
  if (Array.isArray(media.streamingEpisodes)) {
    for (const st of media.streamingEpisodes) {
      const rawTitle = typeof st?.title === 'string' ? st.title.trim() : '';
      if (!rawTitle) continue;
      const match = rawTitle.match(/^(?:Episode\s*)?(\d+)\s*[-–:.]\s*(.+)$/i);
      if (match) {
        const epNum = parseInt(match[1], 10);
        if (Number.isFinite(epNum) && epNum > 0 && !streamingTitles.has(epNum)) {
          streamingTitles.set(epNum, match[2].trim());
        }
      }
    }
  }

  const nowUnix = Math.floor(Date.now() / 1000);

  // Episodes array from airingSchedule if present
  const rawEpisodes: EpisodeItem[] = (media.airingSchedule?.nodes || []).map((node) => ({
    id: `ep-${media.id}-${node.episode}`,
    animeId: `al-${media.id}`,
    episodeNumber: node.episode,
    title: streamingTitles.get(node.episode) || `Episode ${node.episode}`,
    airDateUtc: node.airingAt ? new Date(node.airingAt * 1000).toISOString() : null,
    airingAtUnix: node.airingAt || null,
    isAired: Boolean(node.airingAt && node.airingAt <= nowUnix),
    isSpecial: false,
    provenance: {
      source: 'anilist',
      externalId: String(node.id || node.episode),
      retrievedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      confidence: 'CONFIRMED'
    }
  }));

  // Next episode schedule
  let nextEpisode = null;
  if (media.nextAiringEpisode) {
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

  // Calculate episodes aired so far
  let latestAired: number | null = null;
  let airedCount = 0;

  if (media.status === 'FINISHED' && !isUnannounced && media.episodes) {
    latestAired = media.episodes;
    airedCount = media.episodes;
  } else if (rawEpisodes.length > 0) {
    const airedEpisodes = rawEpisodes.filter((e) => e.isAired);
    airedCount = airedEpisodes.length;
    latestAired = airedEpisodes.length > 0 ? Math.max(...airedEpisodes.map((e) => e.episodeNumber)) : null;
  } else if (media.nextAiringEpisode?.episode) {
    latestAired = Math.max(0, media.nextAiringEpisode.episode - 1);
    airedCount = latestAired;
  }

  const provenance = {
    source: 'anilist' as const,
    externalId: String(media.id),
    retrievedAt: new Date().toISOString(),
    lastVerifiedAt: new Date().toISOString(),
    confidence: 'CONFIRMED' as ScheduleCertainty
  };

  const statusVal = (media.status || 'RELEASING') as AiringStatus;
  const episodes = reconcileEpisodes(
    {
      id: `al-${media.id}`,
      status: statusVal,
      episodesAnnounced: resolvedEpisodesCount,
      latestAiredEpisode: latestAired,
      nextEpisode,
      provenance
    },
    rawEpisodes,
    streamingTitles,
    nowUnix
  );

  const studios = (media.studios?.nodes || []).map((s) => s.name);

  return reconcileAnimeAiringState(
    {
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
      status: statusVal,
      synopsis: media.description ? media.description.replace(/<[^>]*>?/gm, '').trim() : null,
      coverImage: {
        extraLarge: media.coverImage?.extraLarge || undefined,
        large: media.coverImage?.extraLarge || media.coverImage?.large || media.coverImage?.medium || FALLBACK_POSTER_URL,
        medium: media.coverImage?.medium || media.coverImage?.large || undefined,
        color: sanitizeHexColor(media.coverImage?.color, '#6366f1')
      },
      bannerImage: media.bannerImage || null,
      genres: media.genres || [],
      studios,
      episodesAnnounced: resolvedEpisodesCount,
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
      provenance,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    nowUnix
  );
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
  airingSchedule(perPage: 50) {
    nodes {
      id
      episode
      airingAt
    }
  }
  streamingEpisodes {
    title
  }
  relations {
    edges {
      relationType
      node {
        id
        type
        title {
          romaji
          english
          native
        }
        synonyms
        format
        status
        seasonYear
        episodes
        coverImage {
          large
          medium
          color
        }
      }
    }
  }
  externalLinks {
    site
    url
  }
`;

/**
 * Lean GraphQL fragment for list queries (search, explore, weekly schedule, seasonal).
 * Omits heavy HTML synopsis, 50-node airingSchedule arrays, streamingEpisodes, and externalLinks,
 * reducing AniList response payload & query latency by ~75%.
 */
const LIST_MEDIA_FIELDS_FRAGMENT = `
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
  episodes
  coverImage {
    extraLarge
    large
    medium
    color
  }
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
  relations {
    edges {
      relationType
      node {
        id
        type
        title {
          romaji
          english
          native
        }
        synonyms
        format
        status
        seasonYear
        episodes
        coverImage {
          large
          medium
          color
        }
      }
    }
  }
`;

export class AniListProvider implements AnimeProvider {
  public readonly name = 'anilist' as const;

  private async fetchGraphQL(
    query: string,
    variables: Record<string, unknown> = {},
    bypassCache: boolean = false
  ): Promise<AniListGraphQLData> {
    const cacheKey = `al:raw:${query.trim()}:${JSON.stringify(variables)}`;
    if (!bypassCache) {
      const cached = globalCache.get<AniListGraphQLData>(cacheKey);
      if (cached) {
        return cached.data;
      }
    }

    const response = await fetchWithTimeout(ANILIST_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ query, variables }),
      timeoutMs: 8500,
      retries: 1,
      label: 'AniList'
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
  }

  public async search(options: ProviderSearchOptions): Promise<AnimeWork[]> {
    const query = `
      query SearchAnime($search: String, $perPage: Int) {
        Page(page: 1, perPage: $perPage) {
          media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
            ${LIST_MEDIA_FIELDS_FRAGMENT}
          }
        }
      }
    `;

    const data = await this.fetchGraphQL(
      query,
      {
        search: options.query,
        perPage: options.limit || 15
      },
      Boolean(options.bypassCache)
    );

    const items = data?.Page?.media || [];
    return items.map(normalizeAniListMedia);
  }

  public async getById(id: string, bypassCache: boolean = false): Promise<AnimeWork | null> {
    const cleanId = id.startsWith('al-') ? id.replace('al-', '') : id;
    const query = `
      query GetAnimeById($id: Int) {
        Media(id: $id, type: ANIME) {
          ${MEDIA_FIELDS_FRAGMENT}
        }
      }
    `;

    const data = await this.fetchGraphQL(query, { id: parseInt(cleanId, 10) }, bypassCache);
    if (!data?.Media) return null;
    return normalizeAniListMedia(data.Media);
  }

  public async getEpisodes(animeId: string, bypassCache: boolean = false): Promise<EpisodeItem[]> {
    const cleanId = animeId.startsWith('al-') ? animeId.replace('al-', '') : animeId;
    const query = `
      query GetAiringSchedule($mediaId: Int, $page: Int) {
        Page(page: $page, perPage: 50) {
          pageInfo {
            hasNextPage
          }
          airingSchedules(mediaId: $mediaId) {
            id
            episode
            airingAt
          }
        }
      }
    `;

    const allSchedules: Array<{ id: number; episode: number; airingAt: number }> = [];
    const MAX_EPISODE_PAGES = 5; // Up to 250 episodes

    for (let page = 1; page <= MAX_EPISODE_PAGES; page++) {
      const data = await this.fetchGraphQL(
        query,
        { mediaId: parseInt(cleanId, 10), page },
        bypassCache
      );
      const batch = data?.Page?.airingSchedules || [];
      allSchedules.push(...batch);
      if (!data?.Page?.pageInfo?.hasNextPage || batch.length === 0) break;
    }

    const nowUnix = Math.floor(Date.now() / 1000);
    return allSchedules.map((item) => ({
      id: `ep-${cleanId}-${item.episode}`,
      animeId,
      episodeNumber: item.episode,
      title: `Episode ${item.episode}`,
      airDateUtc: item.airingAt ? new Date(item.airingAt * 1000).toISOString() : null,
      airingAtUnix: item.airingAt || null,
      isAired: Boolean(item.airingAt && item.airingAt <= nowUnix),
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
      query GetScheduleRange($start: Int, $end: Int, $page: Int, $perPage: Int) {
        Page(page: $page, perPage: $perPage) {
          pageInfo {
            hasNextPage
          }
          airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
            id
            episode
            airingAt
            media {
              ${LIST_MEDIA_FIELDS_FRAGMENT}
            }
          }
        }
      }
    `;

    const occurrenceMap = new Map<string, AniListRawMedia>();
    const bypass = Boolean(options.bypassCache);
    const nowSec = Math.floor(Date.now() / 1000);

    const ingestSchedules = (
      schedules: Array<{
        id: number;
        episode: number;
        airingAt: number;
        media?: AniListRawMedia;
      }>
    ) => {
      for (const schedule of schedules) {
        if (!schedule.media) continue;
        const occKey = `${schedule.media.id}:${schedule.episode}`;
        if (!occurrenceMap.has(occKey)) {
          occurrenceMap.set(occKey, {
            ...schedule.media,
            nextAiringEpisode: {
              episode: schedule.episode,
              airingAt: schedule.airingAt,
              timeUntilAiring: schedule.airingAt - nowSec
            }
          });
        }
      }
    };

    try {
      const firstPage = await this.fetchGraphQL(
        query,
        { start: options.startUnix, end: options.endUnix, page: 1, perPage: 50 },
        bypass
      );
      const firstBatch = firstPage?.Page?.airingSchedules || [];
      ingestSchedules(firstBatch);

      if (firstPage?.Page?.pageInfo?.hasNextPage && firstBatch.length > 0) {
        // Fetch pages 2-3 concurrently (covers ~150 broadcasts in 2 RTTs without speculative over-fetching)
        const wave1Results = await Promise.all(
          [2, 3].map((page) =>
            this.fetchGraphQL(
              query,
              { start: options.startUnix, end: options.endUnix, page, perPage: 50 },
              bypass
            ).catch(() => null)
          )
        );

        let needsMore = false;
        for (const res of wave1Results) {
          const batch = res?.Page?.airingSchedules || [];
          if (batch.length > 0) ingestSchedules(batch);
          needsMore = Boolean(res?.Page?.pageInfo?.hasNextPage && batch.length > 0);
        }

        if (needsMore) {
          const wave2Results = await Promise.all(
            [4, 5, 6].map((page) =>
              this.fetchGraphQL(
                query,
                { start: options.startUnix, end: options.endUnix, page, perPage: 50 },
                bypass
              ).catch(() => null)
            )
          );
          for (const res of wave2Results) {
            const batch = res?.Page?.airingSchedules || [];
            if (batch.length > 0) ingestSchedules(batch);
          }
        }
      }
    } catch (err) {
      console.warn('[AniListProvider] Airing schedule fetch error:', err);
    }

    return Array.from(occurrenceMap.values()).map(normalizeAniListMedia);
  }

  /**
   * Resolves the full anime franchise graph (seasons, prequels, sequels, movies, side stories)
   * across up to 3 batched BFS hops so users on S1 can jump directly to S3 or related films.
   */
  public async getFranchiseRelations(
    animeId: string,
    bypassCache: boolean = false
  ): Promise<AnimeRelation[]> {
    const cleanId = parseInt(animeId.startsWith('al-') ? animeId.replace('al-', '') : animeId, 10);
    if (!Number.isFinite(cleanId) || cleanId <= 0) return [];

    const cacheKey = `al:franchise:${cleanId}`;
    if (!bypassCache) {
      const cached = globalCache.get<AnimeRelation[]>(cacheKey);
      if (cached) return cached.data;
    }

    const batchQuery = `
      query GetFranchiseBatch($ids: [Int]) {
        Page(page: 1, perPage: 50) {
          media(id_in: $ids, type: ANIME) {
            id
            relations {
              edges {
                relationType
                node {
                  id
                  type
                  title {
                    romaji
                    english
                    native
                  }
                  synonyms
                  format
                  status
                  seasonYear
                  episodes
                  coverImage {
                    large
                    medium
                    color
                  }
                }
              }
            }
          }
        }
      }
    `;

    const EXPAND_RELATION_TYPES = new Set([
      'PREQUEL',
      'SEQUEL',
      'PARENT',
      'SIDE_STORY',
      'SPIN_OFF',
      'ALTERNATIVE',
      'SUMMARY'
    ]);
    const MAX_ROUNDS = 3;
    const MAX_NODES = 28;

    const visitedIds = new Set<number>([cleanId]);
    const directIds = new Set<number>();
    const collected = new Map<string, AnimeRelation>();
    let frontier: number[] = [cleanId];

    for (let round = 0; round < MAX_ROUNDS && frontier.length > 0; round++) {
      let data: AniListGraphQLData;
      try {
        data = await this.fetchGraphQL(batchQuery, { ids: frontier.slice(0, 25) }, bypassCache);
      } catch (err) {
        console.warn(`[AniListProvider] Franchise batch round ${round} failed:`, err);
        break;
      }

      const nextFrontier: number[] = [];
      const mediaList = data?.Page?.media || [];

      for (const media of mediaList) {
        const edges = (media?.relations?.edges || []).filter((edge) => {
          if (!edge?.node) return false;
          if (edge.node.type && edge.node.type !== 'ANIME') return false;
          if (edge.node.format && ALLOWED_NON_ANIME_FORMATS.has(edge.node.format)) return false;
          return true;
        });

        for (const edge of edges) {
          if (!edge.node) continue;
          const targetId = Number(edge.node.id);
          if (!targetId || targetId === cleanId) continue;

          if (round === 0) {
            directIds.add(targetId);
          }

          const relKey = `al-${targetId}`;
          if (!collected.has(relKey) && collected.size < MAX_NODES) {
            const mapped = mapAniListRelationEdge(edge, round === 0);
            if (round > 0 && mapped.format === 'MOVIE') {
              mapped.relationType = 'SIDE_STORY';
            } else if (round > 0 && (mapped.relationType === 'PREQUEL' || mapped.relationType === 'SEQUEL')) {
              // Preserve season continuity label relative to franchise graph
              mapped.relationType = mapped.format === 'MOVIE' ? 'SIDE_STORY' : mapped.relationType;
            }
            collected.set(relKey, mapped);
          }

          if (
            !visitedIds.has(targetId) &&
            visitedIds.size + nextFrontier.length < MAX_NODES &&
            Boolean(edge.relationType && EXPAND_RELATION_TYPES.has(edge.relationType))
          ) {
            visitedIds.add(targetId);
            nextFrontier.push(targetId);
          }
        }
      }

      frontier = nextFrontier;
    }

    const typeWeight = (rel: AnimeRelation): number => {
      if (rel.isDirectRelation && (rel.relationType === 'SEQUEL' || rel.relationType === 'PREQUEL')) return 0;
      if (rel.format === 'TV' && (rel.relationType === 'SEQUEL' || rel.relationType === 'PREQUEL' || rel.relationType === 'PARENT')) return 1;
      if (rel.format === 'MOVIE') return 2;
      if (rel.relationType === 'SIDE_STORY' || rel.relationType === 'SPIN_OFF') return 3;
      return 4;
    };

    const sorted = Array.from(collected.values()).sort((a, b) => {
      const wDiff = typeWeight(a) - typeWeight(b);
      if (wDiff !== 0) return wDiff;
      const yearA = a.seasonYear ?? 9999;
      const yearB = b.seasonYear ?? 9999;
      if (yearA !== yearB) return yearA - yearB;
      return a.title.localeCompare(b.title);
    });

    globalCache.set(cacheKey, sorted, 30 * 60 * 1000, 10 * 60 * 1000);
    return sorted;
  }

  public async getSeasonal(season: string, year: number): Promise<AnimeWork[]> {
    const query = `
      query GetSeasonal($season: MediaSeason, $year: Int) {
        Page(page: 1, perPage: 30) {
          media(season: $season, seasonYear: $year, type: ANIME, sort: POPULARITY_DESC) {
            ${LIST_MEDIA_FIELDS_FRAGMENT}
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
            ${LIST_MEDIA_FIELDS_FRAGMENT}
          }
        }
      }
    `;

    const variables: Record<string, unknown> = {
      page: options.page || 1,
      perPage: options.limit || 25,
      sort: sortArray
    };

    if (statusFilter) variables.status = statusFilter;
    if (options.genre && options.genre !== 'ALL') variables.genre = options.genre;
    if (options.format && options.format !== 'ALL') variables.format = options.format;
    if (options.season && options.season !== 'ALL') variables.season = options.season.toUpperCase();
    if (options.seasonYear) variables.seasonYear = options.seasonYear;

    const data = await this.fetchGraphQL(query, variables, Boolean(options.bypassCache));
    const items = data?.Page?.media || [];
    return items.map(normalizeAniListMedia);
  }
}
