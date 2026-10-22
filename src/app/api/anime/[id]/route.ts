import { NextRequest, NextResponse } from 'next/server';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { getDatabase } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = getDatabase();
  const aggregator = getProviderAggregator();

  try {
    // 1. Try local database first
    let anime = db.anime.get(id);

    // 2. If not found or stale, fetch from aggregator
    if (!anime) {
      anime = await aggregator.getById(id);
      if (anime) {
        db.anime.upsert(anime);
      }
    }

    if (!anime) {
      return NextResponse.json({ error: 'Anime not found' }, { status: 404 });
    }

    // Fetch episodes
    let episodes = db.episodes.getByAnime(anime.id);
    if (episodes.length === 0) {
      episodes = await aggregator.getEpisodes(anime.id);
      if (episodes.length > 0) {
        db.episodes.upsertMany(anime.id, episodes);
      }
    }

    // Attach tracking status for local user
    const tracking = db.library.get('local_user', anime.id);

    return NextResponse.json({
      anime,
      episodes,
      tracking
    });
  } catch (error: any) {
    console.error(`[API /api/anime/${id}] Error:`, error);
    return NextResponse.json(
      { error: 'Failed to retrieve anime details', message: error.message },
      { status: 500 }
    );
  }
}
