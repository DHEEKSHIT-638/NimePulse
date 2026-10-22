import React from 'react';
import { ShieldCheck, Database, Clock, RefreshCw } from 'lucide-react';

export function Footer() {
  return (
    <footer className="w-full border-t border-surface-border bg-surface/50 mt-20 py-10 px-4 sm:px-6 lg:px-8 text-xs text-slate-500">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-1.5 text-center md:text-left">
          <div className="flex items-center justify-center md:justify-start gap-2 text-slate-300 font-semibold text-sm">
            <span>ChronoAnime Intelligence Platform</span>
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            <span className="text-xs text-slate-400 font-normal">Autonomous Release Tracker</span>
          </div>
          <p className="text-slate-500 max-w-md">
            Data synchronized via AniList GraphQL & Kitsu APIs. Built on honest certainty: unannounced episode counts are explicitly acknowledged rather than fabricated.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-mono-numbers">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface border border-surface-border">
            <Database className="w-3.5 h-3.5 text-indigo-400" />
            <span>SQLite Local Store</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface border border-surface-border">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span>UTC Strict Epochs</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface border border-surface-border">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Zero Fabricated Data</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
