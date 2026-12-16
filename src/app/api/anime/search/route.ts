import { NextRequest, NextResponse } from 'next/server';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { getDatabase } from '@/lib/db';
import { scoreTitleMatch } from '@/lib/domain/searchMatcher';
import { findTypoCorrection, generateSearchExpansionTerms } from '@/lib/domain/fuzzySearch';
import { resolveDisplayTitle } from '@/lib/domain/titleResolver';
import { reconcileAnimeAiringState } from '@/lib/domain/airingStatus';
import { AnimeWork } from '@/lib/types/anime';
import { safeErrorMessage, sanitizeIntRange, sanitizeText } from '@/lib/security/validators';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';
import { getOrFetchShared } from '@/lib/cache/redisCache';

export async function GET(request: NextRequest) {
  const limit = checkRateLimit(`anime:search:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 60
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const { searchParams } = new URL(request.url);
  const query = sanitizeText(searchParams.get('q') || '', 120);
  const resultLimit = sanitizeIntRange(searchParams.get('limit'), 1, 30, 15);

  if (!query) {
    return NextResponse.json({ results: [], count: 0 });
  }

  try {
    const aggregator = getProviderAggregator();
    const db = getDatabase();
    const normalizedKey = `v2:search:${query.toLowerCase()}:${resultLimit}`;

    const searchPayload = await getOrFetchShared(
      normalizedKey,
      300,
      1800,
      async () => {
        const localCatalog = db.anime.getAll();
        const allKnown = localCatalog.map((a) => a.canonicalTitle);

        const directResults = await aggregator.search({ query, limit: resultLimit });
        const candidateMap = new Map<string, AnimeWork>();
        for (const item of directResults) {
          candidateMap.set(item.id, item);
        }

        // Include strong local DB fuzzy candidates so cached shows always help
        for (const localItem of localCatalog) {
          if (!candidateMap.has(localItem.id) && scoreTitleMatch(localItem, query).score >= 48) {
            candidateMap.set(localItem.id, localItem);
          }
        }

        const bestDirectScore = directResults.reduce(
          (max, item) => Math.max(max, scoreTitleMatch(item, query).score),
          0
        );

        let didYouMean: string | null = null;
        let autoCorrected = false;

        // If direct search returned 0 results OR only weak/unrelated noise, run parallel stem expansions
        if (directResults.length === 0 || bestDirectScore < 62) {
          const expansionTerms = generateSearchExpansionTerms(query);
          const correction = findTypoCorrection(query, allKnown, 0.70);

          const expansionQueries: string[] = [...expansionTerms];
          if (
            correction &&
            !expansionQueries.some(
              (t) => t.toLowerCase() === correction.correctedTitle.toLowerCase()
            )
          ) {
            expansionQueries.unshift(correction.correctedTitle);
          }

          if (expansionQueries.length > 0) {
            const settled = await Promise.allSettled(
              expansionQueries.slice(0, 3).map((term) =>
                aggregator.searchPrimaryCatalog({
                  query: term,
                  limit: Math.min(12, resultLimit)
                })
              )
            );

            for (const outcome of settled) {
              if (outcome.status === 'fulfilled') {
                for (const item of outcome.value) {
                  if (!candidateMap.has(item.id)) {
                    candidateMap.set(item.id, item);
                  }
                }
              }
            }
          }
        }

        // Score every collected candidate against the original user query (prefer AniList over duplicate Kitsu entries)
        const scoredAll = Array.from(candidateMap.values())
          .map((work) => {
            const res = scoreTitleMatch(work, query);
            const providerBonus = work.id.startsWith('al-') ? 3 : 0;
            return { ...res, sortScore: res.score + providerBonus };
          })
          .sort((a, b) => b.sortScore - a.sortScore);

        const topMatch = scoredAll[0];
        let finalResults: AnimeWork[] = [];

        if (topMatch && topMatch.score >= 44) {
          const topTitle = resolveDisplayTitle(topMatch.work, 'english');
          const isDirectStrong = bestDirectScore >= 70;

          const minThreshold = isDirectStrong ? 42 : Math.max(46, topMatch.score - 16);
          const filtered = scoredAll
            .filter((s) => s.score >= minThreshold)
            .map((s) => s.work);

          const seenTitles = new Set<string>();
          for (const work of filtered) {
            const keys = [
              work.canonicalTitle,
              work.titles.english || '',
              work.titles.romaji,
              ...work.titles.synonyms
            ]
              .map((t) => t.toLowerCase().replace(/[^a-z0-9]/g, ''))
              .filter((k) => k.length >= 4);

            const isDuplicateKitsu = work.id.startsWith('kt-') && keys.some((k) => seenTitles.has(k));
            if (isDuplicateKitsu) continue;

            for (const k of keys) seenTitles.add(k);
            finalResults.push(work);
            if (finalResults.length >= resultLimit) break;
          }

          if (!isDirectStrong && topTitle.toLowerCase() !== query.toLowerCase()) {
            didYouMean = topTitle;
            autoCorrected = true;

            if (finalResults.length < 2) {
              const refined = await aggregator.searchPrimaryCatalog({
                query: topTitle,
                limit: resultLimit
              });
              const seen = new Set(finalResults.map((r) => r.id));
              for (const item of refined) {
                if (!seen.has(item.id) && scoreTitleMatch(item, topTitle).score >= 55) {
                  seen.add(item.id);
                  finalResults.push(item);
                }
              }
            }
          }
        } else if (bestDirectScore >= 60) {
          finalResults = scoredAll
            .filter((s) => s.score >= 42)
            .slice(0, resultLimit)
            .map((s) => s.work);
        }

        return {
          results: finalResults.slice(0, resultLimit),
          count: Math.min(finalResults.length, resultLimit),
          query,
          didYouMean,
          autoCorrected
        };
      },
      { shouldCache: (payload) => payload.results.length > 0 }
    );

    const reconciledResults = searchPayload.results.map((item) => reconcileAnimeAiringState(item));
    const responsePayload = {
      ...searchPayload,
      results: reconciledResults
    };

    // Warm local DB cache cleanly
    for (const item of reconciledResults) {
      db.anime.upsert(item);
    }

    return NextResponse.json(responsePayload, {
      headers: {
        'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600'
      }
    });
  } catch (error: unknown) {
    console.error('[API /api/anime/search] Error:', error);
    return NextResponse.json(
      { error: 'Failed to search anime', message: safeErrorMessage(error, 'Failed to search anime') },
      { status: 500 }
    );
  }
}
