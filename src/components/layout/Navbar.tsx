'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Compass,
  Calendar,
  Bookmark,
  Search,
  Bell,
  RefreshCw,
  Settings,
  Globe,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  UserCheck,
  LogIn
} from 'lucide-react';
import { SearchModal } from '../search/SearchModal';
import { NotificationDrawer } from '../notifications/NotificationDrawer';
import { MobileTabBar } from './MobileTabBar';
import { useAiringAlerts } from '@/hooks/useAiringAlerts';
import { getTimezoneDisplay } from '@/lib/domain/timezone';
import { clearExploreRestoreFlag, clearScheduleRestoreFlag } from '@/lib/domain/navigationContext';
import { getClientCached, setClientCached } from '@/lib/cache/clientDataCache';
import { useSettings } from '@/components/providers/SettingsProvider';
import clsx from 'clsx';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { timezone, refreshSettings, authUser, openAuthModal } = useSettings();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncToast, setSyncToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const tzDisplay = getTimezoneDisplay(timezone);

  const fetchUnread = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      const data = await res.json();
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Ignore background fetch error
    }
  }, []);

  // Monitor tracked anime and alert if airing today
  useAiringAlerts(fetchUnread);

  useEffect(() => {
    fetchUnread();

    // Global keyboard shortcut for search (Ctrl+K or Cmd+K)
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [fetchUnread]);

  const handleTriggerSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncToast(null);
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRefresh: true })
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Sync failed');
      }

      await Promise.all([fetchUnread(), refreshSettings()]);
      router.refresh();
      window.dispatchEvent(new CustomEvent('nimepulse:refresh', { detail: data }));

      const syncedCount = Number(data.count || 0);
      const changesCount = Number(data.changesCount || 0);
      const msg =
        changesCount > 0
          ? `Refreshed live feed • ${changesCount} schedule update${changesCount > 1 ? 's' : ''} detected`
          : syncedCount > 0
          ? `Refreshed live schedules & ${syncedCount} tracked series`
          : 'Live schedules & catalog refreshed';

      setSyncToast({ type: 'success', text: msg });
    } catch (err) {
      console.error('Sync failed:', err);
      setSyncToast({ type: 'error', text: 'Refresh failed — showing cached data' });
    } finally {
      setTimeout(() => setIsSyncing(false), 500);
      setTimeout(() => setSyncToast(null), 3600);
    }
  };

  const navLinks = [
    {
      label: 'Schedule',
      href: '/schedule',
      icon: <Calendar className="w-4 h-4" />,
      activeColor: 'text-cyan-300',
      activeBg: 'from-indigo-600/35 via-cyan-500/20 to-sky-500/15 border-cyan-400/45 shadow-cyan-500/15'
    },
    {
      label: 'My Library',
      href: '/library',
      icon: <Bookmark className="w-4 h-4" />,
      activeColor: 'text-rose-300',
      activeBg: 'from-violet-600/35 via-fuchsia-500/20 to-rose-500/15 border-rose-400/45 shadow-rose-500/15'
    },
    {
      label: 'Explore',
      href: '/explore',
      icon: <Compass className="w-4 h-4" />,
      activeColor: 'text-amber-300',
      activeBg: 'from-amber-500/30 via-orange-500/20 to-rose-500/15 border-amber-400/45 shadow-amber-500/15'
    }
  ];

  return (
    <>
      <header className="sticky top-2 z-40 w-full px-3 sm:px-6 max-w-7xl mx-auto">
        <div className="glass-dock rounded-2xl px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-3 sm:gap-4 transition-colors duration-200 relative overflow-hidden">
          {/* Subtle top prism hairline accent */}
          <div
            className="absolute top-0 left-6 right-6 h-[1.5px] opacity-70 pointer-events-none"
            style={{
              background: 'linear-gradient(90deg, transparent, #6366F1 20%, #06B6D4 50%, #FB7185 80%, transparent)'
            }}
          />

          {/* Logo Brand */}
          <div className="flex items-center gap-5 sm:gap-7">
            <Link
              href="/schedule"
              onClick={() => clearScheduleRestoreFlag()}
              className="flex items-center gap-3 group"
            >
              <div className="relative h-8 sm:h-9 w-auto flex items-center">
                <img
                  src="/logo-full.png"
                  alt="NimePulse Logo"
                  className="h-7 sm:h-8 w-auto object-contain drop-shadow-[0_0_14px_rgba(6,182,212,0.4)] group-hover:scale-105 transition-transform duration-200"
                />
              </div>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[9px] font-mono-numbers px-2 py-0.5 rounded-full bg-gradient-to-r from-cyan-950/90 to-indigo-950/90 text-cyan-300 border border-cyan-500/40 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                RADAR
              </span>
            </Link>

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-1.5 shrink-0">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    prefetch={true}
                    onClick={() => {
                      if (link.href === '/explore') clearExploreRestoreFlag();
                      if (link.href === '/schedule') clearScheduleRestoreFlag();
                    }}
                    className={clsx(
                      'flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-space font-medium transition-colors duration-200 border whitespace-nowrap shrink-0',
                      isActive
                        ? `bg-gradient-to-r ${link.activeBg} text-white shadow-sm`
                        : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.05]'
                    )}
                  >
                    <span className={clsx(isActive ? link.activeColor : 'text-slate-400')}>
                      {link.icon}
                    </span>
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Quick Search & Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Search Launcher Button */}
            <button
              onClick={() => setIsSearchOpen(true)}
              onMouseEnter={() => {
                if (!getClientCached('search:trending:6', 5 * 60 * 1000)) {
                  fetch('/api/anime/explore?category=trending&limit=6')
                    .then((r) => (r.ok ? r.json() : null))
                    .then((d) => {
                      if (Array.isArray(d?.results) && d.results.length > 0) {
                        setClientCached('search:trending:6', d.results);
                      }
                    })
                    .catch(() => {});
                }
              }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-cyan-500/25 hover:border-cyan-400/50 text-slate-300 hover:text-white text-xs transition-colors duration-200 cursor-pointer shadow-inner group whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-cyan-400 group-hover:scale-110 transition-transform duration-200" />
              <span className="hidden lg:inline text-slate-300 group-hover:text-white">Search anime intelligence...</span>
              <span className="inline lg:hidden text-slate-300">Search...</span>
              <kbd className="hidden sm:inline text-[9px] bg-black/60 border border-white/10 px-1.5 py-0.5 rounded text-cyan-300 font-mono-numbers">
                ⌘K
              </kbd>
            </button>

            {/* Timezone pill */}
            <Link
              href="/settings"
              title={`Active broadcast timezone: ${tzDisplay.full}. Click to configure.`}
              className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-indigo-500/25 text-slate-300 hover:text-cyan-300 text-xs font-mono-numbers transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-indigo-400" />
              <span className="truncate max-w-[130px]">{tzDisplay.city} ({tzDisplay.label})</span>
            </Link>

            {/* Manual Sync / Refresh Trigger */}
            <button
              onClick={handleTriggerSync}
              title="Refresh live schedules & sync tracked anime"
              aria-label="Refresh live schedules and sync library"
              disabled={isSyncing}
              className={clsx(
                'p-2 rounded-xl border transition-colors duration-200 cursor-pointer active:scale-95',
                isSyncing
                  ? 'bg-cyan-950/70 border-cyan-500/50 text-cyan-300'
                  : 'bg-white/[0.04] hover:bg-cyan-950/40 border-white/10 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-300'
              )}
            >
              <RefreshCw className={clsx('w-3.5 h-3.5', isSyncing && 'animate-spin text-cyan-400')} />
            </button>

            {/* Notification Bell */}
            <button
              onClick={() => setIsNotifOpen(true)}
              title="View release alerts & updates"
              aria-label="View release alerts"
              className="relative p-2 rounded-xl bg-white/[0.04] hover:bg-rose-950/40 border border-white/10 hover:border-rose-400/40 text-slate-300 hover:text-rose-300 transition-colors duration-200 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-gradient-to-r from-rose-500 to-amber-400 text-white text-[9px] font-bold flex items-center justify-center animate-pulse font-mono-numbers shadow-sm">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Account / Cloud Sync Trigger */}
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              title={authUser ? `Signed in as @${authUser.username}` : 'Sign in or create account to save progress'}
              aria-label={authUser ? `Account @${authUser.username}` : 'Sign in or create account'}
              className={clsx(
                'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-space font-semibold transition-colors duration-200 cursor-pointer shrink-0',
                authUser
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/60'
                  : 'bg-indigo-600/20 hover:bg-indigo-600/35 border-indigo-400/40 text-indigo-200 hover:text-white'
              )}
            >
              {authUser ? (
                <>
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="max-w-[90px] truncate">@{authUser.username}</span>
                </>
              ) : (
                <>
                  <LogIn className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Sign In</span>
                </>
              )}
            </button>

            {/* Settings */}
            <Link
              href="/settings"
              title="Platform Settings & Preferences"
              aria-label="Settings"
              className="p-2 rounded-xl bg-white/[0.04] hover:bg-violet-950/40 border border-white/10 hover:border-violet-400/40 text-slate-300 hover:text-violet-300 transition-colors duration-200"
            >
              <Settings className="w-3.5 h-3.5" />
            </Link>

            {/* Mobile menu toggle */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-xl bg-white/[0.04] border border-white/10 text-slate-300"
            >
              {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Sync / Refresh Feedback Toast */}
        {syncToast && (
          <div className="mt-2 flex justify-end pointer-events-none">
            <div
              role="status"
              className={clsx(
                'pointer-events-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs font-space font-medium shadow-xl animate-fade-in backdrop-blur-xl',
                syncToast.type === 'success'
                  ? 'bg-emerald-950/90 border-emerald-500/45 text-emerald-200'
                  : 'bg-rose-950/90 border-rose-500/45 text-rose-200'
              )}
            >
              {syncToast.type === 'success' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              )}
              <span>{syncToast.text}</span>
            </div>
          </div>
        )}

        {/* Mobile menu dropdown */}
        {isMobileMenuOpen && (
          <div className="md:hidden mt-2 border border-white/10 bg-[#0B0E17]/95 backdrop-blur-2xl p-3 rounded-2xl space-y-1 shadow-2xl animate-fade-in">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => {
                    if (link.href === '/explore') clearExploreRestoreFlag();
                    if (link.href === '/schedule') clearScheduleRestoreFlag();
                    setIsMobileMenuOpen(false);
                  }}
                  className={clsx(
                    'flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-space font-medium transition-colors border',
                    isActive
                      ? `bg-gradient-to-r ${link.activeBg} text-white`
                      : 'border-transparent text-slate-300 hover:bg-white/[0.05]'
                  )}
                >
                  <span className={clsx(isActive ? link.activeColor : 'text-slate-400')}>
                    {link.icon}
                  </span>
                  <span>{link.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                openAuthModal('login');
              }}
              className={clsx(
                'w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-space font-medium transition-colors border cursor-pointer',
                authUser
                  ? 'bg-emerald-950/50 border-emerald-500/35 text-emerald-200'
                  : 'bg-indigo-600/20 border-indigo-400/35 text-indigo-200 hover:bg-indigo-600/30'
              )}
            >
              {authUser ? (
                <>
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  <span>Account: @{authUser.username}</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 text-cyan-400" />
                  <span>Sign In / Save Progress</span>
                </>
              )}
            </button>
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

      {/* Mobile Native Bottom Navigation Bar */}
      <MobileTabBar onSearchOpen={() => setIsSearchOpen(true)} />
    </>
  );
}
