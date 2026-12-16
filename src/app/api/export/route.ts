import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';

export async function GET(request: NextRequest) {
  const limit = checkRateLimit(`export:get:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 20
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();
  if (!isNew) {
    await db.hydrateUserFromCloud(userId);
  }
  const library = db.library.getAll(userId);
  const settings = db.settings.get(userId);
  const safeSettings = { ...settings };
  delete (safeSettings as Record<string, unknown>).userId;

  const exportPayload = {
    app: 'NimePulse',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: safeSettings,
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
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="nimepulse_backup_${Date.now()}.json"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Download-Options': 'noopen',
      'Content-Security-Policy': "default-src 'none'"
    }
  });

  return isNew ? attachSessionCookie(res, userId, request) : res;
}
