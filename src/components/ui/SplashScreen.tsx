'use client';

import React, { useState, useEffect, useCallback } from 'react';
import clsx from 'clsx';
import { Sparkles } from 'lucide-react';
import { SpriteActor } from './SpriteActor';

export function SplashScreen() {
  const [isVisible, setIsVisible] = useState(true);
  const [isFading, setIsFading] = useState(false);
  const [phaseIndex, setPhaseIndex] = useState(0);

  const statusPhases = [
    'TUNING BROADCAST FEEDS...',
    'SYNCING LOCAL TIMEZONES...',
    'NIMEPULSE RADAR ONLINE!'
  ];

  const dismiss = useCallback(() => {
    setIsFading(true);
    try {
      sessionStorage.setItem('nimepulse_splash_seen', 'true');
    } catch {
      // Ignore storage failures
    }
    setTimeout(() => setIsVisible(false), 360);
  }, []);

  useEffect(() => {
    const hasSeenSplash =
      typeof window !== 'undefined' ? sessionStorage.getItem('nimepulse_splash_seen') : null;

    if (hasSeenSplash) {
      setIsVisible(false);
      return;
    }

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', handleEsc);

    const t1 = setTimeout(() => setPhaseIndex(1), 500);
    const t2 = setTimeout(() => setPhaseIndex(2), 1050);
    const t3 = setTimeout(() => dismiss(), 1650);

    return () => {
      window.removeEventListener('keydown', handleEsc);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [dismiss]);

  if (!isVisible) return null;

  const isComplete = phaseIndex === 2;
  const trackShift = phaseIndex === 0 ? '-18%' : phaseIndex === 1 ? '4%' : '18%';

  return (
    <div
      onClick={dismiss}
      role="status"
      aria-label="Loading NimePulse"
      className={clsx(
        'fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060810] transition-opacity duration-300 select-none cursor-pointer overflow-hidden',
        isFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      )}
    >
      {/* Ambient radial lighting */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 32% 30%, rgba(99, 102, 241, 0.2), transparent 50%), radial-gradient(circle at 70% 42%, rgba(6, 182, 212, 0.16), transparent 48%), radial-gradient(circle at 50% 78%, rgba(244, 63, 94, 0.12), transparent 52%)'
        }}
      />

      {/* Center Stage */}
      <div className="relative z-10 flex flex-col items-center text-center px-5 max-w-md w-full">
        {/* Multi-Character Sprite Parade Runway */}
        <div className="relative w-72 sm:w-80 h-24 mb-3 flex items-end justify-center overflow-hidden">
          {isComplete && (
            <>
              <Sparkles className="w-4 h-4 text-amber-300 absolute top-1 right-10 chibi-twinkle" />
              <Sparkles
                className="w-3.5 h-3.5 text-cyan-300 absolute top-3 left-10 chibi-twinkle"
                style={{ animationDelay: '0.25s' }}
              />
            </>
          )}

          <div
            style={{ transform: `translateX(${trackShift})` }}
            className="flex items-end gap-1.5 transition-transform duration-500 ease-out"
          >
            <SpriteActor
              character="chopper"
              mode={isComplete ? 'action' : 'walk'}
              size={52}
            />
            <SpriteActor
              character="luffy"
              mode={isComplete ? 'action' : 'walk'}
              size={64}
            />
            <SpriteActor
              character="pulse"
              mode={isComplete ? 'action' : 'walk'}
              size={68}
            />
          </div>
        </div>

        {/* Brand Wordmark */}
        <div className="flex items-center justify-center gap-3 mb-2">
          <img
            src="/logo-full.png"
            alt="NimePulse"
            className="h-10 sm:h-12 w-auto object-contain drop-shadow-[0_0_24px_rgba(6,182,212,0.45)]"
          />
        </div>

        <p className="text-[11px] text-slate-300 font-space tracking-[0.18em] uppercase mb-5">
          Anime Release Intelligence & Live Schedule
        </p>

        {/* GPU-composited Progress Track */}
        <div className="w-64 sm:w-72 h-1.5 bg-white/10 rounded-full overflow-hidden relative mb-3.5 border border-white/10">
          <div
            className="h-full w-full origin-left rounded-full splash-progress-fill"
            style={{
              background: 'linear-gradient(90deg, #6366F1 0%, #06B6D4 50%, #F43F5E 100%)'
            }}
          />
        </div>

        {/* Live Telemetry Micro-Status */}
        <div className="flex items-center gap-2 text-[10px] font-mono text-cyan-300 tracking-widest uppercase">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>{statusPhases[phaseIndex]}</span>
        </div>

        <span className="mt-7 text-[10px] text-slate-500 font-space">
          Tap anywhere or press ESC to skip
        </span>
      </div>
    </div>
  );
}
