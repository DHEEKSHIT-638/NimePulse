import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { Ratelimit } from '@upstash/ratelimit';
import { apiRatelimit, authRatelimit, redis } from '@/lib/redis';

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
const HEADER_NAME_RE = /^[a-z0-9-]+$/;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const DISALLOWED_PROXY_HEADERS = new Set(['x-internal-client-ip', 'x-internal-client-ip-sig']);
let warnedMissingTrustedIp = false;
let warnedMissingProxyHeader = false;

function normalizeIpCandidate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const firstHop = raw.split(',')[0]?.trim().replace(/^::ffff:/i, '');
  if (!firstHop || !IP_FORMAT_RE.test(firstHop)) return null;
  return firstHop.slice(0, 64);
}

function readFirstValidIp(request: NextRequest, headerNames: string[]): string | null {
  for (const name of headerNames) {
    const ip = normalizeIpCandidate(request.headers.get(name));
    if (ip) return ip;
  }
  return null;
}

function verifySignedSocketIp(request: NextRequest): string | null {
  const secret = process.env.INTERNAL_IP_SIGNING_SECRET;
  if (!secret || secret.length < 32) return null;

  const ip = normalizeIpCandidate(request.headers.get('x-internal-client-ip'));
  const sig = request.headers.get('x-internal-client-ip-sig')?.trim();
  if (!ip || !sig || !/^[0-9a-f]{64}$/i.test(sig)) return null;

  const expectedHex = crypto.createHmac('sha256', secret).update(ip).digest('hex');
  const providedBuf = Buffer.from(sig, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (providedBuf.length !== expectedBuf.length) return null;

  return crypto.timingSafeEqual(providedBuf, expectedBuf) ? ip : null;
}

function getConfiguredProxyHeader(): string | null {
  const configured = process.env.TRUSTED_PROXY_HEADER?.trim().toLowerCase();
  if (!configured || !HEADER_NAME_RE.test(configured) || DISALLOWED_PROXY_HEADERS.has(configured)) {
    return null;
  }
  return configured;
}

function isLoopbackRequest(request: NextRequest): boolean {
  const hostHeader = (request.headers.get('host') || '').split(':')[0]?.trim().toLowerCase();
  if (LOOPBACK_HOSTS.has(hostHeader)) return true;
  try {
    return LOOPBACK_HOSTS.has(new URL(request.url).hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function getClientIp(request: NextRequest): string {
  // 1. Platform edge proxy (Vercel strips & overwrites x-vercel-forwarded-for at the edge)
  if (process.env.VERCEL === '1') {
    const edgeIp = readFirstValidIp(request, ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for']);
    if (edgeIp) return edgeIp;
  }

  // 2. Explicitly opted-in reverse proxy (Nginx, Caddy, Cloudflare) requires an explicit
  //    single TRUSTED_PROXY_HEADER overwritten by the proxy so attackers cannot forge
  //    unrelated forwarding headers (e.g. CF-Connecting-IP when only X-Real-IP is set).
  if (process.env.TRUST_PROXY === 'true') {
    const trustedHeader = getConfiguredProxyHeader();
    if (trustedHeader) {
      const proxyIp = readFirstValidIp(request, [trustedHeader]);
      if (proxyIp) return proxyIp;
    } else if (!warnedMissingProxyHeader) {
      warnedMissingProxyHeader = true;
      console.warn(
        '[RateLimiter] TRUST_PROXY=true requires TRUSTED_PROXY_HEADER to be set to the exact header overwritten by your reverse proxy (e.g. x-real-ip or cf-connecting-ip).'
      );
    }
  }

  // 3. Self-hosted Node entrypoint (server.mjs) HMAC-authenticated TCP peer IP
  const socketIp = verifySignedSocketIp(request);
  if (socketIp) return socketIp;

  // 4. Unit/integration test requests synthesize client IPs via forwarding headers
  if (process.env.NODE_ENV === 'test') {
    return (
      readFirstValidIp(request, [
        'x-vercel-forwarded-for',
        'cf-connecting-ip',
        'x-real-ip',
        'x-forwarded-for'
      ]) || '127.0.0.1'
    );
  }

  // 5. Local development / loopback requests legitimately originate from localhost
  if (process.env.NODE_ENV === 'development' || isLoopbackRequest(request)) {
    return '127.0.0.1';
  }

  if (!warnedMissingTrustedIp) {
    warnedMissingTrustedIp = true;
    console.warn(
      '[RateLimiter] No trusted client-IP source configured. Run `pnpm start` (server.mjs) for verified socket IPs, or set TRUST_PROXY=true behind a reverse proxy that sanitizes forwarding headers.'
    );
  }

  // Reject unverified forwarding headers instead of letting attackers spoof rate-limit keys.
  return 'unverified-client';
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

const dynamicLimiters = new Map<string, Ratelimit>();

function getLimiterForOptions(options: RateLimitOptions & { tier?: 'api' | 'auth' }): Ratelimit | null {
  if (!redis) return null;
  const windowSec = Math.max(1, Math.round(options.windowMs / 1000));
  if (options.tier === 'auth' && options.maxRequests === 10 && windowSec === 60 && authRatelimit) {
    return authRatelimit;
  }
  if (options.tier === 'api' && options.maxRequests === 60 && windowSec === 60 && apiRatelimit) {
    return apiRatelimit;
  }

  const cacheKey = `${options.tier || 'custom'}:${options.maxRequests}:${windowSec}`;
  const existing = dynamicLimiters.get(cacheKey);
  if (existing) return existing;

  const created = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(options.maxRequests, `${windowSec} s`),
    analytics: true,
    prefix: `nimepulse:rl:${options.tier || 'api'}:${options.maxRequests}:${windowSec}`
  });
  dynamicLimiters.set(cacheKey, created);
  return created;
}

export async function checkDistributedRateLimit(
  key: string,
  options: RateLimitOptions & { tier?: 'api' | 'auth' }
): Promise<RateLimitResult> {
  if (process.env.NODE_ENV === 'test' && !options.forceInTest) {
    return { allowed: true, remaining: options.maxRequests, retryAfterSec: 0 };
  }

  const limiter = getLimiterForOptions(options);
  if (!limiter) {
    return checkRateLimit(key, options);
  }

  try {
    const result = await Promise.race([
      limiter.limit(key),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1000))
    ]);
    if (!result) {
      return checkRateLimit(key, options);
    }
    void result.pending.catch(() => {});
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
