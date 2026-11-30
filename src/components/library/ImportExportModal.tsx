'use client';

import React, { useState } from 'react';
import { X, Download, Upload, Check, AlertCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { useAccessibleModal } from '@/lib/hooks/useAccessibleModal';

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
  const dialogRef = useAccessibleModal(isOpen, onClose);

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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unexpected JSON parse error';
      setStatusMessage({ type: 'error', text: `Invalid JSON syntax: ${msg}` });
    } finally {
      setIsImporting(false);
    }
  };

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
        aria-labelledby="import-export-modal-title"
        className="w-full max-w-lg bg-[#090C16] border border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-white/[0.08] flex items-center justify-between bg-black/40">
          <div>
            <h3 id="import-export-modal-title" className="text-base font-syne font-bold text-white">
              Data Ownership &amp; Migration
            </h3>
            <p className="text-xs text-slate-400 font-space mt-0.5">
              Export and restore your entire anime tracking library locally
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.05] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto max-h-[70vh]">
          {/* Export Section */}
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
            <h4 className="text-xs font-space font-bold uppercase tracking-wider text-white">
              Export Complete Library Backup
            </h4>
            <p className="text-xs text-slate-400 font-space leading-relaxed">
              Downloads a pure JSON archive of all your tracked anime, watch progress, scores, and personal timestamps.
            </p>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="w-4 h-4 text-cyan-400" />}
              onClick={handleDownloadBackup}
              className="mt-2"
            >
              Download NimePulse_Backup.json
            </Button>
          </div>

          {/* Import Section */}
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
            <h4 className="text-xs font-space font-bold uppercase tracking-wider text-white">
              Restore from Backup
            </h4>
            <p className="text-xs text-slate-400 font-space leading-relaxed">
              Upload a previously exported NimePulse JSON file or paste the raw payload below.
            </p>

            <label className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-space font-medium text-slate-200 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5 text-cyan-400" />
              <span>Select File...</span>
              <input
                type="file"
                accept=".json"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder="Or paste backup JSON payload here..."
              rows={4}
              className="w-full bg-black/50 border border-white/10 rounded-xl p-3 text-xs text-slate-200 font-mono-numbers placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />

            {statusMessage && (
              <div
                className={`p-3 rounded-xl text-xs flex items-center gap-2 font-space ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/50'
                    : 'bg-rose-950/80 text-rose-300 border border-rose-500/50'
                }`}
              >
                {statusMessage.type === 'success' ? (
                  <Check className="w-4 h-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                )}
                <span>{statusMessage.text}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/[0.08] flex items-center justify-end gap-2 bg-black/40">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleImportSubmit}
            isLoading={isImporting}
          >
            Import and Merge
          </Button>
        </div>
      </div>
    </div>
  );
}
