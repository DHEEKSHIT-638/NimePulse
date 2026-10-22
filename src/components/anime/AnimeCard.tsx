'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AnimeWork } from '@/lib/types/anime';
import { Badge } from '../ui/Badge';
import { CertaintyPill } from '../ui/CertaintyPill';
import { CountdownClock } from '../ui/CountdownClock';
import { Plus, Check, Loader2, Tv, Film, Calendar } from 'lucide-react';
import clsx from 'clsx';

interface AnimeCardProps {
  anime: AnimeWork;
  isTracked?: boolean;
  onTrackChange?: () => void;
  preferredTitleLanguage?: 'romaji' | 'english' | 'native';
}

export function AnimeCard({
  anime,
  isTracked: initialTracked = false,
  onTrackChange,
  preferredTitleLanguage = 'english'
}: AnimeCardProps) {
  const [isTracked, setIsTracked] = useState(initialTracked);
  const [isAdding, setIsAdding] = useState(false);

  const displayTitle =
    preferredTitleLanguage === 'english' && anime.titles.english
      ? anime.titles.english
      : preferredTitleLanguage === 'native' && anime.titles.native
      ? anime.titles.native
      : anime.canonicalTitle;

  const handleTrackToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (isTracked) return; // Keep tracked or open modal

    setIsAdding(true);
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
        setIsTracked(true);
        onTrackChange?.();
      }
    } catch (err) {
      console.error('Failed to track:', err);
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div className="glass-panel glass-card-interactive rounded-2xl overflow-hidden flex flex-col h-full group border-surface-border hover:border-indigo-500/50">
      {/* Poster Media Section */}
      <Link href={`/anime/${anime.id}`} className="relative aspect-[3/4] w-full overflow-hidden block bg-slate-900">
        <img
          src={anime.coverImage.large}
          alt={displayTitle}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
        />

        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/20 to-transparent opacity-80" />

        {/* Badges on top of poster */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1">
          <Badge variant="indigo" size="sm">
            {anime.format === 'MOVIE' ? (
              <Film className="w-3 h-3 inline mr-1" />
            ) : (
              <Tv className="w-3 h-3 inline mr-1" />
            )}
            {anime.format}
          </Badge>
          <CertaintyPill certainty={anime.episodeCountCertainty} />
        </div>

        {/* Live Airing Countdown / Status Strip */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5">
          {anime.nextEpisode?.airingAtUnix ? (
            <div className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-cyan-300 flex items-center gap-1 font-mono-numbers">
                <Calendar className="w-3 h-3" />
                Ep {anime.nextEpisode.episodeNumber} Airing
              </span>
              <CountdownClock airingAtUnix={anime.nextEpisode.airingAtUnix} size="sm" />
            </div>
          ) : (
            <Badge
              variant={anime.status === 'RELEASING' ? 'cyan' : 'slate'}
              size="sm"
              pulse={anime.status === 'RELEASING'}
            >
              {anime.status}
            </Badge>
          )}
        </div>
      </Link>

      {/* Content Section */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <Link href={`/anime/${anime.id}`} className="block">
            <h3 className="font-semibold text-sm text-slate-100 group-hover:text-indigo-300 transition-colors line-clamp-2 leading-snug">
              {displayTitle}
            </h3>
          </Link>
          <p className="text-xs text-slate-400 mt-1 line-clamp-1">
            {anime.titles.romaji !== displayTitle ? anime.titles.romaji : (anime.studios[0] || 'Studio TBD')}
          </p>
        </div>

        {/* Footer info & tracking button */}
        <div className="pt-2 border-t border-surface-border flex items-center justify-between gap-2">
          <div className="text-[11px] font-mono-numbers text-slate-400">
            {anime.episodesAnnounced ? (
              <span>{anime.episodesAnnounced} eps</span>
            ) : (
              <span className="text-slate-500">Unannounced</span>
            )}
          </div>

          <button
            onClick={handleTrackToggle}
            disabled={isTracked || isAdding}
            className={clsx(
              'px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 transition-all cursor-pointer',
              isTracked
                ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/60'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm shadow-indigo-600/30 active:bg-indigo-700'
            )}
          >
            {isAdding ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : isTracked ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span>Tracked</span>
              </>
            ) : (
              <>
                <Plus className="w-3 h-3" />
                <span>Track</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
