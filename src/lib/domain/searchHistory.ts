const SEARCH_HISTORY_KEY = 'nimepulse:recent_searches';
const MAX_HISTORY_ITEMS = 8;

export function normalizeSearchTerm(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function canonicalSearchKey(raw: string): string {
  return normalizeSearchTerm(raw).toLowerCase();
}

export function dedupeHistoryList(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of items) {
    const clean = normalizeSearchTerm(item);
    if (clean.length < 2) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= MAX_HISTORY_ITEMS) break;
  }

  return result;
}

export function addSearchTermToHistory(
  existing: string[],
  rawTerm: string,
  extraRemoveTerms: string[] = []
): string[] {
  const clean = normalizeSearchTerm(rawTerm);
  if (clean.length < 2) return dedupeHistoryList(existing);

  const removeKeys = new Set<string>([clean.toLowerCase()]);
  for (const extra of extraRemoveTerms) {
    const extraKey = canonicalSearchKey(extra);
    if (extraKey.length >= 2) removeKeys.add(extraKey);
  }

  const deduped = dedupeHistoryList(existing).filter(
    (item) => !removeKeys.has(item.toLowerCase())
  );
  return [clean, ...deduped].slice(0, MAX_HISTORY_ITEMS);
}

export function loadRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const rawStrings = parsed.filter((v): v is string => typeof v === 'string');
    const deduped = dedupeHistoryList(rawStrings);
    // Heal legacy duplicate entries in storage immediately
    if (deduped.length !== rawStrings.length || deduped.some((val, i) => val !== rawStrings[i])) {
      try {
        window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(deduped));
      } catch {
        // Ignore storage quota errors
      }
    }
    return deduped;
  } catch {
    return [];
  }
}

export function saveRecentSearch(rawTerm: string, extraRemoveTerms: string[] = []): string[] {
  if (typeof window === 'undefined') return [];
  const next = addSearchTermToHistory(loadRecentSearches(), rawTerm, extraRemoveTerms);
  try {
    window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function replaceAllRecentSearches(items: string[]): string[] {
  const deduped = dedupeHistoryList(items);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(deduped));
    } catch {
      // Ignore storage quota errors
    }
  }
  return deduped;
}

export function removeRecentSearch(rawTerm: string): string[] {
  if (typeof window === 'undefined') return [];
  const lower = canonicalSearchKey(rawTerm);
  const next = loadRecentSearches().filter((item) => item.toLowerCase() !== lower);
  try {
    window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function clearRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    window.localStorage.removeItem(SEARCH_HISTORY_KEY);
  } catch {
    // Ignore
  }
  return [];
}
