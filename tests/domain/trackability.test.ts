import { describe, it, expect } from 'vitest';
import { isTrackableAnime } from '@/lib/domain/trackability';

describe('isTrackableAnime', () => {
  it('returns true for currently airing, upcoming, and on-hold anime', () => {
    expect(isTrackableAnime('RELEASING')).toBe(true);
    expect(isTrackableAnime('NOT_YET_RELEASED')).toBe(true);
    expect(isTrackableAnime('HIATUS')).toBe(true);
    expect(isTrackableAnime(undefined)).toBe(true);
    expect(isTrackableAnime(null)).toBe(true);
  });

  it('returns false for finished and cancelled anime that already aired', () => {
    expect(isTrackableAnime('FINISHED')).toBe(false);
    expect(isTrackableAnime('CANCELLED')).toBe(false);
  });
});
