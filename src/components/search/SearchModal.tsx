'use client';

import React, { useState, useEffect, useRef } from 'react';
import { AnimeWork } from '@/lib/types/anime';
import { Search, X, Plus, Check, Loader2, Tv, Film, Flame, History, Trash2 } from 'lucide-react';
import { CertaintyPill } from '../ui/CertaintyPill';
import { AnimeImage } from '../ui/AnimeImage';
import { TruncatedTitle } from '../ui/TruncatedTitle';
import { RelationsTriggerButton } from '../anime/RelationsModal';
import { ChibiSearchLoader } from './ChibiSearchLoader';
import { useSettings } from '@/components/providers/SettingsProvider';
import { resolveDisplayTitle, resolveSubtitle } from '@/lib/domain/titleResolver';
import { reconcileAnimeAiringState } from '@/lib/domain/airingStatus';
import { isTrackableAnime } from '@/lib/domain/trackability';
import {
  clearRecentSearches,
  loadRecentSearches,
  removeRecentSearch,
  saveRecentSearch
} from '@/lib/domain/searchHistory';
import { getClientTrackedIds, upsertClientTrack } from '@/lib/storage/clientVault';
import { getClientCached, seedClientAnimePreview, setClientCached } from '@/lib/cache/clientDataCache';
import { useAccessibleModal } from '@/lib/hooks/useAccessibleModal';
import Link from 'next/link';
import clsx from 'clsx';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddedToLibrary?: () => void;
}

