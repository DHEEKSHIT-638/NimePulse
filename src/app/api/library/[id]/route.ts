import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { checkDistributedRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import {
  isValidAnimeId,
  readSafeJsonBody,
  safeErrorMessage,
  sanitizeIntRange,
  sanitizeScore,
  sanitizeText,
  sanitizeTrackingStatus,
  verifySameOrigin
} from '@/lib/security/validators';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`library:patch:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 60
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const { id: animeId } = await params;
  if (!isValidAnimeId(animeId)) {
    return NextResponse.json({ error: 'Invalid anime identifier' }, { status: 400 });
  }

  const parsed = await readSafeJsonBody(request, 16_384);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();
  if (!isNew) {
    await db.hydrateUserFromCloud(userId);
  }

  try {
    const existing = db.library.get(userId, animeId);

    if (!existing) {
      return NextResponse.json({ error: 'Anime not in user library' }, { status: 404 });
    }

    const { episodesWatched, status, userScore, notes } = parsed.data;

    let updatedEpisodes = existing.episodesWatched;
    if (episodesWatched !== undefined) {
      updatedEpisodes = sanitizeIntRange(episodesWatched, 0, 5000, existing.episodesWatched);
    }

    let updatedStatus = status !== undefined ? sanitizeTrackingStatus(status, existing.status) : existing.status;
    let completedAt = existing.completedAt;

    const anime = db.anime.get(animeId);
    if (anime?.episodesAnnounced && updatedEpisodes >= anime.episodesAnnounced) {
      updatedStatus = 'COMPLETED';
      completedAt = new Date().toISOString();
    }

    const updated = {
      ...existing,
      userId,
      episodesWatched: updatedEpisodes,
      status: updatedStatus,
      userScore: userScore !== undefined ? sanitizeScore(userScore) : existing.userScore,
      notes: notes !== undefined ? sanitizeText(notes, 2000) : existing.notes,
      completedAt,
      updatedAt: new Date().toISOString()
    };

    db.library.upsert(updated);
    await db.syncUserToCloud(userId);
    const refreshed = db.library.get(userId, animeId);

    const res = NextResponse.json(
      {
        success: true,
        record: refreshed
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );

    return isNew ? attachSessionCookie(res, userId, request) : res;
  } catch (error: unknown) {
    console.error(`[API /api/library/${animeId}] PATCH Error:`, error);
    return NextResponse.json(
      { error: 'Failed to update library item', message: safeErrorMessage(error, 'Failed to update library item') },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`library:delete:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 60
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const { id: animeId } = await params;
  if (!isValidAnimeId(animeId)) {
    return NextResponse.json({ error: 'Invalid anime identifier' }, { status: 400 });
  }

  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();
  if (!isNew) {
    await db.hydrateUserFromCloud(userId);
  }

  try {
    const success = db.library.delete(userId, animeId);
    if (!success) {
      return NextResponse.json({ error: 'Item not found in library' }, { status: 404 });
    }
    await db.syncUserToCloud(userId);

    const res = NextResponse.json(
      {
        success: true,
        animeId
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );

    return isNew ? attachSessionCookie(res, userId, request) : res;
  } catch (error: unknown) {
    console.error(`[API /api/library/${animeId}] DELETE Error:`, error);
    return NextResponse.json(
      { error: 'Failed to delete library item', message: safeErrorMessage(error, 'Failed to delete library item') },
      { status: 500 }
    );
  }
}
