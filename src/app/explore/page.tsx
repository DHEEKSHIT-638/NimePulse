'use client';

import React, { useState, useEffect } from 'react';
import { AnimeWork } from '@/lib/types/anime';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { Compass, Sparkles, Filter, Search, Loader2 } from 'lucide-react';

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
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-surface-border pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Compass className="w-6 h-6 text-indigo-400" />
            Seasonal Release Discovery
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Browse verified seasonal broadcasts with live countdowns and official certainty states.
          </p>
        </div>

        {/* Season Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-surface-elevated rounded-xl border border-surface-border self-start md:self-auto">
          <button
            onClick={() => setActiveTab('CURRENT')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'CURRENT'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Fall 2026 (Current)
          </button>
          <button
            onClick={() => setActiveTab('NEXT')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'NEXT'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Winter 2027 (Upcoming)
          </button>
          <button
            onClick={() => setActiveTab('POPULAR')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'POPULAR'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Top Airing & Popular
          </button>
        </div>
      </div>

      {/* Filter and In-page Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-surface-elevated/40 p-3 rounded-2xl border border-surface-border">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Filter season list..."
            className="w-full bg-surface border border-surface-border pl-9 pr-3 py-1.5 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <span className="text-xs text-slate-400 flex items-center gap-1 shrink-0">
            <Filter className="w-3.5 h-3.5" />
            Format:
          </span>
          {['ALL', 'TV', 'MOVIE', 'OVA'].map((fmt) => (
            <button
              key={fmt}
              onClick={() => setSelectedFormat(fmt)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                selectedFormat === fmt
                  ? 'bg-indigo-950/80 text-indigo-300 border border-indigo-700/60'
                  : 'bg-surface border border-surface-border text-slate-400 hover:text-slate-200'
              }`}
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
              className="glass-panel rounded-2xl overflow-hidden aspect-[3/5] animate-pulse bg-slate-900/50"
            />
          ))}
        </div>
      ) : filteredAnime.length === 0 ? (
        <div className="text-center py-20 glass-panel rounded-2xl border border-surface-border">
          <Sparkles className="w-10 h-10 text-indigo-400/50 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-200">No anime matched your filter</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Try clearing the search query or selecting "ALL" formats.
          </p>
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
