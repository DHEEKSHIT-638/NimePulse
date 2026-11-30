import { NextRequest, NextResponse } from 'next/server';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { ExploreCategory } from '@/lib/providers/types';
import { safeErrorMessage, sanitizeIntRange, sanitizeText } from '@/lib/security/validators';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';

const VALID_CATEGORIES = new Set<ExploreCategory>([
  'trending',
  'airing_now',
  'popular',
  'top_rated',
  'upcoming'
]);

export async function GET(request: NextRequest) {
  const rateCheck = checkRateLimit(`anime:explore:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 90
  });
  if (!rateCheck.allowed) {
    return rateLimitResponse(rateCheck.retryAfterSec);
  }

  const { searchParams } = new URL(request.url);
  const rawCategory = (searchParams.get('category') || 'trending') as ExploreCategory;
  const category = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'trending';
  const genre = sanitizeText(searchParams.get('genre'), 40) || undefined;
  const format = sanitizeText(searchParams.get('format'), 20) || undefined;
  const season = sanitizeText(searchParams.get('season'), 20) || undefined;
  const seasonYear = searchParams.get('year')
    ? sanitizeIntRange(searchParams.get('year'), 1950, 2035, 2026)
    : undefined;
  const page = sanitizeIntRange(searchParams.get('page'), 1, 100, 1);
  const limit = sanitizeIntRange(searchParams.get('limit'), 1, 50, 25);
  const forceRefresh = searchParams.get('refresh') === '1';

  try {
    const aggregator = getProviderAggregator();
    const results = await aggregator.getExplore({
      category,
      genre: genre === 'ALL' ? undefined : genre,
      format: format === 'ALL' ? undefined : format,
      season: season === 'ALL' ? undefined : season,
      seasonYear,
      page,
      limit,
      bypassCache: forceRefresh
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
          'Cache-Control': forceRefresh
            ? 'no-store'
            : 'public, s-maxage=300, stale-while-revalidate=900'
        }
      }
    );
  } catch (error: unknown) {
    console.error('[API /api/anime/explore] Error:', error);
    return NextResponse.json(
      { error: 'Failed to explore anime', message: safeErrorMessage(error, 'Failed to explore anime') },
      { status: 500 }
    );
  }
}
