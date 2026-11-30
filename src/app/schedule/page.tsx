import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { ScheduleClient } from '@/components/schedule/ScheduleClient';
import { SkeletonHero, SkeletonSchedule } from '@/components/ui/Skeleton';
import { getSiteUrl } from '@/lib/seo/siteUrl';

export const metadata: Metadata = {
  title: 'Live Anime Broadcast Schedule & Episode Countdowns',
  description:
    'Real-time anime release schedule converted to your local timezone with live episode countdowns, delay alerts, and confirmed broadcast status.',
  alternates: {
    canonical: `${getSiteUrl()}/schedule`
  }
};

export default function SchedulePage() {
  return (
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
  );
}
