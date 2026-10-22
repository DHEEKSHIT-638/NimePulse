'use client';

import React, { useState } from 'react';
import { X, Download, Upload, Check, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '../ui/Button';

interface ImportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportComplete: () => void;
}

export function ImportExportModal({
  isOpen,
  onClose,
  onImportComplete
}: ImportExportModalProps) {
  const [jsonText, setJsonText] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!isOpen) return null;

  const handleDownloadBackup = () => {
    window.location.href = '/api/export';
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setJsonText(content);
    };
    reader.readAsText(file);
  };

  const handleImportSubmit = async () => {
    if (!jsonText.trim()) {
      setStatusMessage({ type: 'error', text: 'Please paste JSON or upload a backup file.' });
      return;
    }

    setIsImporting(true);
    setStatusMessage(null);

    try {
      const parsed = JSON.parse(jsonText);
      const res = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed)
      });

      const data = await res.json();
      if (res.ok) {
        setStatusMessage({
          type: 'success',
          text: `Successfully imported ${data.importedCount} anime into your library!`
        });
        setTimeout(() => {
          onImportComplete();
          onClose();
        }, 1200);
      } else {
        setStatusMessage({ type: 'error', text: data.error || 'Failed to import backup' });
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: `Invalid JSON syntax: ${err.message}` });
    } finally {
      setIsImporting(false);
    }
  };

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
            <h3 className="text-base font-semibold text-slate-100">
              Data Ownership & Backup
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Export and restore your entire anime tracking library
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-surface-elevated cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-5">
          {/* Export Section */}
          <div className="p-4 rounded-xl bg-surface-elevated border border-surface-border flex items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-200">Export Library Backup</h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Download a complete JSON file containing your watchlist, ratings, and notes.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="w-4 h-4 text-cyan-400" />}
              onClick={handleDownloadBackup}
            >
              Export JSON
            </Button>
          </div>

          {/* Import Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-200">Import Library Backup</h4>
              <label className="text-xs text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload .json file</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleFileUpload}
                />
              </label>
            </div>

            <textarea
              rows={4}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder="Paste exported ChronoAnime JSON backup content here..."
              className="w-full bg-surface-elevated border border-surface-border rounded-xl p-3 text-xs text-slate-200 font-mono-numbers focus:outline-none focus:border-indigo-500 resize-none leading-relaxed"
            />
          </div>

          {/* Status Message */}
          {statusMessage && (
            <div
              className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/60'
                  : 'bg-rose-950/60 text-rose-300 border-rose-800/60'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-surface-border flex items-center justify-end gap-2 bg-surface-elevated/40">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleImportSubmit}
            isLoading={isImporting}
            disabled={!jsonText.trim()}
          >
            Restore Library
          </Button>
        </div>
      </div>
    </div>
  );
}
