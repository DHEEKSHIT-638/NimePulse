import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { SyncEngine } from '@/lib/sync/syncEngine';
import { safeErrorMessage } from '@/lib/security/validators';

function isAuthorizedCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const header = request.headers.get('authorization')?.trim() || '';
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET?.trim()) {
    return NextResponse.json(
      { error: 'CRON_SECRET is not configured' },
      { status: 503 }
    );
  }
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const db = getDatabase();
    const aggregator = getProviderAggregator();
    const engine = new SyncEngine(db, aggregator);
    const result = await engine.syncAllTracked();

    const userIds = Object.keys(db.getRawData().library || {});
    await Promise.allSettled(userIds.map((u) => db.syncUserToCloud(u)));

    const changesCount = result.results.reduce(
      (sum, item) => sum + item.changesDetected.length,
      0
    );

    return NextResponse.json(
      {
        success: result.success,
        count: result.count,
        changesCount,
        skippedDueToLock: result.skippedDueToLock,
        syncedAt: new Date().toISOString()
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: unknown) {
    console.error('[API /api/cron/sync] Error:', error);
    return NextResponse.json(
      { error: 'Cron sync failed', message: safeErrorMessage(error, 'Cron sync failed') },
      { status: 500 }
    );
  }
}
