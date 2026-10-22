'use client';

import React from 'react';
import Link from 'next/link';
import { DayScheduleGroup } from '@/lib/types/schedule';
import { CountdownClock } from '../ui/CountdownClock';
import { CertaintyPill } from '../ui/CertaintyPill';
import { Badge } from '../ui/Badge';
import clsx from 'clsx';

interface WeeklyViewProps {
  days: DayScheduleGroup[];
}

export function WeeklyView({ days }: WeeklyViewProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {days.map((dayGroup) => (
        <div
          key={dayGroup.date}
          className={clsx(
            'glass-panel rounded-2xl border p-4 flex flex-col gap-3',
            dayGroup.isToday ? 'border-cyan-500/50 bg-cyan-950/10' : 'border-surface-border'
          )}
        >
          {/* Day Header */}
          <div className="flex items-center justify-between pb-2 border-b border-surface-border">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-slate-100">{dayGroup.dayName}</h3>
                {dayGroup.isToday && (
                  <Badge variant="cyan" size="sm" pulse={true}>
                    TODAY
                  </Badge>
                )}
              </div>
              <div className="text-[11px] text-slate-400 font-mono-numbers">
                {dayGroup.formattedDate}
              </div>
            </div>
            <span className="text-xs text-slate-400 font-mono-numbers">
              {dayGroup.events.length}
            </span>
          </div>

          {/* Day Events Column */}
          <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[500px]">
            {dayGroup.events.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500">
                No releases scheduled
              </div>
            ) : (
              dayGroup.events.map((event) => (
                <Link
                  key={event.episodeId}
                  href={`/anime/${event.animeId}`}
                  className="block p-2.5 rounded-xl bg-surface-elevated hover:bg-surface-highlight border border-surface-border transition-colors group"
                >
                  <div className="flex items-start gap-2.5">
                    <img
                      src={event.animeCover}
                      alt={event.animeTitle}
                      className="w-10 h-14 object-cover rounded-lg shrink-0 border border-surface-border group-hover:scale-105 transition-transform"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-xs font-bold text-slate-200 font-mono-numbers">
                          {event.localTimeString}
                        </span>
                        <span className="text-[10px] text-cyan-400 font-mono-numbers font-semibold">
                          Ep {event.episodeNumber}
                        </span>
                      </div>
                      <h4 className="text-xs font-semibold text-slate-100 group-hover:text-indigo-300 transition-colors line-clamp-1">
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
