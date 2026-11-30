/**
 * Ultra-fast In-Memory Cache with TTL & Stale-While-Revalidate support.
 * Prevents repetitive AniList GraphQL network calls and eliminates rate-limit bottlenecks.
 */

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  staleAt: number;
}

class MemoryCache {
  private store: Map<string, CacheEntry<unknown>> = new Map();
  private maxEntries: number;

  constructor(maxEntries = 500) {
    this.maxEntries = maxEntries;
  }

  /**
   * Retrieve cached item if not fully expired.
   * Returns { data, isStale } or null if expired or missing.
   */
  public get<T>(key: string): { data: T; isStale: boolean } | null {
    const entry = this.store.get(key);
    if (!entry) return null;

    const now = Date.now();
    if (now > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }

    return {
      data: entry.data as T,
      isStale: now > entry.staleAt
    };
  }

  /**
   * Set a cached item with explicit fresh TTL and stale TTL (in milliseconds).
   */
  public set<T>(key: string, data: T, ttlMs: number, staleTtlMs?: number): void {
    // Evict oldest if exceeding capacity
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }

    const now = Date.now();
    this.store.set(key, {
      data,
      staleAt: now + (staleTtlMs || ttlMs),
      expiresAt: now + ttlMs
    });
  }

  /**
   * Helper that retrieves from cache or executes fetcher with stale-while-revalidate.
   */
  public async getOrFetch<T>(
    key: string,
    ttlMs: number,
    fetcher: () => Promise<T>,
    staleTtlMs?: number
  ): Promise<T> {
    const cached = this.get<T>(key);
    if (cached) {
      if (cached.isStale) {
        // Trigger background revalidation without blocking
        fetcher()
          .then((fresh) => this.set(key, fresh, ttlMs, staleTtlMs))
          .catch((err) => console.warn(`[Cache SWR] Background revalidation failed for ${key}:`, err));
      }
      return cached.data;
    }

    const fresh = await fetcher();
    this.set(key, fresh, ttlMs, staleTtlMs);
    return fresh;
  }

  /**
   * Clear all entries or entries matching a prefix.
   */
  public invalidate(prefix?: string): void {
    if (!prefix) {
      this.store.clear();
      return;
    }
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  public size(): number {
    return this.store.size;
  }
}

// Global singleton cache instance
export const globalCache = new MemoryCache(1000);
