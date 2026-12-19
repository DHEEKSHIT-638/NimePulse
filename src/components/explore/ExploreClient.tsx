'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AnimeWork } from '@/lib/types/anime';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { SkeletonGrid } from '@/components/ui/Skeleton';
import { ExploreCategory } from '@/lib/providers/types';
import { useSettings } from '@/components/providers/SettingsProvider';
import { matchesFuzzyAnimeFilter } from '@/lib/domain/searchMatcher';
import { getClientCached, setClientCached } from '@/lib/cache/clientDataCache';
import { getClientTrackedIds } from '@/lib/storage/clientVault';
import { useIsomorphicLayoutEffect } from '@/lib/hooks/useIsomorphicLayoutEffect';
import {
  clearExploreRestoreFlag,
  peekExploreViewState,
  saveExploreViewState
} from '@/lib/domain/navigationContext';
import {
  Sparkles,
  Filter,
  Search,
  Radio,
  Flame,
  Trophy,
  Crown,
  Clock,
  Layers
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

const CATEGORIES: {
  id: ExploreCategory;
  label: string;
  icon: React.ReactNode;
  desc: string;
  activeClass: string;
}[] = [
  {
    id: 'trending',
    label: 'Trending Now',
    icon: <Flame className="w-3.5 h-3.5 text-rose-400" />,
    desc: 'Rapidly rising titles generating the most activity right now',
    activeClass: 'bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 text-white shadow-md shadow-rose-600/30'
  },
  {
    id: 'airing_now',
    label: 'Currently Airing',
    icon: <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />,
    desc: 'What everyone is actively watching broadcast this season',
    activeClass: 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-white shadow-md shadow-emerald-600/30'
  },
  {
    id: 'top_rated',
    label: 'Top Charts',
    icon: <Trophy className="w-3.5 h-3.5 text-amber-300" />,
    desc: 'Highest community ratings and critical acclaim of all time',
    activeClass: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-amber-600/30'
  },
  {
    id: 'popular',
    label: 'All-Time Popular',
    icon: <Crown className="w-3.5 h-3.5 text-fuchsia-400" />,
    desc: 'Most followed and favorited anime across global databases',
    activeClass: 'bg-gradient-to-r from-violet-600 via-fuchsia-600 to-rose-500 text-white shadow-md shadow-fuchsia-600/30'
  },
  {
    id: 'upcoming',
    label: 'Anticipated Upcoming',
    icon: <Clock className="w-3.5 h-3.5 text-indigo-300" />,
    desc: 'Confirmed future anime seasons and upcoming premieres',
    activeClass: 'bg-gradient-to-r from-indigo-600 to-cyan-500 text-white shadow-md shadow-indigo-600/30'
  }
];

interface ExploreClientProps {
  initialResults?: AnimeWork[];
  initialTrackedIds?: string[];
}

export function ExploreClient({
  initialResults = [],
  initialTrackedIds = []
}: ExploreClientProps) {
  const { titleLanguage } = useSettings();
  const [animeList, setAnimeList] = useState<AnimeWork[]>(initialResults);
  const [trackedIds, setTrackedIds] = useState<Set<string>>(() => new Set(initialTrackedIds));
  const [activeCategory, setActiveCategory] = useState<ExploreCategory>('trending');
  const [selectedGenre, setSelectedGenre] = useState<string>('ALL');
  const [selectedFormat, setSelectedFormat] = useState<string>('ALL');
  const [searchFilter, setSearchFilter] = useState('');
  const [isLoading, setIsLoading] = useState(initialResults.length === 0);
  const [hasRestoredInit, setHasRestoredInit] = useState(false);
  const pendingScrollYRef = useRef<number | null>(null);
  const skippedFirstFetchRef = useRef(initialResults.length > 0);
  const hasLoadedTrackedIdsRef = useRef(initialTrackedIds.length > 0);

  useIsomorphicLayoutEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlQuery = params.get('q')?.trim();
    const saved = peekExploreViewState();
    let effCat: ExploreCategory = 'trending';
    let effGenre = 'ALL';
    let effFormat = 'ALL';

    if (urlQuery) {
      setSearchFilter(urlQuery);
      window.history.replaceState(null, '', '/explore');
    } else if (saved && (params.get('restore') === '1' || saved.shouldRestore)) {
      effCat = saved.category;
      effGenre = saved.genre;
      effFormat = saved.format;
      setActiveCategory(saved.category);
      setSelectedGenre(saved.genre);
      setSelectedFormat(saved.format);
      setSearchFilter(saved.searchFilter);
      if (saved.scrollY > 0) {
        pendingScrollYRef.current = saved.scrollY;
      }
      if (params.get('restore') === '1') {
        window.history.replaceState(null, '', '/explore');
      }
      if (
        saved.category !== 'trending' ||
        saved.genre !== 'ALL' ||
        saved.format !== 'ALL'
      ) {
        skippedFirstFetchRef.current = false;
      }
    }

    const cachedResults = getClientCached<AnimeWork[]>(
      `explore:${effCat}:${effGenre}:${effFormat}`,
      5 * 60 * 1000
    );
    if (cachedResults && cachedResults.length > 0) {
      setAnimeList(cachedResults);
      setIsLoading(false);
    }

    setHasRestoredInit(true);
  }, []);

  const fetchExploreData = useCallback(
    async (forceRefresh = false) => {
      const cacheKey = `explore:${activeCategory}:${selectedGenre}:${selectedFormat}`;
      const cachedResults = !forceRefresh
        ? getClientCached<AnimeWork[]>(cacheKey, 5 * 60 * 1000)
        : null;

      if (cachedResults && cachedResults.length > 0) {
        setAnimeList(cachedResults);
        setIsLoading(false);
      } else if (animeList.length === 0 || forceRefresh) {
        setIsLoading(true);
      }

      try {
        const params = new URLSearchParams({
          category: activeCategory,
          genre: selectedGenre,
          format: selectedFormat,
          limit: '30'
        });
        if (forceRefresh) params.set('refresh', '1');

        const shouldFetchLibrary = forceRefresh || !hasLoadedTrackedIdsRef.current;
        const [libRes, res] = await Promise.all([
          shouldFetchLibrary ? fetch('/api/library', { cache: 'no-store' }) : Promise.resolve(null),
          fetch(`/api/anime/explore?${params.toString()}`, {
            cache: forceRefresh ? 'no-store' : 'default'
          })
        ]);

        const [libData, data] = await Promise.all([
          libRes ? libRes.json() : Promise.resolve(null),
          res.json()
        ]);
        if (libData) {
          hasLoadedTrackedIdsRef.current = true;
          const ids = new Set<string>(getClientTrackedIds());
          for (const t of libData.library || []) {
            if (t?.animeId) ids.add(t.animeId);
          }
          setTrackedIds(ids);
        }
        const results = data.results || [];
        setAnimeList(results);
        if (results.length > 0) {
          setClientCached(cacheKey, results);
        }
      } catch (err) {
        console.error('Failed to load explorer data:', err);
      } finally {
        setIsLoading(false);
      }
    },
    [activeCategory, selectedGenre, selectedFormat, animeList.length]
  );

  useEffect(() => {
    const syncTracked = () => {
      setTrackedIds((prev) => {
        const next = new Set(prev);
        for (const id of getClientTrackedIds()) next.add(id);
        return next;
      });
    };
    window.addEventListener('nimepulse:library-changed', syncTracked);
    return () => window.removeEventListener('nimepulse:library-changed', syncTracked);
  }, []);

  useEffect(() => {
    if (!hasRestoredInit) return;
    if (
      skippedFirstFetchRef.current &&
      activeCategory === 'trending' &&
      selectedGenre === 'ALL' &&
      selectedFormat === 'ALL'
    ) {
      skippedFirstFetchRef.current = false;
      return;
    }
    fetchExploreData(false);
  }, [fetchExploreData, hasRestoredInit, activeCategory, selectedGenre, selectedFormat]);

  useEffect(() => {
    if (isLoading || pendingScrollYRef.current === null || animeList.length === 0) return;
    const targetY = pendingScrollYRef.current;
    pendingScrollYRef.current = null;
    clearExploreRestoreFlag();

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'auto' });
      });
    });
  }, [isLoading, animeList.length]);

  const handleCaptureExplorePosition = () => {
    saveExploreViewState({
      scrollY: window.scrollY || document.documentElement.scrollTop || 0,
      category: activeCategory,
      genre: selectedGenre,
      format: selectedFormat,
      searchFilter,
      shouldRestore: true
    });
  };

  useEffect(() => {
    const onRefresh = () => fetchExploreData(true);
    window.addEventListener('nimepulse:refresh', onRefresh);
    return () => window.removeEventListener('nimepulse:refresh', onRefresh);
  }, [fetchExploreData]);

  const filteredAnime = animeList.filter((anime) => {
    if (searchFilter.trim()) {
      return matchesFuzzyAnimeFilter(anime, searchFilter);
    }
    return true;
  });

  const activeCategoryInfo = CATEGORIES.find((c) => c.id === activeCategory) || CATEGORIES[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div className="flex items-center gap-2 text-amber-300 text-xs font-mono uppercase tracking-widest mb-1">
            <Radio className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
            <span>DISCOVERY &amp; TOP CHARTS</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-syne font-extrabold tracking-tight text-white flex items-center gap-3">
            <span>Explore &amp; Rankings</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 font-space">
            {activeCategoryInfo.desc}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-1.5 p-1.5 bg-black/45 rounded-2xl border border-white/10 max-w-full">
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={clsx(
                  'px-3.5 py-2 rounded-xl text-xs font-space font-semibold transition-colors duration-200 cursor-pointer flex items-center gap-2 whitespace-nowrap active:scale-[0.98]',
                  isActive
                    ? cat.activeClass
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                )}
              >
                {cat.icon}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-3">
        <div className="glass-panel p-2.5 rounded-2xl overflow-x-auto shadow-xl">
          <div className="flex items-center gap-1.5 min-w-max">
            <span className="text-[11px] font-space font-semibold text-slate-300 px-2 flex items-center gap-1 uppercase tracking-wider">
              <Filter className="w-3 h-3 text-cyan-400" />
              Genre:
            </span>
            {GENRES.map((genre) => (
              <button
                key={genre}
                type="button"
                onClick={() => setSelectedGenre(genre)}
                className={clsx(
                  'px-3 py-1 rounded-xl text-xs font-space font-medium transition-colors duration-150 cursor-pointer border',
                  selectedGenre === genre
                    ? 'bg-gradient-to-r from-cyan-500/25 to-indigo-500/25 text-cyan-200 border-cyan-400/60 shadow-sm'
                    : 'bg-white/[0.03] text-slate-300 border-white/[0.07] hover:bg-white/[0.07] hover:text-white'
                )}
              >
                {genre}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3.5 bg-white/[0.02] p-3 rounded-2xl border border-white/[0.08]">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-cyan-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Quick filter current results by title..."
              aria-label="Filter explore results by title"
              className="w-full bg-black/45 border border-white/10 pl-10 pr-3 py-1.5 rounded-xl text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:border-cyan-400 font-space"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 font-space">
            <span className="text-xs text-slate-300 flex items-center gap-1 shrink-0">
              <Layers className="w-3.5 h-3.5 text-rose-400" />
              Format:
            </span>
            {['ALL', 'TV', 'MOVIE', 'OVA'].map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setSelectedFormat(fmt)}
                className={clsx(
                  'px-3 py-1 rounded-xl text-xs font-semibold transition-colors duration-150 cursor-pointer border',
                  selectedFormat === fmt
                    ? 'bg-indigo-600/35 text-cyan-200 border-cyan-400/55 shadow-sm'
                    : 'bg-black/35 border-white/10 text-slate-300 hover:text-white'
                )}
              >
                {fmt}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading ? (
        <SkeletonGrid count={12} />
      ) : filteredAnime.length === 0 ? (
        <div className="text-center py-20 glass-panel rounded-3xl border border-white/[0.08] relative overflow-hidden shadow-2xl">
          <div className="relative z-10 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/35 flex items-center justify-center mx-auto text-cyan-400">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-space font-bold text-slate-100">No Anime Matched Your Filters</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
              Try switching genre to &quot;ALL&quot; or clearing your title search query to view more results.
            </p>
          </div>
        </div>
      ) : (
        <div
          onClickCapture={handleCaptureExplorePosition}
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5"
        >
          {filteredAnime.map((anime, idx) => (
            <div
              key={anime.id}
              className="relative group/rank flex flex-col card-enter"
              style={{ animationDelay: `${Math.min(idx, 10) * 30}ms` }}
            >
              {(activeCategory === 'top_rated' || activeCategory === 'popular') && (
                <div
                  className={clsx(
                    'absolute top-3 left-3 z-20 px-2 py-0.5 rounded-lg border text-[10px] font-mono-numbers font-bold shadow-md',
                    idx === 0
                      ? 'bg-amber-500 border-amber-300 text-black'
                      : idx === 1
                      ? 'bg-slate-200 border-white text-black'
                      : idx === 2
                      ? 'bg-orange-500 border-orange-300 text-black'
                      : 'bg-black/85 border-amber-500/40 text-amber-300'
                  )}
                >
                  #{idx + 1}
                </div>
              )}
              <AnimeCard
                anime={anime}
                isTracked={trackedIds.has(anime.id)}
                preferredTitleLanguage={titleLanguage}
                fromSource="explore"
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
