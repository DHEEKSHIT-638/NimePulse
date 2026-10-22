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
      <div className="glass-panel rounded-2xl p-8 text-center text-slate-500 border-surface-border">
        <Clock className="w-8 h-8 text-indigo-400/50 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-300">Detailed episode list unreleased</p>
        <p className="text-xs text-slate-500 mt-1">
          Individual episode metadata and titles are populated as broadcast schedules are confirmed.
        </p>
      </div>
    );
  }

  // Sort episodes by episodeNumber
  const sorted = [...episodes].sort((a, b) => a.episodeNumber - b.episodeNumber);
  const nowUnix = Math.floor(Date.now() / 1000);

  return (
    <div className="overflow-x-auto rounded-2xl glass-panel border border-surface-border">
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="border-b border-surface-border bg-surface-elevated/60 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
            <th className="py-3 px-4">Watch</th>
            <th className="py-3 px-4">Ep</th>
            <th className="py-3 px-4">Title</th>
            <th className="py-3 px-4">Broadcast Time ({userTimezone.split('/').pop()})</th>
            <th className="py-3 px-4">JST Airing</th>
            <th className="py-3 px-4">Status / Countdown</th>
            <th className="py-3 px-4">Certainty</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-border">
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
                  'hover:bg-surface-elevated/50 transition-colors',
                  isWatched && 'bg-emerald-950/10'
                )}
              >
                {/* Watch Checkbox */}
                <td className="py-3 px-4">
                  <button
                    onClick={() => onEpisodeWatchedToggle(ep.episodeNumber)}
                    className={clsx(
                      'w-6 h-6 rounded-lg flex items-center justify-center border transition-all cursor-pointer',
                      isWatched
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                        : 'bg-surface border-surface-border text-slate-500 hover:border-indigo-500'
                    )}
                  >
                    {isWatched && <Check className="w-3.5 h-3.5" />}
                  </button>
                </td>

                {/* Episode Number */}
                <td className="py-3 px-4 font-bold text-slate-200 font-mono-numbers">
                  {ep.episodeNumber}
                </td>

                {/* Episode Title */}
                <td className="py-3 px-4 font-medium text-slate-100 max-w-xs truncate">
                  {ep.title || `Episode ${ep.episodeNumber}`}
                </td>

                {/* Local Air Time */}
                <td className="py-3 px-4 text-slate-300 font-mono-numbers">
                  {localFormatted}
                </td>

                {/* JST Air Time */}
                <td className="py-3 px-4 text-slate-400 font-mono-numbers">
                  {jstFormatted}
                </td>

                {/* Air Status / Countdown */}
                <td className="py-3 px-4">
                  {isUpcoming ? (
                    <CountdownClock airingAtUnix={airUnix} size="sm" />
                  ) : ep.isAired ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded-md">
                      Aired
                    </span>
                  ) : (
                    <span className="text-slate-500 text-xs">Unreleased</span>
                  )}
                </td>

                {/* Certainty Pill */}
                <td className="py-3 px-4">
                  <CertaintyPill certainty={ep.provenance.confidence} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
