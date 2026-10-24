'use client';

import React from 'react';
import { EpisodeItem } from '@/lib/types/anime';
import { CountdownClock } from '../ui/CountdownClock';
import { CertaintyPill } from '../ui/CertaintyPill';
import { formatInTimezone, formatJST } from '@/lib/domain/timezone';
import { Check, Clock, Radio } from 'lucide-react';
import clsx from 'clsx';

interface EpisodeScheduleListProps {
  episodes: EpisodeItem[];
  userWatchedCount: number;
  onEpisodeWatchedToggle: (epNumber: number) => void;
  userTimezone: string;
}

export function EpisodeScheduleList({
  episodes,
  userWatchedCount,
  onEpisodeWatchedToggle,
  userTimezone
}: EpisodeScheduleListProps) {
  if (episodes.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-10 text-center text-slate-400 border-white/[0.08]">
        <Clock className="w-8 h-8 text-cyan-400/50 mx-auto mb-2" />
        <p className="text-sm font-space font-semibold text-slate-200">Episode schedule unannounced</p>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
          Individual episode metadata and titles will populate here as official broadcast schedules are confirmed.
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
            <th className="py-3.5 px-4">Watched</th>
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
            const isUpcoming = airUnix && airUnix > nowUnix;
            const localFormatted = airUnix
              ? formatInTimezone(airUnix, userTimezone, 'MMM d, yyyy HH:mm')
              : 'Date TBD';
            const jstFormatted = airUnix ? formatJST(airUnix).label : 'TBD';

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
                    <CountdownClock airingAtUnix={airUnix} size="sm" className="bg-black/60 border-cyan-500/30" />
                  ) : airUnix && airUnix <= nowUnix ? (
                    <span className="text-[11px] text-slate-400 font-space font-medium flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                      Aired
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-500 font-mono-numbers">
                      Unannounced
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
