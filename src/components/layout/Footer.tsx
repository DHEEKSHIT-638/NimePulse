import React from 'react';
import { ShieldCheck, Database, Clock, Radio, Sparkles } from 'lucide-react';

export function Footer() {
  return (
    <footer className="w-full border-t border-white/[0.08] bg-[#07090F]/80 backdrop-blur-xl mt-24 py-12 px-4 sm:px-6 lg:px-8 text-xs text-slate-400 relative z-10">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-8">
        <div className="space-y-2.5 text-center md:text-left">
          <div className="flex items-center justify-center md:justify-start gap-3">
            <img
              src="/logo-full.png"
              alt="NimePulse"
              className="h-7 w-auto object-contain drop-shadow-[0_0_10px_rgba(6,182,212,0.3)]"
            />
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
            <span className="text-[11px] font-space text-slate-400">
              Anime Release Intelligence Platform
            </span>
          </div>
          <p className="text-slate-500 max-w-lg text-[11px] leading-relaxed">
            Continuously maintained personal tracking & release telemetry engine. Synchronized with live broadcast schedules with rigorous provenance verification. Never manufactures certainty.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-mono-numbers">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/10 text-slate-300">
            <Database className="w-3.5 h-3.5 text-indigo-400" />
            <span>Persistent Vault</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/10 text-slate-300">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span>Live JST Sync</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/10 text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Verified Broadcasts</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
