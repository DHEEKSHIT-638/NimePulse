'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Clock,
  Calendar,
  Bookmark,
  Compass,
  Search,
  Bell,
  RefreshCw,
  Settings,
  Globe,
  Menu,
  X
} from 'lucide-react';
import { SearchModal } from '../search/SearchModal';
import { NotificationDrawer } from '../notifications/NotificationDrawer';
import clsx from 'clsx';

export function Navbar() {
  const pathname = usePathname();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [currentTimezone, setCurrentTimezone] = useState('UTC');

  const fetchUnread = async () => {
    try {
      const res = await fetch('/api/notifications');
      const data = await res.json();
      setUnreadCount(data.unreadCount || 0);
    } catch (err) {
      // Ignore background fetch error
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (data.settings?.preferredTimezone) {
        setCurrentTimezone(data.settings.preferredTimezone);
      }
    } catch (err) {
      // Ignore
    }
  };

  useEffect(() => {
    fetchUnread();
    fetchSettings();

    // Global keyboard shortcut for search (Ctrl+K or Cmd+K)
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleTriggerSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      await fetch('/api/sync', { method: 'POST' });
      await fetchUnread();
    } catch (err) {
      console.error('Sync failed:', err);
    } finally {
      setTimeout(() => setIsSyncing(false), 800);
    }
  };

  const navLinks = [
    { label: 'Schedule', href: '/schedule', icon: <Calendar className="w-4 h-4" /> },
    { label: 'My Library', href: '/library', icon: <Bookmark className="w-4 h-4" /> },
    { label: 'Explore', href: '/explore', icon: <Compass className="w-4 h-4" /> }
  ];

  return (
    <>
      <header className="sticky top-0 z-40 w-full glass-panel border-b border-surface-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Logo Brand */}
          <div className="flex items-center gap-6">
            <Link href="/schedule" className="flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-600/30 group-hover:scale-105 transition-transform">
                <Clock className="w-5 h-5 text-white" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-base tracking-tight text-white flex items-center gap-1.5">
                  Chrono<span className="text-cyan-400">Anime</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-950/80 text-indigo-400 border border-indigo-800/50 font-mono-numbers">
                    LIVE
                  </span>
                </span>
                <span className="text-[10px] text-slate-400 font-mono-numbers -mt-0.5">
                  Release Intelligence
                </span>
              </div>
            </Link>

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-1 ml-4">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={clsx(
                      'flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-surface-elevated text-indigo-400 border border-surface-border'
                        : 'text-slate-300 hover:text-slate-100 hover:bg-surface-elevated/50'
                    )}
                  >
                    {link.icon}
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Quick Search & Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Search Launcher Button */}
            <button
              onClick={() => setIsSearchOpen(true)}
              className="flex items-center gap-2 sm:gap-3 px-3 py-1.5 rounded-xl bg-surface-elevated hover:bg-surface-highlight border border-surface-border text-slate-400 hover:text-slate-200 text-xs sm:text-sm transition-all cursor-pointer shadow-inner"
            >
              <Search className="w-4 h-4 text-indigo-400" />
              <span className="hidden sm:inline">Search anime...</span>
              <kbd className="hidden sm:inline text-[10px] bg-slate-900 border border-slate-700/80 px-1.5 py-0.5 rounded text-slate-400 font-mono-numbers">
                ⌘K
              </kbd>
            </button>

            {/* Timezone pill */}
            <Link
              href="/settings"
              title={`Current active timezone: ${currentTimezone}. Click to configure.`}
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-elevated border border-surface-border text-slate-400 hover:text-slate-200 text-xs font-mono-numbers transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              <span className="truncate max-w-[110px]">{currentTimezone.split('/').pop()?.replace('_', ' ')}</span>
            </Link>

            {/* Manual Sync Trigger */}
            <button
              onClick={handleTriggerSync}
              title="Sync release schedules with upstream providers"
              disabled={isSyncing}
              className="p-2 rounded-xl bg-surface-elevated hover:bg-surface-highlight border border-surface-border text-slate-300 hover:text-indigo-300 transition-colors cursor-pointer"
            >
              <RefreshCw className={clsx('w-4 h-4', isSyncing && 'animate-spin text-cyan-400')} />
            </button>

            {/* Notification Bell */}
            <button
              onClick={() => setIsNotifOpen(true)}
              title="View release alerts & updates"
              className="relative p-2 rounded-xl bg-surface-elevated hover:bg-surface-highlight border border-surface-border text-slate-300 hover:text-indigo-300 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-cyan-500 text-black text-[10px] font-bold flex items-center justify-center animate-pulse font-mono-numbers">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Settings */}
            <Link
              href="/settings"
              title="Platform Settings & Preferences"
              className="p-2 rounded-xl bg-surface-elevated hover:bg-surface-highlight border border-surface-border text-slate-300 hover:text-indigo-300 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </Link>

            {/* Mobile menu toggle */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="md:hidden p-2 rounded-xl bg-surface-elevated border border-surface-border text-slate-300"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu dropdown */}
        {isMobileMenuOpen && (
          <div className="md:hidden border-t border-surface-border bg-surface p-4 space-y-2 animate-fade-in">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={clsx(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-surface-elevated text-indigo-400 border border-surface-border'
                      : 'text-slate-300 hover:bg-surface-elevated'
                  )}
                >
                  {link.icon}
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </header>

      {/* Global Modals */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onAddedToLibrary={() => {
          fetchUnread();
        }}
      />

      <NotificationDrawer
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
        onNotificationsChange={() => fetchUnread()}
      />
    </>
  );
}
