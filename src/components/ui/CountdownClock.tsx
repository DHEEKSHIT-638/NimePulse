'use client';

import React, { useSyncExternalStore } from 'react';
import { calculateCountdown } from '@/lib/domain/scheduleCalculator';
import { Radio } from 'lucide-react';
import clsx from 'clsx';

// Single shared 1-second ticker across all mounted CountdownClock instances
// (replaces N per-card setInterval timers with 1 synchronized tick).
let currentUnixSec = Math.floor(Date.now() / 1000);
let sharedInterval: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  currentUnixSec = Math.floor(Date.now() / 1000);
  listeners.forEach((listener) => listener());
}

function startSharedClock() {
  if (typeof window === 'undefined' || sharedInterval || document.hidden) return;
  sharedInterval = setInterval(notifyListeners, 1000);
}

function stopSharedClock() {
  if (sharedInterval) {
    clearInterval(sharedInterval);
    sharedInterval = null;
  }
}

function handleVisibilityChange() {
  if (document.hidden) {
    stopSharedClock();
  } else {
    notifyListeners();
    if (listeners.size > 0) {
      startSharedClock();
    }
  }
}

function subscribeToSharedClock(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1 && typeof window !== 'undefined') {
    currentUnixSec = Math.floor(Date.now() / 1000);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    startSharedClock();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== 'undefined') {
      stopSharedClock();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
  };
}

function getSharedClockSnapshot(): number {
  return currentUnixSec;
}

function getServerClockSnapshot(): number {
  return currentUnixSec;
}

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
  const nowUnix = useSyncExternalStore(
    subscribeToSharedClock,
    getSharedClockSnapshot,
    getServerClockSnapshot
  );
  const countdown = calculateCountdown(airingAtUnix, nowUnix);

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
