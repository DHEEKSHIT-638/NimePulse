import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { UserTrackingRecord, UserTrackingStatus } from '@/lib/types/library';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get('status') as UserTrackingStatus | 'ALL' | null;
  const db = getDatabase();

  const all = db.library.getAll('local_user');
  const filtered = statusParam && statusParam !== 'ALL'
    ? all.filter((r) => r.status === statusParam)
    : all;

  return NextResponse.json({
    library: filtered,
    count: filtered.length
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { animeId, status = 'WATCHING', episodesWatched = 0, score = null, notes = '' } = body;

    if (!animeId) {
      return NextResponse.json({ error: 'animeId is required' }, { status: 400 });
    }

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

    const existing = db.library.get('local_user', animeId);
    const now = new Date().toISOString();

    const record: UserTrackingRecord = {
      id: existing ? existing.id : `track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userId: 'local_user',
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
    const fullRecord = db.library.get('local_user', animeId);

    return NextResponse.json({
      success: true,
      record: fullRecord
    });
  } catch (error: any) {
    console.error('[API /api/library] Error:', error);
    return NextResponse.json(
      { error: 'Failed to add to library', message: error.message },
      { status: 500 }
    );
  }
}
