'use client';

import React, { useState, useEffect, useRef } from 'react';
import { ScheduleEvent } from '@/lib/types/schedule';
import { CountdownClock } from '../ui/CountdownClock';
import { CertaintyPill } from '../ui/CertaintyPill';
import { AnimeImage } from '../ui/AnimeImage';
import { TruncatedTitle } from '../ui/TruncatedTitle';
import { RelationsTriggerButton } from '../anime/RelationsModal';
import { useSettings } from '@/components/providers/SettingsProvider';
import { resolveDisplayTitle } from '@/lib/domain/titleResolver';
import { sanitizeCssUrl } from '@/lib/security/validators';
import { getClientTrackedIds } from '@/lib/storage/clientVault';
import { ChevronLeft, ChevronRight, Plus, Check, ArrowRight, Radio, Tv, Clock, Loader2 } from 'lucide-react';
import Link from 'next/link';
import clsx from 'clsx';

interface SpotlightCarouselProps {
  events: ScheduleEvent[];
  onTrackToggle: (animeId: string) => Promise<void> | void;
}

export function SpotlightCarousel({ events, onTrackToggle }: SpotlightCarouselProps) {
  const { titleLanguage } = useSettings();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [optimisticTracked, setOptimisticTracked] = useState<Set<string>>(() => getClientTrackedIds());
  const [addingId, setAddingId] = useState<string | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const sync = () => setOptimisticTracked(getClientTrackedIds());
    window.addEventListener('nimepulse:library-changed', sync);
    return () => window.removeEventListener('nimepulse:library-changed', sync);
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
    if (count <= 1 || isHovered) return;

    timerRef.current = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % count);
    }, 6000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [count, isHovered]);

  if (count === 0) return null;

  const current = uniqueShows[currentIndex] || uniqueShows[0];
  const displayTitle = resolveDisplayTitle(
    { canonicalTitle: current.animeTitle, titles: current.animeTitles },
    titleLanguage
  );
  const accentColor = current.accentColor || '#06B6D4';
  const safeBackdropUrl = sanitizeCssUrl(current.animeCover);

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + count) % count);
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % count);
  };

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative rounded-3xl border border-white/[0.12] bg-[#090C16] shadow-2xl p-4 sm:p-7 lg:p-8 transition-colors duration-300 max-w-full"
    >
      {/* Contained backdrop layer so hover tooltips never clip */}
      <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none">
        {/* Top prism border accent */}
        <div
          className="absolute top-0 left-0 right-0 h-[2.5px] z-20"
          style={{ background: `linear-gradient(90deg, ${accentColor}, #6366F1, #06B6D4, #FB7185)` }}
        />

        {/* Ambient blurred backdrop artwork */}
        {safeBackdropUrl && (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-20 blur-2xl scale-110 transition-opacity duration-500"
            style={{ backgroundImage: `url(${safeBackdropUrl})` }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#060810] via-[#090C16]/90 to-[#060810]/75" />
      </div>

      {/* Slide Content */}
      <div key={current.episodeId} className="relative z-10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-5 sm:gap-7 min-h-[170px] animate-fade-in w-full min-w-0">
        {/* Left Column: Media + Titles */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 sm:gap-6 min-w-0 flex-1 w-full">
          {/* Mobile Enlarged Showcase Header (covers full card width neatly without leaving empty space) */}
          <div className="flex sm:contents items-stretch gap-3.5 w-full rounded-2xl sm:rounded-none bg-black/35 sm:bg-transparent border border-white/[0.08] sm:border-0 p-2.5 sm:p-0 relative overflow-hidden sm:overflow-visible">
            {safeBackdropUrl && (
              <div
                className="sm:hidden absolute inset-0 bg-cover bg-center opacity-25 blur-xl scale-110 pointer-events-none"
                style={{ backgroundImage: `url(${safeBackdropUrl})` }}
                aria-hidden="true"
              />
            )}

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
                  className="text-lg sm:text-2xl lg:text-3xl font-syne font-extrabold text-white tracking-tight group-hover:text-cyan-300 transition-colors leading-snug"
                />
              </Link>
              <div className="hidden sm:flex items-center gap-2 text-xs sm:text-sm text-slate-300 font-space truncate mt-0.5">
                <span className="text-cyan-300 font-semibold">Episode {current.episodeNumber}</span>
                <span className="text-slate-500">•</span>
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
        <div className="relative z-10 flex items-center justify-between pt-4 mt-4 border-t border-white/[0.08]">
          {/* Slide Indicator Dots */}
          <div className="flex items-center gap-1.5">
            {uniqueShows.map((show, i) => (
              <button
                key={show.episodeId}
                onClick={() => setCurrentIndex(i)}
                title={show.animeTitle}
                className={clsx(
                  'h-1.5 rounded-full transition-all duration-300 cursor-pointer',
                  currentIndex === i
                    ? 'w-6 bg-gradient-to-r from-cyan-400 to-indigo-500 shadow-sm shadow-cyan-400/50'
                    : 'w-1.5 bg-white/20 hover:bg-white/40'
                )}
              />
            ))}
          </div>

          {/* Controls: Prev / Next Buttons */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono-numbers text-slate-400 mr-2">
              <span className="text-cyan-400 font-bold">{String(currentIndex + 1).padStart(2, '0')}</span> / {String(count).padStart(2, '0')}
            </span>
            <button
              onClick={handlePrev}
              title="Previous featured anime"
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-slate-300 hover:text-white transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleNext}
              title="Next featured anime"
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-slate-300 hover:text-white transition-all cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
