import { NextRequest, NextResponse } from 'next/server';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { getDatabase } from '@/lib/db';
import { rankSearchResults } from '@/lib/domain/searchMatcher';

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

    // Search external providers
    const results = await aggregator.search({ query, limit });

    // Cache results in local db for offline retrieval and fast access
    for (const item of results) {
      db.anime.upsert(item);
    }

    const ranked = rankSearchResults(results, query);
    return NextResponse.json({
      results: ranked,
      count: ranked.length,
      query
    });
  } catch (error: any) {
    console.error('[API /api/anime/search] Error:', error);
    return NextResponse.json(
      { error: 'Failed to search anime', message: error.message },
      { status: 500 }
    );
  }
}
