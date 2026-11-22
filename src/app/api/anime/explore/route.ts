import { NextRequest, NextResponse } from 'next/server';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { ExploreCategory } from '@/lib/providers/types';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const category = (searchParams.get('category') || 'trending') as ExploreCategory;
  const genre = searchParams.get('genre') || undefined;
  const format = searchParams.get('format') || undefined;
  const season = searchParams.get('season') || undefined;
  const seasonYear = searchParams.get('year') ? parseInt(searchParams.get('year')!, 10) : undefined;
  const page = searchParams.get('page') ? parseInt(searchParams.get('page')!, 10) : 1;
  const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!, 10) : 25;

  try {
    const aggregator = getProviderAggregator();
    const results = await aggregator.getExplore({
      category,
      genre: genre === 'ALL' ? undefined : genre,
      format: format === 'ALL' ? undefined : format,
      season: season === 'ALL' ? undefined : season,
      seasonYear,
      page,
      limit
    });

    return NextResponse.json(
      {
        category,
        genre: genre || 'ALL',
        count: results.length,
        results
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900'
        }
      }
    );
  } catch (error: any) {
    console.error('[API /api/anime/explore] Error:', error);
    return NextResponse.json(
      { error: 'Failed to explore anime', message: error.message },
      { status: 500 }
    );
  }
}
