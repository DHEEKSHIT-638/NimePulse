import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { SyncEngine } from '@/lib/sync/syncEngine';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { globalCache } from '@/lib/cache/memoryCache';
import { checkDistributedRateLimit, checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import {
  isValidAnimeId,
  readSafeJsonBody,
  safeErrorMessage,
  verifySameOrigin
} from '@/lib/security/validators';

let globalSyncEngine: SyncEngine | null = null;
let lastGlobalCacheBustAt = 0;

function getSyncEngine(): SyncEngine {
  if (!globalSyncEngine) {
    const db = getDatabase();
    const aggregator = getProviderAggregator();
    globalSyncEngine = new SyncEngine(db, aggregator);
  }
  return globalSyncEngine;
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`sync:post:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 12
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const parsed = await readSafeJsonBody(request, 4_096);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  try {
    const { userId, isNew } = getOrCreateUserId(request);
    const db = getDatabase();
    if (!isNew) {
      await db.hydrateUserFromCloud(userId);
    }
    const { animeId, forceRefresh = true } = parsed.data;
    const syncEngine = getSyncEngine();

    // Throttle global upstream cache invalidation to at most once every 30s across all clients
    if (forceRefresh === true && Date.now() - lastGlobalCacheBustAt > 30_000) {
      lastGlobalCacheBustAt = Date.now();
      globalCache.invalidate('al:');
    }

    if (animeId) {
      if (!isValidAnimeId(animeId)) {
        return NextResponse.json({ error: 'Invalid anime identifier' }, { status: 400 });
      }
      const result = await syncEngine.syncSingle(animeId);
      const res = NextResponse.json(
        {
          success: result.success,
          refreshedAt: new Date().toISOString(),
          result
        },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
      return isNew ? attachSessionCookie(res, userId, request) : res;
    }

    const result = await syncEngine.syncAllTracked(userId);
    await db.syncUserToCloud(userId);
    const changesCount = result.results.reduce(
      (sum, item) => sum + item.changesDetected.length,
      0
    );
    const res = NextResponse.json(
      {
        success: result.success,
        count: result.count,
        changesCount,
        skippedDueToLock: result.skippedDueToLock,
        refreshedAt: new Date().toISOString(),
        results: result.results
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
    return isNew ? attachSessionCookie(res, userId, request) : res;
  } catch (error: unknown) {
    console.error('[API /api/sync] POST Error:', error);
    return NextResponse.json(
      { error: 'Sync failed', message: safeErrorMessage(error, 'Sync failed') },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const limit = checkRateLimit(`sync:get:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 60
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const db = getDatabase();
  const syncEngine = getSyncEngine();

  const recentLogs = db.syncLogs.getRecent(15);
  const isSyncing = syncEngine.isSyncing();

  return NextResponse.json(
    {
      isSyncing,
      recentSyncCount: recentLogs.length,
      lastSyncAt: recentLogs[0]?.createdAt ?? null
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
