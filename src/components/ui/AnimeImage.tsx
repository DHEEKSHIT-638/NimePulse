'use client';

import React, { useState, useMemo } from 'react';
import { isBrokenMockImageUrl } from '@/lib/domain/titleResolver';
import { Tv } from 'lucide-react';
import clsx from 'clsx';

interface CoverImageSet {
  extraLarge?: string;
  large?: string;
  medium?: string;
  color?: string;
}

interface AnimeImageProps {
  coverImage?: CoverImageSet | null;
  src?: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  loading?: 'lazy' | 'eager';
  accentColor?: string;
  isBanner?: boolean;
}

export function AnimeImage({
  coverImage,
  src,
  alt,
  className,
  fallbackClassName,
  loading = 'lazy',
  accentColor,
  isBanner = false
}: AnimeImageProps) {
  const candidates = useMemo(() => {
    const raw = [
      src,
      coverImage?.extraLarge,
      coverImage?.large,
      coverImage?.medium
    ];
    const unique: string[] = [];
    for (const item of raw) {
      if (item && !isBrokenMockImageUrl(item) && !unique.includes(item)) {
        unique.push(item);
      }
    }
    return unique;
  }, [src, coverImage?.extraLarge, coverImage?.large, coverImage?.medium]);

  const urlSignature = candidates.join('|');
  const [state, setState] = useState<{ sig: string; index: number }>({
    sig: urlSignature,
    index: 0
  });

  // Reset attempt index when image candidates change (e.g. carousel slide switch)
  const activeIndex = state.sig === urlSignature ? state.index : 0;
  const activeSrc = candidates[activeIndex];
  const color = accentColor || coverImage?.color || '#6366F1';

  if (!activeSrc) {
    if (isBanner) {
      return (
        <div
          className={clsx('w-full h-full', fallbackClassName)}
          style={{
            background: `radial-gradient(circle at 25% 30%, ${color}40, rgba(9, 12, 22, 0.95) 70%)`
          }}
          aria-hidden="true"
        />
      );
    }

    return (
      <div
        className={clsx(
          'w-full h-full flex flex-col items-center justify-center p-3 text-center select-none relative overflow-hidden',
          fallbackClassName,
          className
        )}
        style={{
          background: `linear-gradient(145deg, ${color}33 0%, rgba(11, 14, 23, 0.96) 65%, rgba(6, 182, 212, 0.18) 100%)`
        }}
      >
        <Tv className="w-6 h-6 text-cyan-300/80 mb-1.5 shrink-0" />
        <span className="text-[11px] font-space font-semibold text-slate-200 line-clamp-2 leading-tight">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        setState({ sig: urlSignature, index: activeIndex + 1 });
      }}
      className={className}
    />
  );
}
