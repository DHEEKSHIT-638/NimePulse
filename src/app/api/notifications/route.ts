import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { AppNotification } from '@/lib/types/schedule';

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
  try {
    const { userId, isNew } = getOrCreateUserId(request);
    const body = await request.json();
    const { animeId, animeTitle, type, title, message, episodeNumber } = body;

    if (!title || !message) {
      return NextResponse.json({ error: 'title and message are required' }, { status: 400 });
    }

    const db = getDatabase();
    const notif: AppNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userId,
      animeId: animeId || 'system',
      animeTitle: animeTitle || 'System Alert',
      episodeNumber,
      type: type || 'EPISODE_AIRING',
      title,
      message,
      isRead: false,
      createdAt: new Date().toISOString()
    };

    db.notifications.add(notif);

    const res = NextResponse.json({ success: true, notification: notif });
    return isNew ? attachSessionCookie(res, userId) : res;
  } catch (error: any) {
    console.error('[API /api/notifications] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to create notification', message: error.message },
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

    if (id) {
      db.notifications.markAsRead(id, userId);
      const res = NextResponse.json({ success: true, id });
      return isNew ? attachSessionCookie(res, userId) : res;
    }

    return NextResponse.json({ error: 'Provide id or markAll' }, { status: 400 });
  } catch (error: any) {
    console.error('[API /api/notifications] PATCH Error:', error);
    return NextResponse.json(
      { error: 'Failed to update notifications', message: error.message },
      { status: 500 }
    );
  }
}
