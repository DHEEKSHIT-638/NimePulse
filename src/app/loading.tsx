import React from 'react';
import { SkeletonHero, SkeletonSchedule } from '@/components/ui/Skeleton';
import { SpriteActor } from '@/components/ui/SpriteActor';

export default function Loading() {
  return (
    <div className="space-y-6 py-4 animate-fade-in">
      {/* Compact Animated Sprite Feed Banner */}
      <div className="flex items-center justify-between gap-4 px-5 py-3 rounded-2xl bg-gradient-to-r from-indigo-950/60 via-[#0F1528] to-cyan-950/50 border border-cyan-500/25 shadow-lg">
        <div className="flex items-center gap-3.5">
          <div className="flex items-end -space-x-2 shrink-0">
            <SpriteActor character="pulse" mode="walk" size={44} />
            <SpriteActor character="chopper" mode="walk" size={36} />
          </div>
          <div>
            <div className="text-xs font-syne font-bold text-white flex items-center gap-2">
              <span>Loading Live Broadcast Feed</span>
              <span className="inline-flex h-2 w-2 rounded-full bg-cyan-400 animate-ping" />
            </div>
            <p className="text-[11px] text-slate-400 font-space">
              Fetching episode schedules, artwork, and countdowns...
            </p>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-1 h-4">
          <span className="freq-bar h-3" />
          <span className="freq-bar h-4" />
          <span className="freq-bar h-2.5" />
          <span className="freq-bar h-3.5" />
        </div>
      </div>

      <SkeletonHero />
      <SkeletonSchedule />
    </div>
  );
}
