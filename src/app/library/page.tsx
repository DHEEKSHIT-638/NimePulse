'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { UserTrackingRecord, UserTrackingStatus } from '@/lib/types/library';
import { Badge } from '@/components/ui/Badge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { CountdownClock } from '@/components/ui/CountdownClock';
import { CertaintyPill } from '@/components/ui/CertaintyPill';
import { EditTrackModal } from '@/components/library/EditTrackModal';
import { ImportExportModal } from '@/components/library/ImportExportModal';
import {
  Bookmark,
  Plus,
  Edit2,
  Download,
  Search,
  ArrowUpDown,
  Star,
  CheckCircle2,
  Tv,
  Clock,
  Sparkles
} from 'lucide-react';
import clsx from 'clsx';

export default function LibraryPage() {
  const [library, setLibrary] = useState<UserTrackingRecord[]>([]);
  const [activeTab, setActiveTab] = useState<UserTrackingStatus | 'ALL'>('ALL');
  const [searchFilter, setSearchFilter] = useState('');
  const [sortBy, setSortBy] = useState<'nextAiring' | 'title' | 'progress' | 'score'>('nextAiring');
  const [selectedRecord, setSelectedRecord] = useState<UserTrackingRecord | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const fetchLibrary = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/library');
      const data = await res.json();
      setLibrary(data.library || []);
    } catch (err) {
      console.error('Failed to load library:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLibrary();
  }, []);

  // Quick increment +1 episode
  const handleQuickIncrement = async (record: UserTrackingRecord, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const nextCount = record.episodesWatched + 1;
    // Optimistic UI update
    setLibrary((prev) =>
      prev.map((r) => (r.animeId === record.animeId ? { ...r, episodesWatched: nextCount } : r))
    );

    try {
      await fetch(`/api/library/${record.animeId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ episodesWatched: nextCount })
      });
      fetchLibrary();
    } catch (err) {
      console.error('Failed to increment episode:', err);
      fetchLibrary();
    }
  };

  // Status metrics
  const totalTracked = library.length;
  const watchingCount = library.filter((r) => r.status === 'WATCHING').length;
  const completedCount = library.filter((r) => r.status === 'COMPLETED').length;
  const totalEpisodesWatched = library.reduce((acc, r) => acc + r.episodesWatched, 0);

  // Filtered & sorted
  const filtered = library.filter((r) => {
    if (activeTab !== 'ALL' && r.status !== activeTab) return false;
    if (searchFilter) {
      const q = searchFilter.toLowerCase();
      const title = r.anime?.canonicalTitle.toLowerCase() || '';
      const romaji = r.anime?.titles.romaji.toLowerCase() || '';
      return title.includes(q) || romaji.includes(q);
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sortBy === 'nextAiring') {
      const timeA = a.anime?.nextEpisode?.airingAtUnix || Number.MAX_SAFE_INTEGER;
      const timeB = b.anime?.nextEpisode?.airingAtUnix || Number.MAX_SAFE_INTEGER;
      return timeA - timeB;
    }
    if (sortBy === 'title') {
      const titleA = a.anime?.canonicalTitle || '';
      const titleB = b.anime?.canonicalTitle || '';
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

  const tabs: { label: string; value: UserTrackingStatus | 'ALL'; count: number }[] = [
    { label: 'All', value: 'ALL', count: totalTracked },
    { label: 'Watching', value: 'WATCHING', count: watchingCount },
    { label: 'Completed', value: 'COMPLETED', count: completedCount },
    { label: 'Planning', value: 'PLANNING', count: library.filter((r) => r.status === 'PLANNING').length },
    { label: 'On Hold', value: 'ON_HOLD', count: library.filter((r) => r.status === 'ON_HOLD').length },
    { label: 'Dropped', value: 'DROPPED', count: library.filter((r) => r.status === 'DROPPED').length }
  ];

  return (
    <div className="space-y-6">
      {/* Page Title & Backup Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-border pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Bookmark className="w-6 h-6 text-indigo-400" />
            Personal Anime Library
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Track your watching progress, ratings, and upcoming broadcast countdowns.
          </p>
        </div>

        <button
          onClick={() => setIsBackupModalOpen(true)}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-elevated hover:bg-surface-highlight border border-surface-border text-slate-200 text-xs font-medium transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-4 h-4 text-cyan-400" />
          <span>Backup & Restore (JSON)</span>
        </button>
      </div>

      {/* Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl glass-panel border border-surface-border flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-950/60 border border-indigo-800/50 flex items-center justify-center text-indigo-400">
            <Tv className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-400 font-medium">Total Tracked</div>
            <div className="text-lg font-bold text-slate-100 font-mono-numbers">{totalTracked}</div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl glass-panel border border-surface-border flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-950/60 border border-cyan-800/50 flex items-center justify-center text-cyan-400">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-400 font-medium">Watching</div>
            <div className="text-lg font-bold text-cyan-300 font-mono-numbers">{watchingCount}</div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl glass-panel border border-surface-border flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-950/60 border border-emerald-800/50 flex items-center justify-center text-emerald-400">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-400 font-medium">Completed</div>
            <div className="text-lg font-bold text-emerald-300 font-mono-numbers">{completedCount}</div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl glass-panel border border-surface-border flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-950/60 border border-purple-800/50 flex items-center justify-center text-purple-400">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-400 font-medium">Episodes Seen</div>
            <div className="text-lg font-bold text-purple-300 font-mono-numbers">
              {totalEpisodesWatched}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs and Controls */}
      <div className="space-y-3">
        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => setActiveTab(tab.value)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer border ${
                activeTab === tab.value
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                  : 'bg-surface-elevated text-slate-400 border-surface-border hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-900/60 font-mono-numbers">
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search & Sort Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-surface-elevated/40 p-3 rounded-2xl border border-surface-border">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter library anime..."
              className="w-full bg-surface border border-surface-border pl-9 pr-3 py-1.5 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto text-xs text-slate-400">
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-surface border border-surface-border px-2.5 py-1 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="nextAiring">Next Airing Date</option>
              <option value="title">Anime Title</option>
              <option value="progress">Watch Progress</option>
              <option value="score">Personal Rating</option>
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
              className="glass-panel rounded-2xl p-4 h-24 animate-pulse bg-slate-900/50"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 glass-panel rounded-2xl border border-surface-border">
          <Bookmark className="w-10 h-10 text-indigo-400/40 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-200">No tracked anime in this view</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Search for an anime using the top search bar (⌘K) and click "Track" to start monitoring its release schedule.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((record) => {
            const anime = record.anime;
            if (!anime) return null;

            return (
              <div
                key={record.animeId}
                className="glass-panel rounded-2xl p-3.5 sm:p-4 border-surface-border hover:border-indigo-500/40 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
                {/* Poster & Title Details */}
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <Link href={`/anime/${anime.id}`} className="shrink-0 group">
                    <img
                      src={anime.coverImage.large}
                      alt={anime.canonicalTitle}
                      className="w-14 h-20 sm:w-16 sm:h-22 object-cover rounded-xl border border-surface-border shadow group-hover:scale-105 transition-transform"
                    />
                  </Link>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="indigo" size="sm">
                        {record.status}
                      </Badge>
                      <Badge
                        variant={anime.status === 'RELEASING' ? 'cyan' : 'slate'}
                        size="sm"
                        pulse={anime.status === 'RELEASING'}
                      >
                        {anime.status}
                      </Badge>
                      <CertaintyPill certainty={anime.episodeCountCertainty} />
                    </div>

                    <Link href={`/anime/${anime.id}`} className="block">
                      <h3 className="font-semibold text-sm sm:text-base text-slate-100 hover:text-indigo-300 transition-colors truncate">
                        {anime.canonicalTitle}
                      </h3>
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
                <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-surface-border/60">
                  {/* Next episode info */}
                  {anime.nextEpisode?.airingAtUnix ? (
                    <div className="flex flex-col items-start sm:items-end">
                      <span className="text-[10px] text-slate-400 font-mono-numbers">
                        Ep {anime.nextEpisode.episodeNumber} Broadcast
                      </span>
                      <CountdownClock airingAtUnix={anime.nextEpisode.airingAtUnix} size="sm" />
                    </div>
                  ) : (
                    <div className="text-right hidden sm:block">
                      <span className="text-xs text-slate-400">
                        {anime.status === 'FINISHED' ? 'Series Concluded' : 'No Airing Date'}
                      </span>
                    </div>
                  )}

                  {/* Rating Badge if scored */}
                  {record.userScore && (
                    <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-950/50 border border-amber-800/50 text-amber-300 text-xs font-bold font-mono-numbers">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      <span>{record.userScore}</span>
                    </div>
                  )}

                  {/* Quick +1 Episode Increment Button */}
                  <button
                    onClick={(e) => handleQuickIncrement(record, e)}
                    title="Mark next episode as watched"
                    className="px-2.5 py-1.5 rounded-xl bg-surface-elevated hover:bg-surface-highlight border border-surface-border text-slate-200 text-xs font-bold font-mono-numbers flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-cyan-400" />
                    <span>1 Ep</span>
                  </button>

                  {/* Edit Record Button */}
                  <button
                    onClick={() => {
                      setSelectedRecord(record);
                      setIsEditModalOpen(true);
                    }}
                    title="Edit tracking status, score, or notes"
                    className="p-2 rounded-xl bg-surface-elevated hover:bg-surface-highlight border border-surface-border text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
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
    </div>
  );
}
