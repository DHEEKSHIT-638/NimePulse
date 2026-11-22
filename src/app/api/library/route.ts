import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { UserTrackingRecord, UserTrackingStatus } from '@/lib/types/library';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get('status') as UserTrackingStatus | 'ALL' | null;
  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();

  const all = db.library.getAll(userId);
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
  try {
    const body = await request.json();
    const { animeId, status = 'WATCHING', episodesWatched = 0, score = null, notes = '' } = body;

    if (!animeId) {
      return NextResponse.json({ error: 'animeId is required' }, { status: 400 });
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

    const record: UserTrackingRecord = {
      id: existing ? existing.id : `track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userId,
      animeId,
      status: (status as UserTrackingStatus) || 'WATCHING',
      episodesWatched: Number(episodesWatched) || 0,
      userScore: score !== null ? Number(score) : null,
      notes: notes || '',
      startedAt: existing?.startedAt || now,
      completedAt: status === 'COMPLETED' ? now : existing?.completedAt || null,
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
  } catch (error: any) {
    console.error('[API /api/library] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to update library', message: error.message },
      { status: 500 }
    );
  }
}
