import { NextRequest, NextResponse } from 'next/server';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { getDatabase } from '@/lib/db';
import { isBrokenMockImageUrl } from '@/lib/domain/titleResolver';
import { isIncompleteEpisodeList, reconcileEpisodes } from '@/lib/domain/episodeReconciler';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import { isValidAnimeId, safeErrorMessage } from '@/lib/security/validators';

const STALE_ANIME_TTL_MS = 30 * 60 * 1000; // 30 minutes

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
    // 1. Try local database first
    let anime = db.anime.get(id);

    const updatedMs = anime?.updatedAt ? Date.parse(anime.updatedAt) : 0;
    const isStale =
      !anime ||
      forceRefresh ||
      Number.isNaN(updatedMs) ||
      Date.now() - updatedMs > STALE_ANIME_TTL_MS ||
      isBrokenMockImageUrl(anime.coverImage?.large) ||
      Boolean(anime.bannerImage && isBrokenMockImageUrl(anime.bannerImage)) ||
      !anime.titles?.english;

    // 2. If missing or stale/broken, fetch fresh live data from aggregator
    if (isStale) {
      const fresh = await aggregator.getById(id, forceRefresh);
      if (fresh) {
        anime = fresh;
        db.anime.upsert(fresh);
      }
    }

    if (!anime) {
      return NextResponse.json({ error: 'Anime not found' }, { status: 404 });
    }

    // Fetch or reconcile episodes when stale, missing, mock-poisoned, or incomplete
    let episodes = db.episodes.getByAnime(anime.id);
    const needsEpisodeRefresh =
      forceRefresh ||
      isStale ||
      episodes.length === 0 ||
      isIncompleteEpisodeList(episodes, anime);

    if (needsEpisodeRefresh) {
      const freshEpisodes = await aggregator.getEpisodes(anime.id, forceRefresh, anime);
      if (freshEpisodes.length > 0) {
        episodes = freshEpisodes;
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
