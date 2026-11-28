'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';

interface TruncatedTitleProps {
  text: string;
  as?: 'h2' | 'h3' | 'h4' | 'span';
  className?: string;
}

/**
 * Renders a single-line truncated heading/title and, strictly when text is actually
 * truncated (scrollWidth > clientWidth), shows an opaque floating full-title box above
 * the element via Portal so it never clips inside cards or overlaps text behind it.
 */
export function TruncatedTitle({
  text,
  as: Component = 'h3',
  className
}: TruncatedTitleProps) {
  const elRef = useRef<HTMLElement | null>(null);
  const [mounted, setMounted] = useState(false);
  const [tooltipPos, setTooltipPos] = useState<{
    left: number;
    top: number;
    placeBelow: boolean;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const showIfTruncated = () => {
    const el = elRef.current;
    if (!el || typeof window === 'undefined') return;

    // Show tooltip only if clipped horizontally or vertically
    const isTruncated =
      el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    if (!isTruncated) {
      setTooltipPos(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    const placeBelow = rect.top < 64;
    const clampedLeft = Math.max(12, Math.min(rect.left, window.innerWidth - 340));

    setTooltipPos({
      left: clampedLeft,
      top: placeBelow ? rect.bottom + 8 : rect.top - 8,
      placeBelow
    });
  };

  const hideTooltip = () => setTooltipPos(null);

  return (
    <>
      <Component
        ref={elRef as React.Ref<never>}
        onMouseEnter={showIfTruncated}
        onMouseLeave={hideTooltip}
        onFocus={showIfTruncated}
        onBlur={hideTooltip}
        className={clsx('truncate', className)}
      >
        {text}
      </Component>

      {mounted &&
        tooltipPos &&
        createPortal(
          <div
            role="tooltip"
            style={{
              left: `${tooltipPos.left}px`,
              top: `${tooltipPos.top}px`,
              transform: tooltipPos.placeBelow ? 'translateY(0)' : 'translateY(-100%)'
            }}
            className="pointer-events-none fixed z-[90] max-w-[min(88vw,560px)] px-3.5 py-2 rounded-xl bg-[#0A0F1F] border border-cyan-400/55 shadow-[0_14px_34px_rgba(0,0,0,0.92)]"
          >
            <span className="block text-xs sm:text-sm font-syne font-bold text-white leading-snug break-words">
              {text}
            </span>
          </div>,
          document.body
        )}
    </>
  );
}
