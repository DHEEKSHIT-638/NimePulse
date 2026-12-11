import { describe, it, expect } from 'vitest';
import {
  levenshteinDistance,
  damerauLevenshteinDistance,
  stringSimilarity,
  findTypoCorrection,
  generateSearchExpansionTerms
} from '../../src/lib/domain/fuzzySearch';
import { scoreTitleMatch, rankSearchResults, matchesFuzzyAnimeFilter } from '../../src/lib/domain/searchMatcher';
import { AnimeWork } from '../../src/lib/types/anime';
import { getTimezoneDisplay } from '../../src/lib/domain/timezone';
import { globalCache } from '../../src/lib/cache/memoryCache';

function makeMockAnime(id: string, english: string, romaji: string = english): AnimeWork {
  return {
    id,
    externalIds: {},
    canonicalTitle: english,
    titles: { romaji, english, native: null, synonyms: [] },
    format: 'TV',
    status: 'RELEASING',
    synopsis: null,
    coverImage: { large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx1.jpg' },
    bannerImage: null,
    genres: [],
    studios: [],
    episodesAnnounced: 12,
    episodeCountCertainty: 'CONFIRMED',
    episodesAiredCount: 1,
    latestAiredEpisode: 1,
    nextEpisode: null,
    broadcast: { dayOfWeek: null, timeJST: null, timezone: 'Asia/Tokyo', standardAirHour: null, standardAirMinute: null },
    seasons: [],
    episodes: [],
    relations: [],
    externalLinks: [],
    provenance: { source: 'anilist', externalId: id, retrievedAt: new Date().toISOString(), lastVerifiedAt: new Date().toISOString(), confidence: 'CONFIRMED' },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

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

  it('corrects "Magic explorer" and "magic ecxplorer" to "Magical Explorer" instead of unrelated anime', () => {
    expect(damerauLevenshteinDistance('ecxplorer', 'explorer')).toBeLessThanOrEqual(2);

    const exactish = findTypoCorrection('Magic explorer');
    expect(exactish?.correctedTitle).toBe('Magical Explorer');

    const misspelled = findTypoCorrection('magic ecxplorer');
    expect(misspelled?.correctedTitle).toBe('Magical Explorer');

    const expansion = generateSearchExpansionTerms('magic ecxplorer');
    expect(expansion).toContain('plorer');

    const candidates = [
      makeMockAnime('al-1', 'Teogonia'),
      makeMockAnime('al-2', 'Paboo & Mojies'),
      makeMockAnime('al-3', 'EXPLORER-WOMAN RAY'),
      makeMockAnime('al-169581', 'Magical Explorer')
    ];
    const ranked = rankSearchResults(candidates, 'magic ecxplorer');
    expect(ranked[0].canonicalTitle).toBe('Magical Explorer');
    expect(scoreTitleMatch(candidates[1], 'magic ecxplorer').score).toBeLessThan(30);
  });

  it('prefers "Overgeared" for "Overgeard" and never falsely auto-corrects "Overgeard" to "Overlord"', () => {
    const match = findTypoCorrection('Overgeard');
    expect(match?.correctedTitle).toBe('Overgeared');
    expect(match?.correctedTitle).not.toBe('Overlord');

    const expansions = generateSearchExpansionTerms('Overgeard');
    expect(expansions.some((t) => t.startsWith('overge'))).toBe(true);

    const overgeared = makeMockAnime('al-212888', 'Overgeared', 'Tempal: Item no Chikara');
    const overlord = makeMockAnime('al-20832', 'Overlord');
    const ranked = rankSearchResults([overlord, overgeared], 'Overgeard');
    expect(ranked[0].canonicalTitle).toBe('Overgeared');
    expect(matchesFuzzyAnimeFilter(overgeared, 'Overgeard')).toBe(true);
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
