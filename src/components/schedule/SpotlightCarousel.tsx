'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { ScheduleEvent } from '@/lib/types/schedule';
import { CountdownClock } from '../ui/CountdownClock';
import { CertaintyPill } from '../ui/CertaintyPill';
import { AnimeImage } from '../ui/AnimeImage';
import { TruncatedTitle } from '../ui/TruncatedTitle';
import { RelationsTriggerButton } from '../anime/RelationsModal';
import { useSettings } from '@/components/providers/SettingsProvider';
import { resolveDisplayTitle } from '@/lib/domain/titleResolver';
import { getClientTrackedIds } from '@/lib/storage/clientVault';
import { sanitizeHexColor } from '@/lib/security/validators';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  ArrowRight,
  Radio,
  Tv,
  Clock,
  Loader2,
  LogIn,
  UserCheck
} from 'lucide-react';
import Link from 'next/link';
import clsx from 'clsx';

interface SpotlightCarouselProps {
  events: ScheduleEvent[];
  onTrackToggle: (animeId: string) => Promise<void> | void;
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  dx: number;
  velocityX: number;
  lockedAxis: 'x' | 'y' | null;
}

export function SpotlightCarousel({
  events,
  onTrackToggle,
  initialIndex = 0,
  onIndexChange
}: SpotlightCarouselProps) {
  const { titleLanguage, authUser, openAuthModal } = useSettings();
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [slideTarget, setSlideTarget] = useState<{ dir: 1 | -1; targetIndex: number } | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [optimisticTracked, setOptimisticTracked] = useState<Set<string>>(() => getClientTrackedIds());
  const [addingId, setAddingId] = useState<string | null>(null);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const wheelAccumRef = useRef(0);
  const wheelLockedRef = useRef(false);
  const wheelIdleTimerRef = useRef<number | null>(null);
  const wheelLockTimerRef = useRef<number | null>(null);
  const isSlidingRef = useRef(false);
  const pendingCommitRef = useRef<number | null>(null);
  const slideTimeoutRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const sync = () => setOptimisticTracked(getClientTrackedIds());
    window.addEventListener('nimepulse:library-changed', sync);
    return () => {
      window.removeEventListener('nimepulse:library-changed', sync);
      if (suppressTimerRef.current) window.clearTimeout(suppressTimerRef.current);
      if (slideTimeoutRef.current) window.clearTimeout(slideTimeoutRef.current);
      if (wheelIdleTimerRef.current) window.clearTimeout(wheelIdleTimerRef.current);
      if (wheelLockTimerRef.current) window.clearTimeout(wheelLockTimerRef.current);
    };
  }, []);

  // Filter and deduplicate unique upcoming shows
  const uniqueShows = React.useMemo(() => {
    const seen = new Set<string>();
    const list: ScheduleEvent[] = [];
    const nowUnix = Math.floor(Date.now() / 1000);

    const upcoming = [...events].sort((a, b) => {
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
  const safeCurrentIndex = count > 0 ? ((currentIndex % count) + count) % count : 0;

  useEffect(() => {
    if (initialIndex > 0 && count > 0) {
      setCurrentIndex(initialIndex % count);
    }
  }, [initialIndex, count]);

  useEffect(() => {
    onIndexChange?.(safeCurrentIndex);
  }, [safeCurrentIndex, onIndexChange]);

  const resetTrackPosition = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    el.style.transition = 'none';
    el.style.transform = count > 1 ? 'translate3d(-100%, 0, 0)' : 'translate3d(0, 0, 0)';
    void el.offsetHeight;
  }, [count]);

  const commitSlide = useCallback(() => {
    if (!isSlidingRef.current || pendingCommitRef.current === null) return;
    const nextIdx = pendingCommitRef.current;
    pendingCommitRef.current = null;
    isSlidingRef.current = false;
    if (slideTimeoutRef.current) {
      window.clearTimeout(slideTimeoutRef.current);
      slideTimeoutRef.current = null;
    }
    flushSync(() => {
      setSlideTarget(null);
      setCurrentIndex(nextIdx);
    });
    resetTrackPosition();
  }, [resetTrackPosition]);

  const animateToSlide = useCallback(
    (dir: 1 | -1, explicitTarget?: number, durationMs = 300) => {
      if (count <= 1) return;
      if (isSlidingRef.current) {
        commitSlide();
      }

      const targetIndex =
        explicitTarget !== undefined
          ? ((explicitTarget % count) + count) % count
          : (safeCurrentIndex + dir + count) % count;

      if (targetIndex === safeCurrentIndex) {
        resetTrackPosition();
        return;
      }

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion || durationMs <= 0) {
        flushSync(() => {
          setSlideTarget(null);
          setCurrentIndex(targetIndex);
        });
        resetTrackPosition();
        return;
      }

      if (explicitTarget !== undefined) {
        flushSync(() => {
          setSlideTarget({ dir, targetIndex });
        });
      }

      const el = trackRef.current;
      if (!el) {
        setCurrentIndex(targetIndex);
        return;
      }

      isSlidingRef.current = true;
      pendingCommitRef.current = targetIndex;

      el.style.transition = `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      el.style.transform = dir > 0 ? 'translate3d(-200%, 0, 0)' : 'translate3d(0%, 0, 0)';

      if (slideTimeoutRef.current) window.clearTimeout(slideTimeoutRef.current);
      slideTimeoutRef.current = window.setTimeout(() => {
        commitSlide();
      }, durationMs + 45);
    },
    [count, safeCurrentIndex, commitSlide, resetTrackPosition]
  );

  // Auto rotation
  useEffect(() => {
    if (count <= 1 || isPaused) return;

    timerRef.current = setInterval(() => {
      animateToSlide(1);
    }, 6500);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [count, isPaused, animateToSlide]);

  const handlePrev = useCallback(() => {
    animateToSlide(-1);
  }, [animateToSlide]);

  const handleNext = useCallback(() => {
    animateToSlide(1);
  }, [animateToSlide]);

  const snapTrackBack = useCallback(() => {
    const el = trackRef.current;
    if (!el || count <= 1) return;
    el.style.transition = 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)';
    el.style.transform = 'translate3d(-100%, 0, 0)';
  }, [count]);

  // Desktop trackpad two-finger horizontal scroll (non-passive so browser swipe-back is prevented)
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || count <= 1) return;

    const WHEEL_TRIGGER_PX = 55;
    const WHEEL_IDLE_RESET_MS = 140;
    const WHEEL_LOCK_COOLDOWN_MS = 420;

    const handleWheel = (e: WheelEvent) => {
      // Allow Shift+Scroll vertical wheel to scrub horizontally for mouse users
      const deltaX = Math.abs(e.deltaX) > 0 ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      const deltaY = e.shiftKey && Math.abs(e.deltaX) === 0 ? 0 : e.deltaY;

      // Ignore predominantly vertical scrolling so normal page scroll is never hijacked
      if (Math.abs(deltaX) <= Math.abs(deltaY) || Math.abs(deltaX) < 1.5) {
        return;
      }

      e.preventDefault();

      // Normalize line/page wheel units into approximate pixels
      const unitScale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewport.offsetWidth || 400 : 1;
      const scaledDelta = deltaX * unitScale;

      if (wheelIdleTimerRef.current) {
        window.clearTimeout(wheelIdleTimerRef.current);
      }

      if (wheelLockedRef.current) {
        // Extend idle reset while trackpad inertia keeps streaming
        wheelIdleTimerRef.current = window.setTimeout(() => {
          wheelAccumRef.current = 0;
          wheelLockedRef.current = false;
        }, WHEEL_IDLE_RESET_MS);
        return;
      }

      wheelAccumRef.current += scaledDelta;

      // Subtle 1:1 rubber-banded direct feedback before crossing the commit threshold
      const trackEl = trackRef.current;
      if (trackEl && !isSlidingRef.current) {
        const clampedOffset = Math.max(-72, Math.min(72, -wheelAccumRef.current * 0.65));
        trackEl.style.transition = 'none';
        trackEl.style.transform = `translate3d(calc(-100% + ${clampedOffset}px), 0, 0)`;
      }

      if (Math.abs(wheelAccumRef.current) >= WHEEL_TRIGGER_PX) {
        const dir: 1 | -1 = wheelAccumRef.current > 0 ? 1 : -1;
        wheelAccumRef.current = 0;
        wheelLockedRef.current = true;
        animateToSlide(dir);

        if (wheelLockTimerRef.current) {
          window.clearTimeout(wheelLockTimerRef.current);
        }
        wheelLockTimerRef.current = window.setTimeout(() => {
          wheelLockedRef.current = false;
        }, WHEEL_LOCK_COOLDOWN_MS);
      } else {
        wheelIdleTimerRef.current = window.setTimeout(() => {
          wheelAccumRef.current = 0;
          if (!isSlidingRef.current && !dragRef.current) {
            snapTrackBack();
          }
        }, WHEEL_IDLE_RESET_MS);
      }
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      viewport.removeEventListener('wheel', handleWheel);
    };
  }, [count, animateToSlide, snapTrackBack]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (count <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const target = e.target as HTMLElement | null;
    if (e.pointerType === 'mouse' && target?.closest('a, button, input, select, textarea')) {
      return;
    }

    if (isSlidingRef.current) {
      commitSlide();
    }

    const now = performance.now();
    dragRef.current = {
      pointerId: e.pointerId,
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
          // Safe no-op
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
      el.style.transition = 'none';
      el.style.transform = `translate3d(calc(-100% + ${dx}px), 0, 0)`;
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
    const distanceThreshold = Math.min(72, containerWidth * 0.2);
    const passedDistance = Math.abs(drag.dx) > distanceThreshold;
    const passedVelocity = Math.abs(drag.velocityX) > 0.3 && Math.abs(drag.dx) > 16;

    if (!cancelled && (passedDistance || passedVelocity)) {
      const dir: 1 | -1 = drag.dx < 0 ? 1 : -1;
      const remainingPx = Math.max(40, containerWidth - Math.abs(drag.dx));
      const flickDuration = Math.max(
        170,
        Math.min(310, Math.round(remainingPx / Math.max(0.75, Math.abs(drag.velocityX) * 1.4)))
      );
      animateToSlide(dir, undefined, flickDuration);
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

  const current = uniqueShows[safeCurrentIndex] || uniqueShows[0];
  const accentColor = sanitizeHexColor(current.accentColor, '#06B6D4');

  const prevIndex = (safeCurrentIndex - 1 + count) % count;
  const nextIndex = (safeCurrentIndex + 1) % count;

  const visibleSlots =
    count > 1
      ? [
          {
            slotKey: 'prev',
            index: slideTarget?.dir === -1 ? slideTarget.targetIndex : prevIndex
          },
          {
            slotKey: 'curr',
            index: safeCurrentIndex
          },
          {
            slotKey: 'next',
            index: slideTarget?.dir === 1 ? slideTarget.targetIndex : nextIndex
          }
        ]
      : [{ slotKey: 'curr', index: 0 }];

  const renderSlide = (show: ScheduleEvent, slideIdx: number) => {
    const slideTitle = resolveDisplayTitle(
      { canonicalTitle: show.animeTitle, titles: show.animeTitles },
      titleLanguage
    );
    const slideAccent = sanitizeHexColor(show.accentColor, '#06B6D4');
    const tracked = show.isTracked || optimisticTracked.has(show.animeId);
    const isBusy = addingId === show.animeId;

    return (
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-5 sm:gap-7 min-h-[170px] w-full min-w-0">
        {/* Left Column: Media + Titles */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 sm:gap-6 min-w-0 flex-1 w-full">
          {/* Mobile Enlarged Showcase Header */}
          <div className="flex sm:contents items-stretch gap-3.5 w-full rounded-2xl sm:rounded-none bg-[#070A14]/45 sm:bg-transparent backdrop-blur-sm sm:backdrop-blur-none border border-white/[0.1] sm:border-0 p-2.5 sm:p-0 relative overflow-hidden sm:overflow-visible">
            <div className="sm:hidden absolute inset-0 pointer-events-none opacity-45" aria-hidden="true">
              <AnimeImage
                src={show.animeCover}
                alt=""
                accentColor={slideAccent}
                isBanner
                loading="eager"
                className="w-full h-full object-cover object-center blur-lg scale-115 saturate-125"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#060810]/40 via-[#070A12]/55 to-[#060810]/75" />
            </div>

            <Link href={`/anime/${show.animeId}?from=schedule`} className="shrink-0 group relative z-10">
              <div
                className="relative w-32 h-44 sm:w-32 sm:h-44 lg:w-36 lg:h-48 overflow-hidden rounded-2xl border-2 transition-colors duration-200 shadow-2xl bg-[#0A0D18]"
                style={{ borderColor: `${slideAccent}85` }}
              >
                <AnimeImage
                  src={show.animeCover}
                  alt={slideTitle}
                  accentColor={slideAccent}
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
                  <span className="truncate">Spotlight #{slideIdx + 1}</span>
                </span>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-space font-semibold bg-white/[0.08] border border-white/15 text-slate-200">
                    <Tv className="w-3 h-3 text-amber-400" />
                    {show.format || 'TV'}
                  </span>
                  <CertaintyPill certainty={show.certainty} />
                </div>
              </div>

              <div className="space-y-1 rounded-xl bg-black/50 border border-white/10 px-2.5 py-2">
                <div className="text-[11px] font-space font-bold text-cyan-300">
                  Episode {show.episodeNumber}
                </div>
                <div className="text-[11px] font-mono-numbers text-slate-300 truncate">
                  {show.jstTimeString} JST
                </div>
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                {show.studios?.slice(0, 1).map((studio) => (
                  <span
                    key={studio}
                    className="px-2 py-0.5 rounded-md text-[10px] font-space font-semibold bg-indigo-950/80 text-indigo-200 border border-indigo-500/35 truncate max-w-full"
                  >
                    {studio}
                  </span>
                ))}
                {show.genres?.slice(0, 2).map((genre) => (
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
                <span>Featured Spotlight #{slideIdx + 1}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-space font-semibold bg-black/45 border border-white/15 text-slate-200">
                <Tv className="w-3 h-3 text-amber-400" />
                {show.format || 'TV'}
              </span>
              <CertaintyPill certainty={show.certainty} />
            </div>

            {/* Title */}
            <div className="w-full min-w-0">
              <Link
                href={`/anime/${show.animeId}?from=schedule`}
                className="group block w-full min-w-0"
                aria-label={slideTitle}
              >
                <TruncatedTitle
                  as="h2"
                  lines={2}
                  text={slideTitle}
                  className="text-lg sm:text-2xl lg:text-3xl font-syne font-extrabold text-white tracking-tight group-hover:text-cyan-300 transition-colors leading-snug drop-shadow-[0_2px_12px_rgba(3,6,14,0.9)]"
                />
              </Link>
              <div className="hidden sm:flex items-center gap-2 text-xs sm:text-sm text-slate-200 font-space truncate mt-0.5 drop-shadow-[0_1px_8px_rgba(3,6,14,0.9)]">
                <span className="text-cyan-300 font-semibold">Episode {show.episodeNumber}</span>
                <span className="text-slate-400">•</span>
                <span>Japan Air Time: {show.jstTimeString} JST</span>
              </div>
            </div>

            {/* Desktop/Tablet Studio & Genre Metadata */}
            <div className="hidden sm:flex items-center gap-1.5 flex-wrap pt-0.5">
              {show.studios?.slice(0, 1).map((studio) => (
                <span
                  key={studio}
                  className="px-2 py-0.5 rounded-md text-[10px] font-space font-semibold bg-indigo-950/75 text-indigo-200 border border-indigo-500/35 backdrop-blur-sm"
                >
                  {studio}
                </span>
              ))}
              {show.genres?.slice(0, 3).map((genre) => (
                <span
                  key={genre}
                  className="px-2 py-0.5 rounded-md text-[10px] font-space bg-black/45 text-slate-200 border border-white/15 backdrop-blur-sm"
                >
                  {genre}
                </span>
              ))}
              {(!show.genres || show.genres.length === 0) && (
                <span className="text-xs text-slate-300 font-space">
                  Upcoming broadcast in your selected local timezone.
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Countdown + Actions */}
        <div className="w-full lg:w-auto flex flex-col items-start lg:items-end gap-3.5 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-white/[0.08]">
          <div className="w-full sm:w-auto">
            <div className="text-[10px] font-mono-numbers uppercase tracking-wider text-slate-200 mb-1 flex items-center lg:justify-end gap-1.5 drop-shadow-[0_1px_8px_rgba(3,6,14,0.9)]">
              <Clock className="w-3 h-3 text-amber-400" />
              <span>Broadcast Transmission In</span>
            </div>
            <CountdownClock airingAtUnix={show.airingAtUnix} size="lg" />
          </div>

          <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto">
            <button
              type="button"
              disabled={tracked || isBusy}
              onClick={async () => {
                if (tracked || isBusy) return;
                setAddingId(show.animeId);
                setOptimisticTracked((prev) => new Set(prev).add(show.animeId));
                try {
                  await onTrackToggle(show.animeId);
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

            <RelationsTriggerButton
              animeId={show.animeId}
              animeTitle={show.animeTitle}
              animeTitles={show.animeTitles}
              animeCover={show.animeCover}
              accentColor={slideAccent}
              initialRelations={show.relations}
              label="Seasons"
              className="py-2"
            />

            <Link
              href={`/anime/${show.animeId}?from=schedule`}
              className="px-4 py-2 rounded-xl bg-black/50 hover:bg-white/[0.15] border border-white/15 text-white text-xs font-space font-semibold flex items-center gap-1.5 transition-all shadow-sm group backdrop-blur-sm"
            >
              <span>Full Intel</span>
              <ArrowRight className="w-3.5 h-3.5 text-cyan-400 group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </div>
        </div>
      </div>
    );
  };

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
      className="relative rounded-3xl border border-white/[0.14] bg-[#090C16] shadow-2xl p-4 sm:p-7 lg:p-8 transition-colors duration-300 max-w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
    >
      {/* Contained atmospheric blurred anime artwork backdrop */}
      <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none" aria-hidden="true">
        <div
          className="absolute top-0 left-0 right-0 h-[2.5px] z-20"
          style={{ background: `linear-gradient(90deg, ${accentColor}, #6366F1, #06B6D4, #FB7185)` }}
        />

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

        <div
          className="absolute inset-0 opacity-65"
          style={{
            background: `radial-gradient(ellipse 68% 75% at 72% 40%, ${accentColor}30 0%, rgba(99, 102, 241, 0.12) 45%, transparent 78%)`
          }}
        />

        <div className="absolute inset-0 bg-gradient-to-r from-[#060810]/85 via-[#070A12]/48 to-[#060810]/72" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#060810]/88 via-[#070A12]/18 to-[#060810]/45" />
      </div>

      {/* Hero Top Utility Header (Account access + Live indicator, stays anchored during swipes) */}
      <div className="relative z-10 flex items-center justify-between gap-2 pb-3 mb-4 border-b border-white/[0.1]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono-numbers uppercase tracking-wider bg-black/50 text-cyan-300 border border-cyan-500/35 backdrop-blur-sm">
            <Radio className="w-2.5 h-2.5 text-rose-400 animate-pulse shrink-0" />
            <span className="truncate">Live Spotlight</span>
          </span>
          <span className="hidden md:inline text-[11px] font-mono-numbers text-slate-300/80">
            Scroll, swipe, or use arrows to browse airing highlights
          </span>
        </div>

        {authUser ? (
          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/75 hover:bg-emerald-900/75 border border-emerald-500/45 text-emerald-200 text-xs font-space font-semibold transition-colors shrink-0 backdrop-blur-sm shadow-sm"
          >
            <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="max-w-[120px] truncate">@{authUser.username}</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600/40 via-cyan-600/30 to-indigo-600/40 hover:from-indigo-500/55 hover:to-cyan-500/45 border border-cyan-400/50 text-white text-xs font-space font-semibold shadow-md shadow-cyan-950/30 transition-colors cursor-pointer shrink-0 backdrop-blur-sm"
          >
            <LogIn className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span>Sign In</span>
            <span className="hidden sm:inline text-cyan-200/85 font-normal">• Save Watchlist</span>
          </button>
        )}
      </div>

      {/* Horizontal Conveyor Swipe Viewport */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
        onClickCapture={handleClickCapture}
        className="relative z-10 overflow-x-clip touch-pan-y overscroll-x-contain select-none"
      >
        <div
          ref={trackRef}
          onTransitionEnd={(e) => {
            if (e.target === trackRef.current && e.propertyName === 'transform') {
              commitSlide();
            }
          }}
          className="flex items-stretch will-change-transform"
          style={{
            transform: count > 1 ? 'translate3d(-100%, 0, 0)' : 'translate3d(0, 0, 0)'
          }}
        >
          {visibleSlots.map((slot) => {
            const slideShow = uniqueShows[slot.index] || current;
            const isActiveSlot = slot.slotKey === 'curr';
            return (
              <div
                key={`${slot.slotKey}-${slideShow.episodeId}`}
                aria-hidden={!isActiveSlot}
                className="w-full shrink-0 basis-full min-w-0 px-0.5"
              >
                {renderSlide(slideShow, slot.index)}
              </div>
            );
          })}
        </div>
      </div>

      {/* Carousel Navigation Footer */}
      {count > 1 && (
        <div className="relative z-10 flex items-center justify-between pt-4 mt-4 border-t border-white/[0.1]">
          {/* Slide Indicator Dots */}
          <div className="flex items-center gap-1">
            {uniqueShows.map((show, i) => (
              <button
                key={show.episodeId}
                type="button"
                onClick={() => {
                  if (i === safeCurrentIndex) return;
                  const dir: 1 | -1 = i > safeCurrentIndex ? 1 : -1;
                  animateToSlide(dir, i);
                }}
                aria-label={`Go to spotlight ${i + 1}: ${show.animeTitle}`}
                aria-current={safeCurrentIndex === i ? 'true' : undefined}
                title={show.animeTitle}
                className="relative py-2 px-1 cursor-pointer flex items-center justify-center group"
              >
                <span
                  className={clsx(
                    'block h-1.5 rounded-full transition-all duration-300',
                    safeCurrentIndex === i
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
              <span className="text-cyan-300 font-bold">{String(safeCurrentIndex + 1).padStart(2, '0')}</span> /{' '}
              {String(count).padStart(2, '0')}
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
