'use client';

import React, { useState, useEffect } from 'react';
import clsx from 'clsx';

export function SplashScreen() {
  const [isVisible, setIsVisible] = useState(true);
  const [isFading, setIsFading] = useState(false);
  const [statusText, setStatusText] = useState('INITIALIZING NIMEPULSE SATELLITES...');

  useEffect(() => {
    // Check if splash has already played in this browser session
    const hasSeenSplash = typeof window !== 'undefined' ? sessionStorage.getItem('nimepulse_splash_seen') : null;

    if (hasSeenSplash) {
      setIsVisible(false);
      return;
    }

    const t1 = setTimeout(() => {
      setStatusText('CONNECTING TO BROADCAST RADAR...');
    }, 600);

    const t2 = setTimeout(() => {
      setStatusText('SYSTEM ONLINE • NIMEPULSE READY');
    }, 1100);

    const t3 = setTimeout(() => {
      setIsFading(true);
      sessionStorage.setItem('nimepulse_splash_seen', 'true');
    }, 1600);

    const t4 = setTimeout(() => {
      setIsVisible(false);
    }, 2200);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, []);

  if (!isVisible) return null;

  return (
    <div
      onClick={() => {
        setIsFading(true);
        setTimeout(() => setIsVisible(false), 400);
        sessionStorage.setItem('nimepulse_splash_seen', 'true');
      }}
      className={clsx(
        'fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#07090E] transition-opacity duration-700 select-none cursor-pointer',
        isFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      )}
    >
      {/* Background ambient lighting */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] bg-gradient-to-r from-indigo-600/20 via-cyan-500/15 to-purple-600/20 blur-3xl pointer-events-none" />

      {/* Center Branding Content */}
      <div className="relative z-10 flex flex-col items-center text-center px-4 max-w-md w-full">
        {/* Glow behind logo */}
        <div className="relative mb-6 group">
          <div className="absolute -inset-4 bg-gradient-to-r from-cyan-500/30 to-indigo-600/30 rounded-3xl blur-xl animate-pulse" />
          <img
            src="/logo-full.png"
            alt="NimePulse Logo"
            className="relative h-20 sm:h-24 w-auto object-contain drop-shadow-[0_0_35px_rgba(6,182,212,0.4)] animate-in fade-in zoom-in-95 duration-500"
          />
        </div>

        {/* Brand Tagline */}
        <h2 className="text-xl sm:text-2xl font-syne font-extrabold tracking-tight text-white mb-1">
          NIME<span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-indigo-400">PULSE</span>
        </h2>
        <p className="text-xs text-slate-400 font-space tracking-wider uppercase mb-8">
          Anime Release Intelligence & Live Schedule
        </p>

        {/* Loading Progress Bar */}
        <div className="w-56 sm:w-64 h-1 bg-white/10 rounded-full overflow-hidden relative mb-4">
          <div className="h-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-cyan-400 rounded-full animate-progress" />
        </div>

        {/* Telemetry micro-status */}
        <div className="flex items-center gap-2 text-[10px] font-mono-numbers text-cyan-400/90 tracking-widest uppercase">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
          <span>{statusText}</span>
        </div>

        <span className="mt-8 text-[10px] text-slate-600 font-space">
          Click anywhere to skip
        </span>
      </div>
    </div>
  );
}
