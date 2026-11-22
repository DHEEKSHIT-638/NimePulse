import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: targetUserId } = await params;
    if (!targetUserId) {
      return NextResponse.json({ error: 'Missing user identifier' }, { status: 400 });
    }

    const db = getDatabase();
    const records = db.library.getAll(targetUserId);
    const settings = db.settings.get(targetUserId);

    // Compute public stats
    const totalAnime = records.length;
    const watchingCount = records.filter((r) => r.status === 'WATCHING').length;
    const completedCount = records.filter((r) => r.status === 'COMPLETED').length;
    const planToWatchCount = records.filter((r) => r.status === 'PLANNING').length;
    const totalEpisodesWatched = records.reduce((sum, r) => sum + (r.episodesWatched || 0), 0);

    return NextResponse.json(
      {
        userId: targetUserId,
        preferredTimezone: settings.preferredTimezone,
        titleLanguage: settings.titleLanguage,
        stats: {
          totalAnime,
          watchingCount,
          completedCount,
          planToWatchCount,
          totalEpisodesWatched
        },
        library: records
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300'
        }
      }
    );
  } catch (error: any) {
    console.error('[API /api/share/[id]] Error:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve shared library', message: error.message },
      { status: 500 }
    );
  }
}
