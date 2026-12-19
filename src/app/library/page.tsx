'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { UserTrackingRecord, UserTrackingStatus } from '@/lib/types/library';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { CountdownClock } from '@/components/ui/CountdownClock';
import { CertaintyPill } from '@/components/ui/CertaintyPill';
import { AnimeImage } from '@/components/ui/AnimeImage';
import { TruncatedTitle } from '@/components/ui/TruncatedTitle';
import { RelationsTriggerButton } from '@/components/anime/RelationsModal';
import { EditTrackModal } from '@/components/library/EditTrackModal';
import { ImportExportModal } from '@/components/library/ImportExportModal';
import { ShareLibraryModal } from '@/components/library/ShareLibraryModal';
import { useSettings } from '@/components/providers/SettingsProvider';
import { resolveDisplayTitle, resolveSubtitle } from '@/lib/domain/titleResolver';
import { findUpcomingSequel, reconcileAnimeAiringState, isAnimeCompletelyAired } from '@/lib/domain/airingStatus';
import { matchesFuzzyAnimeFilter } from '@/lib/domain/searchMatcher';
import {
  mergeAndHealLibrary,
  readClientLibrary,
  upsertClientTrack
} from '@/lib/storage/clientVault';
import {
  Bookmark,
  Plus,
  Edit2,
  Download,
  Share2,
  Search,
  ArrowUpDown,
  Star,
  CheckCircle2,
  Tv,
  Sparkles,
  Radio,
  Cloud,
  LogIn,
  Archive,
  CalendarPlus,
  Check,
  ArrowUpRight
} from 'lucide-react';
import clsx from 'clsx';

type LibraryFilterTab = UserTrackingStatus | 'ALL' | 'FULLY_AIRED';

