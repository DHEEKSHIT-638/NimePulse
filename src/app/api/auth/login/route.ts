import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getStorageMode } from '@/lib/db/cloudStore';
import { hydrateMissingLibraryMetadata, ingestClientLibraryRecords } from '@/lib/db/libraryHydrator';
import { attachSessionCookie, getOrCreateUserId } from '@/lib/auth/session';
import {
  DUMMY_SCRYPT_HASH,
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  verifyPassword
} from '@/lib/auth/password';
import { checkDistributedRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import {
  readSafeJsonBody,
  safeErrorMessage,
  verifySameOrigin
} from '@/lib/security/validators';
import { dedupeHistoryList } from '@/lib/domain/searchHistory';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const ip = getClientIp(request);
  const ipLimit = await checkDistributedRateLimit(`auth:login:ip:${ip}`, {
    windowMs: 60_000,
    maxRequests: 12,
    tier: 'auth'
  });
  if (!ipLimit.allowed) {
    return rateLimitResponse(ipLimit.retryAfterSec, 'Too many sign-in attempts. Please wait a minute.');
  }

  const parsed = await readSafeJsonBody(request, 524_288);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  try {
    const username = normalizeUsername(parsed.data.username);
    const password = parsed.data.password;

    if (!isValidUsername(username)) {
      return NextResponse.json(
        {
          code: 'INVALID_FORMAT',
          error: 'Username must be 3–24 characters using letters, numbers, _, ., or -.'
        },
        { status: 400 }
      );
    }

    const userLimit = await checkDistributedRateLimit(`auth:login:user:${username.toLowerCase()}`, {
      windowMs: 300_000,
      maxRequests: 12,
      tier: 'auth'
    });
    if (!userLimit.allowed) {
      return rateLimitResponse(userLimit.retryAfterSec, 'Too many attempts for this account. Try again shortly.');
    }

    const db = getDatabase();
    const account = await db.hydrateAccountFromCloud(username);
    if (!account) {
      // Equalize scrypt latency on unknown usernames to prevent timing side-channels
      verifyPassword(typeof password === 'string' ? password : 'dummy_password', DUMMY_SCRYPT_HASH);
      return NextResponse.json(
        {
          code: 'ACCOUNT_NOT_FOUND',
          error: `No account found for "@${username}". Create a new account to save your progress!`
        },
        { status: 404 }
      );
    }

    if (!isValidPassword(password) || !verifyPassword(password, account.passwordHash)) {
      return NextResponse.json(
        {
          code: 'INVALID_PASSWORD',
          error: 'Incorrect password for this account. Please check your password and try again.'
        },
        { status: 401 }
      );
    }

    await db.hydrateUserFromCloud(account.userId);

    const mergeGuest = parsed.data.mergeGuest !== false;
    let mergedCount = 0;

    if (mergeGuest) {
      const { userId: guestUserId, isNew: isNewGuest } = getOrCreateUserId(request);
      if (!isNewGuest && guestUserId !== account.userId) {
        await db.hydrateUserFromCloud(guestUserId);
        mergedCount += db.accounts.mergeGuestIntoAccount(guestUserId, account.userId);
      }

      mergedCount += ingestClientLibraryRecords(db, account.userId, parsed.data.clientLibrary);

      if (Array.isArray(parsed.data.clientHistory)) {
        const incoming = parsed.data.clientHistory.filter((v): v is string => typeof v === 'string');
        const existingHistory = db.history.get(account.userId);
        db.history.set(account.userId, dedupeHistoryList([...existingHistory, ...incoming]));
      }
    }

    const { records: hydratedLibrary } = await hydrateMissingLibraryMetadata(db, account.userId);
    await db.syncUserToCloud(account.userId);

    const res = NextResponse.json(
      {
        success: true,
        user: {
          username: account.username,
          shareId: account.shareId,
          createdAt: account.createdAt
        },
        mergedCount,
        library: hydratedLibrary,
        searchHistory: db.history.get(account.userId),
        storageMode: getStorageMode()
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );

    return attachSessionCookie(res, account.userId, request);
  } catch (error: unknown) {
    console.error('[API /api/auth/login] POST Error:', error);
    return NextResponse.json(
      { error: safeErrorMessage(error, 'Failed to sign in') },
      { status: 500 }
    );
  }
}
