'use client';

import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import clsx from 'clsx';

const SCROLL_VISIBILITY_THRESHOLD = 360;

export function ScrollToTopButton() {
  const [isVisible, setIsVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let rafId: number | null = null;

    const update = () => {
      rafId = null;
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight =
        document.documentElement.scrollHeight - document.documentElement.clientHeight;
      const pct = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;

      setIsVisible(scrollTop > SCROLL_VISIBILITY_THRESHOLD);
      setProgress(pct);
    };

    const handleScroll = () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  const handleScrollToTop = () => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth'
    });
  };

  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <button
      type="button"
      onClick={handleScrollToTop}
      aria-label="Scroll back to top"
      title="Back to top"
      className={clsx(
        'scroll-top-fab fixed right-4 sm:right-6 bottom-20 md:bottom-6 z-40 group flex items-center gap-2 rounded-full bg-[#0C1224]/92 backdrop-blur-xl border border-cyan-400/40 text-slate-100 hover:text-white shadow-xl shadow-cyan-950/50 cursor-pointer active:scale-[0.96] transition-[opacity,transform,border-color,background-color,bottom] duration-200 ease-out min-h-[44px] px-2.5 sm:pr-3.5',
        isVisible
          ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
          : 'opacity-0 translate-y-3 scale-95 pointer-events-none'
      )}
    >
      <span className="relative w-9 h-9 flex items-center justify-center shrink-0">
        <svg className="w-9 h-9 -rotate-90" viewBox="0 0 40 40" aria-hidden="true">
          <circle
            cx="20"
            cy="20"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="2.2"
          />
          <circle
            cx="20"
            cy="20"
            r={radius}
            fill="none"
            stroke="#22D3EE"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <ArrowUp className="w-4 h-4 text-cyan-300 group-hover:-translate-y-0.5 transition-transform duration-150 absolute" />
      </span>
      <span className="hidden sm:inline text-xs font-space font-semibold text-cyan-200 group-hover:text-white pr-0.5">
        Top
      </span>
    </button>
  );
}
