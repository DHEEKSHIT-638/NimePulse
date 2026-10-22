'use client';

import React, { useState, useEffect } from 'react';
import { UserSettings } from '@/lib/types/library';
import { SyncLogEntry } from '@/lib/types/schedule';
import { Button } from '@/components/ui/Button';
import {
  Settings,
  Globe,
  Languages,
  Bell,
  RefreshCw,
  Database,
  Check,
  ShieldCheck,
  Clock
} from 'lucide-react';
import clsx from 'clsx';

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const fetchSettingsAndLogs = async () => {
    try {
      const setRes = await fetch('/api/settings');
      const setData = await setRes.json();
      setSettings(setData.settings);

      const syncRes = await fetch('/api/sync');
      const syncData = await syncRes.json();
      setSyncLogs(syncData.recentLogs || []);
    } catch (err) {
      console.error('Failed to load settings:', err);
    }
  };

  useEffect(() => {
    fetchSettingsAndLogs();
  }, []);

  const handleUpdate = async (patch: Partial<UserSettings>) => {
    if (!settings) return;
    setIsSaving(true);
    setSavedSuccess(false);

    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      const data = await res.json();
      setSettings(data.settings);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2000);
    } catch (err) {
      console.error('Failed to update settings:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      await fetch('/api/sync', { method: 'POST' });
      await fetchSettingsAndLogs();
    } catch (err) {
      console.error('Manual sync failed:', err);
    } finally {
      setTimeout(() => setIsSyncing(false), 600);
    }
  };

  if (!settings) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center text-slate-500">
        Loading preferences...
      </div>
    );
  }

  const timezones = [
    { label: 'Asia/Tokyo (Japan Standard Time / JST)', value: 'Asia/Tokyo' },
    { label: 'America/New_York (Eastern Time / EDT)', value: 'America/New_York' },
    { label: 'America/Chicago (Central Time / CDT)', value: 'America/Chicago' },
    { label: 'America/Los_Angeles (Pacific Time / PDT)', value: 'America/Los_Angeles' },
    { label: 'Europe/London (British Summer Time / BST)', value: 'Europe/London' },
    { label: 'Europe/Paris (Central European Time / CET)', value: 'Europe/Paris' },
    { label: 'Asia/Seoul (Korea Standard Time / KST)', value: 'Asia/Seoul' },
    { label: 'Australia/Sydney (AEST)', value: 'Australia/Sydney' },
    { label: 'UTC (Coordinated Universal Time)', value: 'UTC' }
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Page Title */}
      <div className="flex items-center justify-between border-b border-surface-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Settings className="w-6 h-6 text-indigo-400" />
            Preferences & Synchronization Settings
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Configure broadcast timezones, title display language, and synchronization provenance.
          </p>
        </div>

        {savedSuccess && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 text-xs font-medium animate-fade-in">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>Saved</span>
          </div>
        )}
      </div>

      <div className="space-y-6">
        {/* 1. Timezone Settings */}
        <div className="glass-panel p-6 rounded-2xl border border-surface-border space-y-4">
          <div className="flex items-center gap-2 text-slate-100 font-semibold text-base">
            <Globe className="w-5 h-5 text-cyan-400" />
            <h3>Broadcast Schedule Timezone</h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            All Japanese broadcasts are converted from Japan Standard Time (UTC+9) into your chosen timezone in real-time, accounting for Daylight Saving transitions and midnight schedule conventions.
          </p>

          <select
            value={settings.preferredTimezone}
            onChange={(e) => handleUpdate({ preferredTimezone: e.target.value })}
            className="w-full bg-surface-elevated border border-surface-border rounded-xl p-3 text-sm text-slate-100 font-mono-numbers focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            {timezones.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </select>
        </div>

        {/* 2. Title Display Language */}
        <div className="glass-panel p-6 rounded-2xl border border-surface-border space-y-4">
          <div className="flex items-center gap-2 text-slate-100 font-semibold text-base">
            <Languages className="w-5 h-5 text-indigo-400" />
            <h3>Preferred Anime Title Language</h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Choose how anime titles are primarily displayed throughout your library, schedule, and search previews.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { label: 'English', value: 'english', example: 'The Apothecary Diaries' },
              { label: 'Romaji (Hepburn)', value: 'romaji', example: 'Kusuriya no Hitorigoto' },
              { label: 'Native Japanese', value: 'native', example: '薬屋のひとりごと' }
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleUpdate({ titleLanguage: opt.value as any })}
                className={clsx(
                  'p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2',
                  settings.titleLanguage === opt.value
                    ? 'bg-indigo-950/60 border-indigo-500 text-white shadow-md'
                    : 'bg-surface-elevated border-surface-border text-slate-400 hover:text-slate-200'
                )}
              >
                <div className="font-semibold text-sm">{opt.label}</div>
                <div className="text-[11px] text-slate-400 truncate font-mono-numbers">
                  e.g. {opt.example}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 3. Notification Preferences */}
        <div className="glass-panel p-6 rounded-2xl border border-surface-border space-y-4">
          <div className="flex items-center gap-2 text-slate-100 font-semibold text-base">
            <Bell className="w-5 h-5 text-purple-400" />
            <h3>Notification Alert Channels</h3>
          </div>

          <div className="space-y-3">
            <label className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated border border-surface-border cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-200">Episode Airing Alerts</div>
                <div className="text-[11px] text-slate-400">
                  Notify me when a tracked anime episode is broadcasting today
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.enableAirAlerts}
                onChange={(e) => handleUpdate({ enableAirAlerts: e.target.checked })}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated border border-surface-border cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-200">Schedule Change & Delay Warnings</div>
                <div className="text-[11px] text-slate-400">
                  Notify me immediately if an upcoming episode is preempted, rescheduled, or delayed
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.enableScheduleChangeAlerts}
                onChange={(e) => handleUpdate({ enableScheduleChangeAlerts: e.target.checked })}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated border border-surface-border cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-200">Episode Count Announcements</div>
                <div className="text-[11px] text-slate-400">
                  Notify me when an unannounced season total is officially confirmed
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.enableCountAnnouncementAlerts}
                onChange={(e) => handleUpdate({ enableCountAnnouncementAlerts: e.target.checked })}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* 4. Background Sync & Provenance Monitor */}
        <div className="glass-panel p-6 rounded-2xl border border-surface-border space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-100 font-semibold text-base">
              <Database className="w-5 h-5 text-indigo-400" />
              <h3>Upstream Sync Engine Diagnostics</h3>
            </div>
            <Button
              variant="primary"
              size="sm"
              icon={<RefreshCw className={clsx('w-3.5 h-3.5', isSyncing && 'animate-spin')} />}
              onClick={handleManualSync}
              isLoading={isSyncing}
            >
              Trigger Full Sync Now
            </Button>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            The platform refreshes release timestamps against upstream provider APIs (AniList & Kitsu) with idempotent concurrency locking and change detection.
          </p>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-300">Recent Sync Audit Logs:</div>
            {syncLogs.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 text-center">
                No synchronization jobs recorded yet.
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 font-mono-numbers text-[11px]">
                {syncLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2 rounded-lg bg-surface-elevated border border-surface-border flex items-center justify-between gap-3 text-slate-300"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={clsx(
                          'w-2 h-2 rounded-full',
                          log.status === 'SUCCESS' && 'bg-emerald-400',
                          log.status === 'UNCHANGED' && 'bg-slate-500',
                          log.status === 'FAILED' && 'bg-rose-400'
                        )}
                      />
                      <span className="font-semibold text-slate-200">{log.animeId}</span>
                      <span className="text-slate-500">via {log.source}</span>
                    </div>
                    <div className="text-slate-400">
                      {log.executionTimeMs}ms • {new Date(log.createdAt).toLocaleTimeString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
