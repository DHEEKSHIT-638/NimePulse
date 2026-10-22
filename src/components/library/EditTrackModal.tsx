'use client';

import React, { useState } from 'react';
import { UserTrackingRecord, UserTrackingStatus } from '@/lib/types/library';
import { X, Trash2, Star, Plus, Minus, Loader2 } from 'lucide-react';
import { Button } from '../ui/Button';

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
  if (!isOpen || !record) return null;

  const anime = record.anime;
  const totalEpisodes = anime?.episodesAnnounced ?? null;

  const [status, setStatus] = useState<UserTrackingStatus>(record.status);
  const [episodesWatched, setEpisodesWatched] = useState<number>(record.episodesWatched);
  const [userScore, setUserScore] = useState<number | null>(record.userScore);
  const [notes, setNotes] = useState<string>(record.notes || '');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch(`/api/library/${record.animeId}`, {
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
    if (!confirm(`Are you sure you want to remove "${anime?.canonicalTitle || 'this anime'}" from your library?`)) {
      return;
    }

    setIsDeleting(true);
    try {
      const res = await fetch(`/api/library/${record.animeId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-surface border border-surface-border rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-surface-border flex items-center justify-between bg-surface-elevated/40">
          <div>
            <h3 className="text-base font-semibold text-slate-100 line-clamp-1">
              Edit Tracking: {anime?.canonicalTitle || record.animeId}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Personal progress, rating, and watch notes
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-surface-elevated cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Tracking Status */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Watch Status
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {statuses.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setStatus(s.value)}
                  className={`py-2 px-1 text-center rounded-xl text-xs font-medium transition-colors cursor-pointer border ${
                    status === s.value
                      ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                      : 'bg-surface-elevated text-slate-400 border-surface-border hover:text-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Episode Progress Counter */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Episodes Watched
              </label>
              <span className="text-xs text-slate-400 font-mono-numbers">
                {totalEpisodes ? `Total: ${totalEpisodes} eps` : 'Total: Unannounced'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setEpisodesWatched(Math.max(0, episodesWatched - 1))}
                className="w-10 h-10 rounded-xl bg-surface-elevated border border-surface-border flex items-center justify-center text-slate-300 hover:bg-surface-highlight active:bg-surface-border cursor-pointer transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>

              <input
                type="number"
                min={0}
                max={totalEpisodes || 2000}
                value={episodesWatched}
                onChange={(e) => setEpisodesWatched(Math.max(0, parseInt(e.target.value) || 0))}
                className="flex-1 bg-surface-elevated border border-surface-border rounded-xl px-4 py-2 text-center text-slate-100 font-mono-numbers text-lg font-bold focus:outline-none focus:border-indigo-500"
              />

              <button
                type="button"
                onClick={() => {
                  const nextVal = episodesWatched + 1;
                  if (!totalEpisodes || nextVal <= totalEpisodes) {
                    setEpisodesWatched(nextVal);
                  }
                }}
                className="w-10 h-10 rounded-xl bg-surface-elevated border border-surface-border flex items-center justify-center text-slate-300 hover:bg-surface-highlight active:bg-surface-border cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Personal Score (1-10) */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Your Rating (1 - 10)
            </label>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setUserScore(null)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                  userScore === null
                    ? 'bg-indigo-600 text-white border-indigo-500'
                    : 'bg-surface-elevated text-slate-400 border-surface-border'
                }`}
              >
                None
              </button>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => (
                <button
                  key={score}
                  type="button"
                  onClick={() => setUserScore(score)}
                  className={`w-8 h-8 rounded-lg text-xs font-bold font-mono-numbers flex items-center justify-center border cursor-pointer transition-colors ${
                    userScore === score
                      ? 'bg-amber-500 text-black border-amber-400 shadow-md shadow-amber-500/20'
                      : 'bg-surface-elevated text-slate-400 border-surface-border hover:text-slate-200'
                  }`}
                >
                  {score}
                </button>
              ))}
            </div>
          </div>

          {/* Personal Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Personal Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add your thoughts, episode notes, or reminders..."
              className="w-full bg-surface-elevated border border-surface-border rounded-xl p-3 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 leading-relaxed resize-none"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-surface-border flex items-center justify-between bg-surface-elevated/40">
          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className="flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300 px-3 py-2 rounded-lg hover:bg-rose-950/40 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Untrack Anime</span>
          </button>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleSave} isLoading={isSaving}>
              Save Progress
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
