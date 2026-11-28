'use client';

import React from 'react';
import clsx from 'clsx';

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={clsx(
        'animate-pulse rounded-xl bg-gradient-to-r from-indigo-500/[0.07] via-cyan-500/[0.06] to-white/[0.05] border border-white/[0.06] relative overflow-hidden',
        className
      )}
      {...props}
    >
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-300/[0.07] to-transparent -translate-x-full animate-shimmer" />
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="holographic-card rounded-2xl p-4 border border-white/[0.08] flex flex-col justify-between space-y-3.5">
      <div className="space-y-3">
        <Skeleton className="w-full aspect-[3/4] rounded-xl" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-3/4 rounded-md" />
          <Skeleton className="h-3 w-1/2 rounded-md" />
        </div>
      </div>
      <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
        <Skeleton className="h-5 w-16 rounded-md" />
        <Skeleton className="h-7 w-20 rounded-xl" />
      </div>
    </div>
  );
}

export function SkeletonGrid({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-6">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

export function SkeletonHero() {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/[0.12] bg-[#090C16] p-6 sm:p-8 space-y-6">
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 sm:gap-8">
        <div className="flex items-start sm:items-center gap-5 w-full lg:w-2/3">
          <Skeleton className="w-20 h-28 sm:w-24 sm:h-36 rounded-2xl shrink-0" />
          <div className="space-y-2.5 flex-1">
            <div className="flex gap-2">
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <Skeleton className="h-7 sm:h-9 w-4/5 rounded-lg" />
            <Skeleton className="h-4 w-1/2 rounded-md" />
            <Skeleton className="h-3.5 w-full max-w-md rounded-md" />
          </div>
        </div>
        <div className="w-full lg:w-auto flex flex-col items-start lg:items-end gap-3 shrink-0">
          <Skeleton className="h-12 w-48 rounded-2xl" />
          <div className="flex gap-2 w-full sm:w-auto">
            <Skeleton className="h-10 w-28 rounded-xl" />
            <Skeleton className="h-10 w-28 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function SkeletonSchedule() {
  return (
    <div className="space-y-6">
      {/* 7-day strip skeleton */}
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={i} className="h-14 rounded-xl" />
        ))}
      </div>
      {/* List items skeleton */}
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              <Skeleton className="w-12 h-16 rounded-xl shrink-0" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-48 rounded-md" />
                <Skeleton className="h-3 w-32 rounded-md" />
              </div>
            </div>
            <Skeleton className="h-8 w-28 rounded-xl shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}
