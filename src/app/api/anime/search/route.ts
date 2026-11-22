import { NextRequest, NextResponse } from 'next/server';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { getDatabase } from '@/lib/db';
import { rankSearchResults } from '@/lib/domain/searchMatcher';
import { findTypoCorrection } from '@/lib/domain/fuzzySearch';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q') || '';
  const limit = parseInt(searchParams.get('limit') || '15', 10);

  if (!query.trim()) {
    return NextResponse.json({ results: [], count: 0 });
  }

  try {
    const aggregator = getProviderAggregator();
    const db = getDatabase();

    // 1. Initial search against upstream aggregator
    let results = await aggregator.search({ query, limit });
    let didYouMean: string | null = null;
    let autoCorrected = false;

    // 2. If no results or very poor match, perform typo-correction & fuzzy lookup
    if (results.length === 0) {
      const allKnown = db.anime.getAll().map((a) => a.canonicalTitle);
      const correction = findTypoCorrection(query, allKnown);

      if (correction && correction.correctedTitle.toLowerCase() !== query.toLowerCase()) {
        const fuzzyResults = await aggregator.search({
          query: correction.correctedTitle,
          limit
        });

        if (fuzzyResults.length > 0) {
          results = fuzzyResults;
          didYouMean = correction.correctedTitle;
          autoCorrected = true;
        }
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
  } catch (error: any) {
    console.error('[API /api/anime/search] Error:', error);
    return NextResponse.json(
      { error: 'Failed to search anime', message: error.message },
      { status: 500 }
    );
  }
}
