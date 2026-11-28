import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { attachSessionCookie, getOrCreateUserId } from '@/lib/auth/session';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import { safeErrorMessage } from '@/lib/security/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`session:recovery:get:${ip}`, {
    windowMs: 60_000,
    maxRequests: 30
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  try {
    const { userId, isNew } = getOrCreateUserId(request);
    const db = getDatabase();
    const recoveryKey = db.vaults.getOrCreateKey(userId);
    const trackedCount = db.library.getAll(userId).length;

    const res = NextResponse.json({
      recoveryKey,
      trackedCount,
      userId
    });
    return isNew ? attachSessionCookie(res, userId) : res;
  } catch (error: unknown) {
    console.error('[API /api/session/recovery] GET Error:', error);
    return NextResponse.json(
      { error: safeErrorMessage(error, 'Failed to read vault recovery key') },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`session:recovery:post:${ip}`, {
    windowMs: 60_000,
    maxRequests: 10
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec, 'Too many recovery attempts. Please wait a minute.');
  }

  try {
    const body = await request.json().catch(() => ({}));
    const db = getDatabase();

    if (body?.action === 'rotate') {
      const { userId } = getOrCreateUserId(request);
      const nextKey = db.vaults.rotateKey(userId);
      const res = NextResponse.json({
        success: true,
        action: 'rotated',
        recoveryKey: nextKey,
        trackedCount: db.library.getAll(userId).length
      });
      return attachSessionCookie(res, userId);
    }

    const token = typeof body?.recoveryKey === 'string' ? body.recoveryKey.trim() : '';
    if (!db.vaults.isValidKeyFormat(token)) {
      return NextResponse.json(
        { error: 'Invalid recovery key format. Keys start with np_vault_.' },
        { status: 400 }
      );
    }

    const recoveredUserId = db.vaults.resolveUserId(token);
    if (!recoveredUserId) {
      return NextResponse.json(
        { error: 'Recovery key was not recognized or has been rotated.' },
        { status: 404 }
      );
    }

    const trackedCount = db.library.getAll(recoveredUserId).length;
    const res = NextResponse.json({
      success: true,
      action: 'restored',
      restoredUserId: recoveredUserId,
      trackedCount,
      recoveryKey: token
    });

    return attachSessionCookie(res, recoveredUserId);
  } catch (error: unknown) {
    console.error('[API /api/session/recovery] POST Error:', error);
    return NextResponse.json(
      { error: safeErrorMessage(error, 'Failed to process recovery key') },
      { status: 500 }
    );
  }
}
