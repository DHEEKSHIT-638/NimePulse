import Link from 'next/link';
import { Calendar, Compass, Bookmark, Radio, Sparkles, ArrowLeft } from 'lucide-react';
import { SpriteActor } from '@/components/ui/SpriteActor';

export default function NotFoundPage() {
  return (
    <div className="min-h-[72vh] flex items-center justify-center py-8 px-2">
      <div className="relative w-full max-w-2xl rounded-3xl border border-white/[0.14] bg-[#090C16]/90 backdrop-blur-2xl shadow-2xl overflow-hidden p-6 sm:p-10 text-center">
        {/* Top Prism Accent */}
        <div
          className="absolute top-0 left-0 right-0 h-[3px]"
          style={{ background: 'linear-gradient(90deg, #6366F1, #06B6D4, #FB7185, #F59E0B)' }}
        />

        {/* Ambient Celestial Glow & Orbital Radar Rings */}
        <div
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[420px] h-[420px] rounded-full opacity-25 blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(6,182,212,0.55) 0%, rgba(99,102,241,0.3) 45%, transparent 72%)'
          }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] rounded-full border border-dashed border-cyan-500/15 animate-[spin_28s_linear_infinite]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[240px] h-[240px] sm:w-[320px] sm:h-[320px] rounded-full border border-indigo-400/15 animate-[spin_18s_linear_infinite_reverse]"
          aria-hidden="true"
        />

        <div className="relative z-10 space-y-6">
          {/* Status Chip */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-950/70 border border-rose-500/40 text-rose-200 text-[11px] font-mono-numbers uppercase tracking-widest shadow-sm">
            <Radio className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
            <span>ERR 404 // SIGNAL LOST IN PARALLEL COUR</span>
          </div>

          {/* Giant Anime Stylistic 404 + Sprites Stage */}
          <div className="relative py-2 flex flex-col items-center">
            <div className="relative inline-flex items-center justify-center select-none">
              <span
                className="text-7xl sm:text-8xl lg:text-9xl font-syne font-black tracking-tighter bg-gradient-to-br from-cyan-300 via-indigo-400 to-rose-400 bg-clip-text text-transparent drop-shadow-[0_0_28px_rgba(6,182,212,0.35)]"
                aria-label="404"
              >
                404
              </span>
              <Sparkles className="w-6 h-6 text-amber-300 absolute -top-1 -right-6 animate-pulse" />
            </div>

            <div className="text-[11px] sm:text-xs font-mono-numbers text-cyan-300/80 tracking-[0.2em] mt-1">
              このページは見つかりませんでした • EPISODE UNAVAILABLE
            </div>

            {/* Animated Chibi Scout Squad searching the broken timeline */}
            <div className="mt-5 px-6 py-3 rounded-2xl bg-black/45 border border-white/[0.08] inline-flex items-end justify-center gap-3 sm:gap-5 shadow-inner">
              <SpriteActor character="chopper" mode="walk" size={54} />
              <SpriteActor character="luffy" mode="action" size={62} />
              <SpriteActor character="pulse" mode="walk" size={54} flipX />
            </div>
          </div>

          {/* Narrative Copy */}
          <div className="space-y-2 max-w-lg mx-auto">
            <h1 className="text-2xl sm:text-3xl font-syne font-extrabold text-white tracking-tight">
              Lost in a Filler Dimension
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 font-space leading-relaxed">
              Our radar scanned every airing season, sequel cour, and side-story OVA — this URL slipped off the broadcast grid. Jump back to live anime countdowns or explore trending series below.
            </p>
          </div>

          {/* Action Links (44px+ accessible touch targets) */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
            <Link
              href="/schedule"
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-cyan-600 to-rose-500 hover:from-indigo-500 hover:via-cyan-500 hover:to-rose-400 text-white text-xs sm:text-sm font-space font-bold flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/40 transition-all"
            >
              <Calendar className="w-4 h-4" />
              <span>Return to Live Schedule</span>
            </Link>

            <Link
              href="/explore"
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-slate-100 text-xs sm:text-sm font-space font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Compass className="w-4 h-4 text-amber-300" />
              <span>Explore Top Charts</span>
            </Link>

            <Link
              href="/library"
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-200 text-xs sm:text-sm font-space font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Bookmark className="w-4 h-4 text-rose-400" />
              <span>My Watchlist</span>
            </Link>
          </div>

          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-cyan-300 font-space transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to NimePulse Home</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
