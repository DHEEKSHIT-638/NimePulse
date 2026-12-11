import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getStorageMode } from '@/lib/db/cloudStore';
import { attachSessionCookie, getOrCreateUserId } from '@/lib/auth/session';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import { safeErrorMessage } from '@/lib/security/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const limit = checkRateLimit(`auth:me:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 90
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  try {
    const { userId, isNew } = getOrCreateUserId(request);
    const db = getDatabase();
    if (!isNew) {
      await db.hydrateUserFromCloud(userId);
    }
    const account = await db.hydrateAccountByUserIdFromCloud(userId);
    const shareId = account?.shareId || db.shares.getOrCreateShareId(userId);

    const res = NextResponse.json(
      {
        authenticated: Boolean(account),
        user: account
          ? {
              username: account.username,
              shareId,
              createdAt: account.createdAt
            }
          : null,
        shareId,
        trackedCount: db.library.getAll(userId).length,
        searchHistory: db.history.get(userId),
        storageMode: getStorageMode()
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );

    return isNew ? attachSessionCookie(res, userId, request) : res;
  } catch (error: unknown) {
    console.error('[API /api/auth/me] GET Error:', error);
    return NextResponse.json(
      { error: safeErrorMessage(error, 'Failed to read session status') },
      { status: 500 }
    );
  }
}
