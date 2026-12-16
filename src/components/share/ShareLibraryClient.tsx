'use client';

import React, { useState, useEffect } from 'react';
import { UserTrackingRecord } from '@/lib/types/library';
import { CertaintyPill } from '@/components/ui/CertaintyPill';
import { AnimeImage } from '@/components/ui/AnimeImage';
import { TruncatedTitle } from '@/components/ui/TruncatedTitle';
import { RelationsTriggerButton } from '@/components/anime/RelationsModal';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useSettings } from '@/components/providers/SettingsProvider';
import { resolveDisplayTitle } from '@/lib/domain/titleResolver';
import { reconcileAnimeAiringState } from '@/lib/domain/airingStatus';
import { isTrackableAnime } from '@/lib/domain/trackability';
import { upsertClientTrack } from '@/lib/storage/clientVault';
import {
  Check,
  Plus,
  BookOpen,
  ArrowRight,
  Copy,
  Radio
} from 'lucide-react';
import Link from 'next/link';
import clsx from 'clsx';

interface ShareData {
  userId: string;
  stats: {
    totalAnime: number;
    watchingCount: number;
    completedCount: number;
    planToWatchCount: number;
    totalEpisodesWatched: number;
  };
  library: UserTrackingRecord[];
}

export function ShareLibraryClient({ userId }: { userId: string }) {
  const { titleLanguage } = useSettings();
  const [data, setData] = useState<ShareData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'ALL' | 'WATCHING' | 'COMPLETED' | 'PLANNING'>('ALL');
  const [copied, setCopied] = useState(false);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!userId) return;

    const fetchShared = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/share/${encodeURIComponent(userId)}`);
        if (!res.ok) throw new Error('Shared library not found');
        const json = await res.json();
        setData(json);
      } catch (err) {
        console.error('Failed to load shared library:', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchShared();
  }, [userId]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleTrackAnime = async (animeId: string) => {
    try {
      const res = await fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ animeId, status: 'WATCHING' })
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (json?.record) {
          upsertClientTrack(json.record);
        }
      }
      setAddedIds((prev) => new Set(prev).add(animeId));
    } catch (err) {
      console.error('Failed to add anime:', err);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto space-y-8 animate-fade-in py-6">
        <div className="glass-panel rounded-3xl p-8 h-44 animate-pulse bg-white/[0.02]" />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      </div>
    );
  }

  if (!data || data.library.length === 0) {
    return (
      <div className="max-w-md mx-auto text-center py-24 glass-panel rounded-3xl p-8 border border-white/10 shadow-2xl">
        <BookOpen className="w-12 h-12 text-slate-500 mx-auto mb-4" />
        <h2 className="text-xl font-syne font-bold text-white">Library Not Found or Empty</h2>
        <p className="text-xs text-slate-400 mt-2 font-space">
          This shared library does not have any anime tracked yet, or the share link has expired.
        </p>
        <Link
          href="/schedule"
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 text-white text-xs font-semibold"
        >
          <span>Explore Broadcast Schedule</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  const filtered = data.library.filter((rec) => {
    if (activeTab === 'ALL') return true;
    return rec.status === activeTab;
  });

  return (
    <div className="max-w-6xl mx-auto space-y-8 py-4">
      <div className="relative overflow-hidden rounded-3xl border border-white/[0.12] bg-[#090C16] p-6 sm:p-8 shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-cyan-500/10 via-indigo-600/10 to-transparent blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono-numbers uppercase tracking-widest">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>NimePulse Showcase</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-syne font-extrabold text-white tracking-tight flex items-center flex-wrap gap-3">
              <span className="break-words">Curated Anime Library</span>
              <span className="text-xs font-mono-numbers px-2.5 py-1 rounded-full bg-cyan-950/80 text-cyan-300 border border-cyan-700/60 font-semibold">
                ID: {userId.slice(0, 10)}...
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 font-space max-w-xl">
              Browsing a live anime collection powered by NimePulse. Inspect watch progress, release intel, and add any anime to your own tracker.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white text-xs font-space font-semibold transition-all cursor-pointer shadow-sm"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Link Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Copy Share Link</span>
                </>
              )}
            </button>

            <Link
              href="/schedule"
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white text-xs font-space font-semibold flex items-center gap-1.5 transition-all shadow-md shadow-indigo-600/20"
            >
              <span>Build Your Own</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-6 pt-6 border-t border-white/[0.08] relative z-10">
          <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
            <div className="text-[10px] font-space uppercase text-slate-400">Total Tracked</div>
            <div className="text-xl sm:text-2xl font-bold text-white font-mono-numbers">{data.stats.totalAnime}</div>
          </div>
          <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
            <div className="text-[10px] font-space uppercase text-slate-400">Currently Watching</div>
            <div className="text-xl sm:text-2xl font-bold text-cyan-400 font-mono-numbers">{data.stats.watchingCount}</div>
          </div>
          <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
            <div className="text-[10px] font-space uppercase text-slate-400">Completed</div>
            <div className="text-xl sm:text-2xl font-bold text-emerald-400 font-mono-numbers">{data.stats.completedCount}</div>
          </div>
          <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
            <div className="text-[10px] font-space uppercase text-slate-400">Episodes Logged</div>
            <div className="text-xl sm:text-2xl font-bold text-purple-400 font-mono-numbers">{data.stats.totalEpisodesWatched}</div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-white/[0.08] pb-4 overflow-x-auto">
        {(['ALL', 'WATCHING', 'COMPLETED', 'PLANNING'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={clsx(
              'px-4 py-1.5 rounded-xl text-xs font-space font-semibold transition-all cursor-pointer border',
              activeTab === tab
                ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white border-transparent shadow-sm'
                : 'bg-white/[0.03] text-slate-400 border-white/[0.08] hover:text-white'
            )}
          >
            {tab.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6">
        {filtered.map((record) => {
          const anime = record.anime ? reconcileAnimeAiringState(record.anime) : undefined;
          if (!anime) return null;
          const isAdded = addedIds.has(anime.id);
          const displayTitle = resolveDisplayTitle(anime, titleLanguage);

          return (
            <div
              key={record.animeId}
              className="holographic-card rounded-2xl p-3 sm:p-4 border border-white/[0.08] flex flex-col justify-between space-y-3 group"
            >
              <Link href={`/anime/${anime.id}`} className="block relative overflow-hidden rounded-xl">
                <AnimeImage
                  coverImage={anime.coverImage}
                  alt={displayTitle}
                  accentColor={anime.coverImage?.color}
                  className="w-full aspect-[3/4.2] object-cover rounded-xl group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute top-2 left-2">
                  <span className="px-2 py-0.5 rounded-md text-[9px] font-space font-semibold bg-black/75 text-cyan-300 border border-white/10">
                    {record.status}
                  </span>
                </div>
              </Link>

              <div className="space-y-1">
                <Link href={`/anime/${anime.id}`}>
                  <TruncatedTitle
                    as="h3"
                    text={displayTitle}
                    className="text-xs sm:text-sm font-space font-bold text-white group-hover:text-cyan-300 transition-colors"
                  />
                </Link>
                <div className="text-[11px] text-slate-400 font-mono-numbers flex items-center justify-between">
                  <span>Watched: {record.episodesWatched} eps</span>
                  <CertaintyPill certainty={anime.episodeCountCertainty} />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {isTrackableAnime(anime.status) && (
                  <button
                    type="button"
                    onClick={() => handleTrackAnime(anime.id)}
                    disabled={isAdded}
                    className={clsx(
                      'flex-1 min-w-0 py-1.5 px-2.5 rounded-xl text-xs font-space font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm whitespace-nowrap',
                      isAdded
                        ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-600/50'
                        : 'bg-white/[0.06] hover:bg-cyan-600 text-slate-200 hover:text-white border border-white/10'
                    )}
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate">Added</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Track</span>
                      </>
                    )}
                  </button>
                )}

                <RelationsTriggerButton
                  animeId={anime.id}
                  animeTitle={anime.canonicalTitle}
                  animeTitles={anime.titles}
                  animeCover={anime.coverImage?.extraLarge || anime.coverImage?.large}
                  accentColor={anime.coverImage?.color}
                  initialRelations={anime.relations}
                  label={isTrackableAnime(anime.status) ? 'Seasons' : 'Seasons & Info'}
                  compact={isTrackableAnime(anime.status)}
                  className={clsx('py-1.5', isTrackableAnime(anime.status) ? 'shrink-0' : 'w-full justify-center')}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
