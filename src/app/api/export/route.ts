import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';

export async function GET() {
  const db = getDatabase();
  const library = db.library.getAll('local_user');
  const settings = db.settings.get('local_user');

  const exportPayload = {
    app: 'ChronoAnime',
    version: 1,
    exportedAt: new Date().toISOString(),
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

  return new NextResponse(JSON.stringify(exportPayload, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="chronoanime_backup_${Date.now()}.json"`
    }
  });
}
