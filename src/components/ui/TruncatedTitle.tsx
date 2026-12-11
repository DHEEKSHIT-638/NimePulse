'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';

interface TruncatedTitleProps {
  text: string;
  as?: 'h2' | 'h3' | 'h4' | 'span';
  className?: string;
  lines?: 1 | 2;
}

interface TooltipPosition {
  left: number;
  top: number;
  placeBelow: boolean;
}

/**
 * Renders a truncated heading/title (1 or 2 lines) and, strictly when text is actually
 * clipped, shows an opaque floating full-title box via Portal.
 * Touch-safe: suppresses parallel overlap with mobile Chrome's long-press context menu,
 * re-anchors cleanly during scroll, and closes on outside tap or Escape.
 */
export function TruncatedTitle({
  text,
  as: Component = 'h3',
  className,
  lines = 1
}: TruncatedTitleProps) {
  const elRef = useRef<HTMLElement | null>(null);
  const recentTouchAtRef = useRef<number>(0);
  const longPressRef = useRef<boolean>(false);
  const [mounted, setMounted] = useState(false);
  const [tooltipPos, setTooltipPos] = useState<TooltipPosition | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const computePosition = useCallback((): TooltipPosition | null => {
    const el = elRef.current;
    if (!el || typeof window === 'undefined') return null;

    const isTruncated =
      el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    if (!isTruncated) return null;

    const rect = el.getBoundingClientRect();
    // Auto-dismiss if anchor element scrolled completely off-screen
    if (rect.bottom < -32 || rect.top > window.innerHeight + 32) {
      return null;
    }

    const safeHeaderTop = 76;
    const placeBelow = rect.top < safeHeaderTop + 44;
    const clampedTop = placeBelow
      ? Math.max(safeHeaderTop, Math.min(rect.bottom + 8, window.innerHeight - 72))
      : Math.max(safeHeaderTop + 44, Math.min(rect.top - 8, window.innerHeight - 24));
    const maxTooltipWidth = Math.min(window.innerWidth - 24, 520);
    const clampedLeft = Math.max(
      12,
      Math.min(rect.left, window.innerWidth - Math.min(maxTooltipWidth, 320) - 12)
    );

    return {
      left: clampedLeft,
      top: clampedTop,
      placeBelow
    };
  }, []);

  const showIfTruncated = useCallback(() => {
    if (longPressRef.current) return;
    const pos = computePosition();
    setTooltipPos(pos);
  }, [computePosition]);

  const hideTooltip = useCallback(() => {
    setTooltipPos(null);
  }, []);

  const isVisible = tooltipPos !== null;

  useEffect(() => {
    if (!isVisible) return;

    let rafId: number | null = null;
    const handleScrollOrResize = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const nextPos = computePosition();
        setTooltipPos(nextPos);
      });
    };

    const handleOutsidePointer = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (elRef.current && target && elRef.current.contains(target)) {
        return;
      }
      setTooltipPos(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTooltipPos(null);
      }
    };

    const handleContextOrSelection = () => {
      longPressRef.current = true;
      setTooltipPos(null);
      window.setTimeout(() => {
        longPressRef.current = false;
      }, 600);
    };

    window.addEventListener('scroll', handleScrollOrResize, { passive: true, capture: true });
    window.addEventListener('resize', handleScrollOrResize, { passive: true });
    document.addEventListener('pointerdown', handleOutsidePointer, true);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('contextmenu', handleContextOrSelection, true);
    document.addEventListener('selectionchange', handleContextOrSelection);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('pointerdown', handleOutsidePointer, true);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('contextmenu', handleContextOrSelection, true);
      document.removeEventListener('selectionchange', handleContextOrSelection);
    };
  }, [isVisible, computePosition]);

  return (
    <>
      <Component
        ref={elRef as React.Ref<never>}
        onPointerDown={(e: React.PointerEvent) => {
          if (e.pointerType === 'touch' || e.pointerType === 'pen') {
            recentTouchAtRef.current = Date.now();
            longPressRef.current = false;
          }
        }}
        onContextMenu={() => {
          // Dismiss immediately so Chrome's long-press menu never overlaps our tooltip
          longPressRef.current = true;
          hideTooltip();
        }}
        onMouseEnter={() => {
          if (Date.now() - recentTouchAtRef.current < 800) return;
          showIfTruncated();
        }}
        onMouseLeave={hideTooltip}
        onFocus={() => {
          if (Date.now() - recentTouchAtRef.current < 800) return;
          showIfTruncated();
        }}
        onBlur={hideTooltip}
        className={clsx(
          lines === 2 ? 'line-clamp-2 break-words' : 'truncate',
          'max-w-full',
          className
        )}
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
            className="pointer-events-none fixed z-[90] max-w-[min(calc(100vw-24px),520px)] px-3.5 py-2 rounded-xl bg-[#0A0F1F] border border-cyan-400/55 shadow-[0_14px_34px_rgba(0,0,0,0.92)]"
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