export default function LibraryPage() {
  const { titleLanguage, authUser, shareId: contextShareId, openAuthModal } = useSettings();
  const [library, setLibrary] = useState<UserTrackingRecord[]>([]);
  const [activeTab, setActiveTab] = useState<LibraryFilterTab>('ALL');
  const [searchFilter, setSearchFilter] = useState('');
  const [sortBy, setSortBy] = useState<'nextAiring' | 'title' | 'progress' | 'score'>('nextAiring');
  const [selectedRecord, setSelectedRecord] = useState<UserTrackingRecord | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareId, setShareId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [completedToast, setCompletedToast] = useState<UserTrackingRecord | null>(null);

  const fetchLibrary = useCallback(async () => {
    const localSnapshot = readClientLibrary();
    if (localSnapshot.length > 0) {
      setLibrary(localSnapshot);
      setIsLoading(false);
    }

    try {
      const res = await fetch('/api/library', { cache: 'no-store' });
      const data = await res.json();
      const serverRecords: UserTrackingRecord[] = data.library || [];
      const { merged, missingOnServer } = mergeAndHealLibrary(serverRecords);
      setLibrary(merged);
      if (data.shareId) setShareId(data.shareId);

      // Re-seed serverless /tmp container cleanly if cold start cleared server records
      if (missingOnServer.length > 0) {
        Promise.allSettled(
          missingOnServer.slice(0, 25).map((rec) =>
            fetch('/api/library', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                animeId: rec.animeId,
                status: rec.status,
                episodesWatched: rec.episodesWatched,
                score: rec.userScore,
                notes: rec.notes
              })
            })
          )
        );
      }
    } catch (err) {
      console.error('Failed to load library:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const allowed: LibraryFilterTab[] = [
      'ALL',
      'WATCHING',
      'FULLY_AIRED',
      'COMPLETED',
      'PLANNING',
      'ON_HOLD',
      'DROPPED'
    ];
    if (tabParam && allowed.includes(tabParam as LibraryFilterTab)) {
      setActiveTab(tabParam as LibraryFilterTab);
    }
  }, []);

  useEffect(() => {
    fetchLibrary();
  }, [fetchLibrary]);

  useEffect(() => {
    const onRefresh = () => fetchLibrary();
    const onVaultChange = () => {
      const updated = readClientLibrary();
      setLibrary(updated);
    };
    window.addEventListener('nimepulse:refresh', onRefresh);
    window.addEventListener('nimepulse:library-changed', onVaultChange);
    return () => {
      window.removeEventListener('nimepulse:refresh', onRefresh);
      window.removeEventListener('nimepulse:library-changed', onVaultChange);
    };
  }, [fetchLibrary]);

  // Quick increment +1 episode (trusts PATCH response directly without full library re-fetch)
  const handleQuickIncrement = async (record: UserTrackingRecord, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const nextCount = record.episodesWatched + 1;
    const optimistic: UserTrackingRecord = {
      ...record,
      episodesWatched: nextCount,
      updatedAt: new Date().toISOString()
    };
    upsertClientTrack(optimistic, record.anime);
    setLibrary((prev) => prev.map((r) => (r.animeId === record.animeId ? optimistic : r)));

    try {
      const res = await fetch(`/api/library/${encodeURIComponent(record.animeId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ episodesWatched: nextCount })
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.record) {
          const updatedRec: UserTrackingRecord = {
            ...data.record,
            anime: data.record.anime || record.anime
          };
          upsertClientTrack(updatedRec, record.anime);
          setLibrary((prev) => prev.map((r) => (r.animeId === record.animeId ? updatedRec : r)));
          if (record.status !== 'COMPLETED' && updatedRec.status === 'COMPLETED') {
            setCompletedToast(updatedRec);
            setTimeout(() => {
              setCompletedToast((curr) => (curr?.animeId === updatedRec.animeId ? null : curr));
            }, 6000);
          }
          return;
        }
      }
      fetchLibrary();
    } catch (err) {
      console.error('Failed to increment episode:', err);
      fetchLibrary();
    }
  };

  // One-click Mark Completed for finished-airing series
  const handleMarkCompleted = async (record: UserTrackingRecord, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const targetEpisodes = record.anime?.episodesAnnounced
      ? Math.max(record.episodesWatched, record.anime.episodesAnnounced)
      : record.episodesWatched;
    const nowIso = new Date().toISOString();
    const optimistic: UserTrackingRecord = {
      ...record,
      status: 'COMPLETED',
      episodesWatched: targetEpisodes,
      completedAt: nowIso,
      updatedAt: nowIso
    };
    upsertClientTrack(optimistic, record.anime);
    setLibrary((prev) => prev.map((r) => (r.animeId === record.animeId ? optimistic : r)));

    try {
      const res = await fetch(`/api/library/${encodeURIComponent(record.animeId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'COMPLETED',
          episodesWatched: targetEpisodes
        })
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.record) {
          const updatedRec: UserTrackingRecord = {
            ...data.record,
            anime: data.record.anime || record.anime
          };
          upsertClientTrack(updatedRec, record.anime);
          setLibrary((prev) => prev.map((r) => (r.animeId === record.animeId ? updatedRec : r)));
          setCompletedToast(updatedRec);
          setTimeout(() => {
            setCompletedToast((curr) => (curr?.animeId === updatedRec.animeId ? null : curr));
          }, 6000);
          return;
        }
      }
      fetchLibrary();
    } catch (err) {
      console.error('Failed to mark series completed:', err);
      fetchLibrary();
    }
  };

  // Status metrics
  const totalTracked = library.length;
  const watchingCount = library.filter((r) => r.status === 'WATCHING').length;
  const fullyAiredCount = library.filter((r) => isAnimeCompletelyAired(r.anime)).length;
  const completedCount = library.filter((r) => r.status === 'COMPLETED').length;
  const totalEpisodesWatched = library.reduce((acc, r) => acc + r.episodesWatched, 0);

  // Filtered & sorted
  const filtered = library.filter((r) => {
    if (activeTab === 'FULLY_AIRED') {
      if (!isAnimeCompletelyAired(r.anime)) return false;
    } else if (activeTab !== 'ALL' && r.status !== activeTab) {
      return false;
    }
    if (searchFilter.trim() && r.anime) {
      return matchesFuzzyAnimeFilter(r.anime, searchFilter);
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sortBy === 'nextAiring') {
      const timeA = a.anime?.nextEpisode?.airingAtUnix || Number.MAX_SAFE_INTEGER;
      const timeB = b.anime?.nextEpisode?.airingAtUnix || Number.MAX_SAFE_INTEGER;
      if (timeA !== timeB) return timeA - timeB;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    }
    if (sortBy === 'title') {
      const titleA = a.anime ? resolveDisplayTitle(a.anime, titleLanguage) : '';
      const titleB = b.anime ? resolveDisplayTitle(b.anime, titleLanguage) : '';
      return titleA.localeCompare(titleB);
    }
    if (sortBy === 'score') {
      return (b.userScore || 0) - (a.userScore || 0);
    }
    if (sortBy === 'progress') {
      const percentA = a.anime?.episodesAnnounced ? a.episodesWatched / a.anime.episodesAnnounced : 0;
      const percentB = b.anime?.episodesAnnounced ? b.episodesWatched / b.anime.episodesAnnounced : 0;
      return percentB - percentA;
    }
    return 0;
  });

  const tabs: { label: string; value: LibraryFilterTab; count: number; accent?: 'emerald' }[] = [
    { label: 'All Series', value: 'ALL', count: totalTracked },
    { label: 'Watching', value: 'WATCHING', count: watchingCount },
    { label: 'Finished Airing', value: 'FULLY_AIRED', count: fullyAiredCount, accent: 'emerald' },
    { label: 'Completed', value: 'COMPLETED', count: completedCount },
    { label: 'Planning', value: 'PLANNING', count: library.filter((r) => r.status === 'PLANNING').length },
    { label: 'On Hold', value: 'ON_HOLD', count: library.filter((r) => r.status === 'ON_HOLD').length },
    { label: 'Dropped', value: 'DROPPED', count: library.filter((r) => r.status === 'DROPPED').length }
  ];

  return (
    <div className="space-y-8">
      {/* Page Title & Backup Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div className="flex items-center gap-2 text-rose-300 text-xs font-mono uppercase tracking-widest mb-1">
            <Bookmark className="w-3.5 h-3.5 text-rose-400" />
            <span>PERSONAL WATCHLIST</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-syne font-extrabold tracking-tight text-white flex items-center gap-3">
            <span>Personal Anime Archives</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 font-space">
            Track your watching progress, personal ratings, and live broadcast countdowns with local persistence.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2 self-start sm:self-auto">
          <button
            onClick={() => setIsShareModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-cyan-600 to-rose-500 hover:from-indigo-500 hover:via-cyan-500 hover:to-rose-400 text-white text-xs font-space font-semibold transition-colors cursor-pointer shadow-md shadow-indigo-600/20 active:scale-[0.98]"
          >
            <Share2 className="w-4 h-4" />
            <span>Share Library</span>
          </button>

          <a
            href="/api/schedule/ics?trackedOnly=true"
            download="nimepulse-tracked.ics"
            title="Download tracked airing schedule as an .ics calendar file"
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-200 hover:text-white text-xs font-space font-medium transition-colors shadow-sm"
          >
            <CalendarPlus className="w-4 h-4 text-emerald-400" />
            <span>Calendar (.ics)</span>
          </a>

          <button
            onClick={() => setIsBackupModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-200 hover:text-white text-xs font-space font-medium transition-colors cursor-pointer shadow-sm"
          >
            <Download className="w-4 h-4 text-cyan-400" />
            <span>Export / Import</span>
          </button>
        </div>
      </div>

      {/* Auto-Complete / Mark Done Prompt Banner */}
      {completedToast && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-emerald-950/50 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in"
        >
          <div className="flex items-center gap-2.5 text-xs font-space text-emerald-200 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">
              Completed{' '}
              <strong className="text-white">
                {completedToast.anime
                  ? resolveDisplayTitle(completedToast.anime, titleLanguage)
                  : `Anime #${completedToast.animeId}`}
              </strong>
              . Want to leave a personal rating or note?
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedRecord(completedToast);
                setIsEditModalOpen(true);
                setCompletedToast(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-space font-bold cursor-pointer transition-colors"
            >
              <Star className="w-3.5 h-3.5" />
              <span>Rate Now</span>
            </button>
            <button
              type="button"
              onClick={() => setCompletedToast(null)}
              aria-label="Dismiss prompt"
              className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded-lg cursor-pointer font-space"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Guest Progress Persistence Banner */}
      {!authUser && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-indigo-950/60 via-cyan-950/40 to-indigo-950/50 border border-cyan-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <Cloud className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5 sm:mt-0" />
            <p className="text-xs text-slate-200 font-space leading-relaxed">
              <strong className="text-white">Protect your progress:</strong> Sign in or create a free account so clearing browser cookies or uninstalling the app never wipes your watchlist or search history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal('register')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white text-xs font-space font-semibold shrink-0 cursor-pointer shadow-md"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In / Save</span>
          </button>
        </div>
      )}

      {/* Holographic Telemetry Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl holographic-card border-indigo-500/30 flex items-center gap-3.5 overflow-hidden">
          <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-400/35 flex items-center justify-center text-indigo-300 shadow-inner">
            <Tv className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-space uppercase tracking-wider">Total Tracked</div>
            <div className="text-xl sm:text-2xl font-bold text-white font-mono-numbers">{totalTracked}</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl holographic-card border-cyan-500/30 flex items-center gap-3.5 overflow-hidden">
          <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shadow-inner">
            <Radio className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-space uppercase tracking-wider">Airing / Watching</div>
            <div className="text-xl sm:text-2xl font-bold text-cyan-300 font-mono-numbers text-glow-cyan">{watchingCount}</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl holographic-card border-emerald-500/30 flex items-center gap-3.5 overflow-hidden">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300 shadow-inner">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-space uppercase tracking-wider">Completed</div>
            <div className="text-xl sm:text-2xl font-bold text-emerald-300 font-mono-numbers">{completedCount}</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl holographic-card border-rose-500/30 flex items-center gap-3.5 overflow-hidden">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-rose-500/20 to-amber-500/20 border border-rose-400/35 flex items-center justify-center text-rose-300 shadow-inner">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-slate-400 font-space uppercase tracking-wider">Episodes Logged</div>
            <div className="text-xl sm:text-2xl font-bold text-amber-300 font-mono-numbers">
              {totalEpisodesWatched}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs and Controls */}
      <div className="space-y-3.5">
        {/* Status Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => setActiveTab(tab.value)}
              className={clsx(
                'px-3.5 py-2 rounded-xl text-xs font-space font-semibold whitespace-nowrap transition-colors duration-200 flex items-center gap-2 cursor-pointer border',
                activeTab === tab.value
                  ? tab.accent === 'emerald'
                    ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white border-transparent shadow-md shadow-emerald-600/30'
                    : 'bg-gradient-to-r from-indigo-600 via-cyan-600 to-rose-500 text-white border-transparent shadow-md shadow-indigo-600/30'
                  : tab.accent === 'emerald' && tab.count > 0
                  ? 'bg-emerald-950/35 text-emerald-200 border-emerald-500/35 hover:bg-emerald-900/45 hover:text-white'
                  : 'bg-white/[0.03] text-slate-300 border-white/[0.08] hover:text-white hover:bg-white/[0.07]'
              )}
            >
              {tab.value === 'FULLY_AIRED' && <Archive className="w-3.5 h-3.5 shrink-0" />}
              <span>{tab.label}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/40 font-mono-numbers">
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search & Sort Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white/[0.02] p-3 rounded-2xl border border-white/[0.08]">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-cyan-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter library by title or romaji..."
              className="w-full bg-black/40 border border-white/10 pl-10 pr-3 py-1.5 rounded-xl text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:border-cyan-400 font-space"
            />
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto text-xs text-slate-300 font-space">
            <ArrowUpDown className="w-3.5 h-3.5 text-cyan-400" />
            <span>Sort By:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'nextAiring' | 'title' | 'progress' | 'score')}
              className="bg-black/40 border border-white/10 px-3 py-1 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-cyan-400 cursor-pointer font-space"
            >
              <option value="nextAiring" className="bg-[#0B0E17]">Next Broadcast Date</option>
              <option value="title" className="bg-[#0B0E17]">Anime Title</option>
              <option value="progress" className="bg-[#0B0E17]">Watch Progress %</option>
              <option value="score" className="bg-[#0B0E17]">Personal Rating</option>
            </select>
          </div>
        </div>
      </div>

      {/* Library Grid / List */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="glass-panel rounded-2xl p-4 h-28 animate-pulse bg-white/[0.02] border-white/[0.06]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 glass-panel rounded-3xl border border-white/[0.08] relative overflow-hidden shadow-2xl">
          <div className="relative z-10 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/35 flex items-center justify-center mx-auto text-cyan-400">
              <Bookmark className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-space font-bold text-slate-100">
              {activeTab === 'FULLY_AIRED'
                ? 'No Completely Aired Series Yet'
                : 'No Tracked Anime in This Filter'}
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
              {activeTab === 'FULLY_AIRED' ? (
                'Tracked shows are automatically grouped here once all of their episodes finish airing.'
              ) : (
                <>
                  Search for an anime using the top search bar
                  <span className="kbd-hint ml-1 text-[10px] font-mono-numbers text-cyan-300">(⌘K)</span> or
                  browse the Release Schedule to track series.
                </>
              )}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((record, idx) => {
            const anime = record.anime ? reconcileAnimeAiringState(record.anime) : undefined;
            if (!anime) {
              return (
                <div
                  key={record.animeId}
                  style={{ animationDelay: `${Math.min(idx, 8) * 28}ms` }}
                  className="holographic-card card-enter rounded-2xl p-4 border-white/[0.08] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 group transition-colors duration-200"
                >
                  <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1 w-full">
                    <Link
                      href={`/anime/${record.animeId}?from=library`}
                      className="w-14 h-20 sm:w-16 sm:h-24 rounded-xl bg-gradient-to-br from-indigo-950/80 to-cyan-950/60 border border-white/10 flex items-center justify-center shrink-0 text-cyan-300"
                    >
                      <Tv className="w-6 h-6" />
                    </Link>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-space font-semibold bg-indigo-950/75 text-indigo-300 border border-indigo-500/40">
                        {record.status}
                      </span>
                      <Link
                        href={`/anime/${record.animeId}?from=library`}
                        className="block font-space font-bold text-sm sm:text-base text-slate-100 hover:text-cyan-300 transition-colors truncate"
                      >
                        Anime #{record.animeId}
                      </Link>
                      <p className="text-[11px] text-slate-400 font-mono-numbers">
                        {record.episodesWatched} episodes logged • Click to load details
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={(e) => handleQuickIncrement(record, e)}
                      className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-indigo-600 border border-white/10 text-xs font-space font-semibold text-white transition-colors cursor-pointer"
                    >
                      +1 Ep
                    </button>
                    <button
                      onClick={() => {
                        setSelectedRecord(record);
                        setIsEditModalOpen(true);
                      }}
                      aria-label="Edit tracking record"
                      className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            }
            const displayTitle = resolveDisplayTitle(anime, titleLanguage);
            const subTitle = resolveSubtitle(anime, displayTitle, titleLanguage);
            const upcomingSequel = anime.status === 'FINISHED' ? findUpcomingSequel(anime) : null;

            return (
              <div
                key={record.animeId}
                style={{ animationDelay: `${Math.min(idx, 8) * 28}ms` }}
                className="holographic-card card-enter rounded-2xl p-4 border-white/[0.08] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 group transition-colors duration-200"
              >
                {/* Poster & Title Details */}
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1 w-full">
                  <Link href={`/anime/${anime.id}?from=library`} className="shrink-0 relative overflow-hidden rounded-xl group/poster">
                    <AnimeImage
                      coverImage={anime.coverImage}
                      alt={displayTitle}
                      accentColor={anime.coverImage?.color}
                      className="w-14 h-20 sm:w-16 sm:h-24 object-cover rounded-xl border border-white/10 shadow-lg group-hover/poster:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover/poster:opacity-100 transition-opacity" />
                  </Link>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-space font-semibold bg-indigo-950/75 text-indigo-300 border border-indigo-500/40">
                        {record.status}
                      </span>
                      <span
                        className={clsx(
                          'px-2 py-0.5 rounded-md text-[10px] font-space font-semibold flex items-center gap-1',
                          anime.status === 'RELEASING'
                            ? 'bg-cyan-950/70 text-cyan-300 border border-cyan-500/45'
                            : anime.status === 'FINISHED'
                            ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/45'
                            : 'bg-white/[0.04] text-slate-300 border border-white/10'
                        )}
                      >
                        {anime.status === 'RELEASING' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                        )}
                        {anime.status === 'FINISHED' && (
                          <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                        )}
                        {anime.status === 'FINISHED' ? 'FINISHED AIRING' : anime.status}
                      </span>
                      <CertaintyPill certainty={anime.episodeCountCertainty} />
                      {upcomingSequel && (
                        <Link
                          href={`/anime/${upcomingSequel.id}?from=library`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-space font-semibold bg-amber-950/70 text-amber-200 border border-amber-500/45 hover:bg-amber-900/70 transition-colors"
                        >
                          <span>Sequel: {upcomingSequel.status === 'RELEASING' ? 'Airing' : 'Confirmed'}</span>
                          <ArrowUpRight className="w-2.5 h-2.5 text-amber-400" />
                        </Link>
                      )}
                    </div>

                    <Link href={`/anime/${anime.id}?from=library`} className="block w-full min-w-0">
                      <TruncatedTitle
                        as="h3"
                        lines={2}
                        text={displayTitle}
                        className="font-space font-bold text-sm sm:text-base text-slate-100 group-hover:text-cyan-300 transition-colors leading-snug"
                      />
                      {subTitle && (
                        <p className="text-[11px] text-slate-400 truncate font-mono-numbers">
                          {subTitle}
                        </p>
                      )}
                    </Link>

                    {/* Progress Bar */}
                    <div className="max-w-md pt-1">
                      <ProgressBar
                        current={record.episodesWatched}
                        total={anime.episodesAnnounced}
                        showLabels={true}
                      />
                    </div>
                  </div>
                </div>

                {/* Right Column: Next Episode Countdown & Quick Action */}
                <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto pt-3 sm:pt-0 border-t sm:border-t-0 border-white/[0.06]">
                  {/* Next episode info */}
                  {anime.nextEpisode?.airingAtUnix ? (
                    <div className="flex flex-col items-start sm:items-end">
                      <span className="text-[10px] text-slate-400 font-mono-numbers flex items-center gap-1">
                        <Radio className="w-2.5 h-2.5 text-cyan-400 animate-pulse" />
                        Ep {anime.nextEpisode.episodeNumber} Broadcast
                      </span>
                      <CountdownClock airingAtUnix={anime.nextEpisode.airingAtUnix} size="sm" className="bg-black/60 border-white/10" />
                    </div>
                  ) : (
                    <div className="text-right hidden sm:block">
                      <span className="text-xs text-slate-400 font-space">
                        {anime.status === 'FINISHED' ? 'Series Concluded' : 'No Next Airing Date'}
                      </span>
                    </div>
                  )}

                  {/* Rating Badge if scored */}
                  {record.userScore && (
                    <div className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-950/60 border border-amber-600/40 text-amber-300 text-xs font-bold font-mono-numbers">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>{record.userScore}</span>
                    </div>
                  )}

                  {/* One-click Mark Done for finished-airing shows not yet completed */}
                  {anime.status === 'FINISHED' && record.status !== 'COMPLETED' && (
                    <button
                      type="button"
                      onClick={(e) => handleMarkCompleted(record, e)}
                      title="Mark series as completed"
                      className="px-3 py-1.5 rounded-xl bg-emerald-950/70 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-500/45 hover:border-transparent text-xs font-space font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shadow-sm whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Done</span>
                    </button>
                  )}

                  {/* Quick +1 Episode Increment Button */}
                  <button
                    onClick={(e) => handleQuickIncrement(record, e)}
                    title="Mark next episode as watched"
                    className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-gradient-to-r hover:from-indigo-600 hover:to-cyan-600 text-white border border-white/10 hover:border-transparent text-xs font-bold font-mono-numbers flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5 text-cyan-400" />
                    <span>+1 Ep</span>
                  </button>

                  {/* Seasons & Relations Switcher */}
                  <RelationsTriggerButton
                    animeId={anime.id}
                    animeTitle={anime.canonicalTitle}
                    animeTitles={anime.titles}
                    animeCover={anime.coverImage?.extraLarge || anime.coverImage?.large}
                    accentColor={anime.coverImage?.color}
                    initialRelations={anime.relations}
                    label="Seasons"
                    compact
                  />

                  {/* Edit Record Button */}
                  <button
                    onClick={() => {
                      setSelectedRecord(record);
                      setIsEditModalOpen(true);
                    }}
                    title="Edit tracking status, score, or notes"
                    className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-400 hover:text-white transition-all cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      <EditTrackModal
        record={selectedRecord}
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setSelectedRecord(null);
        }}
        onUpdated={() => fetchLibrary()}
        onDeleted={() => fetchLibrary()}
      />

      {/* Backup Import/Export Modal */}
      <ImportExportModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        onImportComplete={() => fetchLibrary()}
      />

      {/* Share Library Modal */}
      <ShareLibraryModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        userId={shareId || contextShareId}
        totalTracked={totalTracked}
      />
    </div>
  );
}
