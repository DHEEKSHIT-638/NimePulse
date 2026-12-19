import { NextRequest, NextResponse } from 'next/server';
import { getVapidConfig } from '@/lib/push/webPush';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';

export async function GET(request: NextRequest) {
  const limit = checkRateLimit(`push:key:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 60
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const vapid = getVapidConfig();
  return NextResponse.json(
    {
      enabled: vapid !== null,
      publicKey: vapid ? vapid.publicKey : null
    },
    { headers: { 'Cache-Control': 'private, max-age=300' } }
  );
}
