import { describe, it, expect, beforeEach } from 'vitest';
import { getOrFetchShared } from '@/lib/cache/redisCache';
import { globalCache } from '@/lib/cache/memoryCache';

describe('Shared Multi-Tier Cache & Singleflight Coalescing', () => {
  beforeEach(() => {
    globalCache.invalidate();
  });

  it('coalesces concurrent misses so upstream fetcher runs once', async () => {
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return { ok: true, count: calls };
    };

    const results = await Promise.all([
      getOrFetchShared('test:singleflight:key', 60, 120, fetcher),
      getOrFetchShared('test:singleflight:key', 60, 120, fetcher),
      getOrFetchShared('test:singleflight:key', 60, 120, fetcher)
    ]);

    expect(calls).toBe(1);
    expect(results).toHaveLength(3);
    expect(results[0]).toEqual({ ok: true, count: 1 });
    expect(results[2]).toEqual({ ok: true, count: 1 });
  });

  it('serves subsequent requests instantly from L1 memory cache and honors bypassCache', async () => {
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      return `value-${calls}`;
    };

    const first = await getOrFetchShared('test:l1:key', 60, 120, fetcher);
    const second = await getOrFetchShared('test:l1:key', 60, 120, fetcher);
    const bypassed = await getOrFetchShared('test:l1:key', 60, 120, fetcher, { bypassCache: true });

    expect(first).toBe('value-1');
    expect(second).toBe('value-1');
    expect(bypassed).toBe('value-2');
    expect(calls).toBe(2);
  });
});
