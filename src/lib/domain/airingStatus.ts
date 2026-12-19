import { AnimeRelation, AnimeWork, EpisodeItem } from '../types/anime';

/** Wait 6h past the final announced episode broadcast before settling upstream RELEASING lag to FINISHED. */
export const FINALE_SETTLE_GRACE_SEC = 6 * 60 * 60;
/** Re-check active RELEASING / NOT_YET_RELEASED anime at least every 30 minutes. */
export const ACTIVE_STALE_TTL_MS = 30 * 60 * 1000;
/** Minimum cooldown between bypassed refreshes for overdue episodes. */
export const OVERDUE_REFRESH_COOLDOWN_MS = 5 * 60 * 1000;

export interface AnimeRefreshDecision {
  refresh: boolean;
  bypassCache: boolean;
  reason: 'missing' | 'overdue' | 'missing_count' | 'stale_active' | 'fresh';
}

function hasAnyFutureEpisode(anime: AnimeWork, nowUnix: number): boolean {
  if (anime.nextEpisode?.airingAtUnix && anime.nextEpisode.airingAtUnix > nowUnix) {
    return true;
  }
  if (Array.isArray(anime.episodes)) {
    return anime.episodes.some(
      (ep) => typeof ep.airingAtUnix === 'number' && ep.airingAtUnix > nowUnix
    );
  }
  return false;
}

function isFinalEpisodeConcluded(anime: AnimeWork, total: number, nowUnix: number): boolean {
  if (hasAnyFutureEpisode(anime, nowUnix)) {
    return false;
  }

  if (
    anime.nextEpisode &&
    anime.nextEpisode.episodeNumber >= total &&
    anime.nextEpisode.airingAtUnix > 0 &&
    anime.nextEpisode.airingAtUnix + FINALE_SETTLE_GRACE_SEC <= nowUnix
  ) {
    return true;
  }

  if (!anime.nextEpisode && Array.isArray(anime.episodes) && anime.episodes.length > 0) {
    const finaleEp = anime.episodes.find((ep) => ep.episodeNumber === total);
    if (
      finaleEp &&
      typeof finaleEp.airingAtUnix === 'number' &&
      finaleEp.airingAtUnix + FINALE_SETTLE_GRACE_SEC <= nowUnix
    ) {
      return true;
    }
  }

  if (
    !anime.nextEpisode &&
    anime.episodesAiredCount >= total &&
    (anime.latestAiredEpisode ?? 0) >= total
  ) {
    return true;
  }

  return false;
}

function normalizeEpisodesForFinished(episodes: EpisodeItem[] | undefined): EpisodeItem[] | undefined {
  if (!Array.isArray(episodes) || episodes.length === 0) return episodes;
  let changed = false;
  const next = episodes.map((ep) => {
    if (ep.isAired) return ep;
    changed = true;
    return { ...ep, isAired: true };
  });
  return changed ? next : episodes;
}

/**
 * Normalizes airing status and nextEpisode state for consistent display and storage:
 * - FINISHED / CANCELLED anime never retain an active nextEpisode countdown.
 * - RELEASING anime with a confirmed finite total whose final episode broadcast settled >6h ago
 *   transition cleanly to FINISHED instead of remaining stuck on "RELEASING" / "Airing Now".
 */
export function reconcileAnimeAiringState<T extends AnimeWork>(
  anime: T,
  nowUnix: number = Math.floor(Date.now() / 1000)
): T {
  const total =
    typeof anime.episodesAnnounced === 'number' && anime.episodesAnnounced > 0
      ? anime.episodesAnnounced
      : null;

  if (anime.status === 'FINISHED') {
    const nextCount = total !== null ? Math.max(anime.episodesAiredCount || 0, total) : anime.episodesAiredCount;
    const nextLatest = total !== null ? Math.max(anime.latestAiredEpisode ?? 0, total) : anime.latestAiredEpisode;
    const nextEpisodes = normalizeEpisodesForFinished(anime.episodes);

    if (
      anime.nextEpisode === null &&
      nextCount === anime.episodesAiredCount &&
      nextLatest === anime.latestAiredEpisode &&
      nextEpisodes === anime.episodes
    ) {
      return anime;
    }

    return {
      ...anime,
      nextEpisode: null,
      episodesAiredCount: nextCount,
      latestAiredEpisode: nextLatest,
      ...(nextEpisodes !== undefined ? { episodes: nextEpisodes } : {})
    };
  }

  if (anime.status === 'CANCELLED') {
    if (anime.nextEpisode === null) return anime;
    return { ...anime, nextEpisode: null };
  }

  if (anime.status === 'RELEASING' && total !== null && isFinalEpisodeConcluded(anime, total, nowUnix)) {
    const nextEpisodes = normalizeEpisodesForFinished(anime.episodes);
    return {
      ...anime,
      status: 'FINISHED',
      nextEpisode: null,
      episodesAiredCount: total,
      latestAiredEpisode: total,
      ...(nextEpisodes !== undefined ? { episodes: nextEpisodes } : {})
    };
  }

  return anime;
}

