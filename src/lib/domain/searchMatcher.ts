import { AnimeWork } from '../types/anime';
import { computeCombinedSimilarity } from './fuzzySearch';

export interface ScoredAnimeResult {
  work: AnimeWork;
  score: number;
  matchReason: string;
}

export function scoreTitleMatch(work: AnimeWork, rawQuery: string): ScoredAnimeResult {
  const query = rawQuery.toLowerCase().trim();
  if (!query) {
    return { work, score: 0, matchReason: 'Default' };
  }

  const canon = work.canonicalTitle.toLowerCase();
  const romaji = work.titles.romaji.toLowerCase();
  const english = (work.titles.english || '').toLowerCase();
  const native = work.titles.native || '';

  // 1. Exact match (Score 100)
  if (canon === query || english === query) {
    return { work, score: 100, matchReason: 'Exact title match' };
  }
  if (romaji === query) {
    return { work, score: 95, matchReason: 'Exact Romaji match' };
  }

  // 2. Starts with query (Score 85-90)
  if (canon.startsWith(query) || english.startsWith(query)) {
    return { work, score: 90, matchReason: 'Title starts with query' };
  }
  if (romaji.startsWith(query)) {
    return { work, score: 85, matchReason: 'Romaji starts with query' };
  }

  // 3. Synonym exact match (Score 80)
  for (const syn of work.titles.synonyms) {
    if (syn.toLowerCase() === query) {
      return { work, score: 80, matchReason: `Matched synonym "${syn}"` };
    }
  }

  // 4. Native Japanese match
  if (native.includes(query)) {
    return { work, score: 75, matchReason: 'Native Japanese match' };
  }

  // 5. Contains substring
  if (canon.includes(query) || english.includes(query)) {
    return { work, score: 70, matchReason: 'Contains search terms' };
  }
  if (romaji.includes(query)) {
    return { work, score: 65, matchReason: 'Romaji contains terms' };
  }

  // 6. Synonym contains (keep direct substring hits >= 70 so fuzzy stays cleanly < 70)
  for (const syn of work.titles.synonyms) {
    if (syn.toLowerCase().includes(query)) {
      return { work, score: 70, matchReason: `Synonym contains "${syn}"` };
    }
  }

  // 7. Fuzzy / Typo-tolerant similarity across all title variants (strictly < 70 so auto-correction detects typos)
  const titleCandidates = [
    work.canonicalTitle,
    work.titles.english || '',
    work.titles.romaji,
    ...work.titles.synonyms
  ].filter(Boolean);

  let bestSim = 0;
  for (const cand of titleCandidates) {
    const sim = computeCombinedSimilarity(query, cand);
    if (sim > bestSim) bestSim = sim;
  }

  if (bestSim >= 0.78) {
    return { work, score: Math.min(69, Math.round(54 + bestSim * 15)), matchReason: 'Strong fuzzy match' };
  }
  if (bestSim >= 0.60) {
    return { work, score: Math.round(35 + bestSim * 22), matchReason: 'Approximate fuzzy match' };
  }
  if (bestSim >= 0.45) {
    return { work, score: Math.round(bestSim * 35), matchReason: 'Loose fuzzy match' };
  }

  return { work, score: 5, matchReason: 'Weak match' };
}

export function rankSearchResults(works: AnimeWork[], query: string): AnimeWork[] {
  const scored = works.map((w) => scoreTitleMatch(w, query));
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.work);
}

/**
 * Client & local-store helper for typo-tolerant filtering across Explore and Library.
 */
export function matchesFuzzyAnimeFilter(work: AnimeWork, rawQuery: string): boolean {
  const q = rawQuery.toLowerCase().trim();
  if (!q) return true;
  if (
    work.canonicalTitle.toLowerCase().includes(q) ||
    work.titles.romaji.toLowerCase().includes(q) ||
    (work.titles.english && work.titles.english.toLowerCase().includes(q)) ||
    (work.titles.native && work.titles.native.includes(q)) ||
    work.titles.synonyms.some((s) => s.toLowerCase().includes(q))
  ) {
    return true;
  }
  if (q.length < 3) return false;
  return scoreTitleMatch(work, q).score >= 48;
}
