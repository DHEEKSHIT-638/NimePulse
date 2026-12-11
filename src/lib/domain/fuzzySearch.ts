/**
 * Typo-Tolerant Fuzzy Search & Auto-Correction Engine
 * Combines Damerau-Levenshtein edit distance, token-level fuzzy alignment,
 * and smart stem expansion for misspelled multi-word & single-word anime queries.
 */

export function levenshteinDistance(a: string, b: string): number {
  const an = a.length;
  const bn = b.length;
  if (an === 0) return bn;
  if (bn === 0) return an;

  const matrix = Array.from({ length: bn + 1 }, () => new Array(an + 1).fill(0));

  for (let i = 0; i <= an; i++) matrix[0][i] = i;
  for (let j = 0; j <= bn; j++) matrix[j][0] = j;

  for (let j = 1; j <= bn; j++) {
    for (let i = 1; i <= an; i++) {
      if (b.charAt(j - 1) === a.charAt(i - 1)) {
        matrix[j][i] = matrix[j - 1][i - 1];
      } else {
        matrix[j][i] = Math.min(
          matrix[j - 1][i - 1] + 1,
          matrix[j][i - 1] + 1,
          matrix[j - 1][i] + 1
        );
      }
    }
  }

  return matrix[bn][an];
}

/**
 * Optimal String Alignment (restricted Damerau-Levenshtein) so adjacent character swaps
 * like "ecxplorer" or "teh" count as a single transposition edit.
 */
export function damerauLevenshteinDistance(a: string, b: string): number {
  const an = a.length;
  const bn = b.length;
  if (an === 0) return bn;
  if (bn === 0) return an;

  const d = Array.from({ length: an + 1 }, () => new Array<number>(bn + 1).fill(0));
  for (let i = 0; i <= an; i++) d[i][0] = i;
  for (let j = 0; j <= bn; j++) d[0][j] = j;

  for (let i = 1; i <= an; i++) {
    for (let j = 1; j <= bn; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + cost);
      }
    }
  }

  return d[an][bn];
}

export function stringSimilarity(a: string, b: string): number {
  const s1 = a.toLowerCase().trim();
  const s2 = b.toLowerCase().trim();
  if (s1 === s2) return 1.0;
  const maxLen = Math.max(s1.length, s2.length);
  if (maxLen === 0) return 1.0;
  const distance = damerauLevenshteinDistance(s1, s2);
  return 1 - distance / maxLen;
}

