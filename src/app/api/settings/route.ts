import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { safeErrorMessage, sanitizeSettingsPatch } from '@/lib/security/validators';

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
    const cleanPatch = sanitizeSettingsPatch(body);
    const db = getDatabase();
    const updated = db.settings.update(userId, cleanPatch);
    const res = NextResponse.json({ success: true, settings: updated, userId });
    return isNew ? attachSessionCookie(res, userId) : res;
  } catch (error: unknown) {
    console.error('[API /api/settings] PATCH Error:', error);
    return NextResponse.json(
      { error: 'Failed to update settings', message: safeErrorMessage(error, 'Failed to update settings') },
      { status: 500 }
    );
  }
}
