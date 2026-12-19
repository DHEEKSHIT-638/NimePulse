'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { UserSettings } from '@/lib/types/library';
import { Button } from '@/components/ui/Button';
import { useSettings } from '@/components/providers/SettingsProvider';
import {
  Globe,
  Languages,
  Bell,
  Check,
  Sliders,
  LogIn,
  LogOut,
  UserCheck,
  UserPlus,
  User
} from 'lucide-react';
import clsx from 'clsx';

export default function SettingsPage() {
  const {
    settings: contextSettings,
    updateSettings: updateGlobalSettings,
    authUser,
    openAuthModal,
    logout
  } = useSettings();

  const [settings, setSettings] = useState<UserSettings | null>(contextSettings);
  const [, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      const data = await res.json();
      if (data.settings) setSettings(data.settings);
    } catch (err) {
      console.error('Failed to load settings:', err);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleUpdate = async (patch: Partial<UserSettings>) => {
    if (!settings) return;
    setIsSaving(true);
    setSavedSuccess(false);

    try {
      const updated = await updateGlobalSettings(patch);
      if (updated) {
        setSettings(updated);
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 2000);
      }
    } catch (err) {
      console.error('Failed to update settings:', err);
    } finally {
      setIsSaving(false);
    }
  };

  if (!settings) {
    return (
      <div className="max-w-3xl mx-auto space-y-6 animate-fade-in py-4">
        <div className="h-16 rounded-2xl bg-white/[0.04] border border-white/[0.08] animate-pulse" />
        <div className="space-y-5">
          <div className="h-32 rounded-3xl bg-white/[0.03] border border-white/[0.08] animate-pulse" />
          <div className="h-32 rounded-3xl bg-white/[0.03] border border-white/[0.08] animate-pulse" />
          <div className="h-44 rounded-3xl bg-white/[0.03] border border-white/[0.08] animate-pulse" />
        </div>
      </div>
    );
  }

  const pinnedTimezones = [
    { label: 'Asia/Kolkata (IST • UTC+5:30)', value: 'Asia/Kolkata' },
    { label: 'Asia/Calcutta (IST • UTC+5:30)', value: 'Asia/Calcutta' },
    { label: 'Asia/Tokyo (JST • UTC+9:00)', value: 'Asia/Tokyo' },
    { label: 'America/New_York (ET)', value: 'America/New_York' },
    { label: 'America/Chicago (CT)', value: 'America/Chicago' },
    { label: 'America/Los_Angeles (PT)', value: 'America/Los_Angeles' },
    { label: 'Europe/London (UK)', value: 'Europe/London' },
    { label: 'Europe/Paris (CET)', value: 'Europe/Paris' },
    { label: 'Asia/Seoul (KST)', value: 'Asia/Seoul' },
    { label: 'Australia/Sydney (AEST)', value: 'Australia/Sydney' },
    { label: 'UTC (Coordinated Universal Time)', value: 'UTC' }
  ];

  const pinnedSet = new Set(pinnedTimezones.map((t) => t.value));
  const browserTz = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      return '';
    }
  })();

  const allIanaTimezones: string[] = (() => {
    try {
      const supportedValuesOf = (Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] })
        .supportedValuesOf;
      if (typeof supportedValuesOf === 'function') {
        return supportedValuesOf('timeZone').filter((tz) => !pinnedSet.has(tz));
      }
    } catch {
      // Fallback to pinned list on older runtimes
    }
    return [];
  })();

  if (settings.preferredTimezone && !pinnedSet.has(settings.preferredTimezone) && !allIanaTimezones.includes(settings.preferredTimezone)) {
    allIanaTimezones.unshift(settings.preferredTimezone);
  }
  if (browserTz && !pinnedSet.has(browserTz) && !allIanaTimezones.includes(browserTz)) {
    allIanaTimezones.unshift(browserTz);
  }

  return (
    <div className="max-w-3xl mx-auto space-y-7">
      {/* Page Title */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-5">
        <div>
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono uppercase tracking-widest mb-1">
            <Sliders className="w-3.5 h-3.5" />
            <span>SETTINGS</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-syne font-extrabold tracking-tight text-white">
            Preferences
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 font-space">
            Manage your account, timezone, title language, and alert preferences.
          </p>
        </div>

        {savedSuccess && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 text-xs font-space font-medium animate-fade-in shadow-md shadow-emerald-950/40 shrink-0">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>Saved</span>
          </div>
        )}
      </div>

      <div className="space-y-5">
        {/* 1. Account */}
        <div className="glass-panel p-5 sm:p-6 rounded-3xl border border-cyan-500/20 space-y-4 shadow-xl">
          <div className="flex items-center gap-2.5 text-white font-syne font-bold text-base">
            <User className="w-5 h-5 text-cyan-400 shrink-0" />
            <h3>Account</h3>
          </div>

          {authUser ? (
            <div className="p-4 rounded-2xl bg-emerald-950/25 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5 text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-space font-bold text-white truncate">
                    @{authUser.username}
                  </div>
                  <div className="text-xs text-emerald-300/85 font-space">
                    Your watchlist and settings stay synced across your devices.
                  </div>
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<LogOut className="w-3.5 h-3.5 text-rose-400" />}
                onClick={logout}
              >
                Sign Out
              </Button>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-space font-bold text-white">
                  Guest Session
                </div>
                <p className="text-xs text-slate-400 font-space leading-relaxed">
                  Sign in or create an account to save your watchlist and access it from any device.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={<LogIn className="w-3.5 h-3.5 text-cyan-400" />}
                  onClick={() => openAuthModal('login')}
                >
                  Sign In
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={<UserPlus className="w-3.5 h-3.5" />}
                  onClick={() => openAuthModal('register')}
                >
                  Create Account
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* 2. Timezone Settings */}
        <div className="glass-panel p-5 sm:p-6 rounded-3xl border border-white/[0.08] space-y-3.5 shadow-xl">
          <div className="flex items-center gap-2.5 text-white font-syne font-bold text-base">
            <Globe className="w-5 h-5 text-cyan-400" />
            <h3>Broadcast Schedule Timezone</h3>
          </div>
          <p className="text-xs text-slate-400 font-space">
            Air times across the schedule are shown in your selected timezone.
          </p>

          <select
            value={settings.preferredTimezone}
            onChange={(e) => handleUpdate({ preferredTimezone: e.target.value })}
            aria-label="Broadcast schedule timezone"
            className="w-full bg-black/50 border border-white/10 rounded-xl p-3 text-sm text-slate-100 font-mono-numbers focus:outline-none focus:border-cyan-500 cursor-pointer"
          >
            <optgroup label="Common Timezones" className="bg-[#0B0E17] text-slate-300">
              {pinnedTimezones.map((tz) => (
                <option key={tz.value} value={tz.value} className="bg-[#0B0E17] text-slate-100">
                  {tz.label}
                </option>
              ))}
            </optgroup>
            {allIanaTimezones.length > 0 && (
              <optgroup label="All World Timezones (IANA)" className="bg-[#0B0E17] text-slate-300">
                {allIanaTimezones.map((tz) => (
                  <option key={tz} value={tz} className="bg-[#0B0E17] text-slate-100">
                    {tz}{tz === browserTz ? ' (Detected)' : ''}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        {/* 3. Title Display Language */}
        <div className="glass-panel p-5 sm:p-6 rounded-3xl border border-white/[0.08] space-y-3.5 shadow-xl">
          <div className="flex items-center gap-2.5 text-white font-syne font-bold text-base">
            <Languages className="w-5 h-5 text-indigo-400" />
            <h3>Anime Title Language</h3>
          </div>
          <p className="text-xs text-slate-400 font-space">
            Choose how anime titles appear across your schedule, library, and search.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                { label: 'English', value: 'english', example: 'The Apothecary Diaries' },
                { label: 'Romaji', value: 'romaji', example: 'Kusuriya no Hitorigoto' },
                { label: 'Japanese', value: 'native', example: '薬屋のひとりごと' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleUpdate({ titleLanguage: opt.value })}
                className={clsx(
                  'p-4 rounded-2xl border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between gap-2',
                  settings.titleLanguage === opt.value
                    ? 'bg-gradient-to-br from-indigo-950/70 to-cyan-950/40 border-cyan-500/50 text-white shadow-lg shadow-cyan-950/30'
                    : 'bg-black/30 border-white/10 text-slate-400 hover:text-white hover:bg-white/[0.04]'
                )}
              >
                <div className="font-space font-bold text-sm text-white">{opt.label}</div>
                <div className="text-[11px] text-slate-400 truncate font-mono-numbers">
                  {opt.example}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 4. Notification Preferences */}
        <div className="glass-panel p-5 sm:p-6 rounded-3xl border border-white/[0.08] space-y-3.5 shadow-xl">
          <div className="flex items-center gap-2.5 text-white font-syne font-bold text-base">
            <Bell className="w-5 h-5 text-cyan-400" />
            <h3>Notifications</h3>
          </div>

          <div className="space-y-3 font-space">
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 cursor-pointer hover:bg-white/[0.05] transition-colors">
              <div>
                <div className="text-xs font-semibold text-slate-200">Episode Airing Alerts</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Alert when a tracked anime airs today
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.enableAirAlerts}
                onChange={(e) => handleUpdate({ enableAirAlerts: e.target.checked })}
                className="w-4 h-4 rounded text-cyan-500 focus:ring-cyan-400 cursor-pointer accent-cyan-500 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 cursor-pointer hover:bg-white/[0.05] transition-colors">
              <div>
                <div className="text-xs font-semibold text-slate-200">Delay &amp; Reschedule Alerts</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Alert when an upcoming episode is delayed or moved
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.enableScheduleChangeAlerts}
                onChange={(e) => handleUpdate({ enableScheduleChangeAlerts: e.target.checked })}
                className="w-4 h-4 rounded text-cyan-500 focus:ring-cyan-400 cursor-pointer accent-cyan-500 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 cursor-pointer hover:bg-white/[0.05] transition-colors">
              <div>
                <div className="text-xs font-semibold text-slate-200">Season Total Updates</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Alert when total episode count is confirmed
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.enableCountAnnouncementAlerts}
                onChange={(e) => handleUpdate({ enableCountAnnouncementAlerts: e.target.checked })}
                className="w-4 h-4 rounded text-cyan-500 focus:ring-cyan-400 cursor-pointer accent-cyan-500 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 cursor-pointer hover:bg-white/[0.05] transition-colors">
              <div>
                <div className="text-xs font-semibold text-slate-200">Series Finished Airing Alerts</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Alert when a tracked anime completes its entire broadcast run
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.enableSeriesFinishedAlerts !== false}
                onChange={(e) => handleUpdate({ enableSeriesFinishedAlerts: e.target.checked })}
                className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-400 cursor-pointer accent-emerald-500 shrink-0"
              />
            </label>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
              <div>
                <div className="text-xs font-semibold text-slate-200">Airing Alert Window</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Trigger episode alerts when broadcast is within this many hours
                </div>
              </div>
              <select
                aria-label="Airing alert window in hours before broadcast"
                value={settings.notifyHoursBefore || 1}
                onChange={(e) => handleUpdate({ notifyHoursBefore: Number(e.target.value) })}
                className="bg-black/50 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-slate-100 font-mono-numbers focus:outline-none focus:border-cyan-500 cursor-pointer shrink-0"
              >
                {[1, 2, 3, 6, 12, 24, 48, 72].map((hours) => (
                  <option key={hours} value={hours} className="bg-[#0B0E17]">
                    {hours === 1 ? '1 hour before' : `${hours} hours before`}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
