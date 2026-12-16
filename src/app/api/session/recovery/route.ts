import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { attachSessionCookie, getOrCreateUserId } from '@/lib/auth/session';
import { checkDistributedRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import {
  readSafeJsonBody,
  safeErrorMessage,
  verifySameOrigin
} from '@/lib/security/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = await checkDistributedRateLimit(`session:recovery:get:${ip}`, {
    windowMs: 60_000,
    maxRequests: 30,
    tier: 'auth'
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
    if (account) {
      return NextResponse.json(
        {
          code: 'REGISTERED_ACCOUNT_USE_PASSWORD',
          error: 'Registered accounts use password sign-in instead of guest vault recovery keys.'
        },
        { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
    const recoveryKey = db.vaults.getOrCreateKey(userId);
    const shareId = db.shares.getOrCreateShareId(userId);
    const trackedCount = db.library.getAll(userId).length;
    await db.syncUserToCloud(userId);

    const res = NextResponse.json(
      {
        recoveryKey,
        trackedCount,
        shareId
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
    return isNew ? attachSessionCookie(res, userId, request) : res;
  } catch (error: unknown) {
    console.error('[API /api/session/recovery] GET Error:', error);
    return NextResponse.json(
      { error: safeErrorMessage(error, 'Failed to read vault recovery key') },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const ip = getClientIp(request);
  const limit = await checkDistributedRateLimit(`session:recovery:post:${ip}`, {
    windowMs: 60_000,
    maxRequests: 10,
    tier: 'auth'
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec, 'Too many recovery attempts. Please wait a minute.');
  }

  const parsed = await readSafeJsonBody(request, 4_096);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  try {
    const body = parsed.data;
    const db = getDatabase();

    if (body.action === 'rotate') {
      const { userId, isNew } = getOrCreateUserId(request);
      if (!isNew) {
        await db.hydrateUserFromCloud(userId);
      }
      const account = await db.hydrateAccountByUserIdFromCloud(userId);
      if (account) {
        return NextResponse.json(
          {
            code: 'REGISTERED_ACCOUNT_USE_PASSWORD',
            error: 'Registered accounts use password sign-in instead of guest vault recovery keys.'
          },
          { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
        );
      }
      const previousKey = db.getRawData().userVaultKeys?.[userId] || null;
      const nextKey = db.vaults.rotateKey(userId);
      await db.syncUserToCloud(userId, previousKey);
      const res = NextResponse.json(
        {
          success: true,
          action: 'rotated',
          recoveryKey: nextKey,
          trackedCount: db.library.getAll(userId).length
        },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
      return attachSessionCookie(res, userId, request);
    }

    const token = typeof body.recoveryKey === 'string' ? body.recoveryKey.trim() : '';
    if (!db.vaults.isValidKeyFormat(token)) {
      return NextResponse.json(
        { error: 'Invalid recovery key format. Keys start with np_vault_.' },
        { status: 400 }
      );
    }

    const tokenDigest = crypto.createHash('sha256').update(token).digest('hex').slice(0, 24);
    const keyLimit = await checkDistributedRateLimit(`session:recovery:key:${tokenDigest}`, {
      windowMs: 60_000,
      maxRequests: 5,
      tier: 'auth'
    });
    if (!keyLimit.allowed) {
      return rateLimitResponse(keyLimit.retryAfterSec, 'Too many attempts for this recovery key. Please wait.');
    }

    const recoveredUserId = await db.resolveVaultFromCloud(token);
    if (!recoveredUserId) {
      return NextResponse.json(
        { error: 'Recovery key was not recognized or has been rotated.' },
        { status: 404 }
      );
    }

    const registeredAccount = await db.hydrateAccountByUserIdFromCloud(recoveredUserId);
    if (registeredAccount) {
      return NextResponse.json(
        {
          code: 'REGISTERED_ACCOUNT_USE_PASSWORD',
          error: 'Registered accounts cannot be recovered without password authentication.'
        },
        { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const trackedCount = db.library.getAll(recoveredUserId).length;
    const shareId = db.shares.getOrCreateShareId(recoveredUserId);
    const res = NextResponse.json(
      {
        success: true,
        action: 'restored',
        shareId,
        trackedCount,
        recoveryKey: token
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );

    return attachSessionCookie(res, recoveredUserId, request);
  } catch (error: unknown) {
    console.error('[API /api/session/recovery] POST Error:', error);
    return NextResponse.json(
      { error: safeErrorMessage(error, 'Failed to process recovery key') },
      { status: 500 }
    );
  }
}
