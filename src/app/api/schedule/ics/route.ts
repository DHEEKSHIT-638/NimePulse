import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { buildWeeklyScheduleData } from '@/lib/domain/scheduleService';
import { buildScheduleIcs } from '@/lib/domain/calendarExport';
import { getSiteUrl } from '@/lib/seo/siteUrl';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import { isValidTimezone } from '@/lib/security/validators';

export async function GET(request: NextRequest) {
  const limit = checkRateLimit(`schedule:ics:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 30
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const { searchParams } = new URL(request.url);
  const rawTz = searchParams.get('timezone');
  const trackedOnly = searchParams.get('trackedOnly') !== 'false';
  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();
  if (!isNew) {
    await db.hydrateUserFromCloud(userId);
  }

  const schedule = await buildWeeklyScheduleData({
    userId,
    timezone: isValidTimezone(rawTz) ? rawTz : undefined,
    trackedOnly,
    forceRefresh: false
  });

  const events = schedule.days.flatMap((d) => d.events);
  const icsBody = buildScheduleIcs(events, {
    calendarName: trackedOnly ? 'NimePulse Tracked Anime' : 'NimePulse Live Anime Schedule',
    siteUrl: getSiteUrl()
  });

  const res = new NextResponse(icsBody, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${trackedOnly ? 'nimepulse-tracked.ics' : 'nimepulse-schedule.ics'}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });

  return isNew ? attachSessionCookie(res, userId, request) : res;
}
