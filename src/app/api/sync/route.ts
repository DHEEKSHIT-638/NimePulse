import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { SyncEngine } from '@/lib/sync/syncEngine';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { globalCache } from '@/lib/cache/memoryCache';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import { isValidAnimeId, safeErrorMessage } from '@/lib/security/validators';

let globalSyncEngine: SyncEngine | null = null;

function getSyncEngine(): SyncEngine {
  if (!globalSyncEngine) {
    const db = getDatabase();
    const aggregator = getProviderAggregator();
    globalSyncEngine = new SyncEngine(db, aggregator);
  }
  return globalSyncEngine;
}

export async function POST(request: NextRequest) {
  const limit = checkRateLimit(`sync:post:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 12
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  try {
    const { userId, isNew } = getOrCreateUserId(request);
    const body = await request.json().catch(() => ({}));
    const { animeId, forceRefresh = true } = body;
    const syncEngine = getSyncEngine();

    // Clear upstream GraphQL cache on manual sync/refresh so fresh data is pulled
    if (forceRefresh) {
      globalCache.invalidate('al:');
    }

    if (animeId) {
      if (!isValidAnimeId(animeId)) {
        return NextResponse.json({ error: 'Invalid anime identifier' }, { status: 400 });
      }
      const result = await syncEngine.syncSingle(animeId);
      const res = NextResponse.json({
        success: result.success,
        refreshedAt: new Date().toISOString(),
        result
      });
      return isNew ? attachSessionCookie(res, userId) : res;
    }

    const result = await syncEngine.syncAllTracked(userId);
    const changesCount = result.results.reduce(
      (sum, item) => sum + item.changesDetected.length,
      0
    );
    const res = NextResponse.json({
      success: result.success,
      count: result.count,
      changesCount,
      skippedDueToLock: result.skippedDueToLock,
      refreshedAt: new Date().toISOString(),
      results: result.results
    });
    return isNew ? attachSessionCookie(res, userId) : res;
  } catch (error: unknown) {
    console.error('[API /api/sync] POST Error:', error);
    return NextResponse.json(
      { error: 'Sync failed', message: safeErrorMessage(error, 'Sync failed') },
      { status: 500 }
    );
  }
}

export async function GET() {
  const db = getDatabase();
  const syncEngine = getSyncEngine();

  const recentLogs = db.syncLogs.getRecent(15);
  const isSyncing = syncEngine.isSyncing();

  return NextResponse.json({
    isSyncing,
    recentLogs
  });
}
