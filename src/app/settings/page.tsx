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
  Clock,
  Radio,
  Sliders
} from 'lucide-react';
import clsx from 'clsx';

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [showDevLogs, setShowDevLogs] = useState(false);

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
      <div className="max-w-4xl mx-auto space-y-8 animate-fade-in py-4">
        <div className="h-20 rounded-2xl bg-white/[0.04] border border-white/[0.08] animate-pulse" />
        <div className="space-y-6">
          <div className="h-36 rounded-3xl bg-white/[0.03] border border-white/[0.08] animate-pulse" />
          <div className="h-44 rounded-3xl bg-white/[0.03] border border-white/[0.08] animate-pulse" />
          <div className="h-56 rounded-3xl bg-white/[0.03] border border-white/[0.08] animate-pulse" />
        </div>
      </div>
    );
  }

  const timezones = [
    { label: 'Asia/Kolkata (India Standard Time / IST • UTC+5:30)', value: 'Asia/Kolkata' },
    { label: 'Asia/Calcutta (India Standard Time / IST • UTC+5:30)', value: 'Asia/Calcutta' },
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
      <div className="flex items-center justify-between border-b border-white/[0.08] pb-5">
        <div>
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono-numbers uppercase tracking-widest mb-1">
            <Sliders className="w-3.5 h-3.5" />
            <span>環境設定 • SYSTEM TELEMETRY & PREFERENCES</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-syne font-extrabold tracking-tight text-white flex items-center gap-3">
            <span>Preferences & Synchronization</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 font-space">
            Configure broadcast timezones, title display language, and synchronization provenance.
          </p>
        </div>

        {savedSuccess && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 text-xs font-space font-medium animate-fade-in shadow-md shadow-emerald-950/40">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>Preferences Saved</span>
          </div>
        )}
      </div>

      <div className="space-y-6">
        {/* 1. Timezone Settings */}
        <div className="glass-panel p-6 rounded-3xl border border-white/[0.08] space-y-4 shadow-xl">
          <div className="flex items-center gap-2.5 text-white font-syne font-bold text-base">
            <Globe className="w-5 h-5 text-cyan-400" />
            <h3>Broadcast Schedule Timezone</h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed font-space">
            All Japanese broadcasts are converted from Japan Standard Time (UTC+9) into your chosen timezone in real-time, accounting for Daylight Saving transitions and midnight schedule conventions.
          </p>

          <select
            value={settings.preferredTimezone}
            onChange={(e) => handleUpdate({ preferredTimezone: e.target.value })}
            className="w-full bg-black/50 border border-white/10 rounded-xl p-3 text-sm text-slate-100 font-mono-numbers focus:outline-none focus:border-cyan-500 cursor-pointer"
          >
            {timezones.map((tz) => (
              <option key={tz.value} value={tz.value} className="bg-[#0B0E17]">
                {tz.label}
              </option>
            ))}
          </select>
        </div>

        {/* 2. Title Display Language */}
        <div className="glass-panel p-6 rounded-3xl border border-white/[0.08] space-y-4 shadow-xl">
          <div className="flex items-center gap-2.5 text-white font-syne font-bold text-base">
            <Languages className="w-5 h-5 text-indigo-400" />
            <h3>Preferred Anime Title Language</h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed font-space">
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
                  'p-4 rounded-2xl border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between gap-2.5',
                  settings.titleLanguage === opt.value
                    ? 'bg-gradient-to-br from-indigo-950/70 to-cyan-950/40 border-cyan-500/50 text-white shadow-lg shadow-cyan-950/30'
                    : 'bg-black/30 border-white/10 text-slate-400 hover:text-white hover:bg-white/[0.04]'
                )}
              >
                <div className="font-space font-bold text-sm text-white">{opt.label}</div>
                <div className="text-[11px] text-slate-400 truncate font-mono-numbers">
                  e.g. {opt.example}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 3. Notification Preferences */}
        <div className="glass-panel p-6 rounded-3xl border border-white/[0.08] space-y-4 shadow-xl">
          <div className="flex items-center gap-2.5 text-white font-syne font-bold text-base">
            <Bell className="w-5 h-5 text-cyan-400" />
            <h3>Notification Alert Channels</h3>
          </div>

          <div className="space-y-3 font-space">
            <label className="flex items-center justify-between p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 cursor-pointer hover:bg-white/[0.05] transition-colors">
              <div>
                <div className="text-xs font-semibold text-slate-200">Episode Airing Alerts</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Notify me when a tracked anime episode is broadcasting today
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.enableAirAlerts}
                onChange={(e) => handleUpdate({ enableAirAlerts: e.target.checked })}
                className="w-4 h-4 rounded text-cyan-500 focus:ring-cyan-400 cursor-pointer accent-cyan-500"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 cursor-pointer hover:bg-white/[0.05] transition-colors">
              <div>
                <div className="text-xs font-semibold text-slate-200">Schedule Change & Delay Warnings</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Notify me immediately if an upcoming episode is preempted, rescheduled, or delayed
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.enableScheduleChangeAlerts}
                onChange={(e) => handleUpdate({ enableScheduleChangeAlerts: e.target.checked })}
                className="w-4 h-4 rounded text-cyan-500 focus:ring-cyan-400 cursor-pointer accent-cyan-500"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 cursor-pointer hover:bg-white/[0.05] transition-colors">
              <div>
                <div className="text-xs font-semibold text-slate-200">Episode Count Announcements</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Notify me when an unannounced season total is officially confirmed
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.enableCountAnnouncementAlerts}
                onChange={(e) => handleUpdate({ enableCountAnnouncementAlerts: e.target.checked })}
                className="w-4 h-4 rounded text-cyan-500 focus:ring-cyan-400 cursor-pointer accent-cyan-500"
              />
            </label>
          </div>
        </div>

        {/* 4. Automated Background Synchronization */}
        <div className="glass-panel p-6 rounded-3xl border border-white/[0.08] space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-white font-syne font-bold text-base">
              <Database className="w-5 h-5 text-indigo-400" />
              <div>
                <h3>Automated Release Synchronization</h3>
                <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-space font-normal mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Schedules Up to Date</span>
                </div>
              </div>
            </div>
            <Button
              variant="primary"
              size="sm"
              icon={<RefreshCw className={clsx('w-3.5 h-3.5', isSyncing && 'animate-spin')} />}
              onClick={handleManualSync}
              isLoading={isSyncing}
            >
              Sync Library Now
            </Button>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed font-space">
            NimePulse automatically checks for rescheduled episodes, delay warnings, and official season total announcements in the background so your countdowns never drift.
          </p>

          {/* Collapsible Developer Diagnostics */}
          <div className="pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={() => setShowDevLogs(!showDevLogs)}
              className="text-xs text-slate-500 hover:text-slate-300 font-mono-numbers flex items-center gap-2 cursor-pointer transition-colors"
            >
              <span>{showDevLogs ? '[-] Hide' : '[+] Show'} Upstream Sync Diagnostics & Latency Logs (Advanced)</span>
            </button>

            {showDevLogs && (
              <div className="mt-3 space-y-2 animate-fade-in">
                <div className="text-xs font-space font-semibold text-slate-400">Recent API Audit Trails:</div>
                {syncLogs.length === 0 ? (
                  <div className="text-xs text-slate-500 py-4 text-center font-space">
                    No synchronization jobs recorded yet.
                  </div>
                ) : (
                  <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1 font-mono-numbers text-[11px]">
                    {syncLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-2.5 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-3 text-slate-300"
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
