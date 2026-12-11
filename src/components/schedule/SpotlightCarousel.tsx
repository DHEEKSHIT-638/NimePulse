'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ScheduleEvent } from '@/lib/types/schedule';
import { CountdownClock } from '../ui/CountdownClock';
import { CertaintyPill } from '../ui/CertaintyPill';
import { AnimeImage } from '../ui/AnimeImage';
import { TruncatedTitle } from '../ui/TruncatedTitle';
import { RelationsTriggerButton } from '../anime/RelationsModal';
import { useSettings } from '@/components/providers/SettingsProvider';
import { resolveDisplayTitle } from '@/lib/domain/titleResolver';
import { getClientTrackedIds } from '@/lib/storage/clientVault';
import { ChevronLeft, ChevronRight, Plus, Check, ArrowRight, Radio, Tv, Clock, Loader2 } from 'lucide-react';
import Link from 'next/link';
import clsx from 'clsx';

interface SpotlightCarouselProps {
  events: ScheduleEvent[];
  onTrackToggle: (animeId: string) => Promise<void> | void;
}

interface DragState {
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  dx: number;
  velocityX: number;
  lockedAxis: 'x' | 'y' | null;
}

export function SpotlightCarousel({ events, onTrackToggle }: SpotlightCarouselProps) {
  const { titleLanguage } = useSettings();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [optimisticTracked, setOptimisticTracked] = useState<Set<string>>(() => getClientTrackedIds());
  const [addingId, setAddingId] = useState<string | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const slideDirectionRef = useRef<1 | -1 | 0>(0);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const sync = () => setOptimisticTracked(getClientTrackedIds());
    window.addEventListener('nimepulse:library-changed', sync);
    return () => {
      window.removeEventListener('nimepulse:library-changed', sync);
      if (suppressTimerRef.current) window.clearTimeout(suppressTimerRef.current);
    };
  }, []);

  // Filter and deduplicate unique upcoming shows
  const uniqueShows = React.useMemo(() => {
    const seen = new Set<string>();
    const list: ScheduleEvent[] = [];
    const nowUnix = Math.floor(Date.now() / 1000);

    // Sort by popularity/airing proximity
    const upcoming = [...events].sort((a, b) => {
      // Prioritize future broadcasts within next 72 hours
      const aDiff = Math.abs(a.airingAtUnix - nowUnix);
      const bDiff = Math.abs(b.airingAtUnix - nowUnix);
      return aDiff - bDiff;
    });

    for (const ev of upcoming) {
      if (!seen.has(ev.animeId) && ev.animeCover) {
        seen.add(ev.animeId);
        list.push(ev);
        if (list.length >= 7) break;
      }
    }
    return list;
  }, [events]);

  const count = uniqueShows.length;

  // Auto rotation
  useEffect(() => {
    if (count <= 1 || isPaused) return;

    timerRef.current = setInterval(() => {
      slideDirectionRef.current = 1;
      setCurrentIndex((prev) => (prev + 1) % count);
    }, 6000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [count, isPaused]);

  const handlePrev = useCallback(() => {
    if (count <= 1) return;
    slideDirectionRef.current = -1;
    setCurrentIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  const handleNext = useCallback(() => {
    if (count <= 1) return;
    slideDirectionRef.current = 1;
    setCurrentIndex((prev) => (prev + 1) % count);
  }, [count]);

  // Smooth interruptible transition when slide changes via swipe, arrow, or auto-rotate
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const dir = slideDirectionRef.current;
    slideDirectionRef.current = 0;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (dir === 0 || prefersReducedMotion) {
      el.style.transition = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease-out';
      el.style.transform = 'translate3d(0, 0, 0)';
      el.style.opacity = '1';
      return;
    }

    el.style.transition = 'none';
    el.style.transform = `translate3d(${dir > 0 ? 32 : -32}px, 0, 0)`;
    el.style.opacity = '0.72';

    const rafId = window.requestAnimationFrame(() => {
      if (!trackRef.current) return;
      trackRef.current.style.transition =
        'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease-out';
      trackRef.current.style.transform = 'translate3d(0, 0, 0)';
      trackRef.current.style.opacity = '1';
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [currentIndex]);

  const snapTrackBack = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    el.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out';
    el.style.transform = 'translate3d(0, 0, 0)';
    el.style.opacity = '1';
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (count <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    // On mouse, avoid hijacking clicks/selection on links or buttons unless user drags non-interactive space
    if (e.pointerType === 'mouse') {
      const target = e.target as HTMLElement | null;
      if (target?.closest('a, button, input, select, textarea')) {
        return;
      }
    }

    const now = performance.now();
    dragRef.current = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: now,
      dx: 0,
      velocityX: 0,
      lockedAxis: null
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || count <= 1) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    if (drag.lockedAxis === null) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        drag.lockedAxis = 'y';
        dragRef.current = null;
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) >= Math.abs(dy) * 1.1) {
        drag.lockedAxis = 'x';
        setIsPaused(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Safe no-op on browsers that disallow capture here
        }
      } else {
        return;
      }
    }

    if (drag.lockedAxis !== 'x') return;

    const now = performance.now();
    const dt = Math.max(1, now - drag.lastTime);
    drag.velocityX = (e.clientX - drag.lastX) / dt;
    drag.lastX = e.clientX;
    drag.lastTime = now;
    drag.dx = dx;

    const el = trackRef.current;
    if (el) {
      // Direct 1:1 pointer tracking with gentle damping past extreme swipe range
      const resistedDx =
        Math.abs(dx) <= 180 ? dx : Math.sign(dx) * (180 + (Math.abs(dx) - 180) * 0.35);
      el.style.transition = 'none';
      el.style.transform = `translate3d(${resistedDx}px, 0, 0)`;
      el.style.opacity = String(Math.max(0.68, 1 - Math.abs(resistedDx) / 560));
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;

    if (drag.lockedAxis !== 'x') return;
    setIsPaused(false);

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Safe no-op
    }

    suppressClickRef.current = true;
    if (suppressTimerRef.current) window.clearTimeout(suppressTimerRef.current);
    suppressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 160);

    const containerWidth = trackRef.current?.offsetWidth || 360;
    const distanceThreshold = Math.min(84, containerWidth * 0.22);
    const passedDistance = Math.abs(drag.dx) > distanceThreshold;
    const passedVelocity = Math.abs(drag.velocityX) > 0.32 && Math.abs(drag.dx) > 18;

    if (!cancelled && (passedDistance || passedVelocity)) {
      if (drag.dx < 0) {
        handleNext();
      } else {
        handlePrev();
      }
    } else {
      snapTrackBack();
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  if (count === 0) return null;

  const current = uniqueShows[currentIndex] || uniqueShows[0];
  const displayTitle = resolveDisplayTitle(
    { canonicalTitle: current.animeTitle, titles: current.animeTitles },
    titleLanguage
  );
  const accentColor = current.accentColor || '#06B6D4';

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured Anime Spotlight"
      tabIndex={0}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handlePrev();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleNext();
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishDrag(e, false)}
      onPointerCancel={(e) => finishDrag(e, true)}
      onClickCapture={handleClickCapture}
      className="relative rounded-3xl border border-white/[0.14] bg-[#090C16] shadow-2xl p-4 sm:p-7 lg:p-8 transition-colors duration-300 max-w-full overflow-x-clip touch-pan-y select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
    >
      {/* Contained atmospheric blurred anime artwork backdrop */}
      <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none" aria-hidden="true">
        {/* Top prism border accent */}
        <div
          className="absolute top-0 left-0 right-0 h-[2.5px] z-20"
          style={{ background: `linear-gradient(90deg, ${accentColor}, #6366F1, #06B6D4, #FB7185)` }}
        />

        {/* Ambient blurred full-bleed anime cover artwork */}
        <div key={`bg-${current.animeId}`} className="absolute inset-0 transition-opacity duration-500">
          <AnimeImage
            src={current.animeCover}
            alt=""
            accentColor={accentColor}
            isBanner
            loading="eager"
            className="w-full h-full object-cover object-[50%_24%] sm:object-[68%_22%] blur-xl sm:blur-2xl scale-115 opacity-60 sm:opacity-65 saturate-135 brightness-90"
          />
        </div>

        {/* Soft focal bloom behind the open center/right canvas so the anime palette blends naturally */}
        <div
          className="absolute inset-0 opacity-65"
          style={{
            background: `radial-gradient(ellipse 68% 75% at 72% 40%, ${accentColor}30 0%, rgba(99, 102, 241, 0.12) 45%, transparent 78%)`
          }}
        />

        {/* Balanced contrast scrims: keep artwork visible while preserving crisp upper-layer text legibility */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#060810]/85 via-[#070A12]/48 to-[#060810]/72" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#060810]/88 via-[#070A12]/18 to-[#060810]/45" />
      </div>

      {/* Slide Content (1:1 horizontal swipe target) */}
      <div
        ref={trackRef}
        className="relative z-10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-5 sm:gap-7 min-h-[170px] w-full min-w-0 will-change-transform"
      >
        {/* Left Column: Media + Titles */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 sm:gap-6 min-w-0 flex-1 w-full">
          {/* Mobile Enlarged Showcase Header (covers full card width neatly without leaving empty space) */}
          <div className="flex sm:contents items-stretch gap-3.5 w-full rounded-2xl sm:rounded-none bg-[#070A14]/45 sm:bg-transparent backdrop-blur-sm sm:backdrop-blur-none border border-white/[0.1] sm:border-0 p-2.5 sm:p-0 relative overflow-hidden sm:overflow-visible">
            <div className="sm:hidden absolute inset-0 pointer-events-none opacity-45" aria-hidden="true">
              <AnimeImage
                src={current.animeCover}
                alt=""
                accentColor={accentColor}
                isBanner
                loading="eager"
                className="w-full h-full object-cover object-center blur-lg scale-115 saturate-125"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#060810]/40 via-[#070A12]/55 to-[#060810]/75" />
            </div>

            <Link href={`/anime/${current.animeId}?from=schedule`} className="shrink-0 group relative z-10">
              <div
                className="relative w-32 h-44 sm:w-32 sm:h-44 lg:w-36 lg:h-48 overflow-hidden rounded-2xl border-2 transition-colors duration-200 shadow-2xl bg-[#0A0D18]"
                style={{ borderColor: `${accentColor}85` }}
              >
                <AnimeImage
                  src={current.animeCover}
                  alt={displayTitle}
                  accentColor={accentColor}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="eager"
                />
                <div className="hidden sm:flex absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity items-end justify-center p-2">
                  <span className="text-[10px] text-cyan-300 font-space font-medium">View Intel</span>
                </div>
              </div>
            </Link>

            {/* Mobile Right Telemetry Panel beside the enlarged poster */}
            <div className="sm:hidden relative z-10 flex-1 min-w-0 flex flex-col justify-between py-0.5 gap-2">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono-numbers uppercase tracking-wider bg-gradient-to-r from-cyan-950/90 to-indigo-950/90 text-cyan-300 border border-cyan-500/45 shadow-sm max-w-full">
                  <Radio className="w-2.5 h-2.5 text-rose-400 animate-pulse shrink-0" />
                  <span className="truncate">Spotlight #{currentIndex + 1}</span>
                </span>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-space font-semibold bg-white/[0.08] border border-white/15 text-slate-200">
                    <Tv className="w-3 h-3 text-amber-400" />
                    {current.format || 'TV'}
                  </span>
                  <CertaintyPill certainty={current.certainty} />
                </div>
              </div>

              <div className="space-y-1 rounded-xl bg-black/50 border border-white/10 px-2.5 py-2">
                <div className="text-[11px] font-space font-bold text-cyan-300">
                  Episode {current.episodeNumber}
                </div>
                <div className="text-[11px] font-mono-numbers text-slate-300 truncate">
                  {current.jstTimeString} JST
                </div>
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                {current.studios?.slice(0, 1).map((studio) => (
                  <span
                    key={studio}
                    className="px-2 py-0.5 rounded-md text-[10px] font-space font-semibold bg-indigo-950/80 text-indigo-200 border border-indigo-500/35 truncate max-w-full"
                  >
                    {studio}
                  </span>
                ))}
                {current.genres?.slice(0, 2).map((genre) => (
                  <span
                    key={genre}
                    className="px-2 py-0.5 rounded-md text-[10px] font-space bg-white/[0.06] text-slate-300 border border-white/10"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="w-full min-w-0 flex-1 space-y-2">
            {/* Desktop/Tablet metadata tags */}
            <div className="hidden sm:flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono-numbers uppercase tracking-wider bg-gradient-to-r from-cyan-950/90 to-indigo-950/90 text-cyan-300 border border-cyan-500/45 shadow-sm">
                <Radio className="w-2.5 h-2.5 text-rose-400 animate-pulse" />
                <span>Featured Spotlight #{currentIndex + 1}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-space font-semibold bg-white/[0.06] border border-white/10 text-slate-300">
                <Tv className="w-3 h-3 text-amber-400" />
                {current.format || 'TV'}
              </span>
              <CertaintyPill certainty={current.certainty} />
            </div>

            {/* Title with clean wrapping on mobile & non-overlapping tooltip when clipped */}
            <div className="w-full min-w-0">
              <Link
                href={`/anime/${current.animeId}?from=schedule`}
                className="group block w-full min-w-0"
                aria-label={displayTitle}
              >
                <TruncatedTitle
                  as="h2"
                  lines={2}
                  text={displayTitle}
                  className="text-lg sm:text-2xl lg:text-3xl font-syne font-extrabold text-white tracking-tight group-hover:text-cyan-300 transition-colors leading-snug drop-shadow-[0_2px_12px_rgba(3,6,14,0.9)]"
                />
              </Link>
              <div className="hidden sm:flex items-center gap-2 text-xs sm:text-sm text-slate-200 font-space truncate mt-0.5 drop-shadow-[0_1px_8px_rgba(3,6,14,0.9)]">
                <span className="text-cyan-300 font-semibold">Episode {current.episodeNumber}</span>
                <span className="text-slate-400">•</span>
                <span>Japan Air Time: {current.jstTimeString} JST</span>
              </div>
            </div>

            {/* Desktop/Tablet Studio & Genre Metadata */}
            <div className="hidden sm:flex items-center gap-1.5 flex-wrap pt-0.5">
              {current.studios?.slice(0, 1).map((studio) => (
                <span
                  key={studio}
                  className="px-2 py-0.5 rounded-md text-[10px] font-space font-semibold bg-indigo-950/70 text-indigo-200 border border-indigo-500/35"
                >
                  {studio}
                </span>
              ))}
              {current.genres?.slice(0, 3).map((genre) => (
                <span
                  key={genre}
                  className="px-2 py-0.5 rounded-md text-[10px] font-space bg-white/[0.04] text-slate-300 border border-white/10"
                >
                  {genre}
                </span>
              ))}
              {(!current.genres || current.genres.length === 0) && (
                <span className="text-xs text-slate-400 font-space">
                  Upcoming broadcast in your selected local timezone.
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Countdown + Actions */}
        <div className="w-full lg:w-auto flex flex-col items-start lg:items-end gap-3.5 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-white/[0.08]">
          <div className="w-full sm:w-auto">
            <div className="text-[10px] font-mono-numbers uppercase tracking-wider text-slate-300 mb-1 flex items-center lg:justify-end gap-1.5">
              <Clock className="w-3 h-3 text-amber-400" />
              <span>Broadcast Transmission In</span>
            </div>
            <CountdownClock airingAtUnix={current.airingAtUnix} size="lg" />
          </div>

          <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto">
            {(() => {
              const tracked = current.isTracked || optimisticTracked.has(current.animeId);
              const isBusy = addingId === current.animeId;
              return (
                <button
                  type="button"
                  disabled={tracked || isBusy}
                  onClick={async () => {
                    if (tracked || isBusy) return;
                    setAddingId(current.animeId);
                    setOptimisticTracked((prev) => new Set(prev).add(current.animeId));
                    try {
                      await onTrackToggle(current.animeId);
                    } finally {
                      setAddingId(null);
                    }
                  }}
                  className={clsx(
                    'flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-space font-semibold flex items-center justify-center gap-1.5 transition-colors duration-200 active:scale-[0.98] shadow-lg',
                    tracked
                      ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/50 cursor-default'
                      : 'bg-gradient-to-r from-indigo-600 via-cyan-600 to-rose-500 hover:from-indigo-500 hover:via-cyan-500 hover:to-rose-400 text-white shadow-cyan-950/50 cursor-pointer'
                  )}
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Tracking...</span>
                    </>
                  ) : tracked ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Tracking</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add to Tracker</span>
                    </>
                  )}
                </button>
              );
            })()}

            <RelationsTriggerButton
              animeId={current.animeId}
              animeTitle={current.animeTitle}
              animeTitles={current.animeTitles}
              animeCover={current.animeCover}
              accentColor={accentColor}
              initialRelations={current.relations}
              label="Seasons"
              className="py-2"
            />

            <Link
              href={`/anime/${current.animeId}?from=schedule`}
              className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white text-xs font-space font-semibold flex items-center gap-1.5 transition-all shadow-sm group"
            >
              <span>Full Intel</span>
              <ArrowRight className="w-3.5 h-3.5 text-cyan-400 group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </div>
        </div>
      </div>

      {/* Carousel Navigation Footer */}
      {count > 1 && (
        <div className="relative z-10 flex items-center justify-between pt-4 mt-4 border-t border-white/[0.1]">
          {/* Slide Indicator Dots (expanded touch hitbox, sleek visual bar) */}
          <div className="flex items-center gap-1">
            {uniqueShows.map((show, i) => (
              <button
                key={show.episodeId}
                type="button"
                onClick={() => {
                  slideDirectionRef.current = i > currentIndex ? 1 : i < currentIndex ? -1 : 0;
                  setCurrentIndex(i);
                }}
                aria-label={`Go to spotlight ${i + 1}: ${show.animeTitle}`}
                aria-current={currentIndex === i ? 'true' : undefined}
                title={show.animeTitle}
                className="relative py-2 px-1 cursor-pointer flex items-center justify-center group"
              >
                <span
                  className={clsx(
                    'block h-1.5 rounded-full transition-all duration-300',
                    currentIndex === i
                      ? 'w-6 bg-gradient-to-r from-cyan-400 to-indigo-500 shadow-sm shadow-cyan-400/50'
                      : 'w-1.5 bg-white/30 group-hover:bg-white/55'
                  )}
                />
              </button>
            ))}
            <span className="sm:hidden ml-1.5 text-[10px] font-mono-numbers text-slate-300/80">
              Swipe
            </span>
          </div>

          {/* Controls: Prev / Next Buttons */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono-numbers text-slate-300 mr-1.5 drop-shadow-[0_1px_6px_rgba(3,6,14,0.9)]">
              <span className="text-cyan-300 font-bold">{String(currentIndex + 1).padStart(2, '0')}</span> / {String(count).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous featured anime"
              title="Previous featured anime"
              className="p-2 rounded-lg bg-[#080B14]/70 hover:bg-white/[0.15] border border-white/15 text-slate-200 hover:text-white transition-colors cursor-pointer backdrop-blur-sm"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next featured anime"
              title="Next featured anime"
              className="p-2 rounded-lg bg-[#080B14]/70 hover:bg-white/[0.15] border border-white/15 text-slate-200 hover:text-white transition-colors cursor-pointer backdrop-blur-sm"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
