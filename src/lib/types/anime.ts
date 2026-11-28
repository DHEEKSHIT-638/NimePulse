export type ScheduleCertainty =
  | 'CONFIRMED'          // Officially verified by production committee or official broadcaster
  | 'REPORTED'           // Listed by trusted provider (AniList, MAL)
  | 'ESTIMATED'          // Derived from regular weekly cadence
  | 'UNANNOUNCED'        // Explicitly unknown (never guess 12 or 24)
  | 'DELAYED'            // Rescheduled, delayed, or preempted
  | 'CANCELLED'          // Cancelled broadcast
  | 'NO_LONGER_APPLICABLE';

export type AiringStatus =
  | 'RELEASING'          // Currently broadcasting
  | 'NOT_YET_RELEASED'   // Confirmed future season
  | 'FINISHED'           // Concluded
  | 'HIATUS'             // On indefinite or announced hold
  | 'CANCELLED';

export type AnimeFormat =
  | 'TV'
  | 'TV_SHORT'
  | 'MOVIE'
  | 'SPECIAL'
  | 'OVA'
  | 'ONA'
  | 'MUSIC';

export type TitleLanguagePreference = 'romaji' | 'english' | 'native';

export interface AnimeTitles {
  romaji: string;
  english: string | null;
  native: string | null;
  synonyms: string[];
}

export interface BroadcastSchedule {
  dayOfWeek: string | null;     // e.g. "Friday"
  timeJST: string | null;       // e.g. "23:00" or "25:00"
  timezone: string;             // Default "Asia/Tokyo"
  standardAirHour: number | null;
  standardAirMinute: number | null;
}

export interface NextEpisodeSchedule {
  episodeNumber: number;
  airingAtUnix: number;         // UTC Unix timestamp in seconds
  timeUntilAiringSec?: number;
  certainty: ScheduleCertainty;
  sourceNote?: string;
  isOverdue?: boolean;
}

export interface EpisodeProvenance {
  source: 'anilist' | 'kitsu' | 'jikan' | 'local_mock' | 'manual';
  externalId: string;
  retrievedAt: string;          // ISO string
  lastVerifiedAt: string;       // ISO string
  confidence: ScheduleCertainty;
}

export interface EpisodeItem {
  id: string;                   // Internal unique UUID or canonical string
  animeId: string;
  seasonId?: string;
  episodeNumber: number;
  title: string | null;
  airDateUtc: string | null;    // ISO timestamp if known
  airingAtUnix: number | null;  // UTC Unix timestamp in seconds
  isAired: boolean;
  isSpecial: boolean;
  provenance: EpisodeProvenance;
}

export interface SeasonInfo {
  seasonId: string;
  animeId: string;
  seasonName: string;           // e.g. "Season 1", "Season 2: Part 2"
  seasonPeriod: string | null;  // "WINTER", "SPRING", "SUMMER", "FALL"
  seasonYear: number | null;
  announcedEpisodeCount: number | null; // null if unannounced
  episodeCountCertainty: ScheduleCertainty;
  status: AiringStatus;
  startDate: string | null;
  endDate: string | null;
}

export interface ExternalStreamingLink {
  site: string;                 // Crunchyroll, Netflix, HIDIVE, etc.
  url: string;
}

export type AnimeRelationType =
  | 'PREQUEL'
  | 'SEQUEL'
  | 'PARENT'
  | 'SIDE_STORY'
  | 'SPIN_OFF'
  | 'ALTERNATIVE'
  | 'SUMMARY'
  | 'CHARACTER'
  | 'COMPILATION'
  | 'CONTAINS'
  | 'OTHER';

export interface AnimeRelation {
  id: string;
  relationType: AnimeRelationType;
  title: string;
  titles?: Partial<AnimeTitles>;
  format: AnimeFormat;
  status: AiringStatus;
  seasonYear?: number | null;
  episodes?: number | null;
  coverImage?: string | null;
  accentColor?: string | null;
  isDirectRelation?: boolean;
}

export interface AnimeWork {
  id: string;                   // Canonical ID (e.g. "al-195516")
  externalIds: {
    anilist?: number;
    mal?: number;
    kitsu?: number;
  };
  titles: AnimeTitles;
  canonicalTitle: string;
  format: AnimeFormat;
  status: AiringStatus;
  synopsis: string | null;
  coverImage: {
    extraLarge?: string;
    large: string;
    medium?: string;
    color?: string;
  };
  bannerImage: string | null;
  genres: string[];
  studios: string[];
  episodesAnnounced: number | null;      // Explicitly null if unannounced
  episodeCountCertainty: ScheduleCertainty;
  episodesAiredCount: number;            // Count of already aired episodes
  latestAiredEpisode: number | null;
  nextEpisode: NextEpisodeSchedule | null;
  broadcast: BroadcastSchedule;
  seasons: SeasonInfo[];
  episodes: EpisodeItem[];
  relations: AnimeRelation[];
  externalLinks: ExternalStreamingLink[];
  provenance: EpisodeProvenance;
  createdAt: string;
  updatedAt: string;
}
