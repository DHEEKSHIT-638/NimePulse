import { AnimeWork } from '../types/anime';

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

  // 2. Starts with query (Score 80-85)
  if (canon.startsWith(query) || english.startsWith(query)) {
    return { work, score: 85, matchReason: 'Title starts with query' };
  }
  if (romaji.startsWith(query)) {
    return { work, score: 80, matchReason: 'Romaji starts with query' };
  }

  // 3. Synonym exact match (Score 75)
  for (const syn of work.titles.synonyms) {
    if (syn.toLowerCase() === query) {
      return { work, score: 75, matchReason: `Matched synonym "${syn}"` };
    }
  }

  // 4. Native Japanese match
  if (native.includes(query)) {
    return { work, score: 70, matchReason: 'Native Japanese match' };
  }

  // 5. Contains substring
  if (canon.includes(query) || english.includes(query)) {
    return { work, score: 60, matchReason: 'Contains search terms' };
  }
  if (romaji.includes(query)) {
    return { work, score: 55, matchReason: 'Romaji contains terms' };
  }

  // 6. Synonym contains
  for (const syn of work.titles.synonyms) {
    if (syn.toLowerCase().includes(query)) {
      return { work, score: 50, matchReason: `Synonym contains "${syn}"` };
    }
  }

  return { work, score: 10, matchReason: 'Partial match' };
}

export function rankSearchResults(works: AnimeWork[], query: string): AnimeWork[] {
  const scored = works.map((w) => scoreTitleMatch(w, query));
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.work);
}
