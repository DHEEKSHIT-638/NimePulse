import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ExploreClient } from '@/components/explore/ExploreClient';
import { SkeletonGrid } from '@/components/ui/Skeleton';
import { getSiteUrl } from '@/lib/seo/siteUrl';

export const metadata: Metadata = {
  title: 'Explore Trending, Currently Airing & Top Anime Charts',
  description:
    'Discover trending seasonal anime, top rated rankings, airing hits, genres, and upcoming premieres on the NimePulse anime tracker.',
  alternates: {
    canonical: `${getSiteUrl()}/explore`
  }
};

export default function ExplorePage() {
  return (
    <div className="space-y-10">
      <Suspense fallback={<SkeletonGrid count={12} />}>
        <ExploreClient />
      </Suspense>

      <section
        aria-label="Anime Discovery Directory"
        className="glass-panel rounded-3xl p-6 sm:p-8 border border-white/[0.06] text-xs sm:text-sm text-slate-400 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
          <h2 className="font-syne font-bold text-base sm:text-lg text-slate-100">
            Seasonal Anime Discovery &amp; Franchise Explorer
          </h2>
          <Link href="/schedule" className="text-xs font-space text-cyan-400 hover:text-cyan-300 transition-colors">
            View Live Broadcast Schedule →
          </Link>
        </div>
        <p className="font-space leading-relaxed">
          Filter trending and seasonal anime across TV series, movies, and OVAs by genre, airing status, and release
          schedule. Track active broadcasts directly into your library or inspect complete franchise timelines.
        </p>
      </section>
    </div>
  );
}