export function SearchModal({ isOpen, onClose, onAddedToLibrary }: SearchModalProps) {
  const { titleLanguage } = useSettings();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AnimeWork[]>([]);
  const [trending, setTrending] = useState<AnimeWork[]>([]);
  const [didYouMean, setDidYouMean] = useState<string | null>(null);
  const [autoCorrected, setAutoCorrected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const dialogRef = useAccessibleModal(isOpen, onClose, inputRef);

  // Focus input on open and load recent search history
  useEffect(() => {
    if (isOpen) {
      setRecentSearches(loadRecentSearches());
      setAddedIds(getClientTrackedIds());
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      setQuery('');
      setResults([]);
      setDidYouMean(null);
      setAutoCorrected(false);
      setIsLoading(false);
    }
  }, [isOpen]);

  // Fetch trending suggestions once when modal opens (hydrated immediately from client cache if warm)
  useEffect(() => {
    if (!isOpen || trending.length > 0) return;
    const cachedTrending =
      getClientCached<AnimeWork[]>('search:trending:6', 5 * 60 * 1000) ||
      getClientCached<AnimeWork[]>('explore:trending:ALL:ALL', 5 * 60 * 1000);
    if (cachedTrending && cachedTrending.length > 0) {
      setTrending(cachedTrending.slice(0, 6));
      return;
    }

    fetch('/api/anime/explore?category=trending&limit=6')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.results) && data.results.length > 0) {
          setTrending(data.results);
          setClientCached('search:trending:6', data.results);
        }
      })
      .catch((err) => console.error('Failed to load trending search suggestions:', err));
  }, [isOpen, trending.length]);

  // Debounced search with instant client cache + request cancellation
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      if (abortControllerRef.current) abortControllerRef.current.abort();
      setResults([]);
      setDidYouMean(null);
      setAutoCorrected(false);
      setIsLoading(false);
      return;
    }

    const clientKey = `search:q:${trimmed.toLowerCase()}`;
    const cachedSearch = getClientCached<{
      results: AnimeWork[];
      didYouMean: string | null;
      autoCorrected: boolean;
    }>(clientKey, 5 * 60 * 1000);

    if (cachedSearch) {
      if (abortControllerRef.current) abortControllerRef.current.abort();
      setResults(cachedSearch.results);
      setDidYouMean(cachedSearch.didYouMean);
      setAutoCorrected(cachedSearch.autoCorrected);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    const timer = setTimeout(async () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await fetch(`/api/anime/search?q=${encodeURIComponent(trimmed)}&limit=10`, {
          signal: controller.signal
        });
        const data = await res.json();
        const payload = {
          results: (data.results || []) as AnimeWork[],
          didYouMean: (data.didYouMean || null) as string | null,
          autoCorrected: Boolean(data.autoCorrected)
        };
        setResults(payload.results);
        setDidYouMean(payload.didYouMean);
        setAutoCorrected(payload.autoCorrected);
        if (payload.results.length > 0) {
          setClientCached(clientKey, payload);
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name !== 'AbortError') {
          console.error('Search failed:', err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 140);

    return () => {
      clearTimeout(timer);
    };
  }, [query]);

  const syncHistoryToServer = (nextList: string[]) => {
    fetch('/api/history', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ history: nextList })
    }).catch(() => {});
  };

  const handleQuickAdd = async (anime: AnimeWork) => {
    setAddingId(anime.id);
    try {
      const res = await fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          animeId: anime.id,
          status: 'WATCHING',
          episodesWatched: 0
        })
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.record) {
          upsertClientTrack(data.record, anime);
        }
        recordActiveSearch(
          autoCorrected && didYouMean ? didYouMean : query,
          autoCorrected && didYouMean ? [query] : []
        );
        setAddedIds((prev) => new Set(prev).add(anime.id));
        onAddedToLibrary?.();
      }
    } catch (err) {
      console.error('Failed to add anime:', err);
    } finally {
      setAddingId(null);
    }
  };

  const recordActiveSearch = (override?: string, extraRemove: string[] = []) => {
    const term = (override ?? query).trim();
    if (term.length >= 2) {
      const next = saveRecentSearch(term, extraRemove);
      setRecentSearches(next);
      syncHistoryToServer(next);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/80 backdrop-blur-xl animate-fade-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Search anime titles"
        className="w-full max-w-2xl bg-[#090C16]/95 border border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh] relative z-10 focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center gap-3 bg-black/40">
          <Search className="w-5 h-5 text-cyan-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim().length >= 2) {
                recordActiveSearch(
                  autoCorrected && didYouMean ? didYouMean : query,
                  autoCorrected && didYouMean ? [query] : []
                );
              }
            }}
            placeholder="Search anime by title, English, Romaji, or synonyms..."
            className="flex-1 bg-transparent text-white placeholder-slate-500 text-sm focus:outline-none font-space"
          />
          {isLoading && <Loader2 className="w-4 h-4 text-cyan-400 animate-spin shrink-0" />}
          {query && !isLoading && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="text-slate-400 hover:text-white p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="kbd-hint text-[10px] bg-black/60 border border-white/10 text-slate-400 px-2 py-0.5 rounded font-mono-numbers shrink-0">
            ESC
          </kbd>
          {!query && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="touch-close-btn text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/[0.06] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Results Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {/* Typo Auto-Correction Banner */}
          {query && autoCorrected && didYouMean && (
            <div className="p-3 rounded-2xl bg-cyan-950/70 border border-cyan-500/40 text-cyan-300 text-xs font-space flex items-center justify-between shadow-sm animate-fade-in">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>
                  Showing results for <strong className="text-white font-bold">{didYouMean}</strong> (auto-corrected from &quot;<em>{query}</em>&quot;)
                </span>
              </div>
            </div>
          )}

          {/* Initial State: Recent Search History + Trending Recommendations */}
          {!query && recentSearches.length > 0 && (
            <div data-testid="recent-searches-section" className="pb-2 mb-1 border-b border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between px-1 text-xs font-space">
                <div className="flex items-center gap-1.5 text-slate-300 font-semibold uppercase tracking-wider">
                  <History className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Recent Searches</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = clearRecentSearches();
                    setRecentSearches(next);
                    syncHistoryToServer(next);
                  }}
                  className="text-[11px] text-slate-400 hover:text-rose-300 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              </div>
              <div className="flex items-center flex-wrap gap-1.5 px-1">
                {recentSearches.map((term) => (
                  <div
                    key={term}
                    className="inline-flex items-center gap-1 rounded-xl bg-white/[0.04] hover:bg-indigo-500/15 border border-white/[0.09] hover:border-indigo-400/40 pl-2.5 pr-1.5 py-1 transition-colors group/chip"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setQuery(term);
                        const next = saveRecentSearch(term);
                        setRecentSearches(next);
                        syncHistoryToServer(next);
                        inputRef.current?.focus();
                      }}
                      className="text-xs font-space text-slate-200 hover:text-white cursor-pointer max-w-[180px] truncate"
                    >
                      {term}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${term} from recent searches`}
                      onClick={() => {
                        const next = removeRecentSearch(term);
                        setRecentSearches(next);
                        syncHistoryToServer(next);
                      }}
                      className="p-0.5 rounded-md text-slate-500 hover:text-rose-300 hover:bg-white/[0.06] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!query && (
            <div className="flex items-center justify-between px-1 pt-1 pb-1 text-xs font-space">
              <div className="flex items-center gap-1.5 text-cyan-400 font-semibold uppercase tracking-wider">
                <Flame className="w-4 h-4 text-cyan-400" />
                <span>Trending & Popular Anime</span>
              </div>
              <span className="text-slate-500 text-[11px]">Instant Quick Track</span>
            </div>
          )}

          {/* Loading Chibi Luffy Search Layer above Skeletons */}
          {query && isLoading && <ChibiSearchLoader query={query} />}

          {/* No results message (only shown when done loading) */}
          {query && !isLoading && results.length === 0 && (
            <div className="text-center py-12 text-slate-400 animate-fade-in">
              <Search className="w-8 h-8 mx-auto text-slate-600 mb-2" />
              <p className="text-sm font-space font-bold text-white">No anime found for &quot;{query}&quot;</p>
              <p className="text-xs text-slate-400 mt-1 font-space">
                Check the spelling or browse the Explore catalog for top releases.
              </p>
            </div>
          )}

          {/* Anime Items List (either results or initial trending) */}
          {(!query || (!isLoading && results.length > 0)) &&
            (query ? results : trending).map((rawAnime) => {
              const anime = reconcileAnimeAiringState(rawAnime);
              const isAdded = addedIds.has(anime.id);
              const isAdding = addingId === anime.id;
              const displayTitle = resolveDisplayTitle(anime, titleLanguage);
              const subTitle = resolveSubtitle(anime, displayTitle, titleLanguage);

              return (
                <div
                  key={anime.id}
                  className="p-3 sm:p-3.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] hover:border-cyan-500/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors duration-200 group overflow-hidden"
                >
                  <Link
                    href={`/anime/${anime.id}`}
                    onClick={() => {
                      seedClientAnimePreview(anime.id, anime);
                      recordActiveSearch(
                        query.trim().length >= 2
                          ? autoCorrected && didYouMean
                            ? didYouMean
                            : query
                          : displayTitle,
                        autoCorrected && didYouMean ? [query] : []
                      );
                      onClose();
                    }}
                    className="flex items-center gap-3.5 min-w-0 flex-1 w-full"
                  >
                    <AnimeImage
                      coverImage={anime.coverImage}
                      alt={displayTitle}
                      accentColor={anime.coverImage?.color}
                      className="w-14 h-20 sm:w-12 sm:h-16 object-cover rounded-xl shrink-0 border border-white/10 shadow-md group-hover:scale-105 transition-transform duration-200"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-space font-medium bg-white/[0.05] border border-white/10 text-slate-300">
                          {anime.format === 'MOVIE' ? (
                            <Film className="w-3 h-3 text-rose-400" />
                          ) : (
                            <Tv className="w-3 h-3 text-cyan-400" />
                          )}
                          {anime.format}
                        </span>
                        <span
                          className={clsx(
                            'px-2 py-0.5 rounded-md text-[10px] font-space font-medium',
                            anime.status === 'RELEASING'
                              ? 'bg-cyan-950/70 text-cyan-300 border border-cyan-700/50'
                              : 'bg-white/[0.04] text-slate-300 border border-white/10'
                          )}
                        >
                          {anime.status}
                        </span>
                        <CertaintyPill certainty={anime.episodeCountCertainty} />
                      </div>
                      <TruncatedTitle
                        as="h3"
                        lines={2}
                        text={displayTitle}
                        className="text-sm font-space font-bold text-white group-hover:text-cyan-300 transition-colors leading-snug"
                      />
                      {subTitle && (
                        <p className="text-xs text-slate-400 truncate font-space">
                          {subTitle}
                        </p>
                      )}
                    </div>
                  </Link>

                  {/* Quick Actions: Seasons + Track (when airing/upcoming) */}
                  <div className="flex items-center justify-end gap-2 shrink-0 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-white/[0.06]">
                    <RelationsTriggerButton
                      animeId={anime.id}
                      animeTitle={anime.canonicalTitle}
                      animeTitles={anime.titles}
                      animeCover={anime.coverImage?.extraLarge || anime.coverImage?.large}
                      accentColor={anime.coverImage?.color}
                      initialRelations={anime.relations}
                      label="Seasons"
                      compact
                      onNavigate={() => {
                        recordActiveSearch(
                          query.trim().length >= 2
                            ? autoCorrected && didYouMean
                              ? didYouMean
                              : query
                            : displayTitle,
                          autoCorrected && didYouMean ? [query] : []
                        );
                        onClose();
                      }}
                    />

                    {isTrackableAnime(anime.status) ? (
                      <button
                        onClick={() => handleQuickAdd(anime)}
                        disabled={isAdded || isAdding}
                        className={clsx(
                          'px-3 sm:px-3.5 py-1.5 rounded-xl text-xs font-space font-semibold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer',
                          isAdded
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-600/40'
                            : 'bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white shadow-sm'
                        )}
                      >
                        {isAdding ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Tracked</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            <span>Track</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="px-2.5 py-1.5 rounded-xl text-[11px] font-space font-medium bg-white/[0.04] text-slate-400 border border-white/10 shrink-0">
                        Aired
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
