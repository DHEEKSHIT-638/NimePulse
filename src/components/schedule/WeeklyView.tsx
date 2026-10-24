'use client';

import React from 'react';
import Link from 'next/link';
import { DayScheduleGroup } from '@/lib/types/schedule';
import { CertaintyPill } from '../ui/CertaintyPill';
import { Badge } from '../ui/Badge';
import { Calendar, Clock, Tv, Film } from 'lucide-react';
import clsx from 'clsx';

interface WeeklyViewProps {
  days: DayScheduleGroup[];
}

export function WeeklyView({ days }: WeeklyViewProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {days.map((dayGroup) => (
        <div
          key={dayGroup.date}
          className={clsx(
            'glass-panel rounded-2xl border p-4 flex flex-col gap-3 relative overflow-hidden transition-all duration-300',
            dayGroup.isToday
              ? 'border-cyan-500/50 bg-[#0C1222]/80 shadow-lg shadow-cyan-950/20'
              : 'border-white/[0.08] hover:border-white/20'
          )}
        >
          {/* Day Header */}
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] relative z-10">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-syne font-bold text-base text-white tracking-tight">
                  {dayGroup.dayName}
                </h3>
                {dayGroup.isToday && (
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-mono-numbers font-bold bg-cyan-950 text-cyan-300 border border-cyan-500/50">
                    TODAY
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-400 font-mono-numbers mt-0.5">
                {dayGroup.formattedDate}
              </div>
            </div>
            <span className="text-xs text-slate-400 font-mono-numbers bg-white/[0.04] px-2 py-0.5 rounded-lg border border-white/[0.06]">
              {dayGroup.events.length}
            </span>
          </div>

          {/* Day Events Column */}
          <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[520px] relative z-10 pr-0.5">
            {dayGroup.events.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400 font-space">
                No releases scheduled
              </div>
            ) : (
              dayGroup.events.map((event) => (
                <Link
                  key={event.episodeId}
                  href={`/anime/${event.animeId}`}
                  className="block p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] hover:border-cyan-500/40 transition-all duration-200 group"
                >
                  <div className="flex items-start gap-2.5">
                    <img
                      src={event.animeCover}
                      alt={event.animeTitle}
                      className="w-11 h-15 object-cover rounded-lg shrink-0 border border-white/10 group-hover:scale-105 transition-transform"
                      loading="lazy"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-slate-200 font-mono-numbers">
                          {event.localTimeString}
                        </span>
                        <span className="text-[10px] text-cyan-400 font-mono-numbers font-bold px-1.5 py-0.2 rounded bg-cyan-950/60 border border-cyan-800/40">
                          EP {event.episodeNumber}
                        </span>
                      </div>
                      <h4 className="text-xs font-space font-semibold text-slate-100 group-hover:text-cyan-300 transition-colors line-clamp-1 leading-snug">
                        {event.animeTitle}
                      </h4>
                      <div className="mt-1 flex items-center justify-between">
                        <CertaintyPill certainty={event.certainty} className="scale-90 origin-left" />
                      </div>
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
