import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { SyncEngine } from '@/lib/sync/syncEngine';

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
  try {
    const body = await request.json().catch(() => ({}));
    const { animeId } = body;
    const syncEngine = getSyncEngine();

    if (animeId) {
      const result = await syncEngine.syncSingle(animeId);
      return NextResponse.json({ success: result.success, result });
    }

    const result = await syncEngine.syncAllTracked();
    return NextResponse.json({
      success: result.success,
      count: result.count,
      skippedDueToLock: result.skippedDueToLock,
      results: result.results
    });
  } catch (error: any) {
    console.error('[API /api/sync] POST Error:', error);
    return NextResponse.json(
      { error: 'Sync failed', message: error.message },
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
