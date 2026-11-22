import React from 'react';
import { SkeletonHero, SkeletonSchedule } from '@/components/ui/Skeleton';

export default function Loading() {
  return (
    <div className="space-y-8 animate-fade-in py-4">
      <SkeletonHero />
      <SkeletonSchedule />
    </div>
  );
}
