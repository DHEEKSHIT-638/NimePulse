import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

function cleanEnvVal(val: string | undefined): string {
  if (!val) return '';
  return val.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

function resolveRestCredentials(): { url: string; token: string } | null {
  const url = cleanEnvVal(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL);
  const token = cleanEnvVal(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN);
  if (!url || !token || !/^https:\/\//i.test(url)) {
    return null;
  }
  return { url, token };
}

export function isUpstashConfigured(): boolean {
  return process.env.NODE_ENV !== 'test' && resolveRestCredentials() !== null;
}

function createRedisClient(): Redis {
  const creds = resolveRestCredentials();
  if (creds) {
    return new Redis({ url: creds.url, token: creds.token });
  }
  return Redis.fromEnv();
}

/**
 * Shared Upstash Redis HTTP client for server-side routes and services.
 * Never import this module from Client Components.
 */
export const redis: Redis | null = isUpstashConfigured() ? createRedisClient() : null;

/**
 * Shared sliding-window rate limiter (module-scoped to reuse ephemeral cache across invocations).
 */
export const apiRatelimit: Ratelimit | null = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(60, '60 s'),
      analytics: true,
      prefix: 'nimepulse:ratelimit'
    })
  : null;

export const authRatelimit: Ratelimit | null = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(10, '60 s'),
      analytics: true,
      prefix: 'nimepulse:ratelimit:auth'
    })
  : null;
