'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { DayScheduleGroup } from '@/lib/types/schedule';
import { ScheduleFilterBar } from '@/components/schedule/ScheduleFilterBar';
import { DailyView } from '@/components/schedule/DailyView';
import { WeeklyView } from '@/components/schedule/WeeklyView';
import { SpotlightCarousel } from '@/components/schedule/SpotlightCarousel';
import { SkeletonHero, SkeletonSchedule } from '@/components/ui/Skeleton';
import { useSettings } from '@/components/providers/SettingsProvider';
import { getClientCached, setClientCached } from '@/lib/cache/clientDataCache';
import { getClientTrackedIds, upsertClientTrack } from '@/lib/storage/clientVault';
import {
  clearScheduleRestoreFlag,
  peekScheduleViewState,
  saveScheduleViewState
} from '@/lib/domain/navigationContext';
import { Radio } from 'lucide-react';

interface CachedSchedule {
  days: DayScheduleGroup[];
  totalEvents: number;
  timezone: string;
}

function applyClientTrackedState(days: DayScheduleGroup[]): DayScheduleGroup[] {
  const trackedIds = getClientTrackedIds();
  if (trackedIds.size === 0) return days;
  return days.map((day) => ({
    ...day,
    events: day.events.map((ev) =>
      trackedIds.has(ev.animeId) ? { ...ev, isTracked: true } : ev
    )
  }));
}

