const SEARCH_HISTORY_KEY = 'nimepulse:recent_searches';
const MAX_HISTORY_ITEMS = 8;

export function normalizeSearchTerm(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function addSearchTermToHistory(existing: string[], rawTerm: string): string[] {
  const clean = normalizeSearchTerm(rawTerm);
  if (clean.length < 2) return existing;

  const lower = clean.toLowerCase();
  const deduped = existing.filter((item) => item.toLowerCase() !== lower);
  return [clean, ...deduped].slice(0, MAX_HISTORY_ITEMS);
}

export function loadRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((v): v is string => typeof v === 'string')
      .map(normalizeSearchTerm)
      .filter((v) => v.length >= 2)
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function saveRecentSearch(rawTerm: string): string[] {
  if (typeof window === 'undefined') return [];
  const next = addSearchTermToHistory(loadRecentSearches(), rawTerm);
  try {
    window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function removeRecentSearch(rawTerm: string): string[] {
  if (typeof window === 'undefined') return [];
  const lower = rawTerm.trim().toLowerCase();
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
