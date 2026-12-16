'use client';

import React, { Suspense, useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { AnimeWork, AnimeRelation, EpisodeItem } from '@/lib/types/anime';
import { UserTrackingRecord, UserTrackingStatus } from '@/lib/types/library';
import { Button } from '@/components/ui/Button';
import { CertaintyPill } from '@/components/ui/CertaintyPill';
import { CountdownClock } from '@/components/ui/CountdownClock';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { AnimeImage } from '@/components/ui/AnimeImage';
import { RelationsTriggerButton } from '@/components/anime/RelationsModal';
import { EpisodeScheduleList } from '@/components/anime/EpisodeScheduleList';
import { ProvenanceCard } from '@/components/anime/ProvenanceCard';
import { useSettings } from '@/components/providers/SettingsProvider';
import { resolveDisplayTitle, resolveSubtitle } from '@/lib/domain/titleResolver';
import { needsAnimeMetadataRefresh, reconcileAnimeAiringState } from '@/lib/domain/airingStatus';
import { getOriginSource, OriginPage, saveOriginSource } from '@/lib/domain/navigationContext';
import { groupAnimeRelations } from '@/lib/domain/relationGroups';
import { isTrackableAnime } from '@/lib/domain/trackability';
import { isSafeHttpUrl, sanitizeHexColor } from '@/lib/security/validators';
import { getClientAnimePreview, getClientCached, setClientCached } from '@/lib/cache/clientDataCache';
import { useIsomorphicLayoutEffect } from '@/lib/hooks/useIsomorphicLayoutEffect';
import { readClientLibrary, upsertClientTrack } from '@/lib/storage/clientVault';
import {
  Calendar,
  Tv,
  Film,
  ExternalLink,
  ChevronRight,
  Radio,
  Bookmark,
  ArrowLeft,
  Check,
  CheckCircle2,
  Plus,
  Loader2
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import clsx from 'clsx';

function ContextBackLink() {
  const searchParams = useSearchParams();
  const [origin, setOrigin] = useState<OriginPage>('schedule');

  useEffect(() => {
    const param = searchParams.get('from');
    if (param === 'explore' || param === 'schedule' || param === 'library') {
      saveOriginSource(param);
      setOrigin(param);
    } else {
      const remembered = getOriginSource();
      if (remembered) setOrigin(remembered);
    }
  }, [searchParams]);

  const target =
    origin === 'explore'
      ? { href: '/explore?restore=1', label: 'Back to Explore', preserveScroll: true }
      : origin === 'library'
      ? { href: '/library', label: 'Back to Library', preserveScroll: false }
      : { href: '/schedule?restore=1', label: 'Back to Schedule', preserveScroll: true };

  return (
    <Link
      href={target.href}
      scroll={!target.preserveScroll}
      className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-cyan-300 font-space font-medium px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition-colors"
    >
      <ArrowLeft className="w-3.5 h-3.5" />
      <span>{target.label}</span>
    </Link>
  );
}

interface AnimeDetailClientProps {
  animeId: string;
  initialAnime?: AnimeWork | null;
  initialEpisodes?: EpisodeItem[];
  initialTracking?: UserTrackingRecord | null;
}

export function AnimeDetailClient({
  animeId,
  initialAnime = null,
  initialEpisodes = [],
  initialTracking = null
}: AnimeDetailClientProps) {
  const { titleLanguage, timezone } = useSettings();
  const [anime, setAnime] = useState<AnimeWork | null>(() =>
    initialAnime ? reconcileAnimeAiringState(initialAnime) : null
  );
  const [franchiseRelations, setFranchiseRelations] = useState<AnimeRelation[]>(
    initialAnime?.relations || []
  );
  const [episodes, setEpisodes] = useState<EpisodeItem[]>(initialEpisodes);
  const [tracking, setTracking] = useState<UserTrackingRecord | null>(initialTracking);
  const [isLoading, setIsLoading] = useState(!initialAnime);
  const [isQuickTracking, setIsQuickTracking] = useState(false);

  // Quick edit state
  const [watchStatus, setWatchStatus] = useState<UserTrackingStatus>(
    initialTracking?.status || 'WATCHING'
  );
  const [episodesWatched, setEpisodesWatched] = useState<number>(
    initialTracking?.episodesWatched || 0
  );
  const [userScore, setUserScore] = useState<number | null>(
    initialTracking?.userScore ?? null
  );

  // Immediately hydrate local client vault tracking state so tracked shows never flicker missing
  useEffect(() => {
    const syncLocalTracking = () => {
      const vaultMatch = readClientLibrary().find((r) => r.animeId === animeId);
      if (vaultMatch) {
        setTracking((prev) => prev || vaultMatch);
        setWatchStatus(vaultMatch.status);
        setEpisodesWatched(vaultMatch.episodesWatched);
        setUserScore(vaultMatch.userScore);
      }
    };
    syncLocalTracking();
    window.addEventListener('nimepulse:library-changed', syncLocalTracking);
    return () => window.removeEventListener('nimepulse:library-changed', syncLocalTracking);
  }, [animeId]);

  // Synchronously hydrate cached detail or preview before first paint so clicks open instantly
  useIsomorphicLayoutEffect(() => {
    if (!animeId || initialAnime) return;
    const cached = getClientCached<{ anime: AnimeWork; relations: AnimeRelation[]; episodes: EpisodeItem[] }>(
      `anime:${animeId}`,
      5 * 60 * 1000
    );
    if (cached?.anime) {
      setAnime(reconcileAnimeAiringState(cached.anime));
      setFranchiseRelations(
        cached.relations.length > 0 ? cached.relations : cached.anime.relations || []
      );
      setEpisodes(cached.episodes || []);
      setIsLoading(false);
      return;
    }

    const preview = getClientAnimePreview<AnimeWork>(animeId);
    if (preview) {
      setAnime(reconcileAnimeAiringState(preview));
      setFranchiseRelations(preview.relations || []);
      setIsLoading(false);
    }
  }, [animeId, initialAnime]);

  const fetchAnimeData = useCallback(
    async (forceRefresh = false) => {
      if (!animeId) return;
      const cacheKey = `anime:${animeId}`;
      const cached = !forceRefresh
        ? getClientCached<{ anime: AnimeWork; relations: AnimeRelation[]; episodes: EpisodeItem[] }>(
            cacheKey,
            5 * 60 * 1000
          )
        : null;

      const cachedIsStale = cached?.anime ? needsAnimeMetadataRefresh(cached.anime).refresh : false;
      const shouldBypass = forceRefresh || cachedIsStale;

      if (cached) {
        setAnime(reconcileAnimeAiringState(cached.anime));
        setFranchiseRelations(
          cached.relations.length > 0 ? cached.relations : cached.anime?.relations || []
        );
        setEpisodes(cached.episodes || []);
        setIsLoading(false);
      } else if (!initialAnime && !getClientAnimePreview(animeId)) {
        setIsLoading(true);
      } else if (forceRefresh) {
        setIsLoading(true);
      }

      try {
        // Fire core detail and franchise relations in parallel instead of waterfalling them
        const [detailRes, relRes] = await Promise.all([
          fetch(`/api/anime/${encodeURIComponent(animeId)}${shouldBypass ? '?refresh=1' : ''}`, {
            cache: shouldBypass ? 'no-store' : 'default'
          }),
          fetch(`/api/anime/${encodeURIComponent(animeId)}/relations${shouldBypass ? '?refresh=1' : ''}`)
            .catch(() => null)
        ]);

        if (!detailRes.ok) throw new Error('Not found');
        const [data, relData] = await Promise.all([
          detailRes.json(),
          relRes && relRes.ok ? relRes.json().catch(() => null) : Promise.resolve(null)
        ]);

        const reconciledAnime = data.anime ? reconcileAnimeAiringState(data.anime) : null;
        setAnime(reconciledAnime);
        const expandedRelations =
          Array.isArray(relData?.relations) && relData.relations.length > 0
            ? relData.relations
            : reconciledAnime?.relations || [];
        setFranchiseRelations(expandedRelations);

        const loadedEpisodes = data.episodes || [];
        setEpisodes(loadedEpisodes);

        const vaultMatch = readClientLibrary().find((r) => r.animeId === animeId);
        const effectiveTracking: UserTrackingRecord | null = data.tracking || vaultMatch || null;
        setTracking(effectiveTracking);

        if (effectiveTracking) {
          setWatchStatus(effectiveTracking.status);
          setEpisodesWatched(effectiveTracking.episodesWatched);
          setUserScore(effectiveTracking.userScore);
          if (data.tracking && reconciledAnime) {
            upsertClientTrack({ ...data.tracking, anime: reconciledAnime }, reconciledAnime);
          }
        }

        if (reconciledAnime) {
          setClientCached(cacheKey, {
            anime: reconciledAnime,
            relations: expandedRelations,
            episodes: loadedEpisodes
          });
        }
      } catch (err) {
        console.error('Failed to load anime:', err);
      } finally {
        setIsLoading(false);
      }
    },
    [animeId, initialAnime]
  );

  useEffect(() => {
    fetchAnimeData(false);
  }, [fetchAnimeData]);

  useEffect(() => {
    const onRefresh = () => fetchAnimeData(true);
    window.addEventListener('nimepulse:refresh', onRefresh);
    return () => window.removeEventListener('nimepulse:refresh', onRefresh);
  }, [fetchAnimeData]);

  const groupedRelations = useMemo(() => {
    return groupAnimeRelations(franchiseRelations);
  }, [franchiseRelations]);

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
        if (data.record) {
          upsertClientTrack(data.record, anime);
        }
      }
    } catch (err) {
      console.error('Failed to save tracking:', err);
    }
  };

  const handleQuickTrack = async () => {
    if (!anime || isQuickTracking) return;
    if (tracking) {
      document.getElementById('tracking-console')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setIsQuickTracking(true);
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
        const data = await res.json();
        if (data.record) {
          setTracking(data.record);
          setWatchStatus(data.record.status || 'WATCHING');
          setEpisodesWatched(data.record.episodesWatched || 0);
          upsertClientTrack(data.record, anime);
        }
      }
    } catch (err) {
      console.error('Failed to quick-track anime:', err);
    } finally {
      setIsQuickTracking(false);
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
        if (data.record) {
          upsertClientTrack(data.record, anime);
        }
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

  const displayTitle = resolveDisplayTitle(anime, titleLanguage);
  const subTitle = resolveSubtitle(anime, displayTitle, titleLanguage);
  const accentColor = sanitizeHexColor(anime.coverImage?.color, '#06B6D4');
  const canTrack = isTrackableAnime(anime.status);

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Top navigation & quick season switcher */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Suspense
          fallback={
            <Link
              href="/schedule"
              className="inline-flex items-center gap-1.5 text-xs text-slate-300 font-space font-medium px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </Link>
          }
        >
          <ContextBackLink />
        </Suspense>

        <div className="flex items-center gap-2 flex-wrap">
          {canTrack ? (
            <button
              type="button"
              disabled={isQuickTracking}
              onClick={handleQuickTrack}
              data-testid="anime-detail-track-btn"
              className={clsx(
                'inline-flex items-center gap-1.5 text-xs font-space font-semibold px-3.5 py-2 rounded-xl border transition-all duration-150 cursor-pointer active:scale-[0.98] disabled:opacity-75',
                tracking
                  ? 'bg-emerald-950/75 border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/70'
                  : 'bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 border-cyan-400/50 text-white shadow-lg shadow-cyan-500/20'
              )}
            >
              {isQuickTracking ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : tracking ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>
                {tracking
                  ? `Tracking (${tracking.status.replace('_', ' ')})`
                  : isQuickTracking
                  ? 'Adding...'
                  : 'Track Anime'}
              </span>
            </button>
          ) : (
            <span
              data-testid="anime-completed-badge"
              className="inline-flex items-center gap-1.5 text-xs font-space font-semibold px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-slate-300"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
              <span>{anime.status === 'CANCELLED' ? 'Broadcast Cancelled' : 'Already Aired'}</span>
            </span>
          )}

          <RelationsTriggerButton
            animeId={anime.id}
            animeTitle={anime.canonicalTitle}
            animeTitles={anime.titles}
            animeCover={anime.coverImage?.extraLarge || anime.coverImage?.large}
            accentColor={accentColor}
            initialRelations={franchiseRelations}
            label="Switch Season / Relations"
          />
        </div>
      </div>

      {/* Hero Banner with Poster & Titles */}
      <div className="relative rounded-3xl overflow-hidden glass-panel border border-white/[0.12] shadow-2xl">
        {/* Top colorful signature accent line */}
        <div
          className="h-[3px] w-full relative z-20"
          style={{ background: `linear-gradient(90deg, ${accentColor}, #06B6D4, #FB7185)` }}
        />

        {/* Banner image backdrop */}
        <div className="absolute inset-0 h-80 sm:h-96 w-full overflow-hidden opacity-25 pointer-events-none">
          <AnimeImage
            src={anime.bannerImage}
            coverImage={anime.coverImage}
            alt=""
            accentColor={accentColor}
            isBanner
            className="w-full h-full object-cover blur-sm scale-105"
            loading="eager"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#050608]/40 via-[#0B0E17]/90 to-[#0B0E17]" />
        </div>

        <div className="relative p-6 sm:p-8 pt-8 sm:pt-10 flex flex-col md:flex-row gap-6 sm:gap-8 items-start z-10">
          {/* Cover Poster with shared view-transition name */}
          <div
            className="w-36 sm:w-48 aspect-[3/4.2] shrink-0 rounded-2xl overflow-hidden border-2 shadow-2xl shadow-black/80 bg-[#0A0D18]"
            style={{
              borderColor: `${accentColor}80`,
              viewTransitionName: `anime-cover-${anime.id}`
            }}
          >
            <AnimeImage
              coverImage={anime.coverImage}
              alt={displayTitle}
              accentColor={accentColor}
              className="w-full h-full object-cover"
              loading="eager"
            />
          </div>

          {/* Details & Title Block */}
          <div className="flex-1 space-y-3 min-w-0 w-full">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-space font-medium bg-black/60 backdrop-blur-md text-cyan-300 border border-cyan-500/35">
                {anime.format === 'MOVIE' ? (
                  <Film className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Tv className="w-3.5 h-3.5 text-cyan-400" />
                )}
                {anime.format}
              </span>
              <span
                className={clsx(
                  'px-2.5 py-0.5 rounded-full text-xs font-space font-medium flex items-center gap-1.5',
                  anime.status === 'RELEASING'
                    ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/50'
                    : 'bg-white/[0.05] text-slate-300 border border-white/10'
                )}
              >
                {anime.status === 'RELEASING' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                )}
                {anime.status}
              </span>
              <CertaintyPill certainty={anime.episodeCountCertainty} />
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-syne font-extrabold text-white tracking-tight leading-tight break-words">
              {displayTitle}
            </h1>

            {subTitle && (
              <div className="text-xs sm:text-sm text-slate-300 font-space break-words">{subTitle}</div>
            )}

            {/* Studios and Genres */}
            <div className="flex items-center gap-2 flex-wrap pt-1">
              {anime.studios.map((st) => (
                <span
                  key={st}
                  className="px-2.5 py-0.5 rounded-lg text-xs font-space font-semibold bg-indigo-950/70 text-indigo-200 border border-indigo-500/40"
                >
                  {st}
                </span>
              ))}
              {anime.genres.map((g, i) => (
                <span
                  key={g}
                  className={clsx(
                    'px-2.5 py-0.5 rounded-lg text-xs font-space font-medium border',
                    i % 3 === 0
                      ? 'bg-cyan-950/45 text-cyan-200 border-cyan-500/25'
                      : i % 3 === 1
                      ? 'bg-rose-950/45 text-rose-200 border-rose-500/25'
                      : 'bg-amber-950/40 text-amber-200 border-amber-500/25'
                  )}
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
                    Airs in local timezone ({timezone.split('/').pop()?.replace('_', ' ')}):{' '}
                    <span suppressHydrationWarning className="font-mono-numbers text-white font-semibold">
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
                <CountdownClock
                  airingAtUnix={anime.nextEpisode.airingAtUnix}
                  size="md"
                  className="bg-black/70 border-cyan-500/40"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main 2-Column Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Tracking Card & Provenance & Grouped Franchise & Streaming */}
        <div className="space-y-6">
          {/* Personal Watch Tracking Widget (omitted for concluded series unless already tracked) */}
          {canTrack || tracking ? (
            <div id="tracking-console" className="glass-panel p-5 rounded-2xl border border-white/[0.08] space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-space font-bold text-sm text-white flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-rose-400" />
                  Personal Watch Status
                </h3>
                {tracking && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-space font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-500/50">
                    Tracked
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['WATCHING', 'COMPLETED', 'PLANNING', 'ON_HOLD', 'DROPPED'] as UserTrackingStatus[]).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setWatchStatus(st)}
                      className={clsx(
                        'py-1.5 text-center text-xs font-space font-medium rounded-xl border transition-colors duration-150 cursor-pointer',
                        watchStatus === st
                          ? 'bg-gradient-to-r from-indigo-600 via-cyan-600 to-teal-500 text-white border-transparent shadow-sm'
                          : 'bg-white/[0.03] text-slate-300 border-white/[0.08] hover:text-white hover:bg-white/[0.07]'
                      )}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  )
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-300 font-space">
                  <span>Episodes Watched:</span>
                  <span className="font-mono-numbers font-bold text-white">
                    {episodesWatched} / {anime.episodesAnnounced || '?'}
                  </span>
                </div>
                <ProgressBar current={episodesWatched} total={anime.episodesAnnounced} showLabels={false} />
              </div>

              <div>
                <label className="text-xs text-slate-300 block mb-1.5 font-space">Personal Rating (1-10)</label>
                <div className="flex items-center gap-1 overflow-x-auto pb-1">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setUserScore(userScore === num ? null : num)}
                      className={clsx(
                        'w-7 h-7 rounded-lg text-xs font-bold font-mono-numbers border flex items-center justify-center transition-colors duration-150 cursor-pointer',
                        userScore === num
                          ? 'bg-amber-400 text-black border-amber-300 shadow-md shadow-amber-500/20'
                          : 'bg-white/[0.03] text-slate-300 border-white/[0.08] hover:border-amber-400/50'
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
          ) : (
            <div className="glass-panel p-5 rounded-2xl border border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-space font-bold text-sm text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-indigo-400" />
                  Broadcast Concluded
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono-numbers font-semibold bg-indigo-950/70 text-indigo-200 border border-indigo-500/35">
                  {anime.episodesAnnounced ? `${anime.episodesAnnounced} Eps` : anime.status}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-space leading-relaxed">
                This season has already finished airing, so live episode tracking is not required. Use{' '}
                <strong className="text-slate-200">Switch Season / Relations</strong> above to track an airing or upcoming sequel.
              </p>
            </div>
          )}

          {/* Provenance & Reliability Card */}
          <ProvenanceCard anime={anime} />

          {/* Categorized Franchise Relations (grouped individually into Prequels, Sequels, Movies, Side Stories, Spin-Offs) */}
          {groupedRelations.length > 0 && (
            <div className="glass-panel p-4 rounded-2xl border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-space font-bold uppercase tracking-wider text-slate-300">
                  Franchise &amp; Related Seasons
                </h4>
                <span className="text-[10px] font-mono-numbers text-cyan-300 bg-cyan-950/60 px-2 py-0.5 rounded-full border border-cyan-500/30">
                  {franchiseRelations.length}
                </span>
              </div>

              <div className="space-y-3 max-h-[30rem] overflow-y-auto pr-1">
                {groupedRelations.map((group) => (
                  <div
                    key={group.key}
                    data-testid={`relation-group-${group.key}`}
                    className="rounded-xl border border-white/[0.07] bg-black/25 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 px-1">
                      <span
                        className={clsx(
                          'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono-numbers font-bold uppercase tracking-wider border',
                          group.accentClass
                        )}
                      >
                        {group.label}
                      </span>
                      <span className="text-[10px] font-mono-numbers text-slate-400">
                        {group.items.length}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {group.items.map((rel) => {
                        const relTitle = resolveDisplayTitle(
                          { canonicalTitle: rel.title, titles: rel.titles },
                          titleLanguage
                        );
                        return (
                          <Link
                            key={`${rel.id}-${rel.relationType}`}
                            href={`/anime/${rel.id}`}
                            className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] hover:border-cyan-500/40 text-xs text-slate-200 transition-colors group"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="line-clamp-2 leading-snug block font-space font-medium group-hover:text-cyan-300">
                                {relTitle}
                              </span>
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono-numbers mt-0.5">
                                <span>{rel.format}</span>
                                {rel.seasonYear && <span>• {rel.seasonYear}</span>}
                                {rel.episodes && <span>• {rel.episodes} eps</span>}
                              </div>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-300 shrink-0" />
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Streaming Availability Links */}
          {anime.externalLinks.length > 0 && (
            <div className="glass-panel p-4 rounded-2xl border border-white/[0.08] space-y-2.5">
              <h4 className="text-xs font-space font-bold uppercase tracking-wider text-slate-300">
                Official Streaming &amp; Links
              </h4>
              <div className="space-y-1.5">
                {anime.externalLinks
                  .filter((link) => isSafeHttpUrl(link.url))
                  .map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-xs text-slate-200 hover:text-white transition-colors group"
                    >
                      <span className="font-space">{link.site}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 transition-colors" />
                    </a>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Synopsis & Full Episode Schedule Table */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-panel p-6 rounded-2xl border border-white/[0.08] space-y-2.5">
            <h3 className="font-space font-bold text-sm text-white uppercase tracking-wider">
              Season Synopsis
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed font-space">
              {anime.synopsis || 'No official synopsis available for this season.'}
            </p>
          </div>

          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-syne font-bold text-lg text-white flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-cyan-400" />
                  Broadcast Schedule &amp; Episodes
                </h3>
                <p className="text-xs text-slate-400 font-space mt-0.5">
                  {canTrack || tracking
                    ? `Times displayed in ${timezone}. Click checkmark to log watched episodes.`
                    : `Times displayed in ${timezone}. Complete episode archive for this broadcast run.`}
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
              userTimezone={timezone}
              animeStatus={anime.status}
              allowTracking={canTrack || Boolean(tracking)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
