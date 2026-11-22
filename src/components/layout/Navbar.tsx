'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Compass,
  Calendar,
  Bookmark,
  Search,
  Bell,
  RefreshCw,
  Settings,
  Globe,
  Radio,
  Menu,
  X
} from 'lucide-react';
import { SearchModal } from '../search/SearchModal';
import { NotificationDrawer } from '../notifications/NotificationDrawer';
import { useAiringAlerts } from '@/hooks/useAiringAlerts';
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

  // Monitor tracked anime and alert if airing today
  useAiringAlerts(fetchUnread);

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
      <header className="sticky top-2 z-40 w-full px-3 sm:px-6 max-w-7xl mx-auto">
        <div className="glass-dock rounded-2xl px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-3 sm:gap-4 transition-all">
          {/* Logo Brand */}
          <div className="flex items-center gap-5 sm:gap-7">
            <Link href="/schedule" className="flex items-center gap-2.5 group">
              <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-cyan-400 p-[1px] shadow-lg shadow-indigo-600/30 group-hover:scale-105 transition-all">
                <div className="w-full h-full bg-[#090C15] rounded-[11px] flex items-center justify-center">
                  <div className="relative flex items-center justify-center">
                    <Radio className="w-4 h-4 text-cyan-400 group-hover:rotate-12 transition-transform duration-300" />
                    <span className="absolute -top-1 -right-1 w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
                  </div>
                </div>
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="font-syne font-extrabold text-base tracking-tight text-white flex items-center">
                    CHRONO<span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-indigo-400">ANIME</span>
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1 text-[9px] font-mono-numbers px-1.5 py-0.5 rounded-full bg-cyan-950/70 text-cyan-300 border border-cyan-800/60">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                    RADAR
                  </span>
                </div>
                <span className="text-[9px] text-slate-400 font-mono-numbers tracking-widest uppercase">
                  新東京・天体時計
                </span>
              </div>
            </Link>

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-1.5">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={clsx(
                      'flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-space font-medium transition-all duration-200',
                      isActive
                        ? 'bg-gradient-to-r from-indigo-600/25 to-cyan-500/15 text-white border border-indigo-500/40 shadow-sm shadow-indigo-500/10'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                    )}
                  >
                    <span className={clsx(isActive ? 'text-cyan-400' : 'text-slate-400')}>
                      {link.icon}
                    </span>
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Quick Search & Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Search Launcher Button */}
            <button
              onClick={() => setIsSearchOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-white text-xs transition-all cursor-pointer shadow-inner group"
            >
              <Search className="w-3.5 h-3.5 text-cyan-400 group-hover:scale-110 transition-transform" />
              <span className="hidden lg:inline text-slate-400 group-hover:text-slate-200">Search anime intelligence...</span>
              <span className="inline lg:hidden text-slate-400">Search...</span>
              <kbd className="hidden sm:inline text-[9px] bg-black/60 border border-white/10 px-1.5 py-0.5 rounded text-slate-400 font-mono-numbers">
                ⌘K
              </kbd>
            </button>

            {/* Timezone pill */}
            <Link
              href="/settings"
              title={`Current active timezone: ${currentTimezone}. Click to configure.`}
              className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-cyan-300 text-xs font-mono-numbers transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              <span className="truncate max-w-[100px]">{currentTimezone.split('/').pop()?.replace('_', ' ')}</span>
            </Link>

            {/* Manual Sync Trigger */}
            <button
              onClick={handleTriggerSync}
              title="Sync release schedules with upstream providers"
              disabled={isSyncing}
              className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-cyan-300 transition-all cursor-pointer"
            >
              <RefreshCw className={clsx('w-3.5 h-3.5', isSyncing && 'animate-spin text-cyan-400')} />
            </button>

            {/* Notification Bell */}
            <button
              onClick={() => setIsNotifOpen(true)}
              title="View release alerts & updates"
              className="relative p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-cyan-300 transition-all cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-cyan-400 text-black text-[9px] font-bold flex items-center justify-center animate-pulse font-mono-numbers">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Settings */}
            <Link
              href="/settings"
              title="Platform Settings & Preferences"
              className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-cyan-300 transition-all"
            >
              <Settings className="w-3.5 h-3.5" />
            </Link>

            {/* Mobile menu toggle */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="md:hidden p-2 rounded-xl bg-white/[0.04] border border-white/10 text-slate-300"
            >
              {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile menu dropdown */}
        {isMobileMenuOpen && (
          <div className="md:hidden mt-2 border border-white/10 bg-[#0B0E17]/95 backdrop-blur-2xl p-3 rounded-2xl space-y-1 shadow-2xl animate-fade-in">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={clsx(
                    'flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-space font-medium transition-colors',
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600/30 to-cyan-500/20 text-white border border-indigo-500/40'
                      : 'text-slate-300 hover:bg-white/[0.05]'
                  )}
                >
                  <span className={clsx(isActive ? 'text-cyan-400' : 'text-slate-400')}>
                    {link.icon}
                  </span>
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
