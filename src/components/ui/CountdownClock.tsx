'use client';

import React, { useState, useEffect } from 'react';
import { calculateCountdown, CountdownResult } from '@/lib/domain/scheduleCalculator';
import { Radio } from 'lucide-react';
import clsx from 'clsx';

interface CountdownClockProps {
  airingAtUnix: number;
  className?: string;
  showIcon?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function CountdownClock({
  airingAtUnix,
  className,
  showIcon = true,
  size = 'md'
}: CountdownClockProps) {
  const [countdown, setCountdown] = useState<CountdownResult>(() =>
    calculateCountdown(airingAtUnix)
  );

  useEffect(() => {
    setCountdown(calculateCountdown(airingAtUnix));

    let interval: ReturnType<typeof setInterval> | null = null;

    const startTick = () => {
      if (interval || document.hidden) return;
      interval = setInterval(() => {
        setCountdown(calculateCountdown(airingAtUnix));
      }, 1000);
    };

    const stopTick = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        stopTick();
      } else {
        setCountdown(calculateCountdown(airingAtUnix));
        startTick();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    startTick();

    return () => {
      stopTick();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [airingAtUnix]);

  if (countdown.isOverdue) {
    return (
      <div
        className={clsx(
          'inline-flex items-center gap-1.5 font-mono-numbers font-semibold text-amber-400 bg-amber-950/40 border border-amber-800/50 rounded-lg px-2.5 py-1',
          size === 'sm' && 'text-xs',
          size === 'md' && 'text-sm',
          size === 'lg' && 'text-base px-3.5 py-1.5',
          className
        )}
      >
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
        </span>
        <span>Airing Now / Verifying</span>
      </div>
    );
  }

  return (
    <div
      className={clsx(
        'inline-flex items-center gap-2 font-mono-numbers font-medium text-cyan-300 bg-cyan-950/40 border border-cyan-800/40 rounded-lg px-2.5 py-1 select-none',
        size === 'sm' && 'text-xs',
        size === 'md' && 'text-sm',
        size === 'lg' && 'text-base px-3.5 py-1.5',
        className
      )}
    >
      {showIcon && (
        <Radio className="w-3.5 h-3.5 text-cyan-400 animate-pulse shrink-0" />
      )}
      <div className="flex items-center gap-1">
        {countdown.days > 0 && (
          <>
            <span suppressHydrationWarning className="font-bold text-slate-100">{countdown.days}</span>
            <span className="text-xs text-slate-400 mr-1">d</span>
          </>
        )}
        <span suppressHydrationWarning className="font-bold text-slate-100">
          {String(countdown.hours).padStart(2, '0')}
        </span>
        <span className="text-xs text-slate-400 mr-1">h</span>
        <span suppressHydrationWarning className="font-bold text-slate-100">
          {String(countdown.minutes).padStart(2, '0')}
        </span>
        <span className="text-xs text-slate-400 mr-1">m</span>
        <span suppressHydrationWarning className="font-bold text-slate-100">
          {String(countdown.seconds).padStart(2, '0')}
        </span>
        <span className="text-xs text-slate-400">s</span>
      </div>
    </div>
  );
}
