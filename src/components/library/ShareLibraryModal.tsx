'use client';

import React, { useState } from 'react';
import { X, Check, Copy, ExternalLink, Share2, Sparkles, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useAccessibleModal } from '@/lib/hooks/useAccessibleModal';

interface ShareLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  totalTracked: number;
}

export function ShareLibraryModal({
  isOpen,
  onClose,
  userId,
  totalTracked
}: ShareLibraryModalProps) {
  const [copied, setCopied] = useState(false);
  const dialogRef = useAccessibleModal(isOpen, onClose);

  if (!isOpen) return null;

  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/share/${userId}` : `/share/${userId}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-library-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#090C16] border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl relative space-y-6 focus:outline-none"
      >
        {/* Close Button */}
        <button
          type="button"
          aria-label="Close share dialog"
          onClick={onClose}
          className="absolute top-5 right-5 p-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono-numbers uppercase tracking-wider">
            <Share2 className="w-4 h-4" />
            <span>NimePulse Social Intelligence</span>
          </div>
          <h2 id="share-library-modal-title" className="text-xl sm:text-2xl font-syne font-extrabold text-white">
            Share Your Anime Library
          </h2>
          <p className="text-xs text-slate-400 font-space leading-relaxed">
            Share your personal watch list ({totalTracked} anime tracked) with friends. Anyone with the link can explore your collection, inspect countdowns, and add your recommendations to their tracker with zero setup.
          </p>
        </div>

        {/* Share Link Box */}
        <div className="space-y-2">
          <label className="text-[11px] font-space font-semibold uppercase text-slate-300">
            Your Public Share Link
          </label>
          <div className="flex items-center gap-2 p-2 rounded-2xl bg-black/50 border border-white/10">
            <input
              type="text"
              readOnly
              value={shareUrl}
              className="flex-1 bg-transparent text-xs text-cyan-300 font-mono-numbers px-2.5 focus:outline-none truncate select-all"
            />
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white text-xs font-space font-semibold transition-all cursor-pointer shadow-md shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Feature Highlights */}
        <div className="grid grid-cols-2 gap-3 pt-2 font-space text-[11px] text-slate-400">
          <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Read-only & tamper-proof</span>
          </div>
          <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>1-click friend import</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            href={`/share/${userId}`}
            target="_blank"
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white text-xs font-space font-semibold transition-all cursor-pointer"
          >
            <span>Preview Showcase</span>
            <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
          </Link>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 text-xs font-space font-semibold transition-all cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
