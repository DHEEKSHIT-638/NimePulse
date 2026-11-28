import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import { AppNotification } from '@/lib/types/schedule';
import {
  isSafeIdentifier,
  isValidAnimeId,
  safeErrorMessage,
  sanitizeIntRange,
  sanitizeNotificationType,
  sanitizeText
} from '@/lib/security/validators';

export async function GET(request: NextRequest) {
  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();
  const notifications = db.notifications.list(userId);
  const unread = db.notifications.getUnread(userId);

  const res = NextResponse.json({
    notifications,
    unreadCount: unread.length,
    userId
  });

  return isNew ? attachSessionCookie(res, userId) : res;
}

export async function POST(request: NextRequest) {
  const limit = checkRateLimit(`notifications:post:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 30
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  try {
    const { userId, isNew } = getOrCreateUserId(request);
    const body = await request.json();
    const { animeId, animeTitle, type, title, message, episodeNumber } = body;

    const cleanTitle = sanitizeText(title, 160);
    const cleanMessage = sanitizeText(message, 500);
    if (!cleanTitle || !cleanMessage) {
      return NextResponse.json({ error: 'title and message are required' }, { status: 400 });
    }

    const db = getDatabase();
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

    db.notifications.add(notif);

    const res = NextResponse.json({ success: true, notification: notif });
    return isNew ? attachSessionCookie(res, userId) : res;
  } catch (error: unknown) {
    console.error('[API /api/notifications] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to create notification', message: safeErrorMessage(error, 'Failed to create notification') },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { userId, isNew } = getOrCreateUserId(request);
    const body = await request.json();
    const { id, markAll } = body;
    const db = getDatabase();

    if (markAll) {
      db.notifications.markAllAsRead(userId);
      const res = NextResponse.json({ success: true, markedAll: true });
      return isNew ? attachSessionCookie(res, userId) : res;
    }

    if (isSafeIdentifier(id)) {
      db.notifications.markAsRead(id, userId);
      const res = NextResponse.json({ success: true, id });
      return isNew ? attachSessionCookie(res, userId) : res;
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
