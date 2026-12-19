'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { AppNotification } from '@/lib/types/schedule';
import { Bell, CheckCheck, CheckCircle2, X, AlertTriangle, Calendar, Radio, BellRing, ShieldCheck, ArrowRight, Trash2 } from 'lucide-react';
import { getPushSupportStatus, subscribeToBackgroundPush } from '@/lib/push/clientPush';
import { useAccessibleModal } from '@/lib/hooks/useAccessibleModal';
import clsx from 'clsx';

type NotificationFilter = 'ALL' | 'AIRING' | 'FINISHED' | 'DELAYS';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNotificationsChange?: () => void;
}

export function NotificationDrawer({ isOpen, onClose, onNotificationsChange }: NotificationDrawerProps) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [, setIsLoading] = useState(false);
  const [activeFilter, setActiveFilter] = useState<NotificationFilter>('ALL');
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermission | 'unsupported'>('default');
  const [pushState, setPushState] = useState<{ serverEnabled: boolean; subscribed: boolean }>({
    serverEnabled: false,
    subscribed: false
  });
  const [isInstalledApp, setIsInstalledApp] = useState(false);
  const drawerRef = useAccessibleModal(isOpen, onClose);

  const fetchNotifications = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/notifications');
      const data = await res.json();
      setNotifications(data.notifications || []);
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const standaloneMatch =
        window.matchMedia?.('(display-mode: standalone)')?.matches ||
        Boolean((window.navigator as { standalone?: boolean }).standalone) ||
        document.referrer.startsWith('android-app://');
      setIsInstalledApp(Boolean(standaloneMatch));

      if ('Notification' in window) {
        setPermissionStatus(Notification.permission);
      } else {
        setPermissionStatus('unsupported');
      }
    }

    if (isOpen) {
      fetchNotifications();
      void getPushSupportStatus().then((status) => {
        setPushState({ serverEnabled: status.serverEnabled, subscribed: status.subscribed });
      });
    }
  }, [isOpen]);

  const requestDesktopPermission = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const result = await Notification.requestPermission();
      setPermissionStatus(result);
      if (result === 'granted') {
        const ok = await subscribeToBackgroundPush();
        if (ok) {
          setPushState((prev) => ({ ...prev, subscribed: true }));
        }
      }
    }
  };

  const markAllRead = async () => {
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAll: true })
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      onNotificationsChange?.();
    } catch (err) {
      console.error('Failed to mark all read:', err);
    }
  };

  const markSingleRead = async (id: string) => {
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      onNotificationsChange?.();
    } catch (err) {
      console.error('Failed to mark read:', err);
    }
  };

  const deleteSingle = async (id: string) => {
    try {
      await fetch(`/api/notifications?id=${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      onNotificationsChange?.();
    } catch (err) {
      console.error('Failed to delete notification:', err);
    }
  };

  const clearRead = async () => {
    try {
      await fetch('/api/notifications?clearRead=true', {
        method: 'DELETE'
      });
      setNotifications((prev) => prev.filter((n) => !n.isRead));
      onNotificationsChange?.();
    } catch (err) {
      console.error('Failed to clear read notifications:', err);
    }
  };

  const filteredNotifications = notifications.filter((n) => {
    if (activeFilter === 'AIRING') return n.type === 'EPISODE_AIRING';
    if (activeFilter === 'FINISHED') return n.type === 'SERIES_FINISHED';
    if (activeFilter === 'DELAYS') {
      return n.type === 'DELAY_ANNOUNCED' || n.type === 'SCHEDULE_CHANGE' || n.type === 'STATUS_CHANGE';
    }
    return true;
  });

  const hasRead = notifications.some((n) => n.isRead);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-md animate-fade-in"
    >
      <div
        ref={drawerRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="notifications-drawer-title"
        className="w-full max-w-md bg-[#090C16] border-l border-white/10 h-full flex flex-col shadow-2xl relative z-10 focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between bg-black/30">
          <div className="flex items-center gap-2.5">
            <Radio className="w-4 h-4 text-cyan-400 animate-pulse" />
            <h2 id="notifications-drawer-title" className="font-syne font-bold text-white text-base">
              Release Intelligence Alerts
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            {notifications.some((n) => !n.isRead) && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-space flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mark all read</span>
              </button>
            )}
            {hasRead && (
              <button
                type="button"
                onClick={clearRead}
                title="Clear read notifications"
                aria-label="Clear read notifications"
                className="text-xs text-slate-400 hover:text-rose-300 font-space flex items-center gap-1 px-2 py-1 rounded-xl bg-white/[0.04] hover:bg-rose-950/40 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Category Filter Chips */}
        {notifications.length > 0 && (
          <div className="px-4 pt-3 flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { label: 'All', value: 'ALL' },
                { label: 'Airing', value: 'AIRING' },
                { label: 'Finished', value: 'FINISHED' },
                { label: 'Delays', value: 'DELAYS' }
              ] as const
            ).map((chip) => (
              <button
                key={chip.value}
                type="button"
                onClick={() => setActiveFilter(chip.value)}
                className={clsx(
                  'px-2.5 py-1 rounded-lg text-[11px] font-space font-semibold whitespace-nowrap border transition-colors cursor-pointer',
                  activeFilter === chip.value
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                    : 'bg-white/[0.03] text-slate-400 border-white/[0.07] hover:text-white hover:bg-white/[0.06]'
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        {/* Web / App Notification Banner */}
        {permissionStatus === 'default' && (
          <div className="p-3 mx-4 mt-3 rounded-2xl bg-gradient-to-r from-indigo-950/60 to-cyan-950/40 border border-cyan-500/30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-200 font-space">
              <BellRing className="w-4 h-4 text-cyan-400 shrink-0 animate-bounce" />
              <span>
                {isInstalledApp
                  ? 'Enable notifications for airing episodes'
                  : 'Enable web notifications for airing episodes'}
              </span>
            </div>
            <button
              onClick={requestDesktopPermission}
              className="px-2.5 py-1 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-[11px] font-bold font-space shrink-0 transition-colors cursor-pointer"
            >
              Enable
            </button>
          </div>
        )}

        {permissionStatus === 'granted' && (
          <div className="px-4 pt-3 flex items-center justify-between gap-2 text-[11px] font-space text-emerald-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">
                {pushState.subscribed
                  ? 'Background push active (works when closed)'
                  : isInstalledApp
                  ? 'Notifications enabled for upcoming episodes'
                  : 'Web notifications enabled for upcoming episodes'}
              </span>
            </div>
            {pushState.serverEnabled && !pushState.subscribed && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await subscribeToBackgroundPush();
                  if (ok) setPushState((prev) => ({ ...prev, subscribed: true }));
                }}
                className="px-2 py-0.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-[10px] font-semibold shrink-0 cursor-pointer"
              >
                Enable Push
              </button>
            )}
          </div>
        )}

        {/* Content list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {filteredNotifications.length === 0 ? (
            <div className="text-center py-24 text-slate-500 font-space space-y-2">
              <Bell className="w-8 h-8 text-cyan-400/40 mx-auto" />
              <p className="text-sm font-semibold text-slate-300">
                {notifications.length === 0 ? 'No Notifications' : 'No Matching Notifications'}
              </p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                {notifications.length === 0
                  ? 'Alerts will appear here when tracked anime episodes are broadcasting, finish airing, or change schedule.'
                  : 'Try switching back to the All filter to view your other alerts.'}
              </p>
            </div>
          ) : (
            filteredNotifications.map((n) => (
              <div
                key={n.id}
                onClick={() => !n.isRead && markSingleRead(n.id)}
                className={clsx(
                  'p-3.5 rounded-2xl border transition-all cursor-pointer relative group',
                  n.isRead
                    ? 'bg-white/[0.02] border-white/[0.06] text-slate-400 opacity-75'
                    : n.type === 'SERIES_FINISHED'
                    ? 'bg-emerald-950/35 border-emerald-500/45 text-slate-100 shadow-md shadow-emerald-950/25'
                    : 'bg-white/[0.05] border-cyan-500/40 text-slate-100 shadow-md shadow-cyan-950/20'
                )}
              >
                {!n.isRead && (
                  <span
                    className={clsx(
                      'absolute top-3 right-3 w-2 h-2 rounded-full animate-ping',
                      n.type === 'SERIES_FINISHED' ? 'bg-emerald-400' : 'bg-cyan-400'
                    )}
                  />
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void deleteSingle(n.id);
                  }}
                  aria-label="Delete notification"
                  title="Delete notification"
                  className="absolute bottom-2.5 right-2.5 p-1 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
                <div className="flex items-start gap-3 pr-5">
                  <div className="p-2 rounded-xl bg-black/40 border border-white/10 shrink-0 mt-0.5">
                    {n.type === 'SERIES_FINISHED' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : n.type === 'DELAY_ANNOUNCED' || n.type === 'STATUS_CHANGE' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Calendar className="w-4 h-4 text-cyan-400" />
                    )}
                  </div>
                  <div className="space-y-1 min-w-0 flex-1">
                    <h4 className="font-space font-bold text-xs sm:text-sm text-white">
                      {n.title}
                    </h4>
                    <p className="text-xs text-slate-300 font-space leading-relaxed">
                      {n.message}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                      <span className="text-[10px] text-slate-500 font-mono-numbers">
                        {new Date(n.createdAt).toLocaleDateString()} • {new Date(n.createdAt).toLocaleTimeString()}
                      </span>
                      {n.type === 'SERIES_FINISHED' && (
                        <Link
                          href="/library?tab=FULLY_AIRED"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!n.isRead) void markSingleRead(n.id);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 text-[10px] font-space font-semibold text-emerald-300 hover:text-emerald-200 transition-colors shrink-0"
                        >
                          <span>View Finished</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
