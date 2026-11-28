'use client';

import React, { useState, useEffect, useRef } from 'react';
import { AnimeWork } from '@/lib/types/anime';
import { Search, X, Plus, Check, Loader2, Tv, Film, Flame, Star, ArrowRight } from 'lucide-react';
import { CertaintyPill } from '../ui/CertaintyPill';
import { AnimeImage } from '../ui/AnimeImage';
import { TruncatedTitle } from '../ui/TruncatedTitle';
import { RelationsTriggerButton } from '../anime/RelationsModal';
import { ChibiSearchLoader } from './ChibiSearchLoader';
import { useSettings } from '@/components/providers/SettingsProvider';
import { resolveDisplayTitle, resolveSubtitle } from '@/lib/domain/titleResolver';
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
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Focus input on open and fetch trending once
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);

      if (trending.length === 0) {
        fetch('/api/anime/explore?category=trending&limit=6')
          .then((res) => res.json())
          .then((data) => {
            if (data.results) setTrending(data.results);
          })
          .catch((err) => console.error('Failed to load trending search suggestions:', err));
      }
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

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Robust debounced search with request cancellation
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

    setIsLoading(true);

    const timer = setTimeout(async () => {
      // Abort previous in-flight request to prevent race conditions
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
        setResults(data.results || []);
        setDidYouMean(data.didYouMean || null);
        setAutoCorrected(Boolean(data.autoCorrected));
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.error('Search failed:', err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 260);

    return () => {
      clearTimeout(timer);
    };
  }, [query]);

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
        setAddedIds((prev) => new Set(prev).add(anime.id));
        onAddedToLibrary?.();
      }
    } catch (err) {
      console.error('Failed to add anime:', err);
    } finally {
      setAddingId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/80 backdrop-blur-xl animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#090C16]/95 border border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh] relative z-10"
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
            placeholder="Search anime by title, English, Romaji, or synonyms..."
            className="flex-1 bg-transparent text-white placeholder-slate-500 text-sm focus:outline-none font-space"
          />
          {isLoading && <Loader2 className="w-4 h-4 text-cyan-400 animate-spin shrink-0" />}
          {query && !isLoading && (
            <button
              onClick={() => setQuery('')}
              className="text-slate-400 hover:text-white p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <span className="text-[10px] bg-black/60 border border-white/10 text-slate-400 px-2 py-0.5 rounded font-mono-numbers">
            ESC
          </span>
        </div>

        {/* Results Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {/* Typo Auto-Correction Banner */}
          {query && autoCorrected && didYouMean && (
            <div className="p-3 rounded-2xl bg-cyan-950/70 border border-cyan-500/40 text-cyan-300 text-xs font-space flex items-center justify-between shadow-sm animate-fade-in">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>
                  Showing results for <strong className="text-white font-bold">{didYouMean}</strong> (auto-corrected from "<em>{query}</em>")
                </span>
              </div>
            </div>
          )}

          {/* Initial State: Trending Recommendations Header */}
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
              <p className="text-sm font-space font-bold text-white">No anime found for "{query}"</p>
              <p className="text-xs text-slate-400 mt-1 font-space">
                Check the spelling or browse the Explore catalog for top releases.
              </p>
            </div>
          )}

          {/* Anime Items List (either results or initial trending) */}
          {(!query || (!isLoading && results.length > 0)) &&
            (query ? results : trending).map((anime) => {
              const isAdded = addedIds.has(anime.id);
              const isAdding = addingId === anime.id;
              const displayTitle = resolveDisplayTitle(anime, titleLanguage);
              const subTitle = resolveSubtitle(anime, displayTitle, titleLanguage);

              return (
                <div
                  key={anime.id}
                  className="p-3.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] hover:border-cyan-500/45 flex items-center justify-between gap-3 transition-colors duration-200 group"
                >
                  <Link
                    href={`/anime/${anime.id}`}
                    onClick={onClose}
                    className="flex items-center gap-3.5 min-w-0 flex-1"
                  >
                    <AnimeImage
                      coverImage={anime.coverImage}
                      alt={displayTitle}
                      accentColor={anime.coverImage?.color}
                      className="w-12 h-16 object-cover rounded-xl shrink-0 border border-white/10 shadow-md group-hover:scale-105 transition-transform duration-200"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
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
                        text={displayTitle}
                        className="text-sm font-space font-bold text-white group-hover:text-cyan-300 transition-colors"
                      />
                      {subTitle && (
                        <p className="text-xs text-slate-400 truncate font-space">
                          {subTitle}
                        </p>
                      )}
                    </div>
                  </Link>

                  {/* Quick Actions: Seasons + Track */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <RelationsTriggerButton
                      animeId={anime.id}
                      animeTitle={anime.canonicalTitle}
                      animeTitles={anime.titles}
                      animeCover={anime.coverImage?.extraLarge || anime.coverImage?.large}
                      accentColor={anime.coverImage?.color}
                      initialRelations={anime.relations}
                      label="Seasons"
                      compact
                      onNavigate={onClose}
                    />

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
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
