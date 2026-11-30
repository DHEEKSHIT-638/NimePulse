import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME } from '@/lib/auth/session';
import { isSafeIdentifier } from '@/lib/security/validators';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { ExploreClient } from '@/components/explore/ExploreClient';
import { SkeletonGrid } from '@/components/ui/Skeleton';
import { getSiteUrl } from '@/lib/seo/siteUrl';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Explore Trending, Currently Airing & Top Anime Charts',
  description:
    'Discover trending seasonal anime, top rated anime rankings, airing hits, genres, and upcoming anime premieres on NimePulse.',
  alternates: {
    canonical: `${getSiteUrl()}/explore`
  }
};

async function ExploreLoader() {
  const cookieStore = await cookies();
  const cookieUserId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const userId = isSafeIdentifier(cookieUserId) ? cookieUserId.trim() : 'local_user';

  try {
    const db = getDatabase();
    const aggregator = getProviderAggregator();
    const [initialResults, trackedRecords] = await Promise.all([
      aggregator.getExplore({ category: 'trending', limit: 30 }),
      Promise.resolve(db.library.getAll(userId))
    ]);

    return (
      <ExploreClient
        initialResults={initialResults}
        initialTrackedIds={trackedRecords.map((r) => r.animeId)}
      />
    );
  } catch {
    return <ExploreClient />;
  }
}

export default function ExplorePage() {
  return (
    <Suspense fallback={<SkeletonGrid count={12} />}>
      <ExploreLoader />
    </Suspense>
  );
}
