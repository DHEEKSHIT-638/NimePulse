import React from 'react';
import clsx from 'clsx';

interface ProgressBarProps {
  current: number;
  total: number | null;
  className?: string;
  showLabels?: boolean;
}

export function ProgressBar({ current, total, className, showLabels = true }: ProgressBarProps) {
  const isUnannounced = total === null || total === 0;
  const percent = isUnannounced ? 0 : Math.min(100, Math.round((current / total) * 100));

  return (
    <div className={clsx('w-full space-y-1.5', className)}>
      {showLabels && (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="font-mono-numbers">
            {current} / {isUnannounced ? '?' : total} eps
          </span>
          <span className="font-mono-numbers font-medium text-slate-300">
            {isUnannounced ? 'Total TBD' : `${percent}%`}
          </span>
        </div>
      )}
      <div className="h-2 w-full bg-slate-900 rounded-full overflow-hidden border border-surface-border">
        {isUnannounced ? (
          <div
            className="h-full bg-gradient-to-r from-indigo-500 to-cyan-500 rounded-full transition-all duration-300"
            style={{ width: current > 0 ? '40%' : '0%' }}
          />
        ) : (
          <div
            className={clsx(
              'h-full rounded-full transition-all duration-300',
              percent >= 100
                ? 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                : 'bg-gradient-to-r from-indigo-500 to-cyan-400'
            )}
            style={{ width: `${percent}%` }}
          />
        )}
      </div>
    </div>
  );
}
