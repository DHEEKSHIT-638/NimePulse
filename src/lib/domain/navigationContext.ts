'use client';

import { ExploreCategory } from '@/lib/providers/types';

export type OriginPage = 'explore' | 'schedule' | 'library';

export interface ExploreSavedState {
  scrollY: number;
  category: ExploreCategory;
  genre: string;
  format: string;
  searchFilter: string;
  shouldRestore: boolean;
  savedAt: number;
}

export interface ScheduleSavedState {
  scrollY: number;
  filterMode: 'ALL' | 'TODAY' | 'DELAYED';
  viewMode: 'timeline' | 'weekly';
  trackedOnly: boolean;
  selectedDayDate: string | null;
  spotlightIndex: number;
  shouldRestore: boolean;
  savedAt: number;
}

const EXPLORE_STATE_KEY = 'nimepulse:explore_state';
const SCHEDULE_STATE_KEY = 'nimepulse:schedule_state';
const LAST_ORIGIN_KEY = 'nimepulse:last_origin';

export function saveOriginSource(origin: OriginPage): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(LAST_ORIGIN_KEY, origin);
  } catch {
    // ignore storage quota/privacy restrictions
  }
}

export function getOriginSource(): OriginPage | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = sessionStorage.getItem(LAST_ORIGIN_KEY);
    if (val === 'explore' || val === 'schedule' || val === 'library') {
      return val;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveExploreViewState(state: Omit<ExploreSavedState, 'savedAt'>): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: ExploreSavedState = {
      ...state,
      savedAt: Date.now()
    };
    sessionStorage.setItem(EXPLORE_STATE_KEY, JSON.stringify(payload));
    saveOriginSource('explore');
  } catch {
    // ignore
  }
}

export function peekExploreViewState(): ExploreSavedState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(EXPLORE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ExploreSavedState;
    // Expire saved scroll states older than 30 minutes
    if (!parsed.savedAt || Date.now() - parsed.savedAt > 30 * 60 * 1000) {
      sessionStorage.removeItem(EXPLORE_STATE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearExploreRestoreFlag(): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = peekExploreViewState();
    if (!existing) return;
    sessionStorage.setItem(
      EXPLORE_STATE_KEY,
      JSON.stringify({ ...existing, shouldRestore: false })
    );
  } catch {
    // ignore
  }
}

export function saveScheduleViewState(state: Omit<ScheduleSavedState, 'savedAt'>): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: ScheduleSavedState = {
      ...state,
      savedAt: Date.now()
    };
    sessionStorage.setItem(SCHEDULE_STATE_KEY, JSON.stringify(payload));
    saveOriginSource('schedule');
  } catch {
    // ignore
  }
}

export function peekScheduleViewState(): ScheduleSavedState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SCHEDULE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ScheduleSavedState;
    if (!parsed.savedAt || Date.now() - parsed.savedAt > 30 * 60 * 1000) {
      sessionStorage.removeItem(SCHEDULE_STATE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearScheduleRestoreFlag(): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = peekScheduleViewState();
    if (!existing) return;
    sessionStorage.setItem(
      SCHEDULE_STATE_KEY,
      JSON.stringify({ ...existing, shouldRestore: false })
    );
  } catch {
    // ignore
  }
}
