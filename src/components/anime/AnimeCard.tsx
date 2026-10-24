'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AnimeWork } from '@/lib/types/anime';
import { Badge } from '../ui/Badge';
import { CertaintyPill } from '../ui/CertaintyPill';
import { CountdownClock } from '../ui/CountdownClock';
import { Plus, Check, Loader2, Tv, Film, Sparkles, Clock, Calendar } from 'lucide-react';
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

  const subTitle =
    anime.titles.romaji && anime.titles.romaji !== displayTitle
      ? anime.titles.romaji
      : anime.titles.native && anime.titles.native !== displayTitle
      ? anime.titles.native
      : null;

  const handleTrackToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (isTracked) return;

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
    <div className="holographic-card rounded-2xl overflow-hidden flex flex-col h-full group select-none">
      {/* Poster Media Section */}
      <Link
        href={`/anime/${anime.id}`}
        className="relative aspect-[3/4.2] w-full overflow-hidden block bg-[#0B0E17]"
      >
        <img
          src={anime.coverImage.large}
          alt={displayTitle}
          className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-700 ease-out"
          loading="lazy"
        />

        {/* Ambient Japanese Kanji Watermark */}
        <span className="kanji-watermark -top-2 -right-2 text-6xl text-white select-none">
          {anime.status === 'RELEASING' ? '放映' : '完結'}
        </span>

        {/* Multi-tier Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#080A10] via-[#080A10]/30 to-transparent opacity-90 group-hover:opacity-75 transition-opacity duration-300" />

        {/* Top Floating Badges */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5 z-10">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-space font-semibold bg-black/60 backdrop-blur-md text-cyan-300 border border-cyan-500/30">
            {anime.format === 'MOVIE' ? (
              <Film className="w-3 h-3 text-cyan-400" />
            ) : (
              <Tv className="w-3 h-3 text-cyan-400" />
            )}
            {anime.format}
          </span>

          <CertaintyPill certainty={anime.episodeCountCertainty} />
        </div>

        {/* Live Airing Countdown / Status Strip */}
        <div className="absolute bottom-3 left-3 right-3 z-10">
          {anime.nextEpisode?.airingAtUnix ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono-numbers">
                <span className="text-cyan-300 font-bold flex items-center gap-1 tracking-wide">
                  <Calendar className="w-3 h-3 text-cyan-400" />
                  EPISODE {anime.nextEpisode.episodeNumber}
                </span>
                <span className="text-[9px] text-slate-400 uppercase tracking-widest font-space">
                  LIVE CADENCE
                </span>
              </div>
              <CountdownClock airingAtUnix={anime.nextEpisode.airingAtUnix} size="sm" className="w-full justify-center bg-black/75 backdrop-blur-md border-cyan-500/30 shadow-lg shadow-cyan-950/30" />
            </div>
          ) : (
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 text-[11px] text-slate-300 font-space">
              <span className="flex items-center gap-1.5">
                <span
                  className={clsx(
                    'w-1.5 h-1.5 rounded-full',
                    anime.status === 'RELEASING'
                      ? 'bg-emerald-400 animate-pulse'
                      : anime.status === 'FINISHED'
                      ? 'bg-slate-400'
                      : 'bg-indigo-400'
                  )}
                />
                {anime.status === 'RELEASING'
                  ? 'Airing Season'
                  : anime.status === 'FINISHED'
                  ? 'Completed'
                  : 'Upcoming'}
              </span>
              <span className="font-mono-numbers text-slate-400 text-[10px]">
                {anime.episodesAnnounced ? `${anime.episodesAnnounced} Eps` : 'TBA'}
              </span>
            </div>
          )}
        </div>
      </Link>

      {/* Title & Metadata Details */}
      <div className="p-3.5 flex flex-col justify-between flex-1 gap-2.5 bg-[#090C15]/90 border-t border-white/[0.06]">
        <div>
          <Link
            href={`/anime/${anime.id}`}
            title={displayTitle}
            className="font-space font-bold text-sm text-slate-100 group-hover:text-cyan-300 transition-colors line-clamp-1 leading-snug"
          >
            {displayTitle}
          </Link>
          {subTitle && (
            <p className="text-[11px] text-slate-400 line-clamp-1 font-mono-numbers mt-0.5">
              {subTitle}
            </p>
          )}
        </div>

        {/* Genres & Year */}
        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-white/[0.04]">
          <div className="flex items-center gap-1.5 line-clamp-1 max-w-[70%]">
            {anime.genres.slice(0, 2).map((genre) => (
              <span
                key={genre}
                className="px-1.5 py-0.5 rounded bg-white/[0.04] text-[10px] text-slate-300 font-space"
              >
                {genre}
              </span>
            ))}
          </div>

          <span className="font-mono-numbers text-[10px] text-slate-400">
            {anime.seasons?.[0]?.seasonYear || (anime.episodesAnnounced ? `${anime.episodesAnnounced} eps` : 'TV')}
          </span>
        </div>

        {/* Action Button: Track in Library */}
        <button
          onClick={handleTrackToggle}
          disabled={isTracked || isAdding}
          className={clsx(
            'w-full py-1.5 px-3 rounded-xl text-xs font-space font-semibold flex items-center justify-center gap-1.5 transition-all duration-200 cursor-pointer shadow-sm',
            isTracked
              ? 'bg-emerald-950/40 text-emerald-300 border border-emerald-600/40 cursor-default'
              : 'bg-white/[0.05] hover:bg-gradient-to-r hover:from-indigo-600 hover:to-cyan-600 text-slate-200 hover:text-white border border-white/10 hover:border-transparent hover:shadow-cyan-500/20'
          )}
        >
          {isAdding ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Tracking...</span>
            </>
          ) : isTracked ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>In Watchlist</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5 text-cyan-400" />
              <span>Track Schedule</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
