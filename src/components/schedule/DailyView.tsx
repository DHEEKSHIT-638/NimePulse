'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { DayScheduleGroup } from '@/lib/types/schedule';
import { CountdownClock } from '../ui/CountdownClock';
import { CertaintyPill } from '../ui/CertaintyPill';
import { AnimeImage } from '../ui/AnimeImage';
import { TruncatedTitle } from '../ui/TruncatedTitle';
import { RelationsTriggerButton } from '../anime/RelationsModal';
import { useSettings } from '@/components/providers/SettingsProvider';
import { resolveDisplayTitle } from '@/lib/domain/titleResolver';
import { getClientTrackedIds } from '@/lib/storage/clientVault';
import { Calendar, Check, Plus, Tv, Film, Sparkles } from 'lucide-react';
import clsx from 'clsx';

interface DailyViewProps {
  days: DayScheduleGroup[];
  onTrackToggle?: (animeId: string) => void;
  selectedDayDate?: string | null;
  onSelectedDayDateChange?: (date: string | null) => void;
}

export function DailyView({
  days,
  onTrackToggle,
  selectedDayDate: controlledDayDate,
  onSelectedDayDateChange
}: DailyViewProps) {
  const { titleLanguage } = useSettings();
  const [internalDayDate, setInternalDayDate] = useState<string | null>(null);
  const selectedDayDate = controlledDayDate !== undefined ? controlledDayDate : internalDayDate;
  const setSelectedDayDate = (next: string | null) => {
    setInternalDayDate(next);
    onSelectedDayDateChange?.(next);
  };
  const [localTrackedIds, setLocalTrackedIds] = useState<Set<string>>(() => getClientTrackedIds());

  React.useEffect(() => {
    const sync = () => setLocalTrackedIds(getClientTrackedIds());
    window.addEventListener('nimepulse:library-changed', sync);
    return () => window.removeEventListener('nimepulse:library-changed', sync);
  }, []);

  if (days.length === 0) {
    return (
      <div className="glass-panel rounded-3xl p-14 text-center border-white/[0.08] shadow-2xl relative overflow-hidden">
        <div className="relative z-10 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center mx-auto text-cyan-400">
            <Calendar className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-space font-bold text-slate-100">No Scheduled Broadcasts Found</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            Try switching off &quot;My Watchlist Only&quot; to view all live seasonal broadcasts, or check back during scheduled sync intervals.
          </p>
        </div>
      </div>
    );
  }

  // Filter or highlight selected day if user clicked a radar tab
  const activeDays = selectedDayDate
    ? days.filter((d) => d.date === selectedDayDate)
    : days;

  return (
    <div className="space-y-8">
      {/* Interactive Day Radar Strip */}
      <div className="glass-panel p-2.5 rounded-2xl border-white/[0.08] overflow-x-auto max-w-full shadow-xl">
        <div className="flex items-center gap-2 min-w-max">
          <button
            onClick={() => setSelectedDayDate(null)}
            className={clsx(
              'px-3.5 py-2 rounded-xl text-xs font-space font-semibold transition-all cursor-pointer flex items-center gap-1.5',
              selectedDayDate === null
                ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
            )}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>All 7 Days</span>
          </button>

          {days.map((d) => {
            const isSelected = selectedDayDate === d.date;
            return (
              <button
                key={d.date}
                onClick={() => setSelectedDayDate(isSelected ? null : d.date)}
                className={clsx(
                  'px-3 py-2 rounded-xl text-xs font-space transition-all cursor-pointer flex items-center gap-2 border',
                  isSelected
                    ? 'bg-cyan-950/60 text-cyan-300 border-cyan-500/60 shadow-lg shadow-cyan-950/40'
                    : d.isToday
                    ? 'bg-indigo-950/40 text-indigo-200 border-indigo-500/50 hover:bg-indigo-900/30'
                    : 'bg-white/[0.02] text-slate-400 border-white/[0.06] hover:bg-white/[0.06] hover:text-slate-200'
                )}
              >
                <div className="flex flex-col text-left">
                  <span className="font-bold text-[11px] leading-none uppercase tracking-wider">
                    {d.dayName.slice(0, 3)}
                  </span>
                  <span className="text-[9px] font-mono-numbers text-slate-400 mt-0.5">
                    {d.date.split('-').slice(1).join('/')}
                  </span>
                </div>

                <span
                  className={clsx(
                    'w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono-numbers font-bold',
                    d.isToday
                      ? 'bg-cyan-500 text-black animate-pulse'
                      : 'bg-white/[0.06] text-slate-300'
                  )}
                >
                  {d.events.length}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Days List */}
      <div className="space-y-8">
        {activeDays.map((dayGroup) => (
          <div key={dayGroup.date} className="space-y-4">
            {/* Day Header Banner */}
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] relative">
              <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 shadow-sm shadow-cyan-400" />
                <h2 className="text-lg sm:text-xl font-syne font-extrabold text-white tracking-tight flex items-center gap-2">
                  <span>{dayGroup.dayName}</span>
                  <span className="text-xs font-mono-numbers text-slate-400 font-normal">
                    {dayGroup.formattedDate}
                  </span>
                </h2>
                {dayGroup.isToday && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono-numbers font-bold bg-cyan-950 text-cyan-300 border border-cyan-500/50 shadow-sm shadow-cyan-500/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                    TODAY
                  </span>
                )}
              </div>
              <span className="text-xs text-slate-400 font-mono-numbers">
                {dayGroup.events.length} {dayGroup.events.length === 1 ? 'broadcast' : 'broadcasts'}
              </span>
            </div>

            {/* Events List */}
            {dayGroup.events.length === 0 ? (
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] text-xs text-slate-500 font-space text-center">
                No episode broadcasts scheduled on this day
              </div>
            ) : (
              <div className="space-y-3">
                {dayGroup.events.map((event, evIdx) => {
                  const displayTitle = resolveDisplayTitle(
                    { canonicalTitle: event.animeTitle, titles: event.animeTitles },
                    titleLanguage
                  );
                  return (
                    <div
                      key={event.episodeId}
                      style={{ animationDelay: `${Math.min(evIdx, 8) * 28}ms` }}
                      className={clsx(
                        'holographic-card card-enter p-3.5 sm:p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 group transition-colors duration-200',
                        event.isOverdue
                          ? 'border-amber-500/45 bg-amber-950/15'
                          : event.isTracked
                          ? 'border-indigo-500/45 bg-[#0F1426]/90'
                          : 'border-white/[0.08]'
                      )}
                    >
                      {/* Time & Poster & Title */}
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1 w-full">
                        {/* Local Time Telemetry Box */}
                        <div className="flex flex-col items-center justify-center min-w-[60px] sm:min-w-[76px] text-center shrink-0 p-1.5 sm:p-2.5 rounded-xl bg-black/60 border border-cyan-500/20 shadow-inner">
                          <span className="text-xs sm:text-base font-bold text-white font-mono-numbers tracking-tight">
                            {event.localTimeString}
                          </span>
                          <span className="text-[9px] text-cyan-300/80 font-mono-numbers mt-0.5 uppercase tracking-wider">
                            {event.jstTimeString} JST
                          </span>
                        </div>

                        {/* Poster Thumbnail */}
                        <Link
                          href={`/anime/${event.animeId}?from=schedule`}
                          className="shrink-0 relative overflow-hidden rounded-xl group/poster"
                        >
                          <AnimeImage
                            src={event.animeCover}
                            alt={displayTitle}
                            accentColor={event.accentColor}
                            className="w-12 h-16 sm:w-14 sm:h-20 object-cover rounded-xl border border-white/10 shadow-lg group-hover/poster:scale-105 transition-transform duration-300"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover/poster:opacity-100 transition-opacity" />
                        </Link>

                        {/* Title & Metadata */}
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                            <span className="text-[11px] font-bold text-cyan-200 font-mono-numbers bg-gradient-to-r from-cyan-950/90 to-indigo-950/80 border border-cyan-500/40 px-2 py-0.5 rounded-md shadow-sm">
                              EP {event.episodeNumber}
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-space font-medium bg-white/[0.05] border border-white/10 text-slate-300">
                              {event.format === 'MOVIE' ? (
                                <Film className="w-3 h-3 text-rose-400" />
                              ) : (
                                <Tv className="w-3 h-3 text-cyan-400" />
                              )}
                              {event.format}
                            </span>
                            <CertaintyPill certainty={event.certainty} />
                          </div>

                          <Link href={`/anime/${event.animeId}?from=schedule`} className="block w-full min-w-0">
                            <TruncatedTitle
                              as="h3"
                              lines={2}
                              text={displayTitle}
                              className="font-space font-bold text-sm sm:text-base text-slate-100 group-hover:text-cyan-300 transition-colors leading-snug"
                            />
                          </Link>

                          <div className="text-[11px] text-slate-400 font-mono-numbers flex items-center gap-2 truncate">
                            <span className="truncate">
                              {event.totalEpisodesAnnounced
                                ? `Announced Total: ${event.totalEpisodesAnnounced} Episodes`
                                : 'Total Planned Episodes: Unannounced'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right Column: Countdown Clock & Tracking Action */}
                      <div className="flex items-center justify-between sm:justify-end gap-2.5 flex-wrap w-full sm:w-auto pt-3 sm:pt-0 border-t sm:border-t-0 border-white/[0.06]">
                        <CountdownClock airingAtUnix={event.airingAtUnix} size="sm" className="bg-black/60 border-white/10" />

                        <RelationsTriggerButton
                          animeId={event.animeId}
                          animeTitle={event.animeTitle}
                          animeTitles={event.animeTitles}
                          animeCover={event.animeCover}
                          accentColor={event.accentColor}
                          initialRelations={event.relations}
                          label="Seasons"
                          compact
                        />

                        {(() => {
                          const tracked = event.isTracked || localTrackedIds.has(event.animeId);
                          return (
                            <button
                              type="button"
                              disabled={tracked}
                              onClick={() => {
                                if (tracked) return;
                                setLocalTrackedIds((prev) => new Set(prev).add(event.animeId));
                                onTrackToggle?.(event.animeId);
                              }}
                              className={clsx(
                                'px-3.5 py-1.5 rounded-xl text-xs font-space font-semibold flex items-center gap-1.5 transition-colors duration-200 active:scale-[0.98] shadow-sm',
                                tracked
                                  ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/45 cursor-default'
                                  : 'bg-white/[0.05] hover:bg-gradient-to-r hover:from-indigo-600 hover:via-cyan-600 hover:to-rose-500 text-slate-200 hover:text-white border border-white/10 hover:border-transparent cursor-pointer'
                              )}
                            >
                              {tracked ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>Tracked</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5 text-cyan-400" />
                                  <span>Track</span>
                                </>
                              )}
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
