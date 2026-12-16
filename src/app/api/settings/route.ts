import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { checkDistributedRateLimit, checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import {
  readSafeJsonBody,
  safeErrorMessage,
  sanitizeSettingsPatch,
  verifySameOrigin
} from '@/lib/security/validators';

export async function GET(request: NextRequest) {
  const limit = checkRateLimit(`settings:get:${getClientIp(request)}`, {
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
  const settings = db.settings.get(userId);
  const res = NextResponse.json(
    { settings },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
  return isNew ? attachSessionCookie(res, userId, request) : res;
}

export async function PATCH(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`settings:patch:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 40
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
    const cleanPatch = sanitizeSettingsPatch(parsed.data);
    const db = getDatabase();
    if (!isNew) {
      await db.hydrateUserFromCloud(userId);
    }
    const updated = db.settings.update(userId, cleanPatch);
    await db.syncUserToCloud(userId);
    const res = NextResponse.json(
      { success: true, settings: updated },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
    return isNew ? attachSessionCookie(res, userId, request) : res;
  } catch (error: unknown) {
    console.error('[API /api/settings] PATCH Error:', error);
    return NextResponse.json(
      { error: 'Failed to update settings', message: safeErrorMessage(error, 'Failed to update settings') },
      { status: 500 }
    );
  }
}
