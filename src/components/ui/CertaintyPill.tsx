import React from 'react';
import { ScheduleCertainty } from '@/lib/types/anime';
import { ShieldCheck, HelpCircle, AlertTriangle, Info, Clock, AlertCircle } from 'lucide-react';
import clsx from 'clsx';

interface CertaintyPillProps {
  certainty: ScheduleCertainty;
  source?: string;
  verifiedAt?: string;
  className?: string;
}

export function CertaintyPill({ certainty, source, verifiedAt, className }: CertaintyPillProps) {
  const configs: Record<
    ScheduleCertainty,
    { label: string; icon: React.ReactNode; colorClass: string; description: string }
  > = {
    CONFIRMED: {
      label: 'Confirmed',
      icon: <ShieldCheck className="w-3 h-3 text-emerald-400" />,
      colorClass: 'bg-emerald-950/50 text-emerald-300 border-emerald-800/40',
      description: 'Officially verified by production committee or broadcaster'
    },
    REPORTED: {
      label: 'Reported',
      icon: <Info className="w-3 h-3 text-cyan-400" />,
      colorClass: 'bg-cyan-950/50 text-cyan-300 border-cyan-800/40',
      description: 'Listed by trusted provider database (AniList/MAL)'
    },
    ESTIMATED: {
      label: 'Estimated',
      icon: <Clock className="w-3 h-3 text-amber-400" />,
      colorClass: 'bg-amber-950/50 text-amber-300 border-amber-800/40',
      description: 'Calculated from regular weekly broadcast cadence'
    },
    UNANNOUNCED: {
      label: 'Unannounced',
      icon: <HelpCircle className="w-3 h-3 text-slate-400" />,
      colorClass: 'bg-slate-900/60 text-slate-400 border-slate-700/50',
      description: 'No official announcement made yet; not fabricated'
    },
    DELAYED: {
      label: 'Rescheduled',
      icon: <AlertTriangle className="w-3 h-3 text-amber-400" />,
      colorClass: 'bg-amber-950/60 text-amber-300 border-amber-700/60',
      description: 'Episode broadcast delayed or preempted'
    },
    CANCELLED: {
      label: 'Cancelled',
      icon: <AlertCircle className="w-3 h-3 text-rose-400" />,
      colorClass: 'bg-rose-950/60 text-rose-300 border-rose-800/50',
      description: 'Broadcast has been cancelled'
    },
    NO_LONGER_APPLICABLE: {
      label: 'N/A',
      icon: <HelpCircle className="w-3 h-3 text-slate-500" />,
      colorClass: 'bg-slate-900/40 text-slate-500 border-slate-800',
      description: 'Schedule record is no longer active'
    }
  };

  const cfg = configs[certainty] || configs.REPORTED;

  return (
    <div
      aria-label={`${cfg.label}: ${cfg.description}${source ? ` (Source: ${source})` : ''}${verifiedAt ? ` (Verified: ${new Date(verifiedAt).toLocaleDateString()})` : ''}`}
      className={clsx(
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border select-none transition-colors',
        cfg.colorClass,
        className
      )}
    >
      {cfg.icon}
      <span>{cfg.label}</span>
    </div>
  );
}
