'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { AnimeWork, EpisodeItem } from '@/lib/types/anime';
import { UserTrackingRecord, UserTrackingStatus } from '@/lib/types/library';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CertaintyPill } from '@/components/ui/CertaintyPill';
import { CountdownClock } from '@/components/ui/CountdownClock';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { EpisodeScheduleList } from '@/components/anime/EpisodeScheduleList';
import { ProvenanceCard } from '@/components/anime/ProvenanceCard';
import {
  Calendar,
  Clock,
  Tv,
  Film,
  Plus,
  Check,
  Star,
  ExternalLink,
  ChevronRight,
  Radio,
  Bookmark,
  Sparkles,
  ArrowLeft
} from 'lucide-react';
import clsx from 'clsx';

export default function AnimeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [anime, setAnime] = useState<AnimeWork | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeItem[]>([]);
  const [tracking, setTracking] = useState<UserTrackingRecord | null>(null);
  const [userTimezone, setUserTimezone] = useState('UTC');
  const [isLoading, setIsLoading] = useState(true);

  // Quick edit state
  const [watchStatus, setWatchStatus] = useState<UserTrackingStatus>('WATCHING');
  const [episodesWatched, setEpisodesWatched] = useState<number>(0);
  const [userScore, setUserScore] = useState<number | null>(null);

  const fetchAnimeData = async () => {
    setIsLoading(true);
    try {
      // 1. Fetch settings for timezone
      const setRes = await fetch('/api/settings');
      const setData = await setRes.json();
      if (setData.settings?.preferredTimezone) {
        setUserTimezone(setData.settings.preferredTimezone);
      }

      // 2. Fetch anime details
      const res = await fetch(`/api/anime/${id}`);
      if (!res.ok) throw new Error('Not found');
      const data = await res.json();
      setAnime(data.anime);
      setEpisodes(data.episodes || []);
      setTracking(data.tracking || null);

      if (data.tracking) {
        setWatchStatus(data.tracking.status);
        setEpisodesWatched(data.tracking.episodesWatched);
        setUserScore(data.tracking.userScore);
      }
    } catch (err) {
      console.error('Failed to load anime:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      fetchAnimeData();
    }
  }, [id]);

  const handleSaveTracking = async () => {
    if (!anime) return;
    try {
      const res = await fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          animeId: anime.id,
          status: watchStatus,
          episodesWatched,
          score: userScore
        })
      });
      if (res.ok) {
        const data = await res.json();
        setTracking(data.record);
      }
    } catch (err) {
      console.error('Failed to save tracking:', err);
    }
  };

  const handleEpisodeWatchedToggle = async (epNum: number) => {
    if (!anime) return;
    const newWatched = episodesWatched >= epNum ? epNum - 1 : epNum;
    setEpisodesWatched(newWatched);

    try {
      const res = await fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          animeId: anime.id,
          status: watchStatus,
          episodesWatched: newWatched,
          score: userScore
        })
      });
      if (res.ok) {
        const data = await res.json();
        setTracking(data.record);
      }
    } catch (err) {
      console.error('Failed to update progress:', err);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-72 rounded-3xl bg-white/[0.02] border border-white/[0.06]" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="h-96 rounded-2xl bg-white/[0.02] border border-white/[0.06]" />
          <div className="md:col-span-2 h-96 rounded-2xl bg-white/[0.02] border border-white/[0.06]" />
        </div>
      </div>
    );
  }

  if (!anime) {
    return (
      <div className="glass-panel rounded-3xl p-16 text-center border-white/[0.08] shadow-2xl relative overflow-hidden">
        <span className="kanji-watermark top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-9xl">無</span>
        <div className="relative z-10 space-y-4">
          <h2 className="text-xl font-syne font-bold text-white">Anime Series Not Found</h2>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            The requested series identifier could not be retrieved from the persistent store or upstream providers.
          </p>
          <Link href="/schedule">
            <Button variant="primary" size="md">
              Return to Broadcast Schedule
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Back button */}
      <div>
        <Link
          href="/schedule"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-cyan-300 font-space transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Schedule</span>
        </Link>
      </div>

      {/* Hero Banner with Poster & Titles */}
      <div className="relative rounded-3xl overflow-hidden glass-panel border border-white/[0.12] shadow-2xl">
        {/* Banner image backdrop */}
        {anime.bannerImage ? (
          <div className="absolute inset-0 h-80 sm:h-96 w-full overflow-hidden opacity-25">
            <img
              src={anime.bannerImage}
              alt=""
              className="w-full h-full object-cover blur-sm scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#050608]/40 via-[#0B0E17]/90 to-[#0B0E17]" />
          </div>
        ) : (
          <div className="absolute inset-0 h-80 sm:h-96 w-full overflow-hidden opacity-15">
            <img
              src={anime.coverImage.large}
              alt=""
              className="w-full h-full object-cover blur-md scale-110"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#050608]/40 via-[#0B0E17]/90 to-[#0B0E17]" />
          </div>
        )}

        <div className="relative p-6 sm:p-8 pt-8 sm:pt-10 flex flex-col md:flex-row gap-6 sm:gap-8 items-start z-10">
          {/* Cover Poster */}
          <div className="w-36 sm:w-48 shrink-0 rounded-2xl overflow-hidden border-2 border-cyan-500/40 shadow-2xl shadow-black/80 bg-black">
            <img
              src={anime.coverImage.large}
              alt={anime.canonicalTitle}
              className="w-full h-auto aspect-[3/4.2] object-cover"
            />
          </div>

          {/* Details & Title Block */}
          <div className="flex-1 space-y-3 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-space font-medium bg-black/60 backdrop-blur-md text-cyan-300 border border-cyan-500/30">
                {anime.format === 'MOVIE' ? (
                  <Film className="w-3.5 h-3.5 text-cyan-400" />
                ) : (
                  <Tv className="w-3.5 h-3.5 text-cyan-400" />
                )}
                {anime.format}
              </span>
              <span
                className={clsx(
                  'px-2.5 py-0.5 rounded-full text-xs font-space font-medium flex items-center gap-1.5',
                  anime.status === 'RELEASING'
                    ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-500/50'
                    : 'bg-white/[0.04] text-slate-300 border border-white/10'
                )}
              >
                {anime.status === 'RELEASING' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                )}
                {anime.status}
              </span>
              <CertaintyPill certainty={anime.episodeCountCertainty} />
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-syne font-extrabold text-white tracking-tight leading-tight">
              {anime.canonicalTitle}
            </h1>

            <div className="text-xs sm:text-sm text-slate-300 font-space space-x-2">
              <span className="text-slate-300">{anime.titles.romaji}</span>
              {anime.titles.native && (
                <>
                  <span className="text-slate-600">•</span>
                  <span className="text-slate-400 font-normal">{anime.titles.native}</span>
                </>
              )}
            </div>

            {/* Studios and Genres */}
            <div className="flex items-center gap-2 flex-wrap pt-1">
              {anime.studios.map((st) => (
                <span
                  key={st}
                  className="px-2.5 py-0.5 rounded-lg text-xs font-space font-semibold bg-indigo-950/60 text-indigo-300 border border-indigo-700/50"
                >
                  {st}
                </span>
              ))}
              {anime.genres.map((g) => (
                <span
                  key={g}
                  className="px-2.5 py-0.5 rounded-lg text-xs font-space font-medium bg-white/[0.04] text-slate-300 border border-white/10"
                >
                  {g}
                </span>
              ))}
            </div>

            {/* Next Airing Broadcast Banner if Releasing */}
            {anime.nextEpisode?.airingAtUnix && (
              <div className="mt-4 p-4 rounded-2xl glass-dock border border-cyan-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase text-cyan-300 font-mono-numbers">
                    <Radio className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                    Episode {anime.nextEpisode.episodeNumber} Broadcast Scheduled
                  </div>
                  <div className="text-xs text-slate-300 font-space">
                    Airs in local timezone ({userTimezone.split('/').pop()?.replace('_', ' ')}):{' '}
                    <span className="font-mono-numbers text-white font-semibold">
                      {new Date(anime.nextEpisode.airingAtUnix * 1000).toLocaleString([], {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                </div>
                <CountdownClock airingAtUnix={anime.nextEpisode.airingAtUnix} size="md" className="bg-black/70 border-cyan-500/40" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main 2-Column Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Tracking Card & Provenance & Streaming */}
        <div className="space-y-6">
          {/* Personal Watch Tracking Widget */}
          <div className="glass-panel p-5 rounded-2xl border border-white/[0.08] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-space font-bold text-sm text-white flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-cyan-400" />
                Personal Watch Status
              </h3>
              {tracking && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-space font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-600/50">
                  Tracked
                </span>
              )}
            </div>

            {/* Status Select Buttons */}
            <div className="grid grid-cols-3 gap-1.5">
              {(['WATCHING', 'COMPLETED', 'PLANNING', 'ON_HOLD', 'DROPPED'] as UserTrackingStatus[]).map(
                (st) => (
                  <button
                    key={st}
                    onClick={() => setWatchStatus(st)}
                    className={clsx(
                      'py-1.5 text-center text-xs font-space font-medium rounded-xl border transition-all cursor-pointer',
                      watchStatus === st
                        ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white border-transparent shadow-sm'
                        : 'bg-white/[0.03] text-slate-400 border-white/[0.08] hover:text-white hover:bg-white/[0.06]'
                    )}
                  >
                    {st.replace('_', ' ')}
                  </button>
                )
              )}
            </div>

            {/* Episodes progress slider / input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-300 font-space">
                <span>Episodes Watched:</span>
                <span className="font-mono-numbers font-bold text-white">
                  {episodesWatched} / {anime.episodesAnnounced || '?'}
                </span>
              </div>
              <ProgressBar current={episodesWatched} total={anime.episodesAnnounced} showLabels={false} />
            </div>

            {/* Rating */}
            <div>
              <label className="text-xs text-slate-300 block mb-1.5 font-space">Personal Rating (1-10)</label>
              <div className="flex items-center gap-1 overflow-x-auto pb-1">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                  <button
                    key={num}
                    onClick={() => setUserScore(userScore === num ? null : num)}
                    className={clsx(
                      'w-7 h-7 rounded-lg text-xs font-bold font-mono-numbers border flex items-center justify-center transition-all cursor-pointer',
                      userScore === num
                        ? 'bg-amber-400 text-black border-amber-300 shadow-md shadow-amber-500/20'
                        : 'bg-white/[0.03] text-slate-400 border-white/[0.08] hover:border-amber-400/50'
                    )}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>

            <Button variant="primary" size="sm" className="w-full" onClick={handleSaveTracking}>
              Save Watch Progress
            </Button>
          </div>

          {/* Provenance Card */}
          <ProvenanceCard anime={anime} />

          {/* Streaming Availability Links */}
          {anime.externalLinks.length > 0 && (
            <div className="glass-panel p-4 rounded-2xl border border-white/[0.08] space-y-2.5">
              <h4 className="text-xs font-space font-bold uppercase tracking-wider text-slate-300">
                Official Streaming & Links
              </h4>
              <div className="space-y-1.5">
                {anime.externalLinks.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-xs text-slate-200 hover:text-white transition-colors group"
                  >
                    <span className="font-space">{link.site}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 transition-colors" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Related Seasons / Franchise Relations */}
          {anime.relations.length > 0 && (
            <div className="glass-panel p-4 rounded-2xl border border-white/[0.08] space-y-2.5">
              <h4 className="text-xs font-space font-bold uppercase tracking-wider text-slate-300">
                Franchise & Related Seasons
              </h4>
              <div className="space-y-1.5">
                {anime.relations.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/anime/${rel.id}`}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-xs text-slate-200 transition-colors group"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] text-cyan-400 font-bold block font-mono-numbers">
                        {rel.relationType}
                      </span>
                      <span className="truncate block font-space font-medium group-hover:text-cyan-300">
                        {rel.title}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Synopsis & Full Episode Schedule Table */}
        <div className="lg:col-span-2 space-y-6">
          {/* Synopsis */}
          <div className="glass-panel p-6 rounded-2xl border border-white/[0.08] space-y-2.5">
            <h3 className="font-space font-bold text-sm text-white uppercase tracking-wider">
              Season Synopsis
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed font-space">
              {anime.synopsis || 'No official synopsis available for this season.'}
            </p>
          </div>

          {/* Episode List & Airing Schedule */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-syne font-bold text-lg text-white flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-cyan-400" />
                  Broadcast Schedule & Episodes
                </h3>
                <p className="text-xs text-slate-400 font-space mt-0.5">
                  Times displayed in {userTimezone}. Click checkmark to log watched episodes.
                </p>
              </div>
              <span className="text-xs font-mono-numbers text-slate-300 bg-white/[0.04] px-3 py-1 rounded-xl border border-white/10">
                {episodes.length} Episodes Listed
              </span>
            </div>

            <EpisodeScheduleList
              episodes={episodes}
              userWatchedCount={episodesWatched}
              onEpisodeWatchedToggle={handleEpisodeWatchedToggle}
              userTimezone={userTimezone}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
