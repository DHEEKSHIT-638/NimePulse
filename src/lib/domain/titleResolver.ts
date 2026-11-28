import { AnimeTitles, AnimeWork, TitleLanguagePreference } from '../types/anime';

const NON_LATIN_SCRIPT_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff\u0e00-\u0e7f]/;

const NON_ENGLISH_EUROPEAN_RE =
  /\b(saison|staffel|temporada|stagione|edición|tome|l'attaque|les carnets|die tagebücher|der |das |une |aux )\b/i;

const ROMAJI_PARTICLE_RE =
  /\b(no|ga|wa|wo|ni|de|to|mo|kara|made|desu|masu|datta|shita|sareta|narou|sekai|isekai|tensei|mahou|maou|yuusha|kishi|seikatsu|bouken|monogatari|gakuen|ojousama|reijou|kanojo|kareshi|kyoushitsu|kawaii|yori|hitorigoto|sousou|kimetsu|shingeki)\b/gi;

const ENGLISH_CUE_RE =
  /\b(the|of|and|in|to|for|with|from|as|by|on|at|into|beyond|season|part|movie|final|arc|world|story|stories|chronicles|life|return|legend|magic|sword|king|queen|prince|princess|dragon|hero|villainess|academy|diaries|leveling|eternal|silent|promised|shadow|hunter|slayer|knights|witch|merchant|apothecary|adventure|adventures|girls|boy|my|your|our|who|wants|make|love|potion|end|golden|land|time|reincarnated|slime|class|blade|zero|soul|heart|star|stars|sky|moon|sun|crimson|blue|black|white|dark|light|reborn|exiled|overgeared|steady|brother|sister|wife|tomorrow|thank)\b/i;

const KNOWN_BROKEN_IMAGE_MARKERS = [
  'b195516.jpg',
  '195516-banner.jpg',
  'b21-Ys4Rgzp2qEtG.png',
  'bx154587-n1fmjvsNMuhO.jpg',
  'bx176496-banner.jpg',
  'bx178028-1.jpg',
  'bx171018.jpg'
];

export function isBrokenMockImageUrl(url?: string | null): boolean {
  if (!url || !url.trim()) return true;
  return KNOWN_BROKEN_IMAGE_MARKERS.some((marker) => url.includes(marker));
}

function normalizeForCompare(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Extracts a likely English title from AniList synonyms when `title.english` is missing.
 * Rejects non-Latin scripts, European translations, and Romaji strings.
 */
export function extractEnglishFromSynonyms(
  synonyms: string[] | undefined | null,
  romaji?: string | null
): string | null {
  if (!synonyms || synonyms.length === 0) return null;

  const normalizedRomaji = romaji ? normalizeForCompare(romaji) : '';
  let bestCandidate: string | null = null;
  let bestScore = 0;

  for (const raw of synonyms) {
    const candidate = raw.trim();
    if (candidate.length < 3) continue;
    if (NON_LATIN_SCRIPT_RE.test(candidate)) continue;
    if (NON_ENGLISH_EUROPEAN_RE.test(candidate)) continue;

    const normalizedCand = normalizeForCompare(candidate);
    if (!normalizedCand || normalizedCand === normalizedRomaji) continue;

    const words = candidate.split(/[\s:,\-–—/()!?]+/).filter(Boolean);
    if (words.length === 0) continue;

    const romajiMatches = candidate.match(ROMAJI_PARTICLE_RE)?.length ?? 0;
    const englishMatch = ENGLISH_CUE_RE.test(candidate);

    // Reject obvious Romaji strings (multiple Japanese particles and no strong English words)
    if (romajiMatches >= 2 && !englishMatch) continue;
    if (romajiMatches >= 1 && words.length <= 4 && !englishMatch) continue;

    let score = 0;
    if (englishMatch) score += 4;
    if (/^[A-Za-z0-9\s:'".,!?&\-–—/()]+$/.test(candidate)) score += 2;
    if (words.length >= 2 && words.length <= 14) score += 2;
    if (romajiMatches === 0) score += 2;

    if (score > bestScore && score >= 6) {
      bestScore = score;
      bestCandidate = candidate;
    }
  }

  return bestCandidate;
}

export interface TitleSource {
  canonicalTitle?: string;
  titles?: Partial<AnimeTitles> | null;
}

/**
 * Resolves the best display title honoring user preference ('english' | 'romaji' | 'native')
 * with intelligent English synonym fallback before falling back to Romaji.
 */
export function resolveDisplayTitle(
  source: TitleSource | null | undefined,
  language: TitleLanguagePreference = 'english'
): string {
  if (!source) return 'Unknown Anime';

  const romaji = source.titles?.romaji?.trim() || '';
  const english = source.titles?.english?.trim() || '';
  const native = source.titles?.native?.trim() || '';
  const synonyms = source.titles?.synonyms || [];
  const canonical = source.canonicalTitle?.trim() || '';

  if (language === 'native') {
    return native || romaji || english || canonical || 'Unknown Anime';
  }

  if (language === 'romaji') {
    return romaji || canonical || english || 'Unknown Anime';
  }

  // English preference
  if (english) return english;

  const synonymEnglish = extractEnglishFromSynonyms(synonyms, romaji);
  if (synonymEnglish) return synonymEnglish;

  return canonical || romaji || native || 'Unknown Anime';
}

/**
 * Resolves a complementary subtitle that avoids duplicating the primary display title.
 */
export function resolveSubtitle(
  source: TitleSource | null | undefined,
  displayTitle: string,
  language: TitleLanguagePreference = 'english'
): string | null {
  if (!source) return null;
  const romaji = source.titles?.romaji?.trim() || '';
  const english = source.titles?.english?.trim() || '';
  const native = source.titles?.native?.trim() || '';

  const candidates =
    language === 'romaji'
      ? [english, native]
      : language === 'native'
      ? [english, romaji]
      : [romaji, native];

  const seen = new Set<string>([displayTitle.toLowerCase()]);
  const parts: string[] = [];

  for (const item of candidates) {
    if (item && !seen.has(item.toLowerCase())) {
      seen.add(item.toLowerCase());
      parts.push(item);
    }
  }

  return parts.length > 0 ? parts.join(' • ') : null;
}
