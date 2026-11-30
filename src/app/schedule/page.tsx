import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME } from '@/lib/auth/session';
import { isSafeIdentifier } from '@/lib/security/validators';
import { buildWeeklyScheduleData } from '@/lib/domain/scheduleService';
import { ScheduleClient } from '@/components/schedule/ScheduleClient';
import { SkeletonHero, SkeletonSchedule } from '@/components/ui/Skeleton';
import { getSiteUrl } from '@/lib/seo/siteUrl';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Live Anime Broadcast Schedule & Episode Countdowns',
  description:
    'Real-time anime release schedule converted to your local timezone with live episode countdowns, delay alerts, and confirmed broadcast status.',
  alternates: {
    canonical: `${getSiteUrl()}/schedule`
  }
};

async function ScheduleLoader() {
  const cookieStore = await cookies();
  const cookieUserId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const userId = isSafeIdentifier(cookieUserId) ? cookieUserId.trim() : 'local_user';

  try {
    const initial = await buildWeeklyScheduleData({ userId });
    return (
      <ScheduleClient
        initialDays={initial.days}
        initialTotalEvents={initial.totalEvents}
        initialTimezone={initial.timezone}
      />
    );
  } catch {
    return <ScheduleClient />;
  }
}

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
      <ScheduleLoader />
    </Suspense>
  );
}
