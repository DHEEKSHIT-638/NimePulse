import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getStorageMode } from '@/lib/db/cloudStore';
import { attachSessionCookie, getOrCreateUserId } from '@/lib/auth/session';
import {
  hashPassword,
  isValidPassword,
  isValidUsername,
  normalizeUsername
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

  const limit = checkRateLimit(`auth:register:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 10
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec, 'Too many registration attempts. Please wait a minute.');
  }

  const parsed = await readSafeJsonBody(request, 65_536);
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

    if (Array.isArray(parsed.data.clientLibrary)) {
      for (const rawItem of parsed.data.clientLibrary.slice(0, 200)) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const item = rawItem as Record<string, unknown>;
        if (!isValidAnimeId(item.animeId)) continue;
        if (!db.library.get(newUserId, item.animeId)) {
          const rec: UserTrackingRecord = {
            id: `track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            userId: newUserId,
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
      const existingHistory = db.history.get(newUserId);
      db.history.set(newUserId, dedupeHistoryList([...existingHistory, ...incoming]));
    }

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
        library: db.library.getAll(newUserId),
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
