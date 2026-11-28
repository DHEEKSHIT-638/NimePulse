'use client';

import React from 'react';
import Link from 'next/link';
import { DayScheduleGroup } from '@/lib/types/schedule';
import { CertaintyPill } from '../ui/CertaintyPill';
import { AnimeImage } from '../ui/AnimeImage';
import { TruncatedTitle } from '../ui/TruncatedTitle';
import { RelationsTriggerButton } from '../anime/RelationsModal';
import { useSettings } from '@/components/providers/SettingsProvider';
import { resolveDisplayTitle } from '@/lib/domain/titleResolver';
import clsx from 'clsx';

interface WeeklyViewProps {
  days: DayScheduleGroup[];
}

export function WeeklyView({ days }: WeeklyViewProps) {
  const { titleLanguage } = useSettings();

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {days.map((dayGroup) => (
        <div
          key={dayGroup.date}
          className={clsx(
            'glass-panel rounded-2xl border p-4 flex flex-col gap-3 relative overflow-hidden transition-colors duration-200',
            dayGroup.isToday
              ? 'border-cyan-500/50 bg-[#0C1222]/85 shadow-lg shadow-cyan-950/20'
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
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-mono-numbers font-bold bg-gradient-to-r from-cyan-500/25 to-emerald-500/25 text-cyan-200 border border-cyan-400/50">
                    TODAY
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-400 font-mono-numbers mt-0.5">
                {dayGroup.formattedDate}
              </div>
            </div>
            <span className="text-xs text-cyan-300 font-mono-numbers bg-white/[0.05] px-2 py-0.5 rounded-lg border border-white/[0.08]">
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
              dayGroup.events.map((event) => {
                const displayTitle = resolveDisplayTitle(
                  { canonicalTitle: event.animeTitle, titles: event.animeTitles },
                  titleLanguage
                );
                return (
                  <div
                    key={event.episodeId}
                    className="block p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] hover:border-cyan-500/45 transition-colors duration-200 group"
                  >
                    <div className="flex items-start gap-2.5">
                      <Link href={`/anime/${event.animeId}?from=schedule`} className="shrink-0">
                        <AnimeImage
                          src={event.animeCover}
                          alt={displayTitle}
                          accentColor={event.accentColor}
                          className="w-11 h-16 object-cover rounded-lg border border-white/10 group-hover:scale-105 transition-transform duration-200"
                          loading="lazy"
                        />
                      </Link>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-slate-200 font-mono-numbers">
                            {event.localTimeString}
                          </span>
                          <span className="text-[10px] text-cyan-300 font-mono-numbers font-bold px-1.5 py-0.5 rounded bg-cyan-950/70 border border-cyan-500/35">
                            EP {event.episodeNumber}
                          </span>
                        </div>
                        <Link href={`/anime/${event.animeId}?from=schedule`} className="block">
                          <TruncatedTitle
                            as="h4"
                            text={displayTitle}
                            className="text-xs font-space font-semibold text-slate-100 group-hover:text-cyan-300 transition-colors leading-snug"
                          />
                        </Link>
                        <div className="mt-1 flex items-center justify-between gap-1.5">
                          <CertaintyPill certainty={event.certainty} className="scale-90 origin-left" />
                          <RelationsTriggerButton
                            animeId={event.animeId}
                            animeTitle={event.animeTitle}
                            animeTitles={event.animeTitles}
                            animeCover={event.animeCover}
                            accentColor={event.accentColor}
                            initialRelations={event.relations}
                            label="Seasons"
                            compact
                            className="shrink-0 !px-2 !py-0.5 !text-[10px]"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