export function ScheduleClient() {
  const { timezone } = useSettings();
  const [trackedOnly, setTrackedOnly] = useState(false);
  const [selectedTimezone, setSelectedTimezone] = useState<string>(timezone || 'UTC');
  const [filterMode, setFilterMode] = useState<'ALL' | 'TODAY' | 'DELAYED'>('ALL');
  const [viewMode, setViewMode] = useState<'timeline' | 'weekly'>('timeline');
  const [selectedDayDate, setSelectedDayDate] = useState<string | null>(null);
  const [initialSpotlightIndex, setInitialSpotlightIndex] = useState<number>(0);
  const [hasRestoredInit, setHasRestoredInit] = useState(false);

  const cacheKey = `schedule:${selectedTimezone}:${trackedOnly}`;
  const [days, setDays] = useState<DayScheduleGroup[]>([]);
  const [totalEvents, setTotalEvents] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const pendingScrollYRef = useRef<number | null>(null);
  const spotlightIndexRef = useRef<number>(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const saved = peekScheduleViewState();
    if (saved && (params.get('restore') === '1' || saved.shouldRestore)) {
      setTrackedOnly(saved.trackedOnly);
      setFilterMode(saved.filterMode);
      setViewMode(saved.viewMode);
      setSelectedDayDate(saved.selectedDayDate ?? null);
      setInitialSpotlightIndex(saved.spotlightIndex || 0);
      spotlightIndexRef.current = saved.spotlightIndex || 0;
      if (saved.scrollY > 0) {
        pendingScrollYRef.current = saved.scrollY;
      }
      if (params.get('restore') === '1') {
        window.history.replaceState(null, '', '/schedule');
      }
    }
    setHasRestoredInit(true);
  }, []);

  useEffect(() => {
    if (timezone) {
      setSelectedTimezone(timezone);
    }
  }, [timezone]);

  const fetchSchedule = useCallback(
    async (forceRefresh = false) => {
      const cached = !forceRefresh ? getClientCached<CachedSchedule>(cacheKey) : null;
      if (cached) {
        setDays(applyClientTrackedState(cached.days));
        setTotalEvents(cached.totalEvents);
        setIsLoading(false);
      } else {
        setIsLoading(true);
      }

      try {
        const url = `/api/schedule?timezone=${encodeURIComponent(selectedTimezone)}&trackedOnly=${trackedOnly}${forceRefresh ? '&refresh=1' : ''}`;
        const res = await fetch(url, { cache: 'no-store' });
        const data = await res.json();
        const serverDays = applyClientTrackedState(data.days || []);
        const total = data.totalEvents || 0;
        setDays(serverDays);
        setTotalEvents(total);
        setClientCached(cacheKey, { days: serverDays, totalEvents: total, timezone: data.timezone || selectedTimezone });
        if (data.timezone && !timezone) {
          setSelectedTimezone(data.timezone);
        }
      } catch (err) {
        console.error('Failed to load schedule:', err);
      } finally {
        setIsLoading(false);
      }
    },
    [cacheKey, trackedOnly, selectedTimezone, timezone]
  );

  useEffect(() => {
    if (!hasRestoredInit) return;
    fetchSchedule(false);
  }, [fetchSchedule, hasRestoredInit]);

  useEffect(() => {
    if (!hasRestoredInit || isLoading || days.length === 0 || pendingScrollYRef.current === null) {
      return;
    }
    const targetY = pendingScrollYRef.current;
    pendingScrollYRef.current = null;
    clearScheduleRestoreFlag();

    let timerId: number | undefined;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'auto' });
        timerId = window.setTimeout(() => {
          if (Math.abs((window.scrollY || 0) - targetY) > 40) {
            window.scrollTo({ top: targetY, behavior: 'auto' });
          }
        }, 70);
      });
    });

    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [hasRestoredInit, isLoading, days.length]);

  const handleCaptureSchedulePosition = useCallback(() => {
    saveScheduleViewState({
      scrollY: window.scrollY || document.documentElement.scrollTop || 0,
      filterMode,
      viewMode,
      trackedOnly,
      selectedDayDate,
      spotlightIndex: spotlightIndexRef.current,
      shouldRestore: true
    });
  }, [filterMode, viewMode, trackedOnly, selectedDayDate]);

  const handleRootClickCapture = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('a[href*="/anime/"]')) {
        handleCaptureSchedulePosition();
      }
    },
    [handleCaptureSchedulePosition]
  );

  useEffect(() => {
    const onRefresh = () => fetchSchedule(true);
    const onVaultChange = () => {
      setDays((prev) => applyClientTrackedState(prev));
    };
    window.addEventListener('nimepulse:refresh', onRefresh);
    window.addEventListener('nimepulse:library-changed', onVaultChange);
    return () => {
      window.removeEventListener('nimepulse:refresh', onRefresh);
      window.removeEventListener('nimepulse:library-changed', onVaultChange);
    };
  }, [fetchSchedule]);

  const handleTrackToggle = useCallback(
    async (animeId: string) => {
      // Optimistically flip immediately so single click updates cleanly without waiting for server
      setDays((prev) => {
        const next = prev.map((day) => ({
          ...day,
          events: day.events.map((ev) =>
            ev.animeId === animeId ? { ...ev, isTracked: true } : ev
          )
        }));
        setClientCached(cacheKey, { days: next, totalEvents, timezone: selectedTimezone });
        return next;
      });

      try {
        const res = await fetch('/api/library', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ animeId, status: 'WATCHING' })
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.record) {
            upsertClientTrack(data.record);
          }
        }
      } catch (err) {
        console.error('Failed to toggle tracking:', err);
      }
    },
    [cacheKey, totalEvents, selectedTimezone]
  );

  const displayedDays = useMemo(
    () =>
      days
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
        }),
    [days, filterMode]
  );

  const allEvents = useMemo(() => days.flatMap((d) => d.events), [days]);

  return (
    <div className="space-y-8" onClickCapture={handleRootClickCapture}>
      {isLoading && days.length === 0 ? (
        <SkeletonHero />
      ) : (
        <SpotlightCarousel
          events={allEvents}
          onTrackToggle={handleTrackToggle}
          initialIndex={initialSpotlightIndex}
          onIndexChange={(idx) => {
            spotlightIndexRef.current = idx;
          }}
        />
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

      {isLoading && days.length === 0 ? (
        <SkeletonSchedule />
      ) : viewMode === 'timeline' ? (
        <DailyView
          days={displayedDays}
          onTrackToggle={handleTrackToggle}
          selectedDayDate={selectedDayDate}
          onSelectedDayDateChange={setSelectedDayDate}
        />
      ) : (
        <WeeklyView days={displayedDays} />
      )}
    </div>
  );
}