/**
 * Determines whether cached anime metadata should be refreshed from upstream providers.
 * Prioritizes overdue active broadcasts (bypassing Redis/memory cache) so releasing anime
 * advance episodes cleanly and transition to FINISHED promptly once all episodes air.
 */
export function needsAnimeMetadataRefresh(
  anime: AnimeWork | null | undefined,
  nowMs: number = Date.now()
): AnimeRefreshDecision {
  if (!anime) {
    return { refresh: true, bypassCache: false, reason: 'missing' };
  }

  if (anime.status !== 'RELEASING' && anime.status !== 'NOT_YET_RELEASED') {
    return { refresh: false, bypassCache: false, reason: 'fresh' };
  }

  const updatedMs = anime.updatedAt ? Date.parse(anime.updatedAt) : NaN;
  const ageMs = Number.isNaN(updatedMs) ? Number.POSITIVE_INFINITY : Math.max(0, nowMs - updatedMs);
  const nowUnix = Math.floor(nowMs / 1000);

  if (anime.nextEpisode?.airingAtUnix && anime.nextEpisode.airingAtUnix + 60 <= nowUnix) {
    const neverCheckedSinceAir = Number.isNaN(updatedMs) || updatedMs < anime.nextEpisode.airingAtUnix * 1000;
    if (neverCheckedSinceAir || ageMs >= OVERDUE_REFRESH_COOLDOWN_MS) {
      return { refresh: true, bypassCache: true, reason: 'overdue' };
    }
  }

  if (anime.episodesAnnounced === null && ageMs >= ACTIVE_STALE_TTL_MS) {
    return { refresh: true, bypassCache: false, reason: 'missing_count' };
  }

  if (ageMs >= ACTIVE_STALE_TTL_MS) {
    return { refresh: true, bypassCache: false, reason: 'stale_active' };
  }

  return { refresh: false, bypassCache: false, reason: 'fresh' };
}

/**
 * Updates cached franchise relation statuses from reconciled database entries when available.
 */
export function reconcileRelationStatuses(
  relations: AnimeRelation[],
  resolveAnime: (id: string) => AnimeWork | null | undefined,
  nowUnix: number = Math.floor(Date.now() / 1000)
): AnimeRelation[] {
  if (!Array.isArray(relations) || relations.length === 0) return relations;
  let changed = false;
  const next = relations.map((rel) => {
    const known = resolveAnime(rel.id);
    if (!known) return rel;
    const reconciled = reconcileAnimeAiringState(known, nowUnix);
    if (reconciled.status !== rel.status || (reconciled.episodesAnnounced && reconciled.episodesAnnounced !== rel.episodes)) {
      changed = true;
      return {
        ...rel,
        status: reconciled.status,
        episodes: reconciled.episodesAnnounced ?? rel.episodes
      };
    }
    return rel;
  });
  return changed ? next : relations;
}

/**
 * Returns true when an anime has completely finished its broadcast run
 * (either reported FINISHED upstream or settled past its final announced episode).
 */
export function isAnimeCompletelyAired(
  anime: AnimeWork | null | undefined,
  nowUnix: number = Math.floor(Date.now() / 1000)
): boolean {
  if (!anime) return false;
  return reconcileAnimeAiringState(anime, nowUnix).status === 'FINISHED';
}

/**
 * Finds an announced or currently airing direct sequel relation for a finished anime.
 */
export function findUpcomingSequel(
  anime: AnimeWork | null | undefined
): AnimeRelation | null {
  if (!anime || !Array.isArray(anime.relations) || anime.relations.length === 0) {
    return null;
  }
  return (
    anime.relations.find(
      (rel) =>
        rel.relationType === 'SEQUEL' &&
        (rel.status === 'NOT_YET_RELEASED' || rel.status === 'RELEASING')
    ) || null
  );
}

/**
 * Picks whichever AnimeWork metadata snapshot is fresher when merging client and server tracking records.
 */
export function pickFresherAnimeMetadata(
  serverAnime: AnimeWork | undefined,
  clientAnime: AnimeWork | undefined,
  nowUnix: number = Math.floor(Date.now() / 1000)
): AnimeWork | undefined {
  if (!serverAnime && !clientAnime) return undefined;
  if (!serverAnime) return reconcileAnimeAiringState(clientAnime!, nowUnix);
  if (!clientAnime) return reconcileAnimeAiringState(serverAnime, nowUnix);

  const serverMs = serverAnime.updatedAt ? Date.parse(serverAnime.updatedAt) : NaN;
  const clientMs = clientAnime.updatedAt ? Date.parse(clientAnime.updatedAt) : NaN;

  if (!Number.isNaN(clientMs) && (Number.isNaN(serverMs) || clientMs > serverMs)) {
    return reconcileAnimeAiringState(clientAnime, nowUnix);
  }
  return reconcileAnimeAiringState(serverAnime, nowUnix);
}
