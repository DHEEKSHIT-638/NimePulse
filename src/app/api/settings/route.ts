import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';

export async function GET(request: NextRequest) {
  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();
  const settings = db.settings.get(userId);
  const res = NextResponse.json({ settings, userId });
  return isNew ? attachSessionCookie(res, userId) : res;
}

export async function PATCH(request: NextRequest) {
  try {
    const { userId, isNew } = getOrCreateUserId(request);
    const body = await request.json();
    const db = getDatabase();
    const updated = db.settings.update(userId, body);
    const res = NextResponse.json({ success: true, settings: updated, userId });
    return isNew ? attachSessionCookie(res, userId) : res;
  } catch (error: any) {
    console.error('[API /api/settings] PATCH Error:', error);
    return NextResponse.json(
      { error: 'Failed to update settings', message: error.message },
      { status: 500 }
    );
  }
}
