import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { UserTrackingRecord } from '@/lib/types/library';

export async function POST(request: NextRequest) {
  try {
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
        userId: 'local_user',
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
      db.settings.update('local_user', json.settings);
    }

    return NextResponse.json({
      success: true,
      importedCount,
      totalInLibrary: db.library.getAll('local_user').length
    });
  } catch (error: any) {
    console.error('[API /api/import] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to import backup', message: error.message },
      { status: 500 }
    );
  }
}
