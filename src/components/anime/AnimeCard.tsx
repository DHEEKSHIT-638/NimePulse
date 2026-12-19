'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AnimeWork } from '@/lib/types/anime';
import { CertaintyPill } from '../ui/CertaintyPill';
import { CountdownClock } from '../ui/CountdownClock';
import { AnimeImage } from '../ui/AnimeImage';
import { TruncatedTitle } from '../ui/TruncatedTitle';
import { RelationsTriggerButton } from './RelationsModal';
import { resolveDisplayTitle, resolveSubtitle } from '@/lib/domain/titleResolver';
import { reconcileAnimeAiringState } from '@/lib/domain/airingStatus';
import { isTrackableAnime } from '@/lib/domain/trackability';
import { OriginPage, saveOriginSource } from '@/lib/domain/navigationContext';
import { getClientTrackedIds, upsertClientTrack } from '@/lib/storage/clientVault';
import { seedClientAnimePreview } from '@/lib/cache/clientDataCache';
import { sanitizeHexColor } from '@/lib/security/validators';
import { Plus, Check, Loader2, Tv, Film, Calendar } from 'lucide-react';
import clsx from 'clsx';

interface AnimeCardProps {
  anime: AnimeWork;
  isTracked?: boolean;
  onTrackChange?: () => void;
  preferredTitleLanguage?: 'romaji' | 'english' | 'native';
  fromSource?: OriginPage;
}

