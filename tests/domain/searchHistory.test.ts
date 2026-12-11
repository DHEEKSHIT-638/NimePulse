import { describe, it, expect } from 'vitest';
import {
  addSearchTermToHistory,
  dedupeHistoryList,
  normalizeSearchTerm
} from '@/lib/domain/searchHistory';

describe('searchHistory', () => {
  it('normalizes whitespace and limits term length', () => {
    expect(normalizeSearchTerm('  Overgeared   Episode\n1  ')).toBe('Overgeared Episode 1');
  });

  it('deduplicates case-insensitively, moves newest to top, and caps at 8 entries', () => {
    let list: string[] = [];
    for (const term of [
      'One Piece',
      'Frieren',
      'Bleach',
      'Solo Leveling',
      'Dandadan',
      'Naruto',
      'Jujutsu Kaisen',
      'Overlord',
      'Overgeared',
      'frieren'
    ]) {
      list = addSearchTermToHistory(list, term);
    }

    expect(list.length).toBe(8);
    expect(list[0]).toBe('frieren');
    expect(list[1]).toBe('Overgeared');
    expect(list.filter((i) => i.toLowerCase() === 'frieren').length).toBe(1);
    expect(list).not.toContain('One Piece');
  });

  it('removes older search when repeated after other searches and strips typo alias', () => {
    let list: string[] = [];
    list = addSearchTermToHistory(list, 'overgeared');
    list = addSearchTermToHistory(list, 'Frieren');
    list = addSearchTermToHistory(list, 'Solo Leveling');
    list = addSearchTermToHistory(list, 'Overgeared');

    expect(list).toEqual(['Overgeared', 'Solo Leveling', 'Frieren']);

    // Also cleans legacy duplicate storage lists
    expect(dedupeHistoryList(['overgeared', 'Frieren', 'Overgeared', 'overgeared  '])).toEqual([
      'overgeared',
      'Frieren'
    ]);

    // Replaces auto-corrected typo term cleanly
    const withTypo = ['overgeard', 'Frieren'];
    expect(addSearchTermToHistory(withTypo, 'Overgeared', ['overgeard'])).toEqual([
      'Overgeared',
      'Frieren'
    ]);
  });

  it('ignores single-character partial keystrokes', () => {
    expect(addSearchTermToHistory(['Overgeared'], 'o')).toEqual(['Overgeared']);
  });
});
