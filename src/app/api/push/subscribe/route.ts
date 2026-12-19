import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import {
  isAllowedPushEndpoint,
  isValidPushSubscription,
  isWebPushConfigured
} from '@/lib/push/webPush';
import {
  checkDistributedRateLimit,
  getClientIp,
  rateLimitResponse
} from '@/lib/security/rateLimiter';
import {
  readSafeJsonBody,
  safeErrorMessage,
  sanitizeText,
  verifySameOrigin
} from '@/lib/security/validators';

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  if (!isWebPushConfigured()) {
    return NextResponse.json(
      { error: 'Background Web Push is not configured on this server (missing VAPID keys).' },
      { status: 503 }
    );
  }

  const limit = await checkDistributedRateLimit(`push:sub:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 20
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const parsed = await readSafeJsonBody(request, 8_192);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  try {
    const subscription = parsed.data.subscription ?? parsed.data;
    if (!isValidPushSubscription(subscription)) {
      return NextResponse.json(
        { error: 'Invalid or unsupported push subscription endpoint' },
        { status: 400 }
      );
    }

    const { userId, isNew } = getOrCreateUserId(request);
    const db = getDatabase();
    if (!isNew) {
      await db.hydrateUserFromCloud(userId);
    }

    const saved = db.pushSubscriptions.upsert(userId, {
      endpoint: subscription.endpoint,
      keys: {
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth
      },
      createdAt: new Date().toISOString(),
      userAgent: sanitizeText(request.headers.get('user-agent') || '', 180)
    });

    if (!saved) {
      return NextResponse.json({ error: 'Could not save subscription' }, { status: 400 });
    }

    await db.syncUserToCloud(userId);

    const res = NextResponse.json(
      { success: true, count: db.pushSubscriptions.list(userId).length },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
    return isNew ? attachSessionCookie(res, userId, request) : res;
  } catch (error: unknown) {
    console.error('[API /api/push/subscribe] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to save push subscription', message: safeErrorMessage(error, 'Failed to save push subscription') },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const limit = await checkDistributedRateLimit(`push:unsub:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 20
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const parsed = await readSafeJsonBody(request, 4_096);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  try {
    const endpoint = parsed.data.endpoint;
    if (!isAllowedPushEndpoint(endpoint)) {
      return NextResponse.json({ error: 'Valid push endpoint is required' }, { status: 400 });
    }

    const { userId, isNew } = getOrCreateUserId(request);
    const db = getDatabase();
    if (!isNew) {
      await db.hydrateUserFromCloud(userId);
    }

    const removed = db.pushSubscriptions.remove(userId, endpoint);
    if (removed) {
      await db.syncUserToCloud(userId);
    }

    const res = NextResponse.json(
      { success: true, removed },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
    return isNew ? attachSessionCookie(res, userId, request) : res;
  } catch (error: unknown) {
    console.error('[API /api/push/subscribe] DELETE Error:', error);
    return NextResponse.json(
      { error: 'Failed to remove push subscription', message: safeErrorMessage(error, 'Failed to remove push subscription') },
      { status: 500 }
    );
  }
}
