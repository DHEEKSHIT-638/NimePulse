'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { SpriteActor } from '../ui/SpriteActor';

interface ChibiSearchLoaderProps {
  query: string;
}

type SearchStage = 'trot-left' | 'inspect-center' | 'trot-right' | 'inspect-right';

/**
 * Animated multi-character search stage rendered above skeleton cards:
 * Luffy walks/trots across the stage -> halts to inspect with magnifying glass
 * while Chopper trots behind and sits to watch, looping naturally while searching.
 */
export function ChibiSearchLoader({ query }: ChibiSearchLoaderProps) {
  const [stage, setStage] = useState<SearchStage>('trot-left');

  useEffect(() => {
    const sequence: { stage: SearchStage; ms: number }[] = [
      { stage: 'trot-left', ms: 0 },
      { stage: 'inspect-center', ms: 900 },
      { stage: 'trot-right', ms: 2400 },
      { stage: 'inspect-right', ms: 3300 }
    ];

    let timers: ReturnType<typeof setTimeout>[] = [];
    const runCycle = () => {
      timers.forEach(clearTimeout);
      timers = sequence.map((step) => setTimeout(() => setStage(step.stage), step.ms));
    };

    runCycle();
    const interval = setInterval(runCycle, 4700);

    return () => {
      timers.forEach(clearTimeout);
      clearInterval(interval);
    };
  }, [query]);

  const isWalking = stage === 'trot-left' || stage === 'trot-right';
  const luffyOffset =
    stage === 'trot-left'
      ? 'translateX(-28px)'
      : stage === 'inspect-center'
      ? 'translateX(0px)'
      : stage === 'trot-right'
      ? 'translateX(26px)'
      : 'translateX(20px)';

  const chopperOffset =
    stage === 'trot-left'
      ? 'translateX(-34px)'
      : stage === 'inspect-center'
      ? 'translateX(-6px)'
      : stage === 'trot-right'
      ? 'translateX(12px)'
      : 'translateX(8px)';

  return (
    <div
      className="relative rounded-2xl overflow-hidden py-2"
      aria-live="polite"
      aria-busy="true"
    >
      {/* Skeleton backdrop layer */}
      <div className="space-y-2.5 opacity-40 pointer-events-none select-none">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.07] flex items-center gap-3.5"
          >
            <div className="w-12 h-16 rounded-xl bg-white/[0.05] shrink-0 animate-pulse" />
            <div className="space-y-2 flex-1">
              <div className="h-4 w-44 rounded-md bg-white/[0.07] animate-pulse" />
              <div className="h-3 w-28 rounded-md bg-white/[0.04] animate-pulse" />
            </div>
            <div className="h-7 w-16 rounded-xl bg-white/[0.05] shrink-0 animate-pulse" />
          </div>
        ))}
      </div>

      {/* Elevated Multi-Sprite Adventure Overlay */}
      <div className="absolute inset-0 z-10 flex items-center justify-center p-4 pointer-events-none">
        <div className="relative flex flex-col sm:flex-row items-center gap-4 px-6 py-4 rounded-2xl bg-[#0A0F1F]/95 border border-cyan-400/35 shadow-[0_18px_45px_rgba(0,0,0,0.85)]">
          {/* Animated Sprite Stage Track */}
          <div className="relative w-36 h-20 shrink-0 flex items-end justify-center px-2 pb-1.5 border-b border-white/10 overflow-hidden">
            {/* Subtle ground sparkles when inspecting */}
            {!isWalking && (
              <>
                <Sparkles className="w-3 h-3 text-amber-300 absolute top-1 right-4 chibi-twinkle" />
                <Sparkles
                  className="w-2.5 h-2.5 text-cyan-300 absolute top-3 left-4 chibi-twinkle"
                  style={{ animationDelay: '0.35s' }}
                />
              </>
            )}

            {/* Chopper companion trotting/sitting cleanly behind */}
            <div
              style={{ transform: chopperOffset }}
              className="transition-transform duration-700 ease-out flex flex-col items-center -mr-2"
            >
              <SpriteActor
                character="chopper"
                mode={isWalking ? 'walk' : 'action'}
                size={50}
              />
            </div>

            {/* Luffy leading trotting -> stopping to inspect */}
            <div
              style={{ transform: luffyOffset }}
              className="transition-transform duration-700 ease-out flex flex-col items-center relative z-10"
            >
              <SpriteActor
                character="luffy"
                mode={isWalking ? 'walk' : 'action'}
                size={68}
              />
            </div>
          </div>

          {/* Search Status Copy */}
          <div className="relative z-10 text-center sm:text-left space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-[10px] font-mono font-bold text-amber-300 uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
              <span>{isWalking ? 'Scouting Catalog' : 'Inspecting Leads'}</span>
            </div>
            <h4 className="text-sm font-syne font-bold text-white">
              {isWalking ? 'Tracking down your match...' : 'Checking anime records...'}
            </h4>
            <p className="text-xs text-slate-300 font-space max-w-[230px] truncate">
              Looking up <span className="text-cyan-300 font-semibold">&ldquo;{query}&rdquo;</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
