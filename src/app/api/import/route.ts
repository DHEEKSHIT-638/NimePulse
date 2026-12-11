import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { UserTrackingRecord } from '@/lib/types/library';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import {
  isValidAnimeId,
  readSafeJsonBody,
  safeErrorMessage,
  sanitizeIntRange,
  sanitizeScore,
  sanitizeSettingsPatch,
  sanitizeText,
  sanitizeTrackingStatus,
  verifySameOrigin
} from '@/lib/security/validators';

const MAX_IMPORT_ITEMS = 500;
const MAX_IMPORT_BYTES = 1_048_576; // 1 MiB max upload

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const limit = checkRateLimit(`import:post:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 10
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const parsed = await readSafeJsonBody(request, MAX_IMPORT_BYTES);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  try {
    const { userId, isNew } = getOrCreateUserId(request);
    const json = parsed.data;
    if (!json.library || !Array.isArray(json.library)) {
      return NextResponse.json(
        { error: 'Invalid backup file format: missing library array' },
        { status: 400 }
      );
    }

    if (json.library.length > MAX_IMPORT_ITEMS) {
      return NextResponse.json(
        { error: `Import exceeds maximum of ${MAX_IMPORT_ITEMS} entries per upload` },
        { status: 400 }
      );
    }

    const db = getDatabase();
    if (!isNew) {
      await db.hydrateUserFromCloud(userId);
    }
    const aggregator = getProviderAggregator();
    let importedCount = 0;

    for (const rawItem of json.library) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const item = rawItem as Record<string, unknown>;
      if (!isValidAnimeId(item.animeId)) continue;

      // Verify anime exists in local database or fetch it
      let anime = db.anime.get(item.animeId);
      if (!anime) {
        anime = await aggregator.getById(item.animeId);
        if (anime) {
          db.anime.upsert(anime);
        }
      }

      const cleanStatus = sanitizeTrackingStatus(item.status, 'WATCHING');
      const record: UserTrackingRecord = {
        id: `track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        userId,
        animeId: item.animeId,
        status: cleanStatus,
        episodesWatched: sanitizeIntRange(item.episodesWatched, 0, 5000, 0),
        userScore: sanitizeScore(item.userScore),
        notes: sanitizeText(item.notes, 2000),
        startedAt: typeof item.startedAt === 'string' ? item.startedAt.slice(0, 64) : null,
        completedAt: typeof item.completedAt === 'string' ? item.completedAt.slice(0, 64) : null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      db.library.upsert(record);
      importedCount++;
    }

    if (json.settings && typeof json.settings === 'object') {
      const cleanPatch = sanitizeSettingsPatch(json.settings);
      if (Object.keys(cleanPatch).length > 0) {
        db.settings.update(userId, cleanPatch);
      }
    }

    await db.syncUserToCloud(userId);

    const res = NextResponse.json(
      {
        success: true,
        importedCount,
        totalInLibrary: db.library.getAll(userId).length
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );

    return isNew ? attachSessionCookie(res, userId, request) : res;
  } catch (error: unknown) {
    console.error('[API /api/import] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to import backup', message: safeErrorMessage(error, 'Failed to import backup') },
      { status: 500 }
    );
  }
}
