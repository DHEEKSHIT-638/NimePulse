import { Skeleton } from '@/components/ui/Skeleton';

export default function AnimeDetailLoading() {
  return (
    <div className="space-y-6 animate-fade-in">
      <Skeleton className="h-9 w-36 rounded-xl" />
      <div className="glass-panel rounded-3xl p-5 sm:p-8 border border-white/[0.08]">
        <div className="flex flex-col md:flex-row gap-6">
          <Skeleton className="w-40 sm:w-48 h-56 sm:h-72 rounded-2xl shrink-0" />
          <div className="flex-1 space-y-4">
            <div className="flex gap-2">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
            <Skeleton className="h-9 w-3/4 rounded-xl" />
            <Skeleton className="h-4 w-1/2 rounded-lg" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </div>
        </div>
      </div>
      <Skeleton className="h-48 w-full rounded-3xl" />
    </div>
  );
}
