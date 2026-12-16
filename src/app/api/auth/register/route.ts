import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getStorageMode } from '@/lib/db/cloudStore';
import { hydrateMissingLibraryMetadata, ingestClientLibraryRecords } from '@/lib/db/libraryHydrator';
import { attachSessionCookie, getOrCreateUserId } from '@/lib/auth/session';
import {
  hashPassword,
  isValidPassword,
  isValidUsername,
  normalizeUsername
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

  const limit = await checkDistributedRateLimit(`auth:register:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 10,
    tier: 'auth'
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec, 'Too many registration attempts. Please wait a minute.');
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
        { error: 'Username must be 3-24 characters using letters, numbers, _, ., or -.' },
        { status: 400 }
      );
    }
    if (!isValidPassword(password)) {
      return NextResponse.json(
        { error: 'Password must be between 8 and 128 characters.' },
        { status: 400 }
      );
    }

    const db = getDatabase();
    const existing = await db.hydrateAccountFromCloud(username);
    if (existing) {
      return NextResponse.json(
        { error: 'That username is already registered. Please sign in instead.' },
        { status: 409 }
      );
    }

    const { userId: guestUserId, isNew: isNewGuest } = getOrCreateUserId(request);
    if (!isNewGuest) {
      await db.hydrateUserFromCloud(guestUserId);
    }

    const now = new Date().toISOString();
    const newUserId = `usr_${crypto.randomUUID()}`;
    const shareId = `shr_${crypto.randomBytes(12).toString('base64url')}`;
    const account = {
      userId: newUserId,
      username,
      usernameLower: username.toLowerCase(),
      passwordHash: hashPassword(password),
      shareId,
      createdAt: now,
      updatedAt: now
    };

    db.accounts.create(account);

    // Merge guest server session + optional client vault snapshot into the new account
    let mergedCount = 0;
    if (!isNewGuest) {
      mergedCount += db.accounts.mergeGuestIntoAccount(guestUserId, newUserId);
    }

    mergedCount += ingestClientLibraryRecords(db, newUserId, parsed.data.clientLibrary);

    if (Array.isArray(parsed.data.clientHistory)) {
      const incoming = parsed.data.clientHistory.filter((v): v is string => typeof v === 'string');
      const existingHistory = db.history.get(newUserId);
      db.history.set(newUserId, dedupeHistoryList([...existingHistory, ...incoming]));
    }

    const { records: hydratedLibrary } = await hydrateMissingLibraryMetadata(db, newUserId);
    await db.syncAccountToCloud(account);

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
        searchHistory: db.history.get(newUserId),
        storageMode: getStorageMode()
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );

    return attachSessionCookie(res, newUserId, request);
  } catch (error: unknown) {
    console.error('[API /api/auth/register] POST Error:', error);
    return NextResponse.json(
      { error: safeErrorMessage(error, 'Failed to create account') },
      { status: 500 }
    );
  }
}
