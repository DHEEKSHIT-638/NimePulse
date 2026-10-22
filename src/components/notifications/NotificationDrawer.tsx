'use client';

import React, { useState, useEffect } from 'react';
import { AppNotification } from '@/lib/types/schedule';
import { Bell, CheckCheck, Clock, X, AlertTriangle, Calendar } from 'lucide-react';
import clsx from 'clsx';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNotificationsChange?: () => void;
}

export function NotificationDrawer({ isOpen, onClose, onNotificationsChange }: NotificationDrawerProps) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isLoading, setIsLoading] = useState(false);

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
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen]);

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
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm animate-fade-in">
      <div
        className="w-full max-w-md bg-surface border-l border-surface-border h-full flex flex-col shadow-2xl animate-slide-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-surface-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-indigo-400" />
            <h2 className="font-semibold text-slate-100 text-base">Release Intelligence Alerts</h2>
          </div>
          <div className="flex items-center gap-2">
            {notifications.some((n) => !n.isRead) && (
              <button
                onClick={markAllRead}
                className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 px-2 py-1 rounded hover:bg-surface-elevated transition-colors cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-surface-elevated transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {isLoading && (
            <div className="text-center py-8 text-slate-500 text-sm">Loading notifications...</div>
          )}

          {!isLoading && notifications.length === 0 && (
            <div className="text-center py-16 px-4">
              <div className="w-12 h-12 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto mb-3 text-slate-500">
                <Bell className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-slate-300">All caught up!</p>
              <p className="text-xs text-slate-500 mt-1">
                You will be notified when tracked anime release new episodes, delay schedules, or announce season counts.
              </p>
            </div>
          )}

          {!isLoading &&
            notifications.map((notif) => {
              const isDelay = notif.type === 'DELAY_ANNOUNCED';
              return (
                <div
                  key={notif.id}
                  onClick={() => !notif.isRead && markSingleRead(notif.id)}
                  className={clsx(
                    'p-3.5 rounded-xl border transition-all cursor-pointer',
                    notif.isRead
                      ? 'bg-surface-elevated/40 border-surface-border text-slate-400 opacity-75'
                      : 'bg-surface-elevated border-indigo-900/60 text-slate-200 shadow-md'
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className={clsx(
                        'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5',
                        isDelay
                          ? 'bg-amber-950/60 text-amber-400 border border-amber-800/50'
                          : 'bg-indigo-950/60 text-indigo-400 border border-indigo-800/50'
                      )}
                    >
                      {isDelay ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <Calendar className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-semibold text-slate-200 truncate">
                          {notif.animeTitle}
                        </h4>
                        <span className="text-[10px] text-slate-500 shrink-0 font-mono-numbers">
                          {new Date(notif.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        {notif.message}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
