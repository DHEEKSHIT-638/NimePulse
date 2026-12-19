import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { checkDistributedRateLimit, checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import { AppNotification } from '@/lib/types/schedule';
import {
  isSafeIdentifier,
  isValidAnimeId,
  readSafeJsonBody,
  safeErrorMessage,
  sanitizeIntRange,
  sanitizeNotificationType,
  sanitizeText,
  verifySameOrigin
} from '@/lib/security/validators';

export async function GET(request: NextRequest) {
  const limit = checkRateLimit(`notifications:get:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 90
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();
  if (!isNew) {
    await db.hydrateUserFromCloud(userId);
  }
  const notifications = db.notifications.list(userId);
  const unread = db.notifications.getUnread(userId);

  const res = NextResponse.json(
    {
      notifications,
      unreadCount: unread.length
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );

  return isNew ? attachSessionCookie(res, userId, request) : res;
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`notifications:post:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 30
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
    const { animeId, animeTitle, type, title, message, episodeNumber } = parsed.data;

    const cleanTitle = sanitizeText(title, 160);
    const cleanMessage = sanitizeText(message, 500);
    if (!cleanTitle || !cleanMessage) {
      return NextResponse.json({ error: 'title and message are required' }, { status: 400 });
    }

    const db = getDatabase();
    if (!isNew) {
      await db.hydrateUserFromCloud(userId);
    }
    const notif: AppNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userId,
      animeId: isValidAnimeId(animeId) ? animeId : 'system',
      animeTitle: sanitizeText(animeTitle, 160) || 'System Alert',
      episodeNumber:
        episodeNumber !== undefined ? sanitizeIntRange(episodeNumber, 1, 5000, 1) : undefined,
      type: sanitizeNotificationType(type, 'EPISODE_AIRING'),
      title: cleanTitle,
      message: cleanMessage,
      isRead: false,
      createdAt: new Date().toISOString()
    };

    const created = db.notifications.add(notif);
    if (created) {
      await db.syncUserToCloud(userId);
    }

    const res = NextResponse.json(
      { success: true, created, notification: notif },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
    return isNew ? attachSessionCookie(res, userId, request) : res;
  } catch (error: unknown) {
    console.error('[API /api/notifications] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to create notification', message: safeErrorMessage(error, 'Failed to create notification') },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`notifications:patch:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 60
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const parsed = await readSafeJsonBody(request, 4_096);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  try {
    const { userId, isNew } = getOrCreateUserId(request);
    const { id, markAll } = parsed.data;
    const db = getDatabase();
    if (!isNew) {
      await db.hydrateUserFromCloud(userId);
    }

    if (markAll === true) {
      db.notifications.markAllAsRead(userId);
      await db.syncUserToCloud(userId);
      const res = NextResponse.json(
        { success: true, markedAll: true },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
      return isNew ? attachSessionCookie(res, userId, request) : res;
    }

    if (isSafeIdentifier(id)) {
      db.notifications.markAsRead(id, userId);
      await db.syncUserToCloud(userId);
      const res = NextResponse.json(
        { success: true, id },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
      return isNew ? attachSessionCookie(res, userId, request) : res;
    }

    return NextResponse.json({ error: 'Provide valid id or markAll' }, { status: 400 });
  } catch (error: unknown) {
    console.error('[API /api/notifications] PATCH Error:', error);
    return NextResponse.json(
      { error: 'Failed to update notifications', message: safeErrorMessage(error, 'Failed to update notifications') },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`notifications:delete:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 60
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  try {
    const { searchParams } = new URL(request.url);
    const idParam = searchParams.get('id');
    const clearReadParam = searchParams.get('clearRead') === 'true';

    const { userId, isNew } = getOrCreateUserId(request);
    const db = getDatabase();
    if (!isNew) {
      await db.hydrateUserFromCloud(userId);
    }

    if (clearReadParam) {
      const removedCount = db.notifications.clearRead(userId);
      if (removedCount > 0) {
        await db.syncUserToCloud(userId);
      }
      const res = NextResponse.json(
        { success: true, removedCount },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
      return isNew ? attachSessionCookie(res, userId, request) : res;
    }

    if (isSafeIdentifier(idParam)) {
      const deleted = db.notifications.delete(idParam, userId);
      if (deleted) {
        await db.syncUserToCloud(userId);
      }
      const res = NextResponse.json(
        { success: true, deleted, id: idParam },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
      return isNew ? attachSessionCookie(res, userId, request) : res;
    }

    return NextResponse.json({ error: 'Provide valid id or clearRead=true' }, { status: 400 });
  } catch (error: unknown) {
    console.error('[API /api/notifications] DELETE Error:', error);
    return NextResponse.json(
      { error: 'Failed to delete notifications', message: safeErrorMessage(error, 'Failed to delete notifications') },
      { status: 500 }
    );
  }
}
