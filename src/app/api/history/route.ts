import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { attachSessionCookie, getOrCreateUserId } from '@/lib/auth/session';
import { dedupeHistoryList } from '@/lib/domain/searchHistory';
import { checkDistributedRateLimit, checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import { readSafeJsonBody, safeErrorMessage, verifySameOrigin } from '@/lib/security/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const limit = checkRateLimit(`history:get:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 60
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();
  if (!isNew) {
    await db.hydrateUserFromCloud(userId);
  }

  const res = NextResponse.json(
    { history: db.history.get(userId) },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
  return isNew ? attachSessionCookie(res, userId, request) : res;
}

export async function PUT(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`history:put:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 60
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const parsed = await readSafeJsonBody(request, 8_192);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  try {
    const { userId, isNew } = getOrCreateUserId(request);
    const db = getDatabase();
    if (!isNew) {
      await db.hydrateUserFromCloud(userId);
    }

    const rawItems = Array.isArray(parsed.data.history)
      ? parsed.data.history.filter((v): v is string => typeof v === 'string')
      : [];

    const saved = db.history.set(userId, dedupeHistoryList(rawItems));
    await db.syncUserToCloud(userId);

    const res = NextResponse.json(
      { success: true, history: saved },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
    return isNew ? attachSessionCookie(res, userId, request) : res;
  } catch (error: unknown) {
    console.error('[API /api/history] PUT Error:', error);
    return NextResponse.json(
      { error: safeErrorMessage(error, 'Failed to sync search history') },
      { status: 500 }
    );
  }
}
