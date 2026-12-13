'use client';

import React, { useState, useEffect } from 'react';
import { AppNotification } from '@/lib/types/schedule';
import { Bell, CheckCheck, X, AlertTriangle, Calendar, Radio, BellRing, ShieldCheck } from 'lucide-react';
import { useAccessibleModal } from '@/lib/hooks/useAccessibleModal';
import clsx from 'clsx';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNotificationsChange?: () => void;
}

export function NotificationDrawer({ isOpen, onClose, onNotificationsChange }: NotificationDrawerProps) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [, setIsLoading] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermission | 'unsupported'>('default');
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
    }
  }, [isOpen]);

  const requestDesktopPermission = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const result = await Notification.requestPermission();
      setPermissionStatus(result);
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
          <div className="flex items-center gap-2">
            {notifications.some((n) => !n.isRead) && (
              <button
                onClick={markAllRead}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-space flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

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
          <div className="px-4 pt-3 flex items-center gap-1.5 text-[11px] font-space text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {isInstalledApp
                ? 'Notifications enabled for upcoming episodes'
                : 'Web notifications enabled for upcoming episodes'}
            </span>
          </div>
        )}

        {/* Content list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {notifications.length === 0 ? (
            <div className="text-center py-24 text-slate-500 font-space space-y-2">
              <Bell className="w-8 h-8 text-cyan-400/40 mx-auto" />
              <p className="text-sm font-semibold text-slate-300">No Notifications</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Alerts will appear here when tracked anime episodes are broadcasting or when upstream schedule changes occur.
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => !n.isRead && markSingleRead(n.id)}
                className={clsx(
                  'p-3.5 rounded-2xl border transition-all cursor-pointer relative',
                  n.isRead
                    ? 'bg-white/[0.02] border-white/[0.06] text-slate-400 opacity-75'
                    : 'bg-white/[0.05] border-cyan-500/40 text-slate-100 shadow-md shadow-cyan-950/20'
                )}
              >
                {!n.isRead && (
                  <span className="absolute top-3 right-3 w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                )}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-black/40 border border-white/10 shrink-0 mt-0.5">
                    {n.type === 'DELAY_ANNOUNCED' || n.type === 'STATUS_CHANGE' ? (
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
                    <span className="text-[10px] text-slate-500 font-mono-numbers block pt-1">
                      {new Date(n.createdAt).toLocaleDateString()} • {new Date(n.createdAt).toLocaleTimeString()}
                    </span>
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
