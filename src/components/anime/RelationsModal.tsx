'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { AnimeRelation, AnimeTitles } from '@/lib/types/anime';
import { AnimeImage } from '../ui/AnimeImage';
import { useSettings } from '@/components/providers/SettingsProvider';
import { resolveDisplayTitle } from '@/lib/domain/titleResolver';
import { getOriginSource } from '@/lib/domain/navigationContext';
import { groupAnimeRelations } from '@/lib/domain/relationGroups';
import { useAccessibleModal } from '@/lib/hooks/useAccessibleModal';
import { sanitizeHexColor } from '@/lib/security/validators';
import {
  ChevronRight,
  Film,
  GitBranch,
  Layers,
  Loader2,
  Sparkles,
  Tv,
  X
} from 'lucide-react';
import clsx from 'clsx';

type RelationTab = 'ALL' | 'SEASONS' | 'MOVIES' | 'OVAS' | 'SIDE';

const SEASON_RELATIONS = new Set(['PREQUEL', 'SEQUEL', 'PARENT']);

function getRelationBadgeStyle(rel: AnimeRelation): string {
  if (rel.format === 'MOVIE') {
    return 'bg-rose-950/75 text-rose-200 border-rose-500/45';
  }
  if (rel.format === 'OVA') {
    return 'bg-fuchsia-950/75 text-fuchsia-200 border-fuchsia-500/45';
  }
  switch (rel.relationType) {
    case 'SEQUEL':
      return 'bg-cyan-950/75 text-cyan-200 border-cyan-500/45';
    case 'PREQUEL':
      return 'bg-amber-950/75 text-amber-200 border-amber-500/45';
    case 'PARENT':
      return 'bg-emerald-950/75 text-emerald-200 border-emerald-500/45';
    case 'SIDE_STORY':
    case 'SPIN_OFF':
      return 'bg-indigo-950/75 text-indigo-200 border-indigo-500/45';
    default:
      return 'bg-white/[0.06] text-slate-300 border-white/15';
  }
}

function formatRelationLabel(rel: AnimeRelation): string {
  if (rel.format === 'MOVIE' && rel.relationType === 'SIDE_STORY') {
    return 'MOVIE • SIDE STORY';
  }
  return rel.relationType.replace(/_/g, ' ');
}

function classifyRelation(rel: AnimeRelation): 'SEASONS' | 'MOVIES' | 'OVAS' | 'SIDE' {
  if (rel.format === 'MOVIE') return 'MOVIES';
  if (rel.format === 'OVA') return 'OVAS';
  if (SEASON_RELATIONS.has(rel.relationType) && (rel.format === 'TV' || rel.format === 'TV_SHORT' || rel.format === 'ONA')) {
    return 'SEASONS';
  }
  if (rel.relationType === 'PREQUEL' || rel.relationType === 'SEQUEL') {
    return 'SEASONS';
  }
  return 'SIDE';
}

export interface RelationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  animeId: string;
  animeTitle: string;
  animeTitles?: Partial<AnimeTitles> | null;
  animeCover?: string | null;
  accentColor?: string | null;
  initialRelations?: AnimeRelation[];
  onNavigate?: () => void;
}

