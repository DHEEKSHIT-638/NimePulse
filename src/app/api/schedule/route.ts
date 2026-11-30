import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { buildWeeklyScheduleData } from '@/lib/domain/scheduleService';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { isValidTimezone, safeErrorMessage } from '@/lib/security/validators';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();
  const settings = db.settings.get(userId);

  const requestedTz = searchParams.get('timezone');
  const timezone = isValidTimezone(requestedTz)
    ? requestedTz.trim()
    : settings.preferredTimezone || 'UTC';
  const trackedOnly = searchParams.get('trackedOnly') === 'true';
  const forceRefresh = searchParams.get('refresh') === '1';

  try {
    const payload = await buildWeeklyScheduleData({
      userId,
      timezone,
      trackedOnly,
      forceRefresh
    });

    const res = NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'no-store'
      }
    });

    return isNew ? attachSessionCookie(res, userId) : res;
  } catch (error: unknown) {
    console.error('[API /api/schedule] Error:', error);
    return NextResponse.json(
      {
        error: 'Failed to retrieve release schedule',
        message: safeErrorMessage(error, 'Failed to retrieve release schedule')
      },
      { status: 500 }
    );
  }
}
