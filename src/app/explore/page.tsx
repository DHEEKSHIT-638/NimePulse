import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { ExploreClient } from '@/components/explore/ExploreClient';
import { SkeletonGrid } from '@/components/ui/Skeleton';
import { getSiteUrl } from '@/lib/seo/siteUrl';

export const metadata: Metadata = {
  title: 'Explore Trending, Currently Airing & Top Anime Charts',
  description:
    'Discover trending seasonal anime, top rated anime rankings, airing hits, genres, and upcoming anime premieres on NimePulse.',
  alternates: {
    canonical: `${getSiteUrl()}/explore`
  }
};

export default function ExplorePage() {
  return (
    <Suspense fallback={<SkeletonGrid count={12} />}>
      <ExploreClient />
    </Suspense>
  );
}
