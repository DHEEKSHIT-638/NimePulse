import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { isSafeIdentifier, safeErrorMessage } from '@/lib/security/validators';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: targetUserId } = await params;
    if (!isSafeIdentifier(targetUserId)) {
      return NextResponse.json({ error: 'Invalid user identifier' }, { status: 400 });
    }

    const db = getDatabase();
    if (!db.library.hasUser(targetUserId)) {
      return NextResponse.json({ error: 'Shared library not found' }, { status: 404 });
    }

    const rawRecords = db.library.getAll(targetUserId);
    // Strip private user notes before exposing public share view
    const records = rawRecords.map(({ notes: _privateNotes, ...publicRecord }) => publicRecord);

    const totalAnime = records.length;
    const watchingCount = records.filter((r) => r.status === 'WATCHING').length;
    const completedCount = records.filter((r) => r.status === 'COMPLETED').length;
    const planToWatchCount = records.filter((r) => r.status === 'PLANNING').length;
    const totalEpisodesWatched = records.reduce((sum, r) => sum + (r.episodesWatched || 0), 0);

    return NextResponse.json(
      {
        userId: targetUserId,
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
  } catch (error: unknown) {
    console.error('[API /api/share/[id]] Error:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve shared library', message: safeErrorMessage(error, 'Failed to retrieve shared library') },
      { status: 500 }
    );
  }
}
