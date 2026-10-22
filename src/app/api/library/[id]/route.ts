import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: animeId } = await params;
  const db = getDatabase();

  try {
    const body = await request.json();
    const existing = db.library.get('local_user', animeId);

    if (!existing) {
      return NextResponse.json({ error: 'Anime not in user library' }, { status: 404 });
    }

    const { episodesWatched, status, userScore, notes } = body;

    let updatedEpisodes = existing.episodesWatched;
    if (typeof episodesWatched === 'number') {
      updatedEpisodes = Math.max(0, episodesWatched);
    }

    let updatedStatus = status || existing.status;
    let completedAt = existing.completedAt;

    const anime = db.anime.get(animeId);
    if (anime?.episodesAnnounced && updatedEpisodes >= anime.episodesAnnounced) {
      updatedStatus = 'COMPLETED';
      completedAt = new Date().toISOString();
    }

    const updated = {
      ...existing,
      episodesWatched: updatedEpisodes,
      status: updatedStatus,
      userScore: userScore !== undefined ? userScore : existing.userScore,
      notes: notes !== undefined ? notes : existing.notes,
      completedAt,
      updatedAt: new Date().toISOString()
    };

    db.library.upsert(updated);
    const refreshed = db.library.get('local_user', animeId);

    return NextResponse.json({
      success: true,
      record: refreshed
    });
  } catch (error: any) {
    console.error(`[API /api/library/${animeId}] PATCH Error:`, error);
    return NextResponse.json(
      { error: 'Failed to update library item', message: error.message },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: animeId } = await params;
  const db = getDatabase();

  try {
    const success = db.library.delete('local_user', animeId);
    if (!success) {
      return NextResponse.json({ error: 'Item not found in library' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      animeId
    });
  } catch (error: any) {
    console.error(`[API /api/library/${animeId}] DELETE Error:`, error);
    return NextResponse.json(
      { error: 'Failed to delete library item', message: error.message },
      { status: 500 }
    );
  }
}
