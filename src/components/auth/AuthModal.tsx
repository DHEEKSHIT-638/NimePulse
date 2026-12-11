'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  UserCheck,
  ShieldCheck,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Cloud,
  Sparkles,
  LogIn,
  UserPlus
} from 'lucide-react';
import { useAccessibleModal } from '@/lib/hooks/useAccessibleModal';
import { readClientLibrary, writeClientLibrary } from '@/lib/storage/clientVault';
import { loadRecentSearches, replaceAllRecentSearches } from '@/lib/domain/searchHistory';
import { UserTrackingRecord } from '@/lib/types/library';
import clsx from 'clsx';

export interface AuthUserSummary {
  username: string;
  shareId: string;
  createdAt: string;
}

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onSuccess: (payload: {
    user: AuthUserSummary;
    storageMode: 'cloud-kv' | 'serverless-tmp' | 'local-disk';
  }) => void;
}

export function AuthModal({
  isOpen,
  initialMode = 'login',
  onClose,
  onSuccess
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mergeGuest, setMergeGuest] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  const usernameRef = useRef<HTMLInputElement>(null);
  const dialogRef = useAccessibleModal(isOpen, onClose, usernameRef);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
      setPassword('');
    }
  }, [isOpen, initialMode]);

  if (!isOpen || !mounted) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    const cleanUsername = username.trim();
    if (cleanUsername.length < 3 || cleanUsername.length > 24) {
      setError('Username must be 3–24 characters (letters, numbers, _, ., -).');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const clientLibrary = mergeGuest ? readClientLibrary() : [];
      const clientHistory = mergeGuest ? loadRecentSearches() : [];

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleanUsername,
          password,
          mergeGuest,
          clientLibrary,
          clientHistory
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Authentication failed. Please check your details.');
        return;
      }

      if (Array.isArray(data.library)) {
        writeClientLibrary(data.library as UserTrackingRecord[]);
        window.dispatchEvent(new CustomEvent('nimepulse:library-changed'));
      }
      if (Array.isArray(data.searchHistory)) {
        replaceAllRecentSearches(data.searchHistory as string[]);
      }

      window.dispatchEvent(new CustomEvent('nimepulse:refresh'));
      onSuccess({
        user: data.user,
        storageMode: data.storageMode || 'local-disk'
      });
      onClose();
    } catch {
      setError('Network error while connecting. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-fade-in"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#090C16] border border-white/15 rounded-3xl shadow-2xl overflow-hidden focus:outline-none"
      >
        <div
          className="h-[3px] w-full"
          style={{ background: 'linear-gradient(90deg, #6366F1, #06B6D4, #FB7185)' }}
        />

        <div className="p-5 sm:p-6 space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-numbers uppercase tracking-widest text-cyan-300">
                <Cloud className="w-3.5 h-3.5 text-cyan-400" />
                <span>Persistent Account Sync</span>
              </div>
              <h2 id="auth-modal-title" className="text-xl font-syne font-extrabold text-white">
                {mode === 'login' ? 'Sign In to NimePulse' : 'Create Your Account'}
              </h2>
              <p className="text-xs text-slate-400 font-space leading-relaxed">
                Keep your watchlist, episode progress, settings, and search history safe even if cookies are cleared or the app is reinstalled.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close authentication modal"
              className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-black/50 border border-white/10">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={clsx(
                'py-2 rounded-xl text-xs font-space font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                mode === 'login'
                  ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={clsx(
                'py-2 rounded-xl text-xs font-space font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                mode === 'register'
                  ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Account</span>
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="auth-username" className="text-xs font-space font-semibold text-slate-200 block">
                Username
              </label>
              <input
                ref={usernameRef}
                id="auth-username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                required
                minLength={3}
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. otaku_hunter"
                className="w-full bg-black/50 border border-white/15 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-white placeholder-slate-500 font-space focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="text-xs font-space font-semibold text-slate-200 block">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  required
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full bg-black/50 border border-white/15 rounded-xl pl-3.5 pr-11 py-2.5 text-base sm:text-sm text-white placeholder-slate-500 font-space focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] cursor-pointer">
              <input
                type="checkbox"
                checked={mergeGuest}
                onChange={(e) => setMergeGuest(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-cyan-500 cursor-pointer"
              />
              <span className="text-xs text-slate-300 font-space leading-snug">
                Merge my current device&apos;s tracked anime &amp; recent searches into this account automatically.
              </span>
            </label>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/45 text-rose-200 text-xs font-space flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-cyan-600 to-rose-500 hover:from-indigo-500 hover:via-cyan-500 hover:to-rose-400 text-white text-sm font-space font-bold flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer disabled:opacity-70"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{mode === 'login' ? 'Signing In...' : 'Creating Account...'}</span>
                </>
              ) : mode === 'login' ? (
                <>
                  <UserCheck className="w-4 h-4" />
                  <span>Sign In &amp; Sync</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Create Account &amp; Save Progress</span>
                </>
              )}
            </button>
          </form>

          <div className="pt-2 border-t border-white/[0.06] flex items-center justify-center gap-1.5 text-[11px] text-slate-400 font-space">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Passwords are salted &amp; scrypt-hashed with signed HttpOnly cookies.</span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
