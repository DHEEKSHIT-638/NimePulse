import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { UserTrackingRecord, UserTrackingStatus } from '@/lib/types/library';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import {
  isValidAnimeId,
  safeErrorMessage,
  sanitizeIntRange,
  sanitizeScore,
  sanitizeText,
  sanitizeTrackingStatus
} from '@/lib/security/validators';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get('status') as UserTrackingStatus | 'ALL' | null;
  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();

  let all = db.library.getAll(userId);

  // Lazily refresh up to 4 stale releasing items with missing episode counts (e.g. Black Clover S2)
  const staleMissingCounts = all
    .filter((item) => {
      const a = item.anime;
      if (!a || a.status !== 'RELEASING' || a.episodesAnnounced !== null) return false;
      const updatedMs = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      return Number.isNaN(updatedMs) || Date.now() - updatedMs > 60 * 60 * 1000;
    })
    .slice(0, 4);

  if (staleMissingCounts.length > 0) {
    const aggregator = getProviderAggregator();
    await Promise.all(
      staleMissingCounts.map(async (item) => {
        try {
          const fresh = await aggregator.getById(item.animeId);
          if (fresh) {
            db.anime.upsert(fresh);
          }
        } catch {
          // Leave existing cached data intact if upstream unavailable
        }
      })
    );
    all = db.library.getAll(userId);
  }

  const filtered = statusParam && statusParam !== 'ALL'
    ? all.filter((r) => r.status === statusParam)
    : all;

  const res = NextResponse.json({
    library: filtered,
    count: filtered.length,
    userId
  });

  return isNew ? attachSessionCookie(res, userId) : res;
}

export async function POST(request: NextRequest) {
  const limit = checkRateLimit(`library:post:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 60
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  try {
    const body = await request.json();
    const { animeId, status = 'WATCHING', episodesWatched = 0, score = null, notes = '' } = body;

    if (!isValidAnimeId(animeId)) {
      return NextResponse.json({ error: 'Valid animeId is required' }, { status: 400 });
    }

    const { userId, isNew } = getOrCreateUserId(request);
    const db = getDatabase();
    const aggregator = getProviderAggregator();

    // Verify anime metadata exists in database; if not, fetch and cache
    let anime = db.anime.get(animeId);
    if (!anime) {
      anime = await aggregator.getById(animeId);
      if (anime) {
        db.anime.upsert(anime);
      }
    }

    const existing = db.library.get(userId, animeId);
    const now = new Date().toISOString();
    const cleanStatus = sanitizeTrackingStatus(status, 'WATCHING');
    const cleanEpisodes = sanitizeIntRange(episodesWatched, 0, 5000, 0);
    const cleanScore = sanitizeScore(score);
    const cleanNotes = sanitizeText(notes, 2000);

    const record: UserTrackingRecord = {
      id: existing ? existing.id : `track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userId,
      animeId,
      status: cleanStatus,
      episodesWatched: cleanEpisodes,
      userScore: cleanScore,
      notes: cleanNotes,
      startedAt: existing?.startedAt || now,
      completedAt: cleanStatus === 'COMPLETED' ? now : existing?.completedAt || null,
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };

    db.library.upsert(record);

    const res = NextResponse.json({
      success: true,
      record: {
        ...record,
        anime: anime || db.anime.get(animeId)
      }
    });

    return isNew ? attachSessionCookie(res, userId) : res;
  } catch (error: unknown) {
    console.error('[API /api/library] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to update library', message: safeErrorMessage(error, 'Failed to update library') },
      { status: 500 }
    );
  }
}
