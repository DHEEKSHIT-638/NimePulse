'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Sparkles, RefreshCw, X, ArrowUpRight } from 'lucide-react';
import type { AppReleaseInfo } from '@/lib/version';

const SEEN_VERSION_STORAGE_KEY = 'nimepulse:known_version_code';
const SNOOZE_SESSION_KEY = 'nimepulse:snoozed_version_code';

export function AppUpdatePrompt() {
  const [updateInfo, setUpdateInfo] = useState<AppReleaseInfo | null>(null);
  const [swWaiting, setSwWaiting] = useState<ServiceWorker | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  const checkForUpdates = useCallback(async () => {
    if (typeof window === 'undefined') return;
    try {
      const res = await fetch('/api/version', { cache: 'no-store' });
      if (!res.ok) return;
      const latest: AppReleaseInfo = await res.json();

      const rawSeen = localStorage.getItem(SEEN_VERSION_STORAGE_KEY);
      const snoozed = sessionStorage.getItem(SNOOZE_SESSION_KEY);

      // First visit: record baseline unless an older version or waiting SW triggered an update
      if (rawSeen === null) {
        const hasLegacySession =
          localStorage.getItem('nimepulse_pwa_dismissed') !== null ||
          localStorage.getItem('nimepulse:recent_searches') !== null;

        if (!hasLegacySession) {
          localStorage.setItem(SEEN_VERSION_STORAGE_KEY, String(latest.versionCode));
          return;
        }
      }

      const seenCode = rawSeen ? Number(rawSeen) : 0;
      const isNewer = Number.isFinite(seenCode) && latest.versionCode > seenCode;
      const isSnoozed = snoozed === String(latest.versionCode);

      if (isNewer && !isSnoozed) {
        setUpdateInfo(latest);
      }
    } catch {
      // Offline or transient check error: skip quietly
    }
  }, []);

  useEffect(() => {
    checkForUpdates();

    // Also listen for newly installed Service Worker waiting to activate
    const handleSwUpdate = async () => {
      if (!('serviceWorker' in navigator)) return;
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return;

      if (reg.waiting) {
        setSwWaiting(reg.waiting);
        checkForUpdates();
      }

      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            setSwWaiting(installing);
            sessionStorage.removeItem(SNOOZE_SESSION_KEY);
            checkForUpdates();
          }
        });
      });
    };

    handleSwUpdate();

    const onVisibility = () => {
      if (!document.hidden) {
        checkForUpdates();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [checkForUpdates]);

  const handleUpdateNow = async () => {
    if (!updateInfo) return;
    setIsApplying(true);

    localStorage.setItem(SEEN_VERSION_STORAGE_KEY, String(updateInfo.versionCode));
    sessionStorage.removeItem(SNOOZE_SESSION_KEY);

    if (swWaiting) {
      swWaiting.postMessage({ type: 'SKIP_WAITING' });
    }

    if (updateInfo.apkDownloadUrl && /Android/i.test(navigator.userAgent)) {
      window.open(updateInfo.apkDownloadUrl, '_blank', 'noopener,noreferrer');
    }

    window.location.reload();
  };

  const handleUpdateLater = () => {
    if (!updateInfo) return;
    sessionStorage.setItem(SNOOZE_SESSION_KEY, String(updateInfo.versionCode));
    setUpdateInfo(null);
  };

  if (!updateInfo) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="app-update-prompt"
      className="fixed bottom-20 md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:w-[390px] z-[65] rounded-2xl bg-[#0B1020]/95 border border-cyan-500/35 shadow-2xl shadow-cyan-950/50 overflow-hidden animate-fade-in"
    >
      <div
        className="h-[3px] w-full"
        style={{ background: 'linear-gradient(90deg, #6366F1, #06B6D4, #10B981)' }}
      />
      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="text-xs sm:text-sm font-syne font-bold text-white truncate">
                  Update Ready
                </h4>
                <span className="text-[10px] font-mono-numbers px-1.5 py-0.5 rounded-md bg-cyan-950/80 text-cyan-300 border border-cyan-500/30 shrink-0">
                  v{updateInfo.version}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 font-space truncate">
                {updateInfo.title}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Remind me later"
            onClick={handleUpdateLater}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="space-y-1 pl-1">
          {updateInfo.highlights.slice(0, 3).map((item, idx) => (
            <li
              key={idx}
              className="text-[11px] text-slate-300 font-space leading-snug flex items-start gap-2"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-1.5 shrink-0" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleUpdateLater}
            className="px-3 py-1.5 rounded-xl text-xs font-space font-medium text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition-colors cursor-pointer"
          >
            Later
          </button>
          <button
            type="button"
            onClick={handleUpdateNow}
            disabled={isApplying}
            className="px-3.5 py-1.5 rounded-xl text-xs font-space font-semibold text-white bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 shadow-md shadow-cyan-950/40 flex items-center gap-1.5 transition-all cursor-pointer"
          >
            {updateInfo.apkDownloadUrl ? (
              <ArrowUpRight className="w-3.5 h-3.5" />
            ) : (
              <RefreshCw className={`w-3.5 h-3.5 ${isApplying ? 'animate-spin' : ''}`} />
            )}
            <span>{isApplying ? 'Updating...' : 'Update Now'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
