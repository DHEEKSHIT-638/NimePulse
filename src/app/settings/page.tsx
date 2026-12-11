'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { UserSettings } from '@/lib/types/library';
import { SyncLogEntry } from '@/lib/types/schedule';
import { Button } from '@/components/ui/Button';
import { useSettings } from '@/components/providers/SettingsProvider';
import {
  Globe,
  Languages,
  Bell,
  RefreshCw,
  Database,
  Check,
  Sliders,
  KeyRound,
  Copy,
  RotateCw,
  ShieldCheck,
  Cloud,
  LogIn,
  LogOut,
  UserCheck,
  UserPlus
} from 'lucide-react';
import clsx from 'clsx';

export default function SettingsPage() {
  const router = useRouter();
  const {
    settings: contextSettings,
    updateSettings: updateGlobalSettings,
    refreshSettings,
    authUser,
    storageMode,
    openAuthModal,
    logout
  } = useSettings();
  const [settings, setSettings] = useState<UserSettings | null>(contextSettings);
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [showDevLogs, setShowDevLogs] = useState(false);

  // Private Vault Recovery / Cross-Browser Sync State
  const [recoveryKey, setRecoveryKey] = useState<string>('');
  const [trackedCount, setTrackedCount] = useState<number>(0);
  const [restoreInput, setRestoreInput] = useState<string>('');
  const [vaultBusy, setVaultBusy] = useState<boolean>(false);
  const [vaultCopied, setVaultCopied] = useState<boolean>(false);
  const [vaultMessage, setVaultMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fetchSettingsAndLogs = useCallback(async () => {
    try {
      const [setRes, syncRes, vaultRes] = await Promise.all([
        fetch('/api/settings', { cache: 'no-store' }),
        fetch('/api/sync', { cache: 'no-store' }),
        fetch('/api/session/recovery', { cache: 'no-store' })
      ]);
      const [setData, syncData, vaultData] = await Promise.all([
        setRes.json(),
        syncRes.json(),
        vaultRes.json().catch(() => ({}))
      ]);
      if (setData.settings) setSettings(setData.settings);
      setSyncLogs(syncData.recentLogs || []);
      if (vaultData.recoveryKey) {
        setRecoveryKey(vaultData.recoveryKey);
        setTrackedCount(vaultData.trackedCount ?? 0);
      }
    } catch (err) {
      console.error('Failed to load settings:', err);
    }
  }, []);

  useEffect(() => {
    fetchSettingsAndLogs();
  }, [fetchSettingsAndLogs]);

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

  const handleManualSync = async () => {
    setIsSyncing(true);
    setSyncNotice(null);
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRefresh: true })
      });
      const data = await res.json();
      await Promise.all([fetchSettingsAndLogs(), refreshSettings()]);
      window.dispatchEvent(new CustomEvent('nimepulse:refresh', { detail: data }));
      setSyncNotice(`Synced ${data.count || 0} tracked series • Cache cleared`);
    } catch (err) {
      console.error('Manual sync failed:', err);
      setSyncNotice('Sync failed — check network connection');
    } finally {
      setTimeout(() => setIsSyncing(false), 500);
      setTimeout(() => setSyncNotice(null), 3500);
    }
  };

  const handleCopyRecoveryKey = async () => {
    if (!recoveryKey) return;
    try {
      await navigator.clipboard.writeText(recoveryKey);
      setVaultCopied(true);
      setTimeout(() => setVaultCopied(false), 2000);
    } catch {
      setVaultMessage({ type: 'err', text: 'Clipboard unavailable — copy the key manually.' });
    }
  };

  const handleRotateRecoveryKey = async () => {
    setVaultBusy(true);
    setVaultMessage(null);
    try {
      const res = await fetch('/api/session/recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'rotate' })
      });
      const data = await res.json();
      if (!res.ok) {
        setVaultMessage({ type: 'err', text: data.error || 'Failed to rotate key.' });
        return;
      }
      setRecoveryKey(data.recoveryKey);
      setVaultMessage({ type: 'ok', text: 'New Sync Key issued. Older recovery keys were invalidated.' });
    } catch {
      setVaultMessage({ type: 'err', text: 'Network error rotating recovery key.' });
    } finally {
      setVaultBusy(false);
    }
  };

  const handleRestoreVault = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = restoreInput.trim();
    if (!token) return;
    setVaultBusy(true);
    setVaultMessage(null);
    try {
      const res = await fetch('/api/session/recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recoveryKey: token })
      });
      const data = await res.json();
      if (!res.ok) {
        setVaultMessage({ type: 'err', text: data.error || 'Could not restore vault.' });
        return;
      }
      setRestoreInput('');
      setRecoveryKey(data.recoveryKey || token);
      setTrackedCount(data.trackedCount ?? 0);
      await Promise.all([fetchSettingsAndLogs(), refreshSettings()]);
      window.dispatchEvent(new CustomEvent('nimepulse:refresh'));
      router.refresh();
      setVaultMessage({
        type: 'ok',
        text: `Vault linked (${data.trackedCount ?? 0} tracked titles loaded).`
      });
    } catch {
      setVaultMessage({ type: 'err', text: 'Network error verifying recovery key.' });
    } finally {
      setVaultBusy(false);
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
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono uppercase tracking-widest mb-1">
            <Sliders className="w-3.5 h-3.5" />
            <span>PREFERENCES & SYNCHRONIZATION</span>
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
            {(
              [
                { label: 'English', value: 'english', example: 'The Apothecary Diaries' },
                { label: 'Romaji (Hepburn)', value: 'romaji', example: 'Kusuriya no Hitorigoto' },
                { label: 'Native Japanese', value: 'native', example: '薬屋のひとりごと' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleUpdate({ titleLanguage: opt.value })}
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
              <Database className="w-5 h-5 text-emerald-400" />
              <div>
                <h3>Automated Release Synchronization</h3>
                <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-space font-normal mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{syncNotice || 'Schedules Up to Date'}</span>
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

        {/* 5. Account Login & Cloud Persistence */}
        <div className="glass-panel p-6 rounded-3xl border border-cyan-500/25 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-white font-syne font-bold text-base">
              <Cloud className="w-5 h-5 text-cyan-400 shrink-0" />
              <div>
                <h3>Account &amp; Cross-Device Cloud Sync</h3>
                <p className="text-xs text-slate-400 font-space font-normal mt-0.5">
                  Sign in with a username &amp; password so clearing cookies or reinstalling the app never erases your library or search history.
                </p>
              </div>
            </div>
            <span
              className={clsx(
                'inline-flex items-center gap-1.5 text-[11px] font-mono-numbers px-2.5 py-1 rounded-lg self-start border shrink-0',
                storageMode === 'cloud-kv'
                  ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                  : storageMode === 'local-disk'
                  ? 'text-cyan-300 bg-cyan-500/10 border-cyan-500/25'
                  : 'text-amber-300 bg-amber-500/10 border-amber-500/30'
              )}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {storageMode === 'cloud-kv'
                ? 'Cloud KV Sync Active'
                : storageMode === 'local-disk'
                ? 'Local Persistent Store'
                : 'Serverless Ephemeral Store'}
            </span>
          </div>

          {authUser ? (
            <div className="p-4 rounded-2xl bg-emerald-950/25 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5 text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-space font-bold text-white truncate">
                    Signed in as @{authUser.username}
                  </div>
                  <div className="text-xs text-emerald-300/85 font-space">
                    Your library ({trackedCount} tracked), preferences, and search history are linked to this account.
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
                  Currently in Guest Session
                </div>
                <p className="text-xs text-slate-400 font-space leading-relaxed">
                  Create an account or sign in to automatically merge your current watchlist and access it from any browser or phone.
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

          {storageMode === 'serverless-tmp' && (
            <p className="text-[11px] text-amber-300/90 font-space leading-relaxed bg-amber-950/30 border border-amber-500/25 rounded-xl px-3 py-2">
              Note: This serverless deployment has no external KV database configured yet, so server memory resets on cold restarts. Connect <code className="font-mono">KV_REST_API_URL</code> + <code className="font-mono">KV_REST_API_TOKEN</code> (Upstash/Vercel KV) for permanent cross-redeploy cloud sync, or keep a JSON backup in Library.
            </p>
          )}
        </div>

        {/* 6. Vault Identity & Cross-Browser Sync Key */}
        <div className="glass-panel p-6 rounded-3xl border border-white/[0.08] space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-white font-syne font-bold text-base">
              <KeyRound className="w-5 h-5 text-cyan-400" />
              <div>
                <h3>Vault Recovery &amp; Cross-Browser Sync</h3>
                <p className="text-xs text-slate-400 font-space font-normal mt-0.5">
                  Keep this private key safe to link your watchlist ({trackedCount} tracked) across browsers without creating an account.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-numbers text-cyan-300 bg-cyan-500/10 border border-cyan-500/25 px-2.5 py-1 rounded-lg self-start">
              <ShieldCheck className="w-3.5 h-3.5" />
              Private Key Only
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div
              data-testid="vault-recovery-key"
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/[0.1] text-xs sm:text-sm font-mono-numbers text-cyan-200 select-all break-all sm:truncate"
            >
              {recoveryKey || 'Generating vault key...'}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={vaultCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                onClick={handleCopyRecoveryKey}
                disabled={!recoveryKey}
              >
                {vaultCopied ? 'Copied' : 'Copy Key'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                icon={<RotateCw className={clsx('w-3.5 h-3.5', vaultBusy && 'animate-spin')} />}
                onClick={handleRotateRecoveryKey}
                disabled={vaultBusy || !recoveryKey}
              >
                Rotate
              </Button>
            </div>
          </div>

          <form onSubmit={handleRestoreVault} className="pt-3 border-t border-white/[0.06] flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={restoreInput}
              onChange={(e) => setRestoreInput(e.target.value)}
              placeholder="Paste another browser's np_vault_... Sync Key to switch library"
              aria-label="Restore Vault Sync Key"
              className="flex-1 bg-black/40 border border-white/[0.1] rounded-xl px-3.5 py-2 text-xs sm:text-sm text-white placeholder-slate-500 font-mono-numbers focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
            />
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={vaultBusy}
              disabled={!restoreInput.trim()}
            >
              Restore Vault
            </Button>
          </form>

          {vaultMessage && (
            <div
              className={clsx(
                'text-xs font-space px-3 py-2 rounded-xl border',
                vaultMessage.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/25 text-rose-300'
              )}
            >
              {vaultMessage.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
