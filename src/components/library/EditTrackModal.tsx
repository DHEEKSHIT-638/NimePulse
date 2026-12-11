'use client';

import React, { useState, useEffect } from 'react';
import { UserTrackingRecord, UserTrackingStatus } from '@/lib/types/library';
import { X, Trash2, Plus, Minus } from 'lucide-react';
import { Button } from '../ui/Button';
import { useSettings } from '@/components/providers/SettingsProvider';
import { resolveDisplayTitle } from '@/lib/domain/titleResolver';
import { removeClientTrack, upsertClientTrack } from '@/lib/storage/clientVault';
import { useAccessibleModal } from '@/lib/hooks/useAccessibleModal';
import clsx from 'clsx';

interface EditTrackModalProps {
  record: UserTrackingRecord | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: () => void;
  onDeleted: () => void;
}

export function EditTrackModal({
  record,
  isOpen,
  onClose,
  onUpdated,
  onDeleted
}: EditTrackModalProps) {
  const { titleLanguage } = useSettings();
  const [status, setStatus] = useState<UserTrackingStatus>(record?.status || 'WATCHING');
  const [episodesWatched, setEpisodesWatched] = useState<number>(record?.episodesWatched || 0);
  const [userScore, setUserScore] = useState<number | null>(record?.userScore ?? null);
  const [notes, setNotes] = useState<string>(record?.notes || '');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const dialogRef = useAccessibleModal(isOpen, onClose);

  useEffect(() => {
    if (record) {
      setStatus(record.status);
      setEpisodesWatched(record.episodesWatched);
      setUserScore(record.userScore);
      setNotes(record.notes || '');
      setConfirmingDelete(false);
    }
  }, [record]);

  if (!isOpen || !record) return null;

  const anime = record.anime;
  const totalEpisodes = anime?.episodesAnnounced ?? null;
  const displayTitle = anime ? resolveDisplayTitle(anime, titleLanguage) : 'Anime';

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch(`/api/library/${encodeURIComponent(record.animeId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          episodesWatched,
          userScore,
          notes
        })
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.record) {
          upsertClientTrack(data.record, anime);
        }
        onUpdated();
        onClose();
      }
    } catch (err) {
      console.error('Failed to update tracking:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }

    setIsDeleting(true);
    try {
      const res = await fetch(`/api/library/${encodeURIComponent(record.animeId)}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        removeClientTrack(record.animeId);
        setConfirmingDelete(false);
        onDeleted();
        onClose();
      }
    } catch (err) {
      console.error('Failed to delete tracking:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  const statuses: { label: string; value: UserTrackingStatus }[] = [
    { label: 'Watching', value: 'WATCHING' },
    { label: 'Completed', value: 'COMPLETED' },
    { label: 'Planning', value: 'PLANNING' },
    { label: 'On Hold', value: 'ON_HOLD' },
    { label: 'Dropped', value: 'DROPPED' }
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-fade-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-track-modal-title"
        className="w-full max-w-lg bg-[#090C16] border border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-white/[0.08] flex items-center justify-between bg-black/40">
          <div>
            <h3 id="edit-track-modal-title" className="text-base font-syne font-bold text-white line-clamp-1">
              Edit {displayTitle}
            </h3>
            <span className="text-xs text-slate-400 font-space">Configure personal watch tracking</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto max-h-[70vh]">
          {/* Status Buttons */}
          <div className="space-y-1.5 font-space">
            <label className="text-xs font-semibold text-slate-300 block">Watch Status</label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {statuses.map((st) => (
                <button
                  key={st.value}
                  type="button"
                  onClick={() => setStatus(st.value)}
                  className={clsx(
                    'py-2 px-1 text-center text-xs font-semibold rounded-xl border transition-all cursor-pointer',
                    status === st.value
                      ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white border-transparent shadow-sm'
                      : 'bg-white/[0.03] text-slate-400 border-white/[0.08] hover:text-white hover:bg-white/[0.06]'
                  )}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Episode Stepper */}
          <div className="space-y-1.5 font-space">
            <label className="text-xs font-semibold text-slate-300 block">Episodes Watched</label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setEpisodesWatched(Math.max(0, episodesWatched - 1))}
                className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.08] cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>

              <div className="flex-1 flex items-center justify-center gap-2 bg-black/50 border border-white/10 rounded-xl py-2 px-4">
                <input
                  type="number"
                  min="0"
                  max={totalEpisodes || 9999}
                  value={episodesWatched}
                  onChange={(e) => setEpisodesWatched(parseInt(e.target.value) || 0)}
                  className="w-16 bg-transparent text-center font-bold text-white text-base focus:outline-none font-mono-numbers"
                />
                <span className="text-slate-400 text-sm font-mono-numbers">
                  / {totalEpisodes !== null ? totalEpisodes : 'TBD'}
                </span>
              </div>

              <button
                type="button"
                onClick={() =>
                  setEpisodesWatched(
                    totalEpisodes !== null ? Math.min(totalEpisodes, episodesWatched + 1) : episodesWatched + 1
                  )
                }
                className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.08] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Rating */}
          <div className="space-y-1.5 font-space">
            <label className="text-xs font-semibold text-slate-300 block">Personal Rating (1-10)</label>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setUserScore(userScore === num ? null : num)}
                  className={clsx(
                    'w-8 h-8 rounded-xl text-xs font-bold font-mono-numbers border flex items-center justify-center transition-all cursor-pointer',
                    userScore === num
                      ? 'bg-amber-400 text-black border-amber-300 shadow-md shadow-amber-500/20'
                      : 'bg-white/[0.03] text-slate-400 border-white/[0.08] hover:border-amber-400/50'
                  )}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          {/* Personal Notes */}
          <div className="space-y-1.5 font-space">
            <label className="text-xs font-semibold text-slate-300 block">Personal Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Private notes, thoughts, or reminders..."
              rows={3}
              className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 font-space"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/[0.08] flex items-center justify-between gap-2 bg-black/40">
          {confirmingDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="flex items-center gap-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 rounded-xl transition-colors cursor-pointer font-space"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeleting ? 'Removing...' : 'Confirm Remove'}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="text-xs text-slate-400 hover:text-white px-2 py-1.5 rounded-lg cursor-pointer font-space"
              >
                Keep
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleDelete}
              disabled={isDeleting}
              className="flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300 px-3 py-2 rounded-xl hover:bg-rose-950/40 transition-colors cursor-pointer font-space"
            >
              <Trash2 className="w-4 h-4" />
              <span>Remove Series</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleSave} isLoading={isSaving}>
              Save Changes
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
