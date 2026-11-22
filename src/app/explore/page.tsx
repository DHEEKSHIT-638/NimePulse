'use client';

import React, { useState, useEffect } from 'react';
import { AnimeWork } from '@/lib/types/anime';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { ExploreCategory } from '@/lib/providers/types';
import {
  Compass,
  Sparkles,
  Filter,
  Search,
  Radio,
  Flame,
  Trophy,
  Crown,
  Clock,
  Layers,
  ChevronRight
} from 'lucide-react';
import clsx from 'clsx';

const GENRES = [
  'ALL',
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Supernatural',
  'Thriller'
];

const CATEGORIES: { id: ExploreCategory; label: string; icon: React.ReactNode; desc: string }[] = [
  {
    id: 'trending',
    label: 'Trending Now',
    icon: <Flame className="w-3.5 h-3.5 text-cyan-400" />,
    desc: 'Rapidly rising titles generating the most activity right now'
  },
  {
    id: 'airing_now',
    label: 'Currently Airing',
    icon: <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />,
    desc: 'What everyone is actively watching broadcast this season'
  },
  {
    id: 'top_rated',
    label: 'Top Charts',
    icon: <Trophy className="w-3.5 h-3.5 text-amber-400" />,
    desc: 'Highest community ratings and critical acclaim of all time'
  },
  {
    id: 'popular',
    label: 'All-Time Popular',
    icon: <Crown className="w-3.5 h-3.5 text-purple-400" />,
    desc: 'Most followed and favorited anime across global databases'
  },
  {
    id: 'upcoming',
    label: 'Anticipated Upcoming',
    icon: <Clock className="w-3.5 h-3.5 text-indigo-400" />,
    desc: 'Confirmed future anime seasons and upcoming premieres'
  }
];

export default function ExplorePage() {
  const [animeList, setAnimeList] = useState<AnimeWork[]>([]);
  const [trackedIds, setTrackedIds] = useState<Set<string>>(new Set());
  const [activeCategory, setActiveCategory] = useState<ExploreCategory>('trending');
  const [selectedGenre, setSelectedGenre] = useState<string>('ALL');
  const [selectedFormat, setSelectedFormat] = useState<string>('ALL');
  const [searchFilter, setSearchFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const fetchExploreData = async () => {
    setIsLoading(true);
    try {
      // 1. Fetch user's current tracked anime IDs
      const libRes = await fetch('/api/library');
      const libData = await libRes.json();
      const ids = new Set<string>((libData.library || []).map((t: any) => t.animeId));
      setTrackedIds(ids);

      // 2. Fetch live explore results from backend
      const params = new URLSearchParams({
        category: activeCategory,
        genre: selectedGenre,
        format: selectedFormat,
        limit: '30'
      });

      const res = await fetch(`/api/anime/explore?${params.toString()}`);
      const data = await res.json();
      setAnimeList(data.results || []);
    } catch (err) {
      console.error('Failed to load explorer data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchExploreData();
  }, [activeCategory, selectedGenre, selectedFormat]);

  const filteredAnime = animeList.filter((anime) => {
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

  const activeCategoryInfo = CATEGORIES.find((c) => c.id === activeCategory) || CATEGORIES[0];

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono-numbers uppercase tracking-widest mb-1">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>総合探求 • DISCOVERY & TOP CHARTS ENGINE</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-syne font-extrabold tracking-tight text-white flex items-center gap-3">
            <span>Explore & Rankings</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 font-space">
            {activeCategoryInfo.desc}
          </p>
        </div>

        {/* Category Pill Switcher */}
        <div className="flex items-center gap-1.5 p-1 bg-black/40 rounded-2xl border border-white/10 overflow-x-auto max-w-full">
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={clsx(
                  'px-3.5 py-2 rounded-xl text-xs font-space font-semibold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap',
                  isActive
                    ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-md shadow-indigo-600/30'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                )}
              >
                {cat.icon}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Genre Filter & Secondary Controls */}
      <div className="space-y-3">
        {/* Genre Chips */}
        <div className="glass-panel p-2.5 rounded-2xl border-white/[0.08] overflow-x-auto shadow-xl">
          <div className="flex items-center gap-1.5 min-w-max">
            <span className="text-[11px] font-space font-semibold text-slate-400 px-2 flex items-center gap-1 uppercase tracking-wider">
              <Filter className="w-3 h-3 text-cyan-400" />
              Genre:
            </span>
            {GENRES.map((genre) => (
              <button
                key={genre}
                onClick={() => setSelectedGenre(genre)}
                className={clsx(
                  'px-3 py-1 rounded-xl text-xs font-space font-medium transition-all cursor-pointer border',
                  selectedGenre === genre
                    ? 'bg-cyan-950/70 text-cyan-300 border-cyan-500/60 shadow-sm'
                    : 'bg-white/[0.02] text-slate-400 border-white/[0.06] hover:bg-white/[0.06] hover:text-slate-200'
                )}
              >
                {genre}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Format Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3.5 bg-white/[0.02] p-3 rounded-2xl border border-white/[0.08]">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Quick filter current results by title..."
              className="w-full bg-black/40 border border-white/10 pl-10 pr-3 py-1.5 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 font-space"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 font-space">
            <span className="text-xs text-slate-400 flex items-center gap-1 shrink-0">
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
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
      </div>

      {/* Anime Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 15 }).map((_, i) => (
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
            <h3 className="text-lg font-space font-bold text-slate-100">No Anime Matched Your Filters</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
              Try switching genre to "ALL" or clearing your title search query to view more results.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
          {filteredAnime.map((anime, idx) => (
            <div key={anime.id} className="relative group/rank flex flex-col">
              {/* Optional Ranking Badge for Top Rated & Popular */}
              {(activeCategory === 'top_rated' || activeCategory === 'popular') && (
                <div className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-lg bg-black/80 backdrop-blur-md border border-amber-500/40 text-[10px] font-mono-numbers font-bold text-amber-300 shadow-md">
                  #{idx + 1}
                </div>
              )}
              <AnimeCard
                anime={anime}
                isTracked={trackedIds.has(anime.id)}
                onTrackChange={() => {
                  setTrackedIds((prev) => new Set(prev).add(anime.id));
                }}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
