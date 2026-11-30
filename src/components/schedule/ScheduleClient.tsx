'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { DayScheduleGroup } from '@/lib/types/schedule';
import { ScheduleFilterBar } from '@/components/schedule/ScheduleFilterBar';
import { DailyView } from '@/components/schedule/DailyView';
import { WeeklyView } from '@/components/schedule/WeeklyView';
import { SpotlightCarousel } from '@/components/schedule/SpotlightCarousel';
import { SkeletonHero, SkeletonSchedule } from '@/components/ui/Skeleton';
import { useSettings } from '@/components/providers/SettingsProvider';
import { Radio } from 'lucide-react';

interface ScheduleClientProps {
  initialDays?: DayScheduleGroup[];
  initialTotalEvents?: number;
  initialTimezone?: string;
}

export function ScheduleClient({
  initialDays = [],
  initialTotalEvents = 0,
  initialTimezone
}: ScheduleClientProps) {
  const { timezone, titleLanguage } = useSettings();
  const [days, setDays] = useState<DayScheduleGroup[]>(initialDays);
  const [totalEvents, setTotalEvents] = useState(initialTotalEvents);
  const [trackedOnly, setTrackedOnly] = useState(false);
  const [selectedTimezone, setSelectedTimezone] = useState<string>(
    initialTimezone || timezone || 'UTC'
  );
  const [filterMode, setFilterMode] = useState<'ALL' | 'TODAY' | 'DELAYED'>('ALL');
  const [viewMode, setViewMode] = useState<'timeline' | 'weekly'>('timeline');
  const [isLoading, setIsLoading] = useState(initialDays.length === 0);
  const skippedInitialFetchRef = useRef(initialDays.length > 0);

  useEffect(() => {
    if (timezone) {
      setSelectedTimezone(timezone);
    }
  }, [timezone]);

  const fetchSchedule = useCallback(
    async (forceRefresh = false) => {
      if (days.length === 0 || forceRefresh) {
        setIsLoading(true);
      }
      try {
        const url = `/api/schedule?timezone=${encodeURIComponent(selectedTimezone)}&trackedOnly=${trackedOnly}${forceRefresh ? '&refresh=1' : ''}`;
        const res = await fetch(url, { cache: 'no-store' });
        const data = await res.json();
        setDays(data.days || []);
        setTotalEvents(data.totalEvents || 0);
        if (data.timezone && !timezone) {
          setSelectedTimezone(data.timezone);
        }
      } catch (err) {
        console.error('Failed to load schedule:', err);
      } finally {
        setIsLoading(false);
      }
    },
    [trackedOnly, selectedTimezone, titleLanguage, timezone, days.length]
  );

  useEffect(() => {
    // Avoid redundant fetch right after SSR preload when filters haven't changed
    if (skippedInitialFetchRef.current && !trackedOnly && selectedTimezone === initialTimezone) {
      skippedInitialFetchRef.current = false;
      return;
    }
    fetchSchedule(false);
  }, [fetchSchedule, trackedOnly, selectedTimezone, initialTimezone]);

  useEffect(() => {
    const onRefresh = () => fetchSchedule(true);
    window.addEventListener('nimepulse:refresh', onRefresh);
    return () => window.removeEventListener('nimepulse:refresh', onRefresh);
  }, [fetchSchedule]);

  const handleTrackToggle = async (animeId: string) => {
    try {
      await fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ animeId, status: 'WATCHING' })
      });
      fetchSchedule(false);
    } catch (err) {
      console.error('Failed to toggle tracking:', err);
    }
  };

  const displayedDays = days
    .map((day) => {
      let filteredEvents = day.events;
      if (filterMode === 'DELAYED') {
        filteredEvents = day.events.filter((e) => e.certainty === 'DELAYED' || e.isOverdue);
      }
      return { ...day, events: filteredEvents };
    })
    .filter((day) => {
      if (filterMode === 'TODAY') return day.isToday;
      if (filterMode === 'DELAYED') return day.events.length > 0;
      return true;
    });

  const allEvents = days.flatMap((d) => d.events);

  return (
    <div className="space-y-8">
      {isLoading ? (
        <SkeletonHero />
      ) : (
        <SpotlightCarousel events={allEvents} onTrackToggle={handleTrackToggle} />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono uppercase tracking-widest mb-1">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>LIVE BROADCAST SCHEDULE</span>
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

      {isLoading ? (
        <SkeletonSchedule />
      ) : viewMode === 'timeline' ? (
        <DailyView days={displayedDays} onTrackToggle={handleTrackToggle} />
      ) : (
        <WeeklyView days={displayedDays} />
      )}
    </div>
  );
}
