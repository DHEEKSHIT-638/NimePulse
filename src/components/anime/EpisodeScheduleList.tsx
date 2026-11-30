'use client';

import React from 'react';
import { AiringStatus, EpisodeItem } from '@/lib/types/anime';
import { CountdownClock } from '../ui/CountdownClock';
import { CertaintyPill } from '../ui/CertaintyPill';
import { formatInTimezone, formatJST } from '@/lib/domain/timezone';
import { Check, CheckCircle2, Clock } from 'lucide-react';
import clsx from 'clsx';

interface EpisodeScheduleListProps {
  episodes: EpisodeItem[];
  userWatchedCount: number;
  onEpisodeWatchedToggle: (epNumber: number) => void;
  userTimezone: string;
  animeStatus?: AiringStatus;
  allowTracking?: boolean;
}

export function EpisodeScheduleList({
  episodes,
  userWatchedCount,
  onEpisodeWatchedToggle,
  userTimezone,
  animeStatus,
  allowTracking = true
}: EpisodeScheduleListProps) {
  if (episodes.length === 0) {
    const isFinished = animeStatus === 'FINISHED';
    return (
      <div className="glass-panel rounded-2xl p-10 text-center text-slate-400 border-white/[0.08]">
        {isFinished ? (
          <CheckCircle2 className="w-8 h-8 text-emerald-400/70 mx-auto mb-2" />
        ) : (
          <Clock className="w-8 h-8 text-cyan-400/50 mx-auto mb-2" />
        )}
        <p className="text-sm font-space font-semibold text-slate-200">
          {isFinished ? 'Series Completed — Episodes Aired' : 'Episode schedule unannounced'}
        </p>
        <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
          {isFinished
            ? 'This anime has finished airing, though per-episode broadcast logs are unavailable from the upstream archive.'
            : 'Individual episode metadata and titles will populate here as official broadcast schedules are confirmed.'}
        </p>
      </div>
    );
  }

  // Sort episodes by episodeNumber
  const sorted = [...episodes].sort((a, b) => a.episodeNumber - b.episodeNumber);
  const nowUnix = Math.floor(Date.now() / 1000);

  return (
    <div className="overflow-x-auto rounded-2xl glass-panel border border-white/[0.08] shadow-2xl">
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="border-b border-white/[0.08] bg-black/40 text-slate-400 font-space font-semibold uppercase tracking-wider text-[10px]">
            {allowTracking && <th className="py-3.5 px-4">Watched</th>}
            <th className="py-3.5 px-4 font-mono-numbers">Ep #</th>
            <th className="py-3.5 px-4">Title</th>
            <th className="py-3.5 px-4 font-mono-numbers">Broadcast ({userTimezone.split('/').pop()?.replace('_', ' ')})</th>
            <th className="py-3.5 px-4 font-mono-numbers">JST Airing</th>
            <th className="py-3.5 px-4">Status / Countdown</th>
            <th className="py-3.5 px-4">Certainty</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.04]">
          {sorted.map((ep) => {
            const isWatched = userWatchedCount >= ep.episodeNumber;
            const airUnix = ep.airingAtUnix;
            const isFinishedAnime = animeStatus === 'FINISHED';
            const isUpcoming = !isFinishedAnime && (!ep.isAired || (airUnix !== null && airUnix > nowUnix));
            const isAired = isFinishedAnime || ep.isAired || (airUnix !== null && airUnix <= nowUnix);

            const localFormatted = airUnix
              ? formatInTimezone(airUnix, userTimezone, 'MMM d, yyyy HH:mm')
              : isAired
              ? 'Broadcast Completed'
              : 'Date TBD';
            const jstFormatted = airUnix ? formatJST(airUnix).label : isAired ? 'Archive' : 'TBD';

            return (
              <tr
                key={ep.id}
                className={clsx(
                  'hover:bg-white/[0.04] transition-colors',
                  isWatched && 'bg-emerald-950/15',
                  isUpcoming && 'bg-cyan-950/10'
                )}
              >
                {/* Watch Checkbox */}
                {allowTracking && (
                  <td className="py-3.5 px-4">
                    <button
                      onClick={() => onEpisodeWatchedToggle(ep.episodeNumber)}
                      className={clsx(
                        'w-6 h-6 rounded-lg flex items-center justify-center border transition-all cursor-pointer',
                        isWatched
                          ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                          : 'bg-black/50 border-white/10 text-slate-500 hover:border-cyan-500'
                      )}
                    >
                      {isWatched && <Check className="w-3.5 h-3.5" />}
                    </button>
                  </td>
                )}

                {/* Episode Number */}
                <td className="py-3.5 px-4 font-bold text-slate-100 font-mono-numbers">
                  {ep.episodeNumber}
                </td>

                {/* Episode Title */}
                <td className="py-3.5 px-4 font-space font-medium text-slate-200 max-w-xs truncate">
                  {ep.title || `Episode ${ep.episodeNumber}`}
                </td>

                {/* Local Air Time */}
                <td className="py-3.5 px-4 text-slate-300 font-mono-numbers">
                  {localFormatted}
                </td>

                {/* JST Air Time */}
                <td className="py-3.5 px-4 text-slate-400 font-mono-numbers">
                  {jstFormatted}
                </td>

                {/* Status / Countdown */}
                <td className="py-3.5 px-4">
                  {isUpcoming && airUnix ? (
                    <div className="flex flex-col items-start gap-1">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-950/70 border border-cyan-500/35 text-[10px] text-cyan-300 font-space font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                        Yet to Air
                      </span>
                      <CountdownClock airingAtUnix={airUnix} size="sm" className="bg-black/60 border-cyan-500/30" />
                    </div>
                  ) : isUpcoming ? (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-950/45 border border-amber-500/35 text-[11px] text-amber-200 font-space font-medium">
                      <Clock className="w-3 h-3 text-amber-400" />
                      Yet to Air
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-950/40 border border-emerald-500/30 text-[11px] text-emerald-300 font-space font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      Aired
                    </span>
                  )}
                </td>

                {/* Certainty */}
                <td className="py-3.5 px-4">
                  <CertaintyPill certainty={ep.provenance?.confidence || 'REPORTED'} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
