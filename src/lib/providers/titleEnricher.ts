import { AnimeWork } from '../types/anime';
import { globalCache } from '../cache/memoryCache';
import { extractEnglishFromSynonyms } from '../domain/titleResolver';
import { fetchWithTimeout, isProviderInCooldown, markProviderFailure } from './fetchWithTimeout';

const JIKAN_BASE_URL = 'https://api.jikan.moe/v4';
const KITSU_BASE_URL = process.env.KITSU_API_URL || 'https://kitsu.io/api/edge';
const ENRICH_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

async function fetchEnglishFromJikan(malId: number): Promise<string | null> {
  const cacheKey = `title:jikan:${malId}`;
  const cached = globalCache.get<string | null>(cacheKey);
  if (cached) return cached.data;

  if (isProviderInCooldown('jikan')) return null;

  try {
    const res = await fetchWithTimeout(`${JIKAN_BASE_URL}/anime/${malId}`, {
      headers: { Accept: 'application/json' },
      timeoutMs: 1400,
      retries: 0,
      label: 'Jikan'
    });
    if (!res.ok) {
      globalCache.set(cacheKey, null, 15 * 60 * 1000);
      return null;
    }

    const json = await res.json();
    const data = json?.data;
    const english =
      data?.title_english?.trim() ||
      data?.titles?.find((t: { type?: string; title?: string }) => t.type === 'English')?.title?.trim() ||
      null;

    globalCache.set(cacheKey, english, ENRICH_CACHE_TTL_MS);
    return english;
  } catch {
    markProviderFailure('jikan', 60_000);
    return null;
  }
}

async function fetchEnglishFromKitsu(romajiTitle: string): Promise<string | null> {
  const cacheKey = `title:kitsu:${romajiTitle.toLowerCase().trim()}`;
  const cached = globalCache.get<string | null>(cacheKey);
  if (cached) return cached.data;

  if (isProviderInCooldown('kitsu')) return null;

  try {
    const res = await fetchWithTimeout(
      `${KITSU_BASE_URL}/anime?filter[text]=${encodeURIComponent(romajiTitle)}&page[limit]=3`,
      {
        headers: { Accept: 'application/vnd.api+json' },
        timeoutMs: 1500,
        retries: 0,
        label: 'KitsuTitle'
      }
    );
    if (!res.ok) {
      globalCache.set(cacheKey, null, 15 * 60 * 1000);
      return null;
    }

    const json = await res.json();
    const items = json?.data || [];
    const normTarget = romajiTitle.toLowerCase().replace(/[^a-z0-9]/g, '');

    for (const item of items) {
      const attrs = item?.attributes;
      if (!attrs) continue;
      const candidateRomaji = (attrs.titles?.en_jp || attrs.canonicalTitle || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      const eng = attrs.titles?.en?.trim();
      if (eng && (candidateRomaji === normTarget || items.length === 1)) {
        globalCache.set(cacheKey, eng, ENRICH_CACHE_TTL_MS);
        return eng;
      }
    }

    globalCache.set(cacheKey, null, 15 * 60 * 1000);
    return null;
  } catch {
    markProviderFailure('kitsu', 45_000);
    return null;
  }
}

/**
 * Enriches an AnimeWork with an English title if missing, checking synonyms first,
 * then cached/upstream Jikan (MAL) and Kitsu metadata.
 */
export async function enrichEnglishTitle(
  work: AnimeWork,
  options: { allowRemoteLookup?: boolean } = {}
): Promise<AnimeWork> {
  if (work.titles.english && work.titles.english.trim().length > 0) {
    return work;
  }

  // 1. Fast zero-latency synonym check
  const fromSyn = extractEnglishFromSynonyms(work.titles.synonyms, work.titles.romaji);
  if (fromSyn) {
    return {
      ...work,
      canonicalTitle: fromSyn,
      titles: {
        ...work.titles,
        english: fromSyn
      }
    };
  }

  if (!options.allowRemoteLookup) {
    return work;
  }

  // 2. Check Jikan (MAL ID) and Kitsu fallback in parallel with bounded timeout
  const [jikanTitle, kitsuTitle] = await Promise.all([
    work.externalIds.mal ? fetchEnglishFromJikan(work.externalIds.mal) : Promise.resolve(null),
    work.titles.romaji ? fetchEnglishFromKitsu(work.titles.romaji) : Promise.resolve(null)
  ]);
  const resolvedEnglish = jikanTitle || kitsuTitle;

  if (!resolvedEnglish) {
    return work;
  }

  return {
    ...work,
    canonicalTitle: resolvedEnglish,
    titles: {
      ...work.titles,
      english: resolvedEnglish
    }
  };
}

/**
 * Enriches a batch of AnimeWork items quickly without hitting rate limits:
 * applies instant synonym matching to all items and remote lookup to up to `maxLookups` missing items.
 */
export async function enrichMissingEnglishTitles(
  works: AnimeWork[],
  maxLookups: number = 4
): Promise<AnimeWork[]> {
  let lookupsRemaining = maxLookups;

  const enriched = await Promise.all(
    works.map(async (work) => {
      if (work.titles.english) return work;

      const synAttempt = await enrichEnglishTitle(work, { allowRemoteLookup: false });
      if (synAttempt.titles.english) return synAttempt;

      if (lookupsRemaining > 0 && (work.externalIds.mal || work.titles.romaji)) {
        lookupsRemaining -= 1;
        return enrichEnglishTitle(work, { allowRemoteLookup: true });
      }

      return work;
    })
  );

  return enriched;
}