function tokenizeNormalized(str: string): string[] {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Computes how well every token in `query` aligns against tokens in `candidate`.
 * Handles morphological differences ("magic" vs "magical"), missing letters ("overgeard" vs "overgeared"),
 * and transpositions/extra letters ("ecxplorer" vs "explorer").
 */
export function computeTokenAlignmentSimilarity(query: string, candidate: string): number {
  const qTokens = tokenizeNormalized(query);
  const cTokens = tokenizeNormalized(candidate);
  if (qTokens.length === 0 || cTokens.length === 0) return 0;

  let totalScore = 0;
  for (const qt of qTokens) {
    let bestWordSim = 0;
    for (const ct of cTokens) {
      let sim = stringSimilarity(qt, ct);
      // Prefix-stem boost only when both tokens are substantive (>= 4 chars) so 1-letter words like "e" or "a" never trigger false startsWith matches
      if (qt.length >= 4 && ct.length >= 4 && (ct.startsWith(qt) || qt.startsWith(ct))) {
        const ratio = Math.min(qt.length, ct.length) / Math.max(qt.length, ct.length);
        sim = Math.max(sim, 0.72 + ratio * 0.25);
      }
      if (sim > bestWordSim) {
        bestWordSim = sim;
      }
    }
    totalScore += bestWordSim;
  }

  const queryCoverage = totalScore / qTokens.length;
  // Light preference for titles of comparable word count when scores tie
  const lengthRatio = Math.min(qTokens.length, cTokens.length) / Math.max(qTokens.length, cTokens.length);
  return Math.min(1, queryCoverage * 0.92 + lengthRatio * 0.08);
}

/**
 * Combined fuzzy similarity across full string, compressed alphanumeric form, and token alignment.
 */
export function computeCombinedSimilarity(query: string, candidate: string): number {
  const nq = query.toLowerCase().trim();
  const nc = candidate.toLowerCase().trim();
  if (!nq || !nc) return 0;
  if (nq === nc) return 1.0;

  const fullSim = stringSimilarity(nq, nc);
  const cq = nq.replace(/[^a-z0-9]/g, '');
  const cc = nc.replace(/[^a-z0-9]/g, '');
  const cleanSim = cq.length >= 3 && cc.length >= 3 ? stringSimilarity(cq, cc) : 0;

  const qTokens = tokenizeNormalized(nq);
  const cTokens = tokenizeNormalized(nc);
  const tokenSim =
    qTokens.length >= 2 || cTokens.length >= 2
      ? computeTokenAlignmentSimilarity(nq, nc)
      : 0;

  // Check subtitle-free base prefix (e.g. "Magical Explorer" before ": ...")
  const basePrefix = candidate.split(/[:(–—-]/)[0].trim();
  const prefixTokenSim =
    basePrefix && basePrefix.toLowerCase() !== nc
      ? Math.max(
          stringSimilarity(cq, basePrefix.toLowerCase().replace(/[^a-z0-9]/g, '')),
          computeTokenAlignmentSimilarity(nq, basePrefix)
        )
      : 0;

  return Math.max(fullSim, cleanSim, tokenSim, prefixTokenSim);
}

// Well-known benchmark anime title dictionary for instant typo correction
export const POPULAR_ANIME_DICTIONARY: string[] = [
  'Naruto',
  'Naruto Shippuden',
  'Boruto: Naruto Next Generations',
  'Bleach',
  'Bleach: Thousand-Year Blood War',
  'One Piece',
  'Attack on Titan',
  'Shingeki no Kyojin',
  'Jujutsu Kaisen',
  'Demon Slayer: Kimetsu no Yaiba',
  'Frieren: Beyond Journey\'s End',
  'Sousou no Frieren',
  'Solo Leveling',
  'Death Note',
  'Fullmetal Alchemist',
  'Fullmetal Alchemist: Brotherhood',
  'Full Metal Alchemist',
  'Hagane no Renkinjutsushi',
  'Chainsaw Man',
  'Steins;Gate',
  'Hunter x Hunter',
  'My Hero Academia',
  'Boku no Hero Academia',
  'Sword Art Online',
  'Dragon Ball',
  'Dragon Ball Z',
  'Dragon Ball Super',
  'Spy x Family',
  'Tokyo Ghoul',
  'Haikyuu!!',
  'Vinland Saga',
  'Mob Psycho 100',
  'Cyberpunk: Edgerunners',
  'Oshi no Ko',
  'The Apothecary Diaries',
  'Kusuriya no Hitorigoto',
  'Mushoku Tensei: Jobless Reincarnation',
  'Re:Zero - Starting Life in Another World',
  'KonoSuba',
  'No Game No Life',
  'Code Geass: Lelouch of the Rebellion',
  'Cowboy Bebop',
  'Neon Genesis Evangelion',
  'Fate/Zero',
  'Fate/stay night: Unlimited Blade Works',
  'Black Clover',
  'Blue Lock',
  'Dandadan',
  'Kaiju No. 8',
  'Wind Breaker',
  'Hell\'s Paradise',
  'Dr. Stone',
  'Classroom of the Elite',
  'Tokyo Revengers',
  'Bungou Stray Dogs',
  'Overlord',
  'Overgeared',
  'Magical Explorer',
  'A Wild Last Boss Appeared!',
  'That Time I Got Reincarnated as a Slime',
  'Gintama',
  'Monster',
  'Berserk',
  'Violet Evergarden',
  'Your Lie in April',
  'A Silent Voice',
  'Your Name',
  'Spirited Away',
  'Princess Mononoke',
  'Suzume',
  'Weathering With You',
  'Chihayafuru',
  'Toradora!',
  'Clannad: After Story',
  'Made in Abyss',
  'Eighty-Six 86',
  'Bocchi the Rock!',
  'Kaguya-sama: Love Is War',
  'Horimiya',
  'Dungeon Meshi',
  'Shangri-La Frontier',
  'Mushishi',
  'Psycho-Pass'
];

export interface TypoCorrectionMatch {
  correctedTitle: string;
  similarity: number;
  distance: number;
}

/**
 * Finds the closest matching anime title with multi-strategy fuzzy matching.
 * Uses a stricter threshold (>= 0.70 default) so false friends like
 * "Overgeard" -> "Overlord" (0.667) never hijack more accurate matches.
 */
export function findTypoCorrection(
  query: string,
  extraTitles: string[] = [],
  minSimilarity = 0.70
): TypoCorrectionMatch | null {
  const normalizedQuery = query.toLowerCase().trim();
  if (!normalizedQuery || normalizedQuery.length < 3) return null;

  const cleanQuery = normalizedQuery.replace(/[^a-z0-9]/g, '');
  const queryWords = tokenizeNormalized(normalizedQuery);
  const allCandidates = Array.from(new Set([...extraTitles, ...POPULAR_ANIME_DICTIONARY]));

  let bestCandidate: string | null = null;
  let highestSim = 0;
  let lowestDist = Infinity;

  for (const candidate of allCandidates) {
    const normCandidate = candidate.toLowerCase();
    const cleanCandidate = normCandidate.replace(/[^a-z0-9]/g, '');

    const fullSim = stringSimilarity(normalizedQuery, normCandidate);
    if (fullSim > highestSim) {
      highestSim = fullSim;
      bestCandidate = candidate;
      lowestDist = damerauLevenshteinDistance(normalizedQuery, normCandidate);
    }

    if (cleanQuery.length >= 4 && cleanCandidate.length >= 4) {
      const cleanSim = stringSimilarity(cleanQuery, cleanCandidate);
      if (cleanSim > highestSim) {
        highestSim = cleanSim;
        bestCandidate = candidate;
        lowestDist = damerauLevenshteinDistance(cleanQuery, cleanCandidate);
      }

      const basePrefix = candidate.split(/[:(-]/)[0].trim();
      const cleanPrefix = basePrefix.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (cleanPrefix.length >= 4 && cleanPrefix !== cleanCandidate) {
        const prefixSim = stringSimilarity(cleanQuery, cleanPrefix);
        if (prefixSim > highestSim) {
          highestSim = prefixSim;
          bestCandidate = basePrefix;
          lowestDist = damerauLevenshteinDistance(cleanQuery, cleanPrefix);
        }
      }
    }

    if (queryWords.length >= 2) {
      const alignedSim = computeTokenAlignmentSimilarity(normalizedQuery, normCandidate);
      if (alignedSim > highestSim) {
        highestSim = alignedSim;
        bestCandidate = candidate.split(/[:(]/)[0].trim() || candidate;
        lowestDist = damerauLevenshteinDistance(normalizedQuery, bestCandidate.toLowerCase());
      }
    } else {
      // Single-word token matching only when the token itself is a close match
      const words = normCandidate.split(/[\s:,\-_]+/);
      for (const word of words) {
        if (word.length >= 4) {
          const wordSim = stringSimilarity(normalizedQuery, word);
          if (wordSim >= 0.71 && wordSim > highestSim) {
            highestSim = wordSim;
            bestCandidate = candidate;
            lowestDist = damerauLevenshteinDistance(normalizedQuery, word);
          }
        }
      }
    }
  }

  if (bestCandidate && highestSim >= minSimilarity) {
    return {
      correctedTitle: bestCandidate,
      similarity: highestSim,
      distance: lowestDist
    };
  }

  return null;
}

const STOP_WORDS = new Set([
  'the',
  'of',
  'and',
  'in',
  'to',
  'for',
  'with',
  'a',
  'an',
  'no',
  'wa',
  'ga',
  'wo',
  'ni',
  'de'
]);

/**
 * Generates up to 4 live upstream expansion queries for a misspelled or partial anime title
 * so upstream catalogs (AniList) can surface the real title even when it's not in any local dictionary.
 */
export function generateSearchExpansionTerms(rawQuery: string): string[] {
  const words = tokenizeNormalized(rawQuery);
  if (words.length === 0) return [];

  const seen = new Set<string>([rawQuery.toLowerCase().trim()]);
  const terms: string[] = [];

  const pushTerm = (t: string) => {
    const clean = t.trim();
    if (clean.length < 4) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    terms.push(clean);
  };

  const meaningful = words.filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  const sortedByLength = [...(meaningful.length > 0 ? meaningful : words)].sort(
    (a, b) => b.length - a.length
  );

  if (words.length >= 2) {
    // 1. Longest content word intact (e.g. "Magic explorer" -> "explorer")
    for (const w of sortedByLength.slice(0, 2)) {
      pushTerm(w);
    }
    // 2. Suffix tail stem on longest words (e.g. "ecxplorer" -> "plorer")
    for (const w of sortedByLength.slice(0, 2)) {
      if (w.length >= 7) {
        pushTerm(w.slice(-6));
      }
    }
    // 3. Prefix stems of longest words (e.g. "magical" -> "magic", "ecxplorer" -> "ecxp")
    for (const w of sortedByLength.slice(0, 2)) {
      if (w.length >= 6) {
        pushTerm(w.slice(0, Math.max(4, w.length - 3)));
      }
    }
  } else {
    const w = words[0];
    if (w.length >= 5) {
      // Progressive right-truncation (e.g. "overgeard" -> "overgea", "overge")
      pushTerm(w.slice(0, Math.max(4, w.length - 2)));
      pushTerm(w.slice(0, Math.max(4, Math.ceil(w.length * 0.65))));
    }
    if (w.length >= 7) {
      pushTerm(w.slice(-6));
    }
  }

  return terms.slice(0, 4);
}
