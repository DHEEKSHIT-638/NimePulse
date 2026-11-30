import { NextRequest, NextResponse } from 'next/server';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { getDatabase } from '@/lib/db';
import { rankSearchResults, scoreTitleMatch } from '@/lib/domain/searchMatcher';
import { findTypoCorrection } from '@/lib/domain/fuzzySearch';
import { safeErrorMessage, sanitizeIntRange, sanitizeText } from '@/lib/security/validators';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';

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
    const allKnown = db.anime.getAll().map((a) => a.canonicalTitle);

    // Check upfront for typo correction
    const correction = findTypoCorrection(query, allKnown);
    const hasHighConfidenceCorrection = Boolean(
      correction &&
      correction.similarity >= 0.68 &&
      correction.correctedTitle.toLowerCase() !== query.toLowerCase()
    );

    let results = await aggregator.search({ query, limit: resultLimit });
    let didYouMean: string | null = null;
    let autoCorrected = false;

    // Check if raw results have any strong title match
    const hasStrongDirectMatch = results.some((r) => scoreTitleMatch(r, query).score >= 50);

    // If no direct results OR raw results are low-relevance noise, apply typo auto-correction
    if ((results.length === 0 || !hasStrongDirectMatch) && correction) {
      const targetQuery = correction.correctedTitle;
      const fuzzyResults = await aggregator.search({
        query: targetQuery,
        limit: resultLimit
      });

      if (fuzzyResults.length > 0) {
        results = fuzzyResults;
        didYouMean = targetQuery;
        autoCorrected = true;
      }
    }

    // Cache results in local db for offline retrieval and fast access
    for (const item of results) {
      db.anime.upsert(item);
    }

    const ranked = rankSearchResults(results, autoCorrected && didYouMean ? didYouMean : query);

    return NextResponse.json(
      {
        results: ranked,
        count: ranked.length,
        query,
        didYouMean,
        autoCorrected
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600'
        }
      }
    );
  } catch (error: unknown) {
    console.error('[API /api/anime/search] Error:', error);
    return NextResponse.json(
      { error: 'Failed to search anime', message: safeErrorMessage(error, 'Failed to search anime') },
      { status: 500 }
    );
  }
}
