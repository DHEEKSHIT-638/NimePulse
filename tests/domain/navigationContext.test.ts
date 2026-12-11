import { describe, it, expect, beforeEach } from 'vitest';
import {
  clearScheduleRestoreFlag,
  getOriginSource,
  peekScheduleViewState,
  saveScheduleViewState
} from '@/lib/domain/navigationContext';

function installMockSessionStorage() {
  const store = new Map<string, string>();
  const mockSessionStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, String(val));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    }
  };
  Object.defineProperty(globalThis, 'window', {
    value: { sessionStorage: mockSessionStorage },
    configurable: true
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: mockSessionStorage,
    configurable: true
  });
}

describe('Schedule Navigation & Scroll Context Persistence', () => {
  beforeEach(() => {
    installMockSessionStorage();
  });

  it('saves and restores schedule scroll offset, filters, selected day, and spotlight index', () => {
    saveScheduleViewState({
      scrollY: 1840,
      filterMode: 'ALL',
      viewMode: 'timeline',
      trackedOnly: true,
      selectedDayDate: '2026-12-12',
      spotlightIndex: 3,
      shouldRestore: true
    });

    expect(getOriginSource()).toBe('schedule');

    const restored = peekScheduleViewState();
    expect(restored).not.toBeNull();
    expect(restored?.scrollY).toBe(1840);
    expect(restored?.selectedDayDate).toBe('2026-12-12');
    expect(restored?.trackedOnly).toBe(true);
    expect(restored?.spotlightIndex).toBe(3);
    expect(restored?.shouldRestore).toBe(true);
  });

  it('clears only the shouldRestore flag when clearScheduleRestoreFlag is called', () => {
    saveScheduleViewState({
      scrollY: 920,
      filterMode: 'DELAYED',
      viewMode: 'weekly',
      trackedOnly: false,
      selectedDayDate: null,
      spotlightIndex: 1,
      shouldRestore: true
    });

    clearScheduleRestoreFlag();

    const restored = peekScheduleViewState();
    expect(restored?.shouldRestore).toBe(false);
    expect(restored?.scrollY).toBe(920);
  });
});
