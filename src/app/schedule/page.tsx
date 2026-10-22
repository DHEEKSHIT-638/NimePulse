'use client';

import React, { useState, useEffect } from 'react';
import { DayScheduleGroup, ScheduleEvent } from '@/lib/types/schedule';
import { ScheduleFilterBar } from '@/components/schedule/ScheduleFilterBar';
import { DailyView } from '@/components/schedule/DailyView';
import { WeeklyView } from '@/components/schedule/WeeklyView';
import { CountdownClock } from '@/components/ui/CountdownClock';
import { CertaintyPill } from '@/components/ui/CertaintyPill';
import { Calendar, Radio, Sparkles, AlertTriangle, ArrowRight } from 'lucide-react';
import Link from 'next/link';

export default function SchedulePage() {
  const [days, setDays] = useState<DayScheduleGroup[]>([]);
  const [totalEvents, setTotalEvents] = useState(0);
  const [trackedOnly, setTrackedOnly] = useState(false);
  const [selectedTimezone, setSelectedTimezone] = useState('UTC');
  const [filterMode, setFilterMode] = useState<'ALL' | 'TODAY' | 'DELAYED'>('ALL');
  const [viewMode, setViewMode] = useState<'timeline' | 'weekly'>('timeline');
  const [isLoading, setIsLoading] = useState(true);

  const fetchSchedule = async () => {
    setIsLoading(true);
    try {
      const url = `/api/schedule?timezone=${encodeURIComponent(selectedTimezone)}&trackedOnly=${trackedOnly}`;
      const res = await fetch(url);
      const data = await res.json();
      setDays(data.days || []);
      setTotalEvents(data.totalEvents || 0);
      if (data.timezone) {
        setSelectedTimezone(data.timezone);
      }
    } catch (err) {
      console.error('Failed to load schedule:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSchedule();
  }, [trackedOnly, selectedTimezone]);

  // Handle tracking an anime directly from the schedule
  const handleTrackToggle = async (animeId: string) => {
    try {
      await fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ animeId, status: 'WATCHING' })
      });
      fetchSchedule();
    } catch (err) {
      console.error('Failed to toggle tracking:', err);
    }
  };

  // Filter days by mode
  const displayedDays = days
    .map((day) => {
      let filteredEvents = day.events;
      if (filterMode === 'DELAYED') {
        filteredEvents = day.events.filter(
          (e) => e.certainty === 'DELAYED' || e.isOverdue
        );
      }
      return { ...day, events: filteredEvents };
    })
    .filter((day) => {
      if (filterMode === 'TODAY') return day.isToday;
      return day.events.length > 0;
    });

  // Find next imminent upcoming episode across all days
  const allEvents = days.flatMap((d) => d.events);
  const nowUnix = Math.floor(Date.now() / 1000);
  const upcomingEvents = allEvents
    .filter((e) => e.airingAtUnix >= nowUnix)
    .sort((a, b) => a.airingAtUnix - b.airingAtUnix);
  const nextImminentEvent = upcomingEvents[0] || null;

  return (
    <div className="space-y-6">
      {/* Imminent Broadcast Hero Card */}
      {nextImminentEvent && (
        <div className="relative overflow-hidden glass-panel rounded-3xl p-5 sm:p-6 border-indigo-500/40 bg-gradient-to-r from-indigo-950/40 via-surface to-cyan-950/20 shadow-xl">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-center gap-4 min-w-0">
              <Link href={`/anime/${nextImminentEvent.animeId}`} className="shrink-0">
                <img
                  src={nextImminentEvent.animeCover}
                  alt={nextImminentEvent.animeTitle}
                  className="w-16 h-24 object-cover rounded-xl border border-indigo-500/40 shadow-lg"
                />
              </Link>
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-950/80 text-cyan-300 border border-cyan-700/60 font-mono-numbers">
                    <Radio className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                    NEXT BROADCAST
                  </span>
                  <CertaintyPill certainty={nextImminentEvent.certainty} />
                </div>
                <Link href={`/anime/${nextImminentEvent.animeId}`}>
                  <h2 className="text-lg sm:text-xl font-bold text-white hover:text-cyan-300 transition-colors truncate">
                    {nextImminentEvent.animeTitle}
                  </h2>
                </Link>
                <div className="text-xs text-slate-300 flex items-center gap-2 font-mono-numbers">
                  <span className="font-bold text-indigo-400">
                    Episode {nextImminentEvent.episodeNumber}
                  </span>
                  <span>•</span>
                  <span>{nextImminentEvent.localTimeString} ({selectedTimezone.split('/').pop()})</span>
                  <span>•</span>
                  <span className="text-slate-400">{nextImminentEvent.jstTimeString} JST</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-start md:items-end gap-2 shrink-0 self-stretch md:self-auto justify-between border-t md:border-t-0 pt-3 md:pt-0 border-surface-border">
              <span className="text-xs text-slate-400 font-medium">Time until airing</span>
              <CountdownClock airingAtUnix={nextImminentEvent.airingAtUnix} size="lg" />
              <Link
                href={`/anime/${nextImminentEvent.animeId}`}
                className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-medium mt-1"
              >
                <span>View Episode Guide</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <Calendar className="w-6 h-6 text-indigo-400" />
            Release Intelligence Schedule
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Live aggregated episode broadcasts converted into your local timezone with certainty tracking.
          </p>
        </div>
      </div>

      {/* Filter and Control Bar */}
      <ScheduleFilterBar
        trackedOnly={trackedOnly}
        onTrackedOnlyChange={setTrackedOnly}
        selectedTimezone={selectedTimezone}
        onTimezoneChange={setSelectedTimezone}
        filterMode={filterMode}
        onFilterModeChange={setFilterMode}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />

      {/* Main Schedule Content */}
      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="glass-panel rounded-2xl p-6 h-32 animate-pulse bg-slate-900/40"
            />
          ))}
        </div>
      ) : viewMode === 'timeline' ? (
        <DailyView days={displayedDays} onTrackToggle={handleTrackToggle} />
      ) : (
        <WeeklyView days={displayedDays} />
      )}
    </div>
  );
}
