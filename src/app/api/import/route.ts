import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { UserTrackingRecord } from '@/lib/types/library';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';

export async function POST(request: NextRequest) {
  try {
    const { userId, isNew } = getOrCreateUserId(request);
    const json = await request.json();
    if (!json.library || !Array.isArray(json.library)) {
      return NextResponse.json(
        { error: 'Invalid backup file format: missing library array' },
        { status: 400 }
      );
    }

    const db = getDatabase();
    const aggregator = getProviderAggregator();
    let importedCount = 0;

    for (const item of json.library) {
      if (!item.animeId) continue;

      // Verify anime exists in local database or fetch it
      let anime = db.anime.get(item.animeId);
      if (!anime) {
        anime = await aggregator.getById(item.animeId);
        if (anime) {
          db.anime.upsert(anime);
        }
      }

      const record: UserTrackingRecord = {
        id: `track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        userId,
        animeId: item.animeId,
        status: item.status || 'WATCHING',
        episodesWatched: Number(item.episodesWatched) || 0,
        userScore: item.userScore !== undefined ? Number(item.userScore) : null,
        notes: item.notes || '',
        startedAt: item.startedAt || null,
        completedAt: item.completedAt || null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      db.library.upsert(record);
      importedCount++;
    }

    if (json.settings && typeof json.settings === 'object') {
      db.settings.update(userId, json.settings);
    }

    const res = NextResponse.json({
      success: true,
      importedCount,
      totalInLibrary: db.library.getAll(userId).length,
      userId
    });

    return isNew ? attachSessionCookie(res, userId) : res;
  } catch (error: any) {
    console.error('[API /api/import] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to import backup', message: error.message },
      { status: 500 }
    );
  }
}