export function AnimeCard({
  anime: rawAnime,
  isTracked: initialTracked = false,
  onTrackChange,
  preferredTitleLanguage = 'english',
  fromSource
}: AnimeCardProps) {
  const anime = React.useMemo(() => reconcileAnimeAiringState(rawAnime), [rawAnime]);
  const [isTracked, setIsTracked] = useState(initialTracked);
  const [isAdding, setIsAdding] = useState(false);

  React.useEffect(() => {
    setIsTracked(initialTracked || getClientTrackedIds().has(anime.id));
  }, [initialTracked, anime.id]);

  React.useEffect(() => {
    const syncTracked = () => {
      if (getClientTrackedIds().has(anime.id)) {
        setIsTracked(true);
      }
    };
    window.addEventListener('nimepulse:library-changed', syncTracked);
    return () => window.removeEventListener('nimepulse:library-changed', syncTracked);
  }, [anime.id]);

  const displayTitle = resolveDisplayTitle(anime, preferredTitleLanguage);
  const subTitle = resolveSubtitle(anime, displayTitle, preferredTitleLanguage);
  const accentColor = sanitizeHexColor(anime.coverImage?.color, '#06B6D4');
  const detailHref = fromSource ? `/anime/${anime.id}?from=${fromSource}` : `/anime/${anime.id}`;
  const canTrack = isTrackableAnime(anime.status);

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
        const data = await res.json().catch(() => null);
        if (data?.record) {
          upsertClientTrack(data.record, anime);
        }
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
    <div
      className="holographic-card rounded-2xl overflow-hidden flex flex-col h-full group select-none"
      style={{
        boxShadow: '0 10px 30px -12px rgba(0, 0, 0, 0.7)'
      }}
    >
      {/* Signature Anime Color Top Accent Bar */}
      <div
        className="h-[2.5px] w-full shrink-0 opacity-85 group-hover:opacity-100 transition-opacity duration-200"
        style={{
          background: `linear-gradient(90deg, ${accentColor}, #06B6D4, #FB7185)`
        }}
      />

      {/* Poster Media Section */}
      <Link
        href={detailHref}
        onClick={() => {
          seedClientAnimePreview(anime.id, anime);
          if (fromSource) saveOriginSource(fromSource);
        }}
        className="relative aspect-[3/4.2] w-full overflow-hidden block bg-[#0B0E17]"
        style={{ viewTransitionName: `anime-cover-${anime.id}` }}
      >
        <AnimeImage
          coverImage={anime.coverImage}
          alt={displayTitle}
          accentColor={accentColor}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
          loading="lazy"
        />

        {/* Subtle Gradient overlay for legibility */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#080A12] via-[#080A12]/25 to-transparent opacity-90 group-hover:opacity-75 transition-opacity duration-300" />

        {/* Top Floating Badges */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5 z-10">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-space font-semibold bg-black/80 text-cyan-300 border border-cyan-500/35">
            {anime.format === 'MOVIE' ? (
              <Film className="w-3 h-3 text-rose-400" />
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
                <span className="text-[9px] text-amber-300/90 uppercase tracking-widest font-space">
                  LIVE CADENCE
                </span>
              </div>
              <CountdownClock airingAtUnix={anime.nextEpisode.airingAtUnix} size="sm" className="w-full justify-center bg-black/75 backdrop-blur-md border-cyan-500/30 shadow-lg shadow-cyan-950/30" />
            </div>
          ) : (
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-black/65 backdrop-blur-md border border-white/10 text-[11px] text-slate-300 font-space">
              <span className="flex items-center gap-1.5">
                <span
                  className={clsx(
                    'w-1.5 h-1.5 rounded-full',
                    anime.status === 'RELEASING'
                      ? 'bg-emerald-400 animate-pulse'
                      : anime.status === 'FINISHED'
                      ? 'bg-indigo-400'
                      : 'bg-amber-400'
                  )}
                />
                {anime.status === 'RELEASING'
                  ? 'Airing Season'
                  : anime.status === 'FINISHED'
                  ? 'Completed'
                  : 'Upcoming'}
              </span>
              <span className="font-mono-numbers text-slate-300 text-[10px]">
                {anime.episodesAnnounced ? `${anime.episodesAnnounced} Eps` : 'TBA'}
              </span>
            </div>
          )}
        </div>
      </Link>

      {/* Title & Metadata Details */}
      <div className="p-3.5 flex flex-col justify-between flex-1 gap-2.5 bg-[#0A0D18]/95 border-t border-white/[0.06]">
        <div>
          <Link
            href={detailHref}
            onClick={() => {
              seedClientAnimePreview(anime.id, anime);
              if (fromSource) saveOriginSource(fromSource);
            }}
            className="block"
          >
            <TruncatedTitle
              as="h3"
              text={displayTitle}
              className="font-space font-bold text-sm text-slate-100 group-hover:text-cyan-300 transition-colors leading-snug"
            />
          </Link>
          {subTitle && (
            <p className="text-[11px] text-slate-400 line-clamp-1 font-mono-numbers mt-0.5">
              {subTitle}
            </p>
          )}
        </div>

        {/* Genres & Year */}
        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-white/[0.05]">
          <div className="flex items-center gap-1.5 line-clamp-1 max-w-[74%]">
            {anime.genres.slice(0, 2).map((genre, idx) => (
              <span
                key={genre}
                className={clsx(
                  'px-1.5 py-0.5 rounded text-[10px] font-space border',
                  idx === 0
                    ? 'bg-indigo-950/60 text-indigo-200 border-indigo-500/25'
                    : 'bg-rose-950/50 text-rose-200 border-rose-500/25'
                )}
              >
                {genre}
              </span>
            ))}
          </div>

          <span className="font-mono-numbers text-[10px] text-amber-300/85">
            {anime.seasons?.[0]?.seasonYear || (anime.episodesAnnounced ? `${anime.episodesAnnounced} eps` : 'TV')}
          </span>
        </div>

        {/* Action Buttons: Track in Library (airing/upcoming only) + Seasons/Relations */}
        <div className="flex items-center gap-1.5 pt-0.5">
          {canTrack && (
            <button
              onClick={handleTrackToggle}
              disabled={isTracked || isAdding}
              className={clsx(
                'flex-1 min-w-0 py-1.5 px-2.5 rounded-xl text-xs font-space font-semibold flex items-center justify-center gap-1.5 transition-colors duration-200 active:scale-[0.98] cursor-pointer shadow-sm whitespace-nowrap',
                isTracked
                  ? 'bg-emerald-950/55 text-emerald-300 border border-emerald-500/45 cursor-default'
                  : 'bg-gradient-to-r from-indigo-600/25 via-cyan-600/20 to-indigo-600/25 hover:from-indigo-600 hover:via-cyan-600 hover:to-rose-500 text-slate-100 hover:text-white border border-cyan-500/30 hover:border-transparent'
              )}
            >
              {isAdding ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="truncate">Saving...</span>
                </>
              ) : isTracked ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">Tracked</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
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
            accentColor={accentColor}
            initialRelations={anime.relations}
            label={canTrack ? 'Seasons' : 'Seasons & Info'}
            compact={canTrack}
            className={clsx('py-1.5', canTrack ? 'shrink-0' : 'w-full justify-center')}
          />
        </div>
      </div>
    </div>
  );
}
