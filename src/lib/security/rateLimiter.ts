import { NextRequest, NextResponse } from 'next/server';
import { apiRatelimit, authRatelimit } from '@/lib/redis';

interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  forceInTest?: boolean;
}

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

const MAX_TRACKED_KEYS = 2000;
const buckets = new Map<string, number[]>();
const IP_FORMAT_RE = /^[0-9a-fA-F:.]{3,45}$/;

export function getClientIp(request: NextRequest): string {
  // Prefer platform-verified headers before generic x-forwarded-for to mitigate header spoofing
  const candidates = [
    request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim(),
    request.headers.get('cf-connecting-ip')?.trim(),
    request.headers.get('x-real-ip')?.trim(),
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  ];

  for (const cand of candidates) {
    if (cand && IP_FORMAT_RE.test(cand)) {
      return cand.slice(0, 64);
    }
  }
  return '127.0.0.1';
}

export function checkRateLimit(key: string, options: RateLimitOptions): RateLimitResult {
  if (process.env.NODE_ENV === 'test' && !options.forceInTest) {
    return { allowed: true, remaining: options.maxRequests, retryAfterSec: 0 };
  }

  const now = Date.now();
  const windowStart = now - options.windowMs;
  const existing = buckets.get(key) || [];
  const active = existing.filter((ts) => ts > windowStart);

  if (active.length >= options.maxRequests) {
    const oldest = active[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
    buckets.set(key, active);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  active.push(now);
  buckets.set(key, active);

  // Evict stale keys when bucket map grows large
  if (buckets.size > MAX_TRACKED_KEYS) {
    for (const [entryKey, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => ts > windowStart);
      if (fresh.length === 0) {
        buckets.delete(entryKey);
      }
      if (buckets.size <= MAX_TRACKED_KEYS / 2) break;
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, options.maxRequests - active.length),
    retryAfterSec: 0
  };
}

export function rateLimitResponse(
  retryAfterSec: number,
  message: string = 'Too many requests. Please wait a moment and try again.'
): NextResponse {
  return NextResponse.json(
    { error: message, retryAfterSec },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSec)
      }
    }
  );
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}

export async function checkDistributedRateLimit(
  key: string,
  options: RateLimitOptions & { tier?: 'api' | 'auth' }
): Promise<RateLimitResult> {
  if (process.env.NODE_ENV === 'test' && !options.forceInTest) {
    return { allowed: true, remaining: options.maxRequests, retryAfterSec: 0 };
  }

  const limiter = options.tier === 'auth' ? authRatelimit : apiRatelimit;
  if (!limiter) {
    return checkRateLimit(key, options);
  }

  try {
    const result = await limiter.limit(key);
    await result.pending;
    if (!result.success) {
      const retryAfterSec = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
      return { allowed: false, remaining: 0, retryAfterSec };
    }
    return {
      allowed: true,
      remaining: Math.max(0, result.remaining),
      retryAfterSec: 0
    };
  } catch {
    return checkRateLimit(key, options);
  }
}
