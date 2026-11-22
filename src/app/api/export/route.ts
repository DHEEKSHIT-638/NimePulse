import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';

export async function GET(request: NextRequest) {
  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();
  const library = db.library.getAll(userId);
  const settings = db.settings.get(userId);

  const exportPayload = {
    app: 'ChronoAnime',
    version: 1,
    exportedAt: new Date().toISOString(),
    userId,
    settings,
    libraryCount: library.length,
    library: library.map((item) => ({
      animeId: item.animeId,
      status: item.status,
      episodesWatched: item.episodesWatched,
      userScore: item.userScore,
      notes: item.notes,
      startedAt: item.startedAt,
      completedAt: item.completedAt,
      canonicalTitle: item.anime?.canonicalTitle
    }))
  };

  const res = new NextResponse(JSON.stringify(exportPayload, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="chronoanime_backup_${Date.now()}.json"`
    }
  });

  return isNew ? attachSessionCookie(res, userId) : res;
}
