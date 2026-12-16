import { NextRequest, NextResponse } from 'next/server';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { getDatabase } from '@/lib/db';
import { isBrokenMockImageUrl } from '@/lib/domain/titleResolver';
import { isIncompleteEpisodeList, reconcileEpisodes } from '@/lib/domain/episodeReconciler';
import { needsAnimeMetadataRefresh, reconcileAnimeAiringState, reconcileRelationStatuses } from '@/lib/domain/airingStatus';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import { isValidAnimeId, safeErrorMessage } from '@/lib/security/validators';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limit = checkRateLimit(`anime:detail:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 90
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const { id } = await params;
  if (!isValidAnimeId(id)) {
    return NextResponse.json({ error: 'Invalid anime identifier' }, { status: 400 });
  }
  const { searchParams } = new URL(request.url);
  const forceRefresh = searchParams.get('refresh') === '1';
  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();
  if (!isNew) {
    await db.hydrateUserFromCloud(userId);
  }
  const aggregator = getProviderAggregator();

  try {
    // 1. Check local DB snapshot
    let anime = db.anime.get(id);

    const freshnessCheck = needsAnimeMetadataRefresh(anime);
    const isStale =
      !anime ||
      forceRefresh ||
      freshnessCheck.refresh ||
      isBrokenMockImageUrl(anime.coverImage?.large) ||
      Boolean(anime.bannerImage && isBrokenMockImageUrl(anime.bannerImage)) ||
      !anime.titles?.english;
    const bypassProviderCache = forceRefresh || freshnessCheck.bypassCache;

    let episodes = db.episodes.getByAnime(id);
    const needsEpisodeRefresh =
      forceRefresh ||
      isStale ||
      episodes.length === 0 ||
      (anime ? isIncompleteEpisodeList(episodes, anime) : true);

    // 2. Parallelize anime metadata and episodes fetches instead of waiting sequentially
    const [freshAnime, freshEpisodes] = await Promise.all([
      isStale ? aggregator.getById(id, bypassProviderCache) : Promise.resolve(anime),
      needsEpisodeRefresh
        ? aggregator.getEpisodes(id, bypassProviderCache, !isStale && anime ? anime : undefined)
        : Promise.resolve(episodes)
    ]);

    if (isStale && freshAnime) {
      anime = reconcileAnimeAiringState(freshAnime);
      db.anime.upsert(anime);
    } else if (anime) {
      anime = reconcileAnimeAiringState(anime);
    }

    if (!anime) {
      return NextResponse.json({ error: 'Anime not found' }, { status: 404 });
    }

    const updatedRelations = reconcileRelationStatuses(anime.relations, (relId) => db.anime.get(relId));
    if (updatedRelations !== anime.relations) {
      anime = { ...anime, relations: updatedRelations };
    }

    if (needsEpisodeRefresh) {
      if (freshEpisodes.length > 0) {
        episodes = reconcileEpisodes(anime, freshEpisodes);
        db.episodes.upsertMany(anime.id, episodes);
      } else {
        episodes = reconcileEpisodes(anime, episodes);
        if (episodes.length > 0) {
          db.episodes.upsertMany(anime.id, episodes);
        }
      }
    } else {
      episodes = reconcileEpisodes(anime, episodes);
    }

    // Attach tracking status for current user
    const tracking = db.library.get(userId, anime.id);

    const res = NextResponse.json(
      {
        anime,
        episodes,
        tracking
      },
      {
        headers: {
          'Cache-Control': 'private, no-store'
        }
      }
    );
    return isNew ? attachSessionCookie(res, userId, request) : res;
  } catch (error: unknown) {
    console.error(`[API /api/anime/${id}] Error:`, error);
    return NextResponse.json(
      { error: 'Failed to retrieve anime details', message: safeErrorMessage(error, 'Failed to retrieve anime details') },
      { status: 500 }
    );
  }
}
