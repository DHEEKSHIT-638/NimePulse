'use client';

import React, { useState, useEffect } from 'react';
import { DayScheduleGroup, ScheduleEvent } from '@/lib/types/schedule';
import { ScheduleFilterBar } from '@/components/schedule/ScheduleFilterBar';
import { DailyView } from '@/components/schedule/DailyView';
import { WeeklyView } from '@/components/schedule/WeeklyView';
import { CountdownClock } from '@/components/ui/CountdownClock';
import { CertaintyPill } from '@/components/ui/CertaintyPill';
import { Calendar, Radio, Sparkles, AlertTriangle, ArrowRight, Clock, Plus, Check } from 'lucide-react';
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
      if (filterMode === 'DELAYED') return day.events.length > 0;
      return true; // Keep all 7 calendar days visible
    });

  // Find next imminent upcoming episode across all days
  const allEvents = days.flatMap((d) => d.events);
  const nowUnix = Math.floor(Date.now() / 1000);
  const upcomingEvents = allEvents
    .filter((e) => e.airingAtUnix >= nowUnix)
    .sort((a, b) => a.airingAtUnix - b.airingAtUnix);
  const nextImminentEvent = upcomingEvents[0] || null;

  return (
    <div className="space-y-8">
      {/* Imminent Broadcast Spotlight Hero */}
      {nextImminentEvent && (
        <div className="relative overflow-hidden rounded-3xl border border-white/[0.12] bg-[#090C16] shadow-2xl p-6 sm:p-8">
          {/* Ambient blurred backdrop artwork */}
          <div
            className="absolute inset-0 bg-cover bg-center opacity-15 blur-2xl scale-110 pointer-events-none"
            style={{ backgroundImage: `url(${nextImminentEvent.animeCover})` }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#060810] via-[#090C16]/90 to-transparent pointer-events-none" />

          {/* Kanji watermark */}
          <span className="kanji-watermark -bottom-6 -right-6 text-9xl text-white">放送</span>

          <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 sm:gap-8">
            {/* Left Column: Media + Titles */}
            <div className="flex items-start sm:items-center gap-5 min-w-0">
              <Link
                href={`/anime/${nextImminentEvent.animeId}`}
                className="shrink-0 relative overflow-hidden rounded-2xl group shadow-2xl"
              >
                <img
                  src={nextImminentEvent.animeCover}
                  alt={nextImminentEvent.animeTitle}
                  className="w-20 h-28 sm:w-24 sm:h-34 object-cover rounded-2xl border border-cyan-500/40 group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
              </Link>

              <div className="space-y-2 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <div className="flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono-numbers font-bold bg-cyan-950/80 text-cyan-300 border border-cyan-600/50 shadow-sm shadow-cyan-500/20">
                    <div className="flex items-end gap-0.5 h-3">
                      <span className="freq-bar h-2" />
                      <span className="freq-bar h-3" />
                      <span className="freq-bar h-1.5" />
                      <span className="freq-bar h-2.5" />
                    </div>
                    <span>NEXT BROADCAST SPOTLIGHT</span>
                  </div>
                  <CertaintyPill certainty={nextImminentEvent.certainty} />
                </div>

                <Link href={`/anime/${nextImminentEvent.animeId}`}>
                  <h2 className="text-xl sm:text-2xl lg:text-3xl font-syne font-extrabold text-white hover:text-cyan-300 transition-colors truncate tracking-tight">
                    {nextImminentEvent.animeTitle}
                  </h2>
                </Link>

                <div className="text-xs sm:text-sm text-slate-300 flex items-center gap-2.5 font-mono-numbers flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-indigo-950/70 text-indigo-300 font-bold border border-indigo-700/50">
                    Episode {nextImminentEvent.episodeNumber}
                  </span>
                  <span>•</span>
                  <span className="text-white font-semibold">
                    {nextImminentEvent.localTimeString} ({selectedTimezone.split('/').pop()?.replace('_', ' ')})
                  </span>
                  <span>•</span>
                  <span className="text-slate-400">{nextImminentEvent.jstTimeString} JST</span>
                </div>
              </div>
            </div>

            {/* Right Column: High-Impact Monospace Countdown */}
            <div className="flex flex-col items-start lg:items-end gap-3 shrink-0 self-stretch lg:self-auto justify-between border-t lg:border-t-0 pt-4 lg:pt-0 border-white/[0.08]">
              <span className="text-xs font-space text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                Live Airing Countdown
              </span>

              <CountdownClock airingAtUnix={nextImminentEvent.airingAtUnix} size="lg" className="bg-black/70 border-cyan-500/40 text-glow-cyan shadow-xl shadow-cyan-950/30" />

              <div className="flex items-center gap-3">
                <Link
                  href={`/anime/${nextImminentEvent.animeId}`}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-space font-semibold bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 hover:text-white border border-white/10 flex items-center gap-1.5 transition-all"
                >
                  <span>Episode Intelligence</span>
                  <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
                </Link>

                <button
                  onClick={() => handleTrackToggle(nextImminentEvent.animeId)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-space font-semibold bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white shadow-md shadow-indigo-600/30 flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Track Series</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Page Heading & Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono-numbers uppercase tracking-widest mb-1">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>新東京 天体暦 • CELESTIAL BROADCAST RADAR</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-syne font-extrabold tracking-tight text-white flex items-center gap-3">
            <span>Release Intelligence Schedule</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-xl font-space">
            Live aggregated episode broadcasts converted into your local timezone with certainty tracking.
          </p>
        </div>

        <div className="flex items-center gap-2.5 font-mono-numbers text-xs">
          <div className="px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/10 text-slate-300">
            <span className="text-cyan-400 font-bold">{totalEvents}</span> Total Broadcasts
          </div>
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
              className="glass-panel rounded-3xl p-6 h-36 animate-pulse bg-white/[0.02] border-white/[0.06]"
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
