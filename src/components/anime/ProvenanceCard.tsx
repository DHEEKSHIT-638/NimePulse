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
    <div className="glass-panel p-5 rounded-2xl border border-white/[0.08] space-y-3.5 shadow-xl">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-space font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Provenance & Reliability Intel
        </h4>
        <CertaintyPill certainty={anime.episodeCountCertainty} />
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-1">
          <span className="text-[10px] text-slate-400 font-space uppercase tracking-wider">Primary Provider</span>
          <div className="font-space font-semibold text-white capitalize flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-indigo-400" />
            <span>{p.source}</span>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-1">
          <span className="text-[10px] text-slate-400 font-space uppercase tracking-wider">Last Verified</span>
          <div className="font-mono-numbers font-semibold text-cyan-300 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span suppressHydrationWarning>
              {new Date(p.lastVerifiedAt).toLocaleDateString('en-US', { timeZone: 'UTC' })}
            </span>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-1">
          <span className="text-[10px] text-slate-400 font-space uppercase tracking-wider">Announced Total</span>
          <div className="font-space font-semibold text-slate-200">
            {anime.episodesAnnounced ? (
              <span className="text-emerald-400 font-mono-numbers">{anime.episodesAnnounced} Eps (Official)</span>
            ) : (
              <span className="text-slate-400">TBD / Unannounced</span>
            )}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-1">
          <span className="text-[10px] text-slate-400 font-space uppercase tracking-wider">Cross-References</span>
          <div className="text-slate-300 font-mono-numbers space-x-2 text-[11px] pt-0.5">
            {anime.externalIds.anilist && (
              <a
                href={`https://anilist.co/anime/${anime.externalIds.anilist}`}
                target="_blank"
                rel="noreferrer"
                className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-0.5"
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
                className="text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-0.5"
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
