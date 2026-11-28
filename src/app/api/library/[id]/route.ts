import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import {
  isValidAnimeId,
  safeErrorMessage,
  sanitizeIntRange,
  sanitizeScore,
  sanitizeText,
  sanitizeTrackingStatus
} from '@/lib/security/validators';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: animeId } = await params;
  if (!isValidAnimeId(animeId)) {
    return NextResponse.json({ error: 'Invalid anime identifier' }, { status: 400 });
  }

  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();

  try {
    const body = await request.json();
    const existing = db.library.get(userId, animeId);

    if (!existing) {
      return NextResponse.json({ error: 'Anime not in user library' }, { status: 404 });
    }

    const { episodesWatched, status, userScore, notes } = body;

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
    const refreshed = db.library.get(userId, animeId);

    const res = NextResponse.json({
      success: true,
      record: refreshed
    });

    return isNew ? attachSessionCookie(res, userId) : res;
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
  const { id: animeId } = await params;
  if (!isValidAnimeId(animeId)) {
    return NextResponse.json({ error: 'Invalid anime identifier' }, { status: 400 });
  }

  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();

  try {
    const success = db.library.delete(userId, animeId);
    if (!success) {
      return NextResponse.json({ error: 'Item not found in library' }, { status: 404 });
    }

    const res = NextResponse.json({
      success: true,
      animeId
    });

    return isNew ? attachSessionCookie(res, userId) : res;
  } catch (error: unknown) {
    console.error(`[API /api/library/${animeId}] DELETE Error:`, error);
    return NextResponse.json(
      { error: 'Failed to delete library item', message: safeErrorMessage(error, 'Failed to delete library item') },
      { status: 500 }
    );
  }
}
