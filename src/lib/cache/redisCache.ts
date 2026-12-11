import { globalCache } from './memoryCache';
import { isUpstashConfigured, redis } from '@/lib/redis';

interface RedisCachedEnvelope<T> {
  data: T;
  staleAt: number;
}

const inflightRequests = new Map<string, Promise<unknown>>();

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))
  ]);
}

/**
 * Shared 3-tier cache:
 * 1) L1 in-process MemoryCache (0ms)
 * 2) L2 Upstash Redis across serverless cold starts (~15-30ms) with Stale-While-Revalidate
 * 3) Singleflight in-memory request coalescing to prevent thundering herds on cache misses
 */
export async function getOrFetchShared<T>(
  key: string,
  freshTtlSec: number,
  staleTtlSec: number,
  fetcher: () => Promise<T>,
  options: { bypassCache?: boolean; shouldCache?: (val: T) => boolean } = {}
): Promise<T> {
  const bypass = Boolean(options.bypassCache);
  const shouldCache = options.shouldCache ?? ((val: T) => val !== null && val !== undefined);
  const effectiveStaleSec = Math.max(freshTtlSec, staleTtlSec);

  if (!bypass) {
    // 1. L1 Memory hit
    const l1 = globalCache.get<T>(key);
    if (l1) {
      if (l1.isStale) {
        triggerBackgroundRefresh(key, freshTtlSec, effectiveStaleSec, fetcher, shouldCache);
      }
      return l1.data;
    }

    // 2. L2 Upstash Redis hit (survives serverless cold starts)
    if (isUpstashConfigured() && redis) {
      try {
        const envelope = await withTimeout(
          redis.get<RedisCachedEnvelope<T>>(key),
          1200,
          null
        );
        if (envelope && envelope.data !== undefined && envelope.data !== null) {
          const remainingFreshMs = Math.max(1000, envelope.staleAt - Date.now());
          globalCache.set(
            key,
            envelope.data,
            effectiveStaleSec * 1000,
            Math.min(freshTtlSec * 1000, remainingFreshMs)
          );
          if (Date.now() > envelope.staleAt) {
            triggerBackgroundRefresh(key, freshTtlSec, effectiveStaleSec, fetcher, shouldCache);
          }
          return envelope.data;
        }
      } catch {
        // Degrade gracefully to origin fetch if Redis lookup fails
      }
    }
  }

  // 3. Coalesce concurrent origin fetches for the same key
  const existingInflight = !bypass ? (inflightRequests.get(key) as Promise<T> | undefined) : undefined;
  if (existingInflight) {
    return existingInflight;
  }

  const work = (async () => {
    const fresh = await fetcher();
    if (shouldCache(fresh)) {
      persistToCaches(key, fresh, freshTtlSec, effectiveStaleSec);
    }
    return fresh;
  })().finally(() => {
    inflightRequests.delete(key);
  });

  if (!bypass) {
    inflightRequests.set(key, work);
  }
  return work;
}

function persistToCaches<T>(
  key: string,
  data: T,
  freshTtlSec: number,
  staleTtlSec: number
): void {
  globalCache.set(key, data, staleTtlSec * 1000, freshTtlSec * 1000);

  if (isUpstashConfigured() && redis) {
    const envelope: RedisCachedEnvelope<T> = {
      data,
      staleAt: Date.now() + freshTtlSec * 1000
    };
    void redis.set(key, envelope, { ex: staleTtlSec }).catch(() => {});
  }
}

function triggerBackgroundRefresh<T>(
  key: string,
  freshTtlSec: number,
  staleTtlSec: number,
  fetcher: () => Promise<T>,
  shouldCache: (val: T) => boolean
): void {
  if (inflightRequests.has(key)) return;
  const bg = fetcher()
    .then((fresh) => {
      if (shouldCache(fresh)) {
        persistToCaches(key, fresh, freshTtlSec, staleTtlSec);
      }
      return fresh;
    })
    .catch(() => undefined)
    .finally(() => {
      inflightRequests.delete(key);
    });
  inflightRequests.set(key, bg);
}
