import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';

export async function GET() {
  const db = getDatabase();
  const notifications = db.notifications.list('local_user');
  const unread = db.notifications.getUnread('local_user');

  return NextResponse.json({
    notifications,
    unreadCount: unread.length
  });
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, markAll } = body;
    const db = getDatabase();

    if (markAll) {
      db.notifications.markAllAsRead('local_user');
      return NextResponse.json({ success: true, markedAll: true });
    }

    if (id) {
      db.notifications.markAsRead(id, 'local_user');
      return NextResponse.json({ success: true, id });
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
