import { describe, it, expect } from 'vitest';
import {
  levenshteinDistance,
  stringSimilarity,
  findTypoCorrection,
  POPULAR_ANIME_DICTIONARY
} from '../../src/lib/domain/fuzzySearch';
import { getTimezoneDisplay } from '../../src/lib/domain/timezone';
import { globalCache } from '../../src/lib/cache/memoryCache';

describe('Typo-Tolerant Fuzzy Search Engine', () => {
  it('correctly calculates Levenshtein distance', () => {
    expect(levenshteinDistance('naruto', 'naruto')).toBe(0);
    expect(levenshteinDistance('naruto', 'naranto')).toBe(2);
    expect(levenshteinDistance('bleach', 'blech')).toBe(1);
    expect(levenshteinDistance('frieren', 'friren')).toBe(1);
  });

  it('computes string similarity ratio', () => {
    expect(stringSimilarity('naruto', 'naruto')).toBe(1.0);
    expect(stringSimilarity('naruto', 'naranto')).toBeGreaterThan(0.7);
    expect(stringSimilarity('naruto', 'zzzzzzzz')).toBeLessThan(0.3);
  });

  it('correctly auto-corrects misspelled anime names like "naranto" -> "Naruto"', () => {
    const match = findTypoCorrection('naranto');
    expect(match).not.toBeNull();
    expect(match?.correctedTitle).toBe('Naruto');
    expect(match?.similarity).toBeGreaterThanOrEqual(0.7);
  });

  it('correctly matches typos like "friren" -> "Frieren: Beyond Journey\'s End"', () => {
    const match = findTypoCorrection('friren');
    expect(match).not.toBeNull();
    expect(match?.correctedTitle).toContain('Frieren');
  });

  it('correctly matches "sololeveling" or "solo levelin" -> "Solo Leveling"', () => {
    const match = findTypoCorrection('solo levelin');
    expect(match).not.toBeNull();
    expect(match?.correctedTitle).toBe('Solo Leveling');
  });

  it('correctly matches multi-word severe typos like "fall mutal arcemist" -> "Fullmetal Alchemist"', () => {
    const match = findTypoCorrection('fall mutal arcemist');
    expect(match).not.toBeNull();
    expect(match?.correctedTitle).toMatch(/Full\s*Metal Alchemist/i);
    expect(match?.similarity).toBeGreaterThanOrEqual(0.7);
  });

  it('returns null for completely unrecognized gibberish', () => {
    const match = findTypoCorrection('xyzqwrtyp987654');
    expect(match).toBeNull();
  });
});

describe('Timezone Human-Friendly Display Helper', () => {
  it('formats legacy Asia/Calcutta and Asia/Kolkata as India (IST)', () => {
    const calcutta = getTimezoneDisplay('Asia/Calcutta');
    expect(calcutta.city).toBe('India');
    expect(calcutta.label).toBe('IST');

    const kolkata = getTimezoneDisplay('Asia/Kolkata');
    expect(kolkata.city).toBe('India');
    expect(kolkata.label).toBe('IST');
  });

  it('formats major international IANA timezones', () => {
    expect(getTimezoneDisplay('Asia/Tokyo').label).toBe('JST');
    expect(getTimezoneDisplay('America/New_York').city).toBe('New York');
    expect(getTimezoneDisplay('Europe/London').city).toBe('London');
    expect(getTimezoneDisplay('UTC').city).toBe('UTC');
  });
});

describe('Memory Cache Performance Engine', () => {
  it('stores and retrieves cached data before expiration', () => {
    globalCache.set('test:key', { foo: 'bar' }, 5000);
    const entry = globalCache.get<{ foo: string }>('test:key');
    expect(entry).not.toBeNull();
    expect(entry?.data.foo).toBe('bar');
    expect(entry?.isStale).toBe(false);
  });

  it('returns null for expired cache entry', () => {
    globalCache.set('test:expired', 'data', -100);
    expect(globalCache.get('test:expired')).toBeNull();
  });
});
