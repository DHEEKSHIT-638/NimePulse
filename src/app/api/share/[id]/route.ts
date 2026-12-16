import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { refreshStaleLibraryAnime } from '@/lib/db/libraryHydrator';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import { isSafeIdentifier, safeErrorMessage } from '@/lib/security/validators';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limit = checkRateLimit(`share:get:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 60
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  try {
    const { id: shareIdentifier } = await params;
    if (!isSafeIdentifier(shareIdentifier)) {
      return NextResponse.json({ error: 'Invalid share identifier' }, { status: 400 });
    }

    const db = getDatabase();
    const targetUserId = await db.resolveShareFromCloud(shareIdentifier);
    if (!targetUserId || !db.library.hasUser(targetUserId)) {
      return NextResponse.json({ error: 'Shared library not found' }, { status: 404 });
    }

    const { records: refreshedRecords } = await refreshStaleLibraryAnime(db, targetUserId, 8);
    // Strip private user notes and internal userId before exposing public share view
    const records = refreshedRecords.map((rec) => ({
      ...rec,
      userId: 'shared',
      notes: ''
    }));

    const totalAnime = records.length;
    const watchingCount = records.filter((r) => r.status === 'WATCHING').length;
    const completedCount = records.filter((r) => r.status === 'COMPLETED').length;
    const planToWatchCount = records.filter((r) => r.status === 'PLANNING').length;
    const totalEpisodesWatched = records.reduce((sum, r) => sum + (r.episodesWatched || 0), 0);

    return NextResponse.json(
      {
        shareId: shareIdentifier,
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
