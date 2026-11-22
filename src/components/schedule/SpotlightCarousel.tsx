'use client';

import React, { useState, useEffect, useRef } from 'react';
import { ScheduleEvent } from '@/lib/types/schedule';
import { CountdownClock } from '../ui/CountdownClock';
import { CertaintyPill } from '../ui/CertaintyPill';
import { ChevronLeft, ChevronRight, Plus, Check, ArrowRight, Radio, Sparkles, Tv, Clock, Star } from 'lucide-react';
import Link from 'next/link';
import clsx from 'clsx';

interface SpotlightCarouselProps {
  events: ScheduleEvent[];
  onTrackToggle: (animeId: string) => void;
}

export function SpotlightCarousel({ events, onTrackToggle }: SpotlightCarouselProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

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
      className="relative overflow-hidden rounded-3xl border border-white/[0.12] bg-[#090C16] shadow-2xl p-6 sm:p-8 transition-all"
    >
      {/* Ambient blurred backdrop artwork */}
      <div
        className="absolute inset-0 bg-cover bg-center opacity-20 blur-3xl scale-110 pointer-events-none transition-all duration-700"
        style={{ backgroundImage: `url(${current.animeCover})` }}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#060810] via-[#090C16]/90 to-[#060810]/70 pointer-events-none" />

      {/* Kanji watermark */}
      <span className="kanji-watermark -bottom-6 -right-6 text-9xl text-white">放送</span>

      {/* Slide Content */}
      <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 sm:gap-8 min-h-[170px]">
        {/* Left Column: Media + Titles */}
        <div className="flex items-start sm:items-center gap-5 min-w-0 flex-1">
          <Link href={`/anime/${current.animeId}`} className="shrink-0 group">
            <div className="relative overflow-hidden rounded-2xl border-2 border-cyan-500/30 group-hover:border-cyan-400 transition-all shadow-xl shadow-cyan-950/40">
              <img
                src={current.animeCover}
                alt={current.animeTitle}
                className="w-20 h-28 sm:w-28 sm:h-38 object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center p-2">
                <span className="text-[10px] text-cyan-300 font-space font-medium">View Intel</span>
              </div>
            </div>
          </Link>

          <div className="min-w-0 flex-1 space-y-2">
            {/* Top metadata tags */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono-numbers uppercase tracking-wider bg-cyan-950/80 text-cyan-300 border border-cyan-700/60 shadow-sm">
                <Radio className="w-2.5 h-2.5 text-cyan-400 animate-pulse" />
                <span>Featured Spotlight #{currentIndex + 1}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-space font-semibold bg-white/[0.06] border border-white/10 text-slate-300">
                <Tv className="w-3 h-3 text-cyan-400" />
                {current.format || 'TV'}
              </span>
              <CertaintyPill certainty={current.certainty} />
            </div>

            {/* Title */}
            <div>
              <Link href={`/anime/${current.animeId}`} className="group">
                <h2 className="text-xl sm:text-2xl lg:text-3xl font-syne font-extrabold text-white tracking-tight group-hover:text-cyan-300 transition-colors line-clamp-1">
                  {current.animeTitle}
                </h2>
              </Link>
              <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-400 font-space truncate mt-0.5">
                <span className="text-cyan-400 font-semibold">Episode {current.episodeNumber}</span>
                <span>•</span>
                <span>Japan Air Time: {current.jstTimeString} JST</span>
              </div>
            </div>

            {/* Episode Announcement Note */}
            <p className="text-xs text-slate-400 font-space line-clamp-2 max-w-xl leading-relaxed">
              Synchronized with Tokyo broadcast stations. Ticking live to exact on-air satellite transmission.
            </p>
          </div>
        </div>

        {/* Right Column: Countdown + Actions */}
        <div className="w-full lg:w-auto flex flex-col items-start lg:items-end gap-3.5 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-white/[0.08]">
          <div className="w-full sm:w-auto">
            <div className="text-[10px] font-mono-numbers uppercase tracking-wider text-slate-400 mb-1 flex items-center lg:justify-end gap-1.5">
              <Clock className="w-3 h-3 text-cyan-400" />
              <span>Broadcast Transmission In</span>
            </div>
            <CountdownClock airingAtUnix={current.airingAtUnix} size="lg" />
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              onClick={() => onTrackToggle(current.animeId)}
              className={clsx(
                'flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-space font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-lg',
                current.isTracked
                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-600/50 hover:bg-emerald-900/60'
                  : 'bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white shadow-cyan-950/50'
              )}
            >
              {current.isTracked ? (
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

            <Link
              href={`/anime/${current.animeId}`}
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
