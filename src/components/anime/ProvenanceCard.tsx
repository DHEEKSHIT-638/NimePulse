import React from 'react';
import { AnimeWork } from '@/lib/types/anime';
import { CertaintyPill } from '../ui/CertaintyPill';
import { ShieldCheck, Database, Clock, ExternalLink } from 'lucide-react';

interface ProvenanceCardProps {
  anime: AnimeWork;
}

export function ProvenanceCard({ anime }: ProvenanceCardProps) {
  const p = anime.provenance;

  return (
    <div className="glass-panel p-4 rounded-2xl border border-surface-border space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Data Provenance & Reliability
        </h4>
        <CertaintyPill certainty={anime.episodeCountCertainty} />
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="p-2.5 rounded-xl bg-surface-elevated/50 border border-surface-border space-y-1">
          <span className="text-[10px] text-slate-500 font-medium uppercase">Primary Provider</span>
          <div className="font-semibold text-slate-200 capitalize flex items-center gap-1">
            <Database className="w-3.5 h-3.5 text-indigo-400" />
            <span>{p.source}</span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-surface-elevated/50 border border-surface-border space-y-1">
          <span className="text-[10px] text-slate-500 font-medium uppercase">Verified Timestamp</span>
          <div className="font-semibold text-slate-200 font-mono-numbers flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span>{new Date(p.lastVerifiedAt).toLocaleDateString()}</span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-surface-elevated/50 border border-surface-border space-y-1">
          <span className="text-[10px] text-slate-500 font-medium uppercase">Planned Episode Total</span>
          <div className="font-semibold text-slate-200">
            {anime.episodesAnnounced ? (
              <span className="text-emerald-400 font-mono-numbers">{anime.episodesAnnounced} Episodes (Official)</span>
            ) : (
              <span className="text-slate-400">TBD / Unannounced</span>
            )}
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-surface-elevated/50 border border-surface-border space-y-1">
          <span className="text-[10px] text-slate-500 font-medium uppercase">Database Cross-Refs</span>
          <div className="text-slate-300 font-mono-numbers space-x-2 text-[11px]">
            {anime.externalIds.anilist && (
              <a
                href={`https://anilist.co/anime/${anime.externalIds.anilist}`}
                target="_blank"
                rel="noreferrer"
                className="text-indigo-400 hover:underline inline-flex items-center gap-0.5"
              >
                AL:{anime.externalIds.anilist}
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
            {anime.externalIds.mal && (
              <a
                href={`https://myanimelist.net/anime/${anime.externalIds.mal}`}
                target="_blank"
                rel="noreferrer"
                className="text-cyan-400 hover:underline inline-flex items-center gap-0.5"
              >
                MAL:{anime.externalIds.mal}
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
