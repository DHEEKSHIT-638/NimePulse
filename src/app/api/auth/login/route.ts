import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getStorageMode } from '@/lib/db/cloudStore';
import { attachSessionCookie, getOrCreateUserId } from '@/lib/auth/session';
import {
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  verifyPassword
} from '@/lib/auth/password';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import {
  isValidAnimeId,
  readSafeJsonBody,
  safeErrorMessage,
  sanitizeIntRange,
  sanitizeScore,
  sanitizeText,
  sanitizeTrackingStatus,
  verifySameOrigin
} from '@/lib/security/validators';
import { dedupeHistoryList } from '@/lib/domain/searchHistory';
import { UserTrackingRecord } from '@/lib/types/library';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const ip = getClientIp(request);
  const ipLimit = checkRateLimit(`auth:login:ip:${ip}`, {
    windowMs: 60_000,
    maxRequests: 12
  });
  if (!ipLimit.allowed) {
    return rateLimitResponse(ipLimit.retryAfterSec, 'Too many sign-in attempts. Please wait a minute.');
  }

  const parsed = await readSafeJsonBody(request, 65_536);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  try {
    const username = normalizeUsername(parsed.data.username);
    const password = parsed.data.password;

    if (!isValidUsername(username) || !isValidPassword(password)) {
      return NextResponse.json(
        { error: 'Invalid username or password.' },
        { status: 401 }
      );
    }

    const userLimit = checkRateLimit(`auth:login:user:${username.toLowerCase()}`, {
      windowMs: 300_000,
      maxRequests: 15
    });
    if (!userLimit.allowed) {
      return rateLimitResponse(userLimit.retryAfterSec, 'Too many attempts for this account. Try again shortly.');
    }

    const db = getDatabase();
    const account = await db.hydrateAccountFromCloud(username);
    if (!account || !verifyPassword(password, account.passwordHash)) {
      return NextResponse.json(
        { error: 'Invalid username or password.' },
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

      if (Array.isArray(parsed.data.clientLibrary)) {
        const now = new Date().toISOString();
        for (const rawItem of parsed.data.clientLibrary.slice(0, 200)) {
          if (!rawItem || typeof rawItem !== 'object') continue;
          const item = rawItem as Record<string, unknown>;
          if (!isValidAnimeId(item.animeId)) continue;
          if (!db.library.get(account.userId, item.animeId)) {
            const rec: UserTrackingRecord = {
              id: `track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
              userId: account.userId,
              animeId: item.animeId,
              status: sanitizeTrackingStatus(item.status, 'WATCHING'),
              episodesWatched: sanitizeIntRange(item.episodesWatched, 0, 5000, 0),
              userScore: sanitizeScore(item.userScore),
              notes: sanitizeText(item.notes, 2000),
              startedAt: typeof item.startedAt === 'string' ? item.startedAt.slice(0, 64) : null,
              completedAt: typeof item.completedAt === 'string' ? item.completedAt.slice(0, 64) : null,
              createdAt: now,
              updatedAt: now
            };
            db.library.upsert(rec);
            mergedCount++;
          }
        }
      }

      if (Array.isArray(parsed.data.clientHistory)) {
        const incoming = parsed.data.clientHistory.filter((v): v is string => typeof v === 'string');
        const existingHistory = db.history.get(account.userId);
        db.history.set(account.userId, dedupeHistoryList([...existingHistory, ...incoming]));
      }
    }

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
        library: db.library.getAll(account.userId),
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