export function RelationsModal({
  isOpen,
  onClose,
  animeId,
  animeTitle,
  animeTitles,
  animeCover,
  accentColor,
  initialRelations = [],
  onNavigate
}: RelationsModalProps) {
  const { titleLanguage } = useSettings();
  const [relations, setRelations] = useState<AnimeRelation[]>(initialRelations);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<RelationTab>('ALL');
  const [mounted, setMounted] = useState(false);
  const dialogRef = useAccessibleModal(isOpen, onClose);
  const initialRelationsRef = useRef<AnimeRelation[]>(initialRelations);
  initialRelationsRef.current = initialRelations;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    setActiveTab('ALL');
    setRelations(initialRelationsRef.current);
    setIsLoading(true);

    const controller = new AbortController();
    fetch(`/api/anime/${encodeURIComponent(animeId)}/relations`, {
      signal: controller.signal
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.relations && Array.isArray(data.relations)) {
          setRelations(data.relations);
        }
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('Failed to load franchise relations:', err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [isOpen, animeId]);

  const resolvedSourceTitle = resolveDisplayTitle(
    { canonicalTitle: animeTitle, titles: animeTitles },
    titleLanguage
  );

  const counts = useMemo(() => {
    let seasons = 0;
    let movies = 0;
    let ovas = 0;
    let side = 0;
    for (const rel of relations) {
      const bucket = classifyRelation(rel);
      if (bucket === 'SEASONS') seasons++;
      else if (bucket === 'MOVIES') movies++;
      else if (bucket === 'OVAS') ovas++;
      else side++;
    }
    return { all: relations.length, seasons, movies, ovas, side };
  }, [relations]);

  const filteredRelations = useMemo(() => {
    if (activeTab === 'ALL') return relations;
    return relations.filter((rel) => classifyRelation(rel) === activeTab);
  }, [relations, activeTab]);

  const groupedRelations = useMemo(() => {
    return groupAnimeRelations(filteredRelations);
  }, [filteredRelations]);

  if (!isOpen || !mounted) return null;

  const accent = sanitizeHexColor(accentColor, '#06B6D4');

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-lg animate-fade-in"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="relations-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[#090D18]/95 border border-white/15 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[84vh] focus:outline-none"
      >
        {/* Top Prism Accent Bar */}
        <div
          className="h-[3px] w-full shrink-0"
          style={{ background: `linear-gradient(90deg, ${accent}, #6366F1, #06B6D4, #FB7185)` }}
        />

        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-black/40">
          <div className="flex items-center gap-3 min-w-0">
            {animeCover && (
              <AnimeImage
                src={animeCover}
                alt={resolvedSourceTitle}
                accentColor={accent}
                className="w-10 h-14 object-cover rounded-xl border border-white/15 shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-mono-numbers uppercase tracking-wider text-cyan-300">
                <GitBranch className="w-3 h-3 text-cyan-400" />
                <span>Franchise & Season Switcher</span>
                {isLoading && <Loader2 className="w-3 h-3 text-cyan-400 animate-spin ml-1" />}
              </div>
              <h3 id="relations-modal-title" className="font-syne font-bold text-base sm:text-lg text-white truncate mt-0.5">
                {resolvedSourceTitle}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close relations switcher"
            className="w-10 h-10 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="px-4 sm:px-5 pt-3 pb-2.5 border-b border-white/[0.06] flex items-center gap-2 overflow-x-auto bg-white/[0.015]">
          {(
            [
              { id: 'ALL', label: 'All Relations', count: counts.all },
              { id: 'SEASONS', label: 'Seasons / Story', count: counts.seasons },
              { id: 'MOVIES', label: 'Movies', count: counts.movies },
              { id: 'OVAS', label: 'OVAs', count: counts.ovas },
              { id: 'SIDE', label: 'Side Stories & Specials', count: counts.side }
            ] as { id: RelationTab; label: string; count: number }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={clsx(
                'px-3 py-1.5 rounded-xl text-xs font-space font-semibold whitespace-nowrap transition-colors duration-150 flex items-center gap-1.5 cursor-pointer border',
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-indigo-600 via-cyan-600 to-teal-500 text-white border-transparent shadow-sm'
                  : 'bg-white/[0.03] text-slate-300 border-white/[0.08] hover:text-white hover:bg-white/[0.08]'
              )}
            >
              <span>{tab.label}</span>
              <span className="text-[10px] font-mono-numbers px-1.5 py-[1px] rounded-full bg-black/35">
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Relations List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {isLoading && relations.length === 0 ? (
            <div className="space-y-2.5 py-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-[76px] rounded-2xl bg-white/[0.03] border border-white/[0.07] animate-pulse"
                />
              ))}
            </div>
          ) : filteredRelations.length === 0 ? (
            <div className="text-center py-12 px-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-2">
              <Sparkles className="w-7 h-7 text-cyan-400 mx-auto opacity-75" />
              <p className="text-sm font-space font-bold text-slate-100">
                {relations.length === 0
                  ? 'No Related Anime Entries Found'
                  : 'No Entries Match This Relation Filter'}
              </p>
              <p className="text-xs text-slate-400 font-space max-w-sm mx-auto">
                {relations.length === 0
                  ? 'This title appears to be a standalone anime without linked sequels, prequels, or spin-offs.'
                  : 'Switch tabs above to view all related seasons, movies, and side stories.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {groupedRelations.map((group) => (
                <section
                  key={group.key}
                  className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between px-1">
                    <span
                      className={clsx(
                        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-mono-numbers font-bold uppercase tracking-wider border',
                        group.accentClass
                      )}
                    >
                      {group.label}
                    </span>
                    <span className="text-[11px] font-mono-numbers text-slate-400">
                      {group.items.length}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {group.items.map((rel) => {
                      const relDisplayTitle = resolveDisplayTitle(
                        { canonicalTitle: rel.title, titles: rel.titles },
                        titleLanguage
                      );
                      const relAccent = sanitizeHexColor(rel.accentColor, '#06B6D4');
                      const origin = getOriginSource();
                      const relHref = origin ? `/anime/${rel.id}?from=${origin}` : `/anime/${rel.id}`;

                      return (
                        <Link
                          key={`${rel.id}-${rel.relationType}`}
                          href={relHref}
                          onClick={() => {
                            onClose();
                            onNavigate?.();
                          }}
                          className="flex items-center justify-between gap-3.5 p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] hover:border-cyan-400/50 transition-colors duration-150 group"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-11 h-14 rounded-lg overflow-hidden border border-white/15 shrink-0 bg-[#0A0E1B]">
                              <AnimeImage
                                src={rel.coverImage}
                                alt={relDisplayTitle}
                                accentColor={relAccent}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                loading="lazy"
                              />
                            </div>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={clsx(
                                    'px-2 py-0.5 rounded-md text-[10px] font-mono-numbers font-bold uppercase tracking-wide border',
                                    getRelationBadgeStyle(rel)
                                  )}
                                >
                                  {formatRelationLabel(rel)}
                                </span>

                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-space font-medium bg-white/[0.05] border border-white/10 text-slate-300">
                                  {rel.format === 'MOVIE' ? (
                                    <Film className="w-3 h-3 text-rose-400" />
                                  ) : (
                                    <Tv className="w-3 h-3 text-cyan-400" />
                                  )}
                                  {rel.format}
                                </span>

                                {rel.seasonYear && (
                                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono-numbers text-slate-300 bg-black/40 border border-white/[0.08]">
                                    {rel.seasonYear}
                                  </span>
                                )}

                                {rel.episodes && (
                                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono-numbers text-slate-400">
                                    {rel.episodes} eps
                                  </span>
                                )}

                                {rel.status === 'RELEASING' && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-space font-semibold bg-emerald-950/70 text-emerald-300 border border-emerald-500/40">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                    Airing
                                  </span>
                                )}
                              </div>

                              <h4 className="font-space font-bold text-sm text-slate-100 group-hover:text-cyan-300 transition-colors truncate">
                                {relDisplayTitle}
                              </h4>
                            </div>
                          </div>

                          <div className="w-8 h-8 rounded-xl bg-white/[0.04] group-hover:bg-cyan-500/20 border border-white/10 group-hover:border-cyan-400/40 flex items-center justify-center shrink-0 transition-colors">
                            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-cyan-300 group-hover:translate-x-0.5 transition-all" />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export interface RelationsTriggerButtonProps {
  animeId: string;
  animeTitle: string;
  animeTitles?: Partial<AnimeTitles> | null;
  animeCover?: string | null;
  accentColor?: string | null;
  initialRelations?: AnimeRelation[];
  label?: string;
  compact?: boolean;
  className?: string;
  onNavigate?: () => void;
}

export function RelationsTriggerButton({
  animeId,
  animeTitle,
  animeTitles,
  animeCover,
  accentColor,
  initialRelations,
  label = 'Seasons & Relations',
  compact = false,
  className,
  onNavigate
}: RelationsTriggerButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const directCount = initialRelations?.length || 0;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsOpen(true);
        }}
        title="View seasons, movies, prequels, sequels, and side stories"
        aria-label={`View seasons and relations for ${animeTitle}`}
        className={clsx(
          'inline-flex items-center justify-center gap-1.5 rounded-xl font-space font-semibold border transition-colors duration-150 cursor-pointer active:scale-[0.98]',
          compact
            ? 'px-2.5 py-1 text-[11px] bg-white/[0.05] hover:bg-indigo-500/25 text-indigo-200 hover:text-white border-indigo-400/30 hover:border-cyan-400/50'
            : 'px-3 py-1.5 text-xs bg-white/[0.04] hover:bg-indigo-500/25 text-indigo-200 hover:text-white border-indigo-400/30 hover:border-cyan-400/50',
          className
        )}
      >
        <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
        <span>{label}</span>
        {directCount > 0 && !compact && (
          <span className="px-1.5 py-[1px] rounded-full text-[10px] font-mono-numbers bg-cyan-500/20 text-cyan-200 border border-cyan-400/30">
            {directCount}+
          </span>
        )}
      </button>

      <RelationsModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        animeId={animeId}
        animeTitle={animeTitle}
        animeTitles={animeTitles}
        animeCover={animeCover}
        accentColor={accentColor}
        initialRelations={initialRelations}
        onNavigate={onNavigate}
      />
    </>
  );
}
