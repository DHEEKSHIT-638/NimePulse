interface ClientCacheEntry<T> {
  data: T;
  ts: number;
}

const memoryCache = new Map<string, ClientCacheEntry<unknown>>();
const SESSION_PREFIX = 'nimepulse:cache:';

export function getClientCached<T>(key: string, maxAgeMs = 10 * 60 * 1000): T | null {
  if (typeof window === 'undefined') return null;

  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.ts <= maxAgeMs) {
    return mem.data as T;
  }

  try {
    const raw = window.sessionStorage.getItem(`${SESSION_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ClientCacheEntry<T>;
    if (parsed && typeof parsed.ts === 'number' && Date.now() - parsed.ts <= maxAgeMs) {
      memoryCache.set(key, parsed);
      return parsed.data;
    }
  } catch {
    // Ignore storage read failure
  }
  return null;
}

export function setClientCached<T>(key: string, data: T): void {
  if (typeof window === 'undefined') return;
  const entry: ClientCacheEntry<T> = { data, ts: Date.now() };
  memoryCache.set(key, entry);
  try {
    window.sessionStorage.setItem(`${SESSION_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Ignore quota limits cleanly
  }
}

export function invalidateClientCache(prefix?: string): void {
  if (!prefix) {
    memoryCache.clear();
  } else {
    for (const k of memoryCache.keys()) {
      if (k.startsWith(prefix)) memoryCache.delete(k);
    }
  }
  if (typeof window === 'undefined') return;
  try {
    for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(`${SESSION_PREFIX}${prefix || ''}`)) {
        window.sessionStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore
  }
}
