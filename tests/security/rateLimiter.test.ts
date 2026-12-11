import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  checkDistributedRateLimit,
  checkRateLimit,
  getClientIp,
  resetRateLimitsForTests
} from '@/lib/security/rateLimiter';

describe('Rate Limiter & Client IP Security', () => {
  beforeEach(() => {
    resetRateLimitsForTests();
  });

  it('extracts first valid client IP from proxy headers', () => {
    const req = new NextRequest('http://localhost/api/sync', {
      headers: {
        'x-forwarded-for': '203.0.113.10, 10.0.0.1'
      }
    });
    expect(getClientIp(req)).toBe('203.0.113.10');
  });

  it('enforces maxRequests within the sliding window and returns retryAfterSec', () => {
    const opts = { windowMs: 10_000, maxRequests: 3, forceInTest: true };

    expect(checkRateLimit('test:bucket', opts)).toMatchObject({ allowed: true, remaining: 2 });
    expect(checkRateLimit('test:bucket', opts)).toMatchObject({ allowed: true, remaining: 1 });
    expect(checkRateLimit('test:bucket', opts)).toMatchObject({ allowed: true, remaining: 0 });

    const blocked = checkRateLimit('test:bucket', opts);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);
  });

  it('bypasses rate limiting automatically in test env unless forced', () => {
    const opts = { windowMs: 10_000, maxRequests: 1 };
    expect(checkRateLimit('test:bypass', opts).allowed).toBe(true);
    expect(checkRateLimit('test:bypass', opts).allowed).toBe(true);
    expect(checkRateLimit('test:bypass', opts).allowed).toBe(true);
  });

  it('falls back to in-memory limiter cleanly in checkDistributedRateLimit', async () => {
    const opts = { windowMs: 10_000, maxRequests: 2, forceInTest: true, tier: 'api' as const };
    expect((await checkDistributedRateLimit('test:dist', opts)).allowed).toBe(true);
    expect((await checkDistributedRateLimit('test:dist', opts)).allowed).toBe(true);
    expect((await checkDistributedRateLimit('test:dist', opts)).allowed).toBe(false);
  });
});
