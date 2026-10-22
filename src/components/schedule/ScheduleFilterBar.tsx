'use client';

import React from 'react';
import { Filter, Globe, Calendar, Bookmark, Clock, AlertTriangle } from 'lucide-react';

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
    <div className="glass-panel p-3.5 rounded-2xl border-surface-border space-y-3">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Filter Pill Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => onTrackedOnlyChange(!trackedOnly)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border ${
              trackedOnly
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                : 'bg-surface-elevated text-slate-300 border-surface-border hover:bg-surface-highlight'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>My Watchlist Only</span>
          </button>

          <button
            onClick={() => onFilterModeChange(filterMode === 'TODAY' ? 'ALL' : 'TODAY')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border ${
              filterMode === 'TODAY'
                ? 'bg-cyan-600 text-white border-cyan-500 shadow-sm'
                : 'bg-surface-elevated text-slate-300 border-surface-border hover:bg-surface-highlight'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Airing Today</span>
          </button>

          <button
            onClick={() => onFilterModeChange(filterMode === 'DELAYED' ? 'ALL' : 'DELAYED')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border ${
              filterMode === 'DELAYED'
                ? 'bg-amber-600 text-white border-amber-500 shadow-sm'
                : 'bg-surface-elevated text-slate-300 border-surface-border hover:bg-surface-highlight'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Rescheduled / Delayed</span>
          </button>
        </div>

        {/* Right side: Timezone Selector & View Toggle */}
        <div className="flex items-center gap-3 self-start md:self-auto">
          {/* Timezone picker */}
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <select
              value={selectedTimezone}
              onChange={(e) => onTimezoneChange(e.target.value)}
              className="bg-surface border border-surface-border px-2.5 py-1 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-mono-numbers cursor-pointer"
            >
              {commonTimezones.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>

          {/* View Toggle */}
          <div className="flex items-center p-0.5 bg-surface border border-surface-border rounded-xl">
            <button
              onClick={() => onViewModeChange('timeline')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'timeline'
                  ? 'bg-surface-elevated text-indigo-300 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Timeline
            </button>
            <button
              onClick={() => onViewModeChange('weekly')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'weekly'
                  ? 'bg-surface-elevated text-indigo-300 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Week Grid
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
