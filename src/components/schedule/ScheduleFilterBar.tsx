'use client';

import React from 'react';
import { Globe, Calendar, Bookmark, Clock, AlertTriangle, LayoutGrid, CalendarDays } from 'lucide-react';
import clsx from 'clsx';

interface ScheduleFilterBarProps {
  trackedOnly: boolean;
  onTrackedOnlyChange: (val: boolean) => void;
  selectedTimezone: string;
  onTimezoneChange: (tz: string) => void;
  filterMode: 'ALL' | 'TODAY' | 'DELAYED';
  onFilterModeChange: (mode: 'ALL' | 'TODAY' | 'DELAYED') => void;
  viewMode: 'timeline' | 'weekly';
  onViewModeChange: (mode: 'timeline' | 'weekly') => void;
}

export function ScheduleFilterBar({
  trackedOnly,
  onTrackedOnlyChange,
  selectedTimezone,
  onTimezoneChange,
  filterMode,
  onFilterModeChange,
  viewMode,
  onViewModeChange
}: ScheduleFilterBarProps) {
  const commonTimezones = [
    { label: 'Tokyo (JST / UTC+9)', value: 'Asia/Tokyo' },
    { label: 'New York (EDT/EST)', value: 'America/New_York' },
    { label: 'Los Angeles (PDT/PST)', value: 'America/Los_Angeles' },
    { label: 'London (BST/GMT)', value: 'Europe/London' },
    { label: 'Paris / Berlin (CET)', value: 'Europe/Paris' },
    { label: 'Sydney (AEST)', value: 'Australia/Sydney' },
    { label: 'UTC Universal', value: 'UTC' }
  ];

  return (
    <div className="glass-panel p-3.5 sm:p-4 rounded-2xl border-white/[0.08] shadow-2xl space-y-3 relative z-10">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        {/* Filter Pill Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => onFilterModeChange('ALL')}
            className={clsx(
              'px-3.5 py-1.5 rounded-xl text-xs font-space font-semibold flex items-center gap-1.5 transition-all cursor-pointer border',
              filterMode === 'ALL' && !trackedOnly
                ? 'bg-gradient-to-r from-indigo-600 to-indigo-700 text-white border-indigo-400/50 shadow-md shadow-indigo-600/20'
                : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
            )}
          >
            <Calendar className="w-3.5 h-3.5 text-indigo-400" />
            <span>Full Schedule</span>
          </button>

          <button
            onClick={() => onFilterModeChange(filterMode === 'TODAY' ? 'ALL' : 'TODAY')}
            className={clsx(
              'px-3.5 py-1.5 rounded-xl text-xs font-space font-semibold flex items-center gap-1.5 transition-all cursor-pointer border',
              filterMode === 'TODAY'
                ? 'bg-gradient-to-r from-cyan-600 to-cyan-700 text-white border-cyan-400/50 shadow-md shadow-cyan-600/20'
                : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
            )}
          >
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span>Airing Today</span>
          </button>

          <button
            onClick={() => onTrackedOnlyChange(!trackedOnly)}
            className={clsx(
              'px-3.5 py-1.5 rounded-xl text-xs font-space font-semibold flex items-center gap-1.5 transition-all cursor-pointer border',
              trackedOnly
                ? 'bg-gradient-to-r from-violet-600 to-purple-700 text-white border-violet-400/50 shadow-md shadow-violet-600/20'
                : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
            )}
          >
            <Bookmark className="w-3.5 h-3.5 text-violet-400" />
            <span>My Watchlist Only</span>
          </button>

          <button
            onClick={() => onFilterModeChange(filterMode === 'DELAYED' ? 'ALL' : 'DELAYED')}
            className={clsx(
              'px-3.5 py-1.5 rounded-xl text-xs font-space font-semibold flex items-center gap-1.5 transition-all cursor-pointer border',
              filterMode === 'DELAYED'
                ? 'bg-gradient-to-r from-amber-600 to-amber-700 text-white border-amber-400/50 shadow-md shadow-amber-600/20'
                : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
            )}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            <span>Rescheduled / Delays</span>
          </button>
        </div>

        {/* Right side: Timezone Selector & View Toggle */}
        <div className="flex items-center gap-3 self-start lg:self-auto flex-wrap sm:flex-nowrap">
          {/* Timezone picker */}
          <div className="flex items-center gap-2 text-xs text-slate-400 bg-white/[0.03] px-2.5 py-1.5 rounded-xl border border-white/10">
            <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <select
              value={selectedTimezone}
              onChange={(e) => onTimezoneChange(e.target.value)}
              className="bg-transparent text-xs text-slate-200 focus:outline-none font-mono-numbers cursor-pointer pr-1"
            >
              {commonTimezones.map((tz) => (
                <option key={tz.value} value={tz.value} className="bg-[#0B0E17] text-white">
                  {tz.label}
                </option>
              ))}
            </select>
          </div>

          {/* View Toggle */}
          <div className="flex items-center p-1 bg-black/40 border border-white/10 rounded-xl shrink-0">
            <button
              onClick={() => onViewModeChange('timeline')}
              title="Daily Timeline View"
              className={clsx(
                'px-3 py-1 rounded-lg text-xs font-space font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap',
                viewMode === 'timeline'
                  ? 'bg-indigo-600/80 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              )}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Timeline</span>
            </button>
            <button
              onClick={() => onViewModeChange('weekly')}
              title="7-Day Grid View"
              className={clsx(
                'px-3 py-1 rounded-lg text-xs font-space font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap',
                viewMode === 'weekly'
                  ? 'bg-indigo-600/80 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              )}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Weekly Grid</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
