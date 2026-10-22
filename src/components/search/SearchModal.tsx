'use client';

import React, { useState, useEffect, useRef } from 'react';
import { AnimeWork } from '@/lib/types/anime';
import { Search, X, Plus, Check, Loader2, Sparkles, Tv, Film } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { CertaintyPill } from '../ui/CertaintyPill';
import Link from 'next/link';
import clsx from 'clsx';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddedToLibrary?: () => void;
}

export function SearchModal({ isOpen, onClose, onAddedToLibrary }: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AnimeWork[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
      setResults([]);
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

  // Debounced search
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/anime/search?q=${encodeURIComponent(trimmed)}&limit=10`);
        const data = await res.json();
        setResults(data.results || []);
      } catch (err) {
        console.error('Search failed:', err);
      } finally {
        setIsLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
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
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/75 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-surface border border-surface-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="p-4 border-b border-surface-border flex items-center gap-3 bg-surface-elevated/50">
          <Search className="w-5 h-5 text-indigo-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by English, Romaji, Japanese title, or synonym (e.g. Frieren, Kusuriya, Solo Leveling)..."
            className="flex-1 bg-transparent text-slate-100 placeholder-slate-500 text-sm focus:outline-none"
          />
          {isLoading && <Loader2 className="w-4 h-4 text-indigo-400 animate-spin shrink-0" />}
          {query && !isLoading && (
            <button
              onClick={() => setQuery('')}
              className="text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <span className="text-[10px] bg-slate-900 border border-slate-700/80 text-slate-400 px-2 py-0.5 rounded font-mono-numbers">
            ESC
          </span>
        </div>

        {/* Results Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {!query && (
            <div className="text-center py-12 px-4 text-slate-500">
              <Sparkles className="w-8 h-8 mx-auto mb-2 text-indigo-400/60" />
              <p className="text-sm font-medium text-slate-300">Intelligent Multi-Title Search</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Type any title or abbreviation. The platform automatically maps official seasons, episode schedules, and certainty states.
              </p>
            </div>
          )}

          {query && !isLoading && results.length === 0 && (
            <div className="text-center py-12 text-slate-500">
              <p className="text-sm text-slate-300">No matching anime found for "{query}"</p>
              <p className="text-xs text-slate-500 mt-1">
                Try alternative spelling, romaji, or standard English series title.
              </p>
            </div>
          )}

          {results.map((anime) => {
            const isAdded = addedIds.has(anime.id);
            const isAdding = addingId === anime.id;

            return (
              <div
                key={anime.id}
                className="p-3 rounded-xl bg-surface-elevated/60 hover:bg-surface-elevated border border-surface-border flex items-center justify-between gap-3 transition-colors group"
              >
                <Link
                  href={`/anime/${anime.id}`}
                  onClick={onClose}
                  className="flex items-center gap-3 min-w-0 flex-1"
                >
                  <img
                    src={anime.coverImage.large}
                    alt={anime.canonicalTitle}
                    className="w-12 h-16 object-cover rounded-lg shrink-0 border border-surface-border shadow-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <Badge variant="indigo" size="sm">
                        {anime.format === 'MOVIE' ? (
                          <Film className="w-3 h-3 inline mr-1" />
                        ) : (
                          <Tv className="w-3 h-3 inline mr-1" />
                        )}
                        {anime.format}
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
                    <h3 className="text-sm font-semibold text-slate-100 group-hover:text-indigo-300 transition-colors truncate">
                      {anime.canonicalTitle}
                    </h3>
                    <p className="text-xs text-slate-400 truncate">
                      {anime.titles.romaji}
                      {anime.titles.native ? ` • ${anime.titles.native}` : ''}
                    </p>
                    <div className="text-[11px] text-slate-400 mt-1 font-mono-numbers">
                      {anime.episodesAnnounced
                        ? `${anime.episodesAnnounced} eps announced`
                        : 'Episode total unannounced'}
                      {anime.nextEpisode &&
                        ` • Ep ${anime.nextEpisode.episodeNumber} in schedule`}
                    </div>
                  </div>
                </Link>

                <div className="shrink-0 flex items-center gap-2">
                  <button
                    onClick={() => handleQuickAdd(anime)}
                    disabled={isAdded || isAdding}
                    className={clsx(
                      'px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer',
                      isAdded
                        ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/60'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/25 active:bg-indigo-700'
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
