import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  fetchWithTimeout,
  formatErrorSummary,
  isProviderInCooldown,
  markProviderFailure,
  resetProviderCooldowns
} from '@/lib/providers/fetchWithTimeout';

describe('fetchWithTimeout & Provider Cooldowns', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetProviderCooldowns();
  });

  it('throws descriptive timeout Error instead of raw AbortError when upstream stalls', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: any, init: any) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => {
              const abortErr = new Error('The operation was aborted');
              abortErr.name = 'AbortError';
              reject(abortErr);
            });
          })
      )
    );

    await expect(
      fetchWithTimeout('https://kitsu.io/api/edge/anime', {
        timeoutMs: 30,
        retries: 0,
        label: 'Kitsu'
      })
    ).rejects.toThrow('Kitsu request timed out after 30ms');
  });

  it('tracks provider cooldown windows and formats concise error summaries', () => {
    expect(isProviderInCooldown('kitsu')).toBe(false);
    markProviderFailure('kitsu', 5000);
    expect(isProviderInCooldown('kitsu')).toBe(true);
    resetProviderCooldowns();
    expect(isProviderInCooldown('kitsu')).toBe(false);
    expect(formatErrorSummary(new Error('Kitsu request timed out'))).toBe('Error: Kitsu request timed out');
  });
});
