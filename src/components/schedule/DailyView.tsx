'use client';

import React from 'react';
import Link from 'next/link';
import { DayScheduleGroup, ScheduleEvent } from '@/lib/types/schedule';
import { CountdownClock } from '../ui/CountdownClock';
import { CertaintyPill } from '../ui/CertaintyPill';
import { Badge } from '../ui/Badge';
import { Calendar, Clock, Bookmark, Check, Plus, Tv, Film } from 'lucide-react';
import clsx from 'clsx';

interface DailyViewProps {
  days: DayScheduleGroup[];
  onTrackToggle?: (animeId: string) => void;
}

export function DailyView({ days, onTrackToggle }: DailyViewProps) {
  if (days.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-12 text-center border-surface-border">
        <Calendar className="w-10 h-10 text-indigo-400/50 mx-auto mb-3" />
        <h3 className="text-base font-semibold text-slate-200">No scheduled releases found</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
          Try turning off "My Watchlist Only" to see all broadcasting anime, or check another time period.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {days.map((dayGroup) => (
        <div key={dayGroup.date} className="space-y-3">
          {/* Day Header Banner */}
          <div className="flex items-center justify-between pb-2 border-b border-surface-border">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base sm:text-lg font-bold text-slate-100">
                {dayGroup.dayName}
              </h2>
              <span className="text-xs text-slate-400 font-mono-numbers">
                {dayGroup.formattedDate}
              </span>
              {dayGroup.isToday && (
                <Badge variant="cyan" size="sm" pulse={true}>
                  TODAY
                </Badge>
              )}
            </div>
            <span className="text-xs text-slate-500 font-mono-numbers">
              {dayGroup.events.length} {dayGroup.events.length === 1 ? 'release' : 'releases'}
            </span>
          </div>

          {/* Events List */}
          <div className="space-y-2.5">
            {dayGroup.events.map((event) => (
              <div
                key={event.episodeId}
                className={clsx(
                  'glass-panel p-3.5 sm:p-4 rounded-2xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4',
                  event.isOverdue
                    ? 'border-amber-800/40 bg-amber-950/10'
                    : event.isTracked
                    ? 'border-indigo-800/40 bg-surface-elevated/40'
                    : 'border-surface-border'
                )}
              >
                {/* Time & Poster & Title */}
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  {/* Local Time Column */}
                  <div className="flex flex-col items-center justify-center min-w-[60px] text-center shrink-0 p-2 rounded-xl bg-surface-elevated border border-surface-border">
                    <span className="text-sm font-bold text-slate-100 font-mono-numbers">
                      {event.localTimeString}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono-numbers mt-0.5">
                      {event.jstTimeString} JST
                    </span>
                  </div>

                  {/* Poster Thumbnail */}
                  <Link href={`/anime/${event.animeId}`} className="shrink-0 group">
                    <img
                      src={event.animeCover}
                      alt={event.animeTitle}
                      className="w-12 h-16 sm:w-14 sm:h-18 object-cover rounded-xl border border-surface-border shadow group-hover:scale-105 transition-transform"
                    />
                  </Link>

                  {/* Title & Metadata */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-cyan-400 font-mono-numbers bg-cyan-950/60 border border-cyan-800/50 px-2 py-0.5 rounded-md">
                        Ep {event.episodeNumber}
                      </span>
                      <Badge variant="indigo" size="sm">
                        {event.format === 'MOVIE' ? (
                          <Film className="w-3 h-3 inline mr-1" />
                        ) : (
                          <Tv className="w-3 h-3 inline mr-1" />
                        )}
                        {event.format}
                      </Badge>
                      <CertaintyPill certainty={event.certainty} />
                    </div>

                    <Link href={`/anime/${event.animeId}`} className="block">
                      <h3 className="font-semibold text-sm sm:text-base text-slate-100 hover:text-indigo-300 transition-colors truncate">
                        {event.animeTitle}
                      </h3>
                    </Link>

                    <div className="text-[11px] text-slate-400 font-mono-numbers">
                      {event.totalEpisodesAnnounced
                        ? `Planned total: ${event.totalEpisodesAnnounced} eps`
                        : 'Total episodes unannounced'}
                    </div>
                  </div>
                </div>

                {/* Right Column: Countdown Clock & Tracking Action */}
                <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-surface-border/60">
                  <CountdownClock airingAtUnix={event.airingAtUnix} size="sm" />

                  <button
                    onClick={() => onTrackToggle?.(event.animeId)}
                    className={clsx(
                      'px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer',
                      event.isTracked
                        ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/60'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
                    )}
                  >
                    {event.isTracked ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Tracked</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Track</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
