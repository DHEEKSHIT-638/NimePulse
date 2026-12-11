import { SkeletonHero, SkeletonSchedule } from '@/components/ui/Skeleton';

export default function ScheduleLoading() {
  return (
    <div className="space-y-8">
      <SkeletonHero />
      <SkeletonSchedule />
    </div>
  );
}
