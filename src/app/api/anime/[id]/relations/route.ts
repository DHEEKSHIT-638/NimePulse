import { NextRequest, NextResponse } from 'next/server';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { getDatabase } from '@/lib/db';
import { reconcileRelationStatuses } from '@/lib/domain/airingStatus';
import { isValidAnimeId, safeErrorMessage } from '@/lib/security/validators';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/security/rateLimiter';

const NON_ANIME_FORMATS = new Set(['MANGA', 'NOVEL', 'ONE_SHOT']);

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limit = checkRateLimit(`anime:relations:${getClientIp(request)}`, {
    windowMs: 60_000,
    maxRequests: 60
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSec);
  }

  const { id } = await params;
  if (!isValidAnimeId(id)) {
    return NextResponse.json({ error: 'Invalid anime identifier' }, { status: 400 });
  }
  const { searchParams } = new URL(request.url);
  const forceRefresh = searchParams.get('refresh') === '1';

  try {
    const db = getDatabase();
    const aggregator = getProviderAggregator();

    const cachedAnime = db.anime.get(id);
    const liveRelations = await aggregator.getFranchiseRelations(id, forceRefresh);

    const baseRelations = (cachedAnime?.relations || []).filter(
      (r) => !NON_ANIME_FORMATS.has(r.format as string)
    );

    // Prefer expanded multi-hop graph when available, otherwise fall back to cached relations
    const rawRelations = liveRelations.length > 0 ? liveRelations : baseRelations;
    const relations = reconcileRelationStatuses(rawRelations, (relId) => db.anime.get(relId));

    return NextResponse.json(
      {
        animeId: id,
        relations
      },
      {
        headers: forceRefresh ? { 'Cache-Control': 'no-store' } : undefined
      }
    );
  } catch (error: unknown) {
    console.error(`[API /api/anime/${id}/relations] Error:`, error);
    return NextResponse.json(
      { error: 'Failed to retrieve related anime', message: safeErrorMessage(error, 'Failed to retrieve related anime') },
      { status: 500 }
    );
  }
}
