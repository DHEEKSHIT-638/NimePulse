'use client';

import React, { useState, useEffect } from 'react';
import { AnimeWork } from '@/lib/types/anime';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { Compass, Sparkles, Filter, Search, Radio } from 'lucide-react';
import clsx from 'clsx';

export default function ExplorePage() {
  const [animeList, setAnimeList] = useState<AnimeWork[]>([]);
  const [trackedIds, setTrackedIds] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<'CURRENT' | 'NEXT' | 'POPULAR'>('CURRENT');
  const [selectedFormat, setSelectedFormat] = useState<string>('ALL');
  const [searchFilter, setSearchFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      // 1. Fetch user's current tracked anime IDs
      const libRes = await fetch('/api/library');
      const libData = await libRes.json();
      const ids = new Set<string>((libData.library || []).map((t: any) => t.animeId));
      setTrackedIds(ids);

      // 2. Fetch seasonal catalog
      let queryParam = 'Apothecary';
      if (activeTab === 'CURRENT') queryParam = 'season 2026';
      else if (activeTab === 'NEXT') queryParam = 'season 2027';
      else queryParam = 'Frieren';

      const res = await fetch(`/api/anime/search?q=${encodeURIComponent(queryParam)}&limit=25`);
      const data = await res.json();
      setAnimeList(data.results || []);
    } catch (err) {
      console.error('Failed to load explorer data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  const filteredAnime = animeList.filter((anime) => {
    if (selectedFormat !== 'ALL' && anime.format !== selectedFormat) return false;
    if (searchFilter) {
      const q = searchFilter.toLowerCase();
      const match =
        anime.canonicalTitle.toLowerCase().includes(q) ||
        anime.titles.romaji.toLowerCase().includes(q) ||
        (anime.titles.english && anime.titles.english.toLowerCase().includes(q));
      if (!match) return false;
    }
    return true;
  });

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono-numbers uppercase tracking-widest mb-1">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>季節探求 • SEASONAL DISCOVERY ENGINE</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-syne font-extrabold tracking-tight text-white flex items-center gap-3">
            <span>Seasonal Release Discovery</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 font-space">
            Browse verified seasonal broadcasts with live countdowns and official certainty states.
          </p>
        </div>

        {/* Season Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-black/40 rounded-2xl border border-white/10 self-start md:self-auto">
          <button
            onClick={() => setActiveTab('CURRENT')}
            className={clsx(
              'px-3.5 py-1.5 rounded-xl text-xs font-space font-semibold transition-all cursor-pointer',
              activeTab === 'CURRENT'
                ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white'
            )}
          >
            Fall 2026 (Current)
          </button>
          <button
            onClick={() => setActiveTab('NEXT')}
            className={clsx(
              'px-3.5 py-1.5 rounded-xl text-xs font-space font-semibold transition-all cursor-pointer',
              activeTab === 'NEXT'
                ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white'
            )}
          >
            Winter 2027 (Upcoming)
          </button>
          <button
            onClick={() => setActiveTab('POPULAR')}
            className={clsx(
              'px-3.5 py-1.5 rounded-xl text-xs font-space font-semibold transition-all cursor-pointer',
              activeTab === 'POPULAR'
                ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white'
            )}
          >
            Top Airing & Popular
          </button>
        </div>
      </div>

      {/* Filter and In-page Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3.5 bg-white/[0.02] p-3 rounded-2xl border border-white/[0.08]">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Filter season list..."
            className="w-full bg-black/40 border border-white/10 pl-10 pr-3 py-1.5 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 font-space"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 font-space">
          <span className="text-xs text-slate-400 flex items-center gap-1 shrink-0">
            <Filter className="w-3.5 h-3.5 text-cyan-400" />
            Format:
          </span>
          {['ALL', 'TV', 'MOVIE', 'OVA'].map((fmt) => (
            <button
              key={fmt}
              onClick={() => setSelectedFormat(fmt)}
              className={clsx(
                'px-3 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer border',
                selectedFormat === fmt
                  ? 'bg-indigo-950/80 text-cyan-300 border-cyan-500/50 shadow-sm'
                  : 'bg-black/30 border-white/10 text-slate-400 hover:text-white'
              )}
            >
              {fmt}
            </button>
          ))}
        </div>
      </div>

      {/* Anime Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div
              key={i}
              className="glass-panel rounded-2xl overflow-hidden aspect-[3/4.5] animate-pulse bg-white/[0.02] border-white/[0.06]"
            />
          ))}
        </div>
      ) : filteredAnime.length === 0 ? (
        <div className="text-center py-20 glass-panel rounded-3xl border border-white/[0.08] relative overflow-hidden shadow-2xl">
          <span className="kanji-watermark top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-9xl">無</span>
          <div className="relative z-10 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center mx-auto text-cyan-400">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-space font-bold text-slate-100">No Anime Matched Your Filter</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
              Try clearing the title search or selecting "ALL" formats to browse the entire seasonal catalog.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
          {filteredAnime.map((anime) => (
            <AnimeCard
              key={anime.id}
              anime={anime}
              isTracked={trackedIds.has(anime.id)}
              onTrackChange={() => {
                setTrackedIds((prev) => new Set(prev).add(anime.id));
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
