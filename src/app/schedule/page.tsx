import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ScheduleClient } from '@/components/schedule/ScheduleClient';
import { SkeletonHero, SkeletonSchedule } from '@/components/ui/Skeleton';
import { getSiteUrl } from '@/lib/seo/siteUrl';

export const metadata: Metadata = {
  title: 'Live Anime Broadcast Schedule & Episode Countdowns',
  description:
    'NimePulse is a live anime tracker and weekly broadcast schedule. Convert Japan Standard Time airing times to your timezone with accurate countdowns and delay alerts.',
  alternates: {
    canonical: `${getSiteUrl()}/schedule`
  }
};

export default function SchedulePage() {
  return (
    <div className="space-y-10">
      <Suspense
        fallback={
          <div className="space-y-8">
            <SkeletonHero />
            <SkeletonSchedule />
          </div>
        }
      >
        <ScheduleClient />
      </Suspense>

      <section
        aria-label="About NimePulse Live Anime Tracker"
        className="glass-panel rounded-3xl p-6 sm:p-8 border border-white/[0.06] text-xs sm:text-sm text-slate-400 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
          <h2 className="font-syne font-bold text-base sm:text-lg text-slate-100">
            NimePulse Live Anime Tracker &amp; Release Radar
          </h2>
          <div className="flex items-center gap-3 text-xs font-space">
            <Link href="/explore" className="text-cyan-400 hover:text-cyan-300 transition-colors">
              Explore Top Charts
            </Link>
            <span className="text-slate-600">•</span>
            <Link href="/library" className="text-indigo-400 hover:text-indigo-300 transition-colors">
              Personal Watchlist
            </Link>
          </div>
        </div>
        <p className="font-space leading-relaxed">
          Track currently airing seasonal anime and upcoming premieres with accurate JST-to-local timezone conversions,
          live episode countdown timers, confirmed episode counts, and delay notifications. Jump seamlessly across
          prequels, sequels, OVAs, and movies from any series intel page.
        </p>
      </section>
    </div>
  );
}
