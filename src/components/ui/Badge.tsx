import React from 'react';
import clsx from 'clsx';

export type BadgeVariant =
  | 'indigo'
  | 'violet'
  | 'cyan'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'slate';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  pulse?: boolean;
  className?: string;
  icon?: React.ReactNode;
}

export function Badge({
  children,
  variant = 'indigo',
  size = 'md',
  pulse = false,
  className,
  icon
}: BadgeProps) {
  const variantStyles: Record<BadgeVariant, string> = {
    indigo: 'bg-indigo-950/60 text-indigo-300 border-indigo-800/60',
    violet: 'bg-purple-950/60 text-purple-300 border-purple-800/60',
    cyan: 'bg-cyan-950/60 text-cyan-300 border-cyan-800/60',
    emerald: 'bg-emerald-950/60 text-emerald-300 border-emerald-800/60',
    amber: 'bg-amber-950/60 text-amber-300 border-amber-800/60',
    rose: 'bg-rose-950/60 text-rose-300 border-rose-800/60',
    slate: 'bg-slate-900/80 text-slate-400 border-slate-700/60'
  };

  const sizeStyles = {
    sm: 'text-xs px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5'
  };

  return (
    <span
      className={clsx(
        'inline-flex items-center font-medium rounded-full border transition-colors',
        sizeStyles[size],
        variantStyles[variant],
        className
      )}
    >
      {pulse && (
        <span className="relative flex h-2 w-2">
          <span
            className={clsx(
              'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75',
              variant === 'cyan' && 'bg-cyan-400',
              variant === 'emerald' && 'bg-emerald-400',
              variant === 'amber' && 'bg-amber-400',
              variant === 'rose' && 'bg-rose-400',
              variant === 'indigo' && 'bg-indigo-400'
            )}
          />
          <span
            className={clsx(
              'relative inline-flex rounded-full h-2 w-2',
              variant === 'cyan' && 'bg-cyan-500',
              variant === 'emerald' && 'bg-emerald-500',
              variant === 'amber' && 'bg-amber-500',
              variant === 'rose' && 'bg-rose-500',
              variant === 'indigo' && 'bg-indigo-500'
            )}
          />
        </span>
      )}
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}
