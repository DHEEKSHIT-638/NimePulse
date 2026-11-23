/**
 * Typo-Tolerant Fuzzy Search & Auto-Correction Engine
 * Computes Levenshtein edit distance and suggests closest anime titles for misspelled queries.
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
          matrix[j - 1][i - 1] + 1, // substitution
          matrix[j][i - 1] + 1,     // insertion
          matrix[j - 1][i] + 1      // deletion
        );
      }
    }
  }

  return matrix[bn][an];
}

export function stringSimilarity(a: string, b: string): number {
  const s1 = a.toLowerCase().trim();
  const s2 = b.toLowerCase().trim();
  if (s1 === s2) return 1.0;
  const maxLen = Math.max(s1.length, s2.length);
  if (maxLen === 0) return 1.0;
  const distance = levenshteinDistance(s1, s2);
  return 1 - distance / maxLen;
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
 * Finds the closest matching anime title with multi-strategy fuzzy matching:
 * 1. Full string similarity
 * 2. Space-free compressed sequence distance (e.g. "fall mutal arcemist" -> "fallmutalarcemist" vs "fullmetalalchemist")
 * 3. Primary title prefix evaluation (e.g. before colons/subtitles)
 * 4. Token-level best word alignment
 */
export function findTypoCorrection(
  query: string,
  extraTitles: string[] = [],
  minSimilarity = 0.55
): TypoCorrectionMatch | null {
  const normalizedQuery = query.toLowerCase().trim();
  if (!normalizedQuery || normalizedQuery.length < 3) return null;

  const cleanQuery = normalizedQuery.replace(/[^a-z0-9]/g, '');
  const allCandidates = Array.from(new Set([...POPULAR_ANIME_DICTIONARY, ...extraTitles]));

  let bestCandidate: string | null = null;
  let highestSim = 0;
  let lowestDist = Infinity;

  for (const candidate of allCandidates) {
    const normCandidate = candidate.toLowerCase();
    const cleanCandidate = normCandidate.replace(/[^a-z0-9]/g, '');

    // 1. Standard full string similarity
    const fullSim = stringSimilarity(normalizedQuery, normCandidate);
    if (fullSim > highestSim) {
      highestSim = fullSim;
      bestCandidate = candidate;
      lowestDist = levenshteinDistance(normalizedQuery, normCandidate);
    }

    // 2. Compressed no-space similarity (resolves typos like "fall mutal arcemist" -> "Fullmetal Alchemist")
    if (cleanQuery.length >= 4 && cleanCandidate.length >= 4) {
      const cleanSim = stringSimilarity(cleanQuery, cleanCandidate);
      if (cleanSim > highestSim) {
        highestSim = cleanSim;
        bestCandidate = candidate;
        lowestDist = levenshteinDistance(cleanQuery, cleanCandidate);
      }

      // Check prefix before subtitle colons or parens
      const basePrefix = candidate.split(/[:(-]/)[0].trim();
      const cleanPrefix = basePrefix.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (cleanPrefix.length >= 4 && cleanPrefix !== cleanCandidate) {
        const prefixSim = stringSimilarity(cleanQuery, cleanPrefix);
        if (prefixSim > highestSim) {
          highestSim = prefixSim;
          bestCandidate = basePrefix;
          lowestDist = levenshteinDistance(cleanQuery, cleanPrefix);
        }
      }
    }

    // 3. Token-level matching for multi-word queries
    const words = normCandidate.split(/[\s:,\-_]+/);
    for (const word of words) {
      if (word.length >= 3) {
        const wordSim = stringSimilarity(normalizedQuery, word);
        if (wordSim > highestSim) {
          highestSim = wordSim;
          bestCandidate = candidate;
          lowestDist = levenshteinDistance(normalizedQuery, word);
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
