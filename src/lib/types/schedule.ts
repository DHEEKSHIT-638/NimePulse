import { AnimeRelation, AnimeTitles, ScheduleCertainty } from './anime';

export interface ScheduleEvent {
  episodeId: string;
  animeId: string;
  animeTitle: string;
  animeTitles?: AnimeTitles;
  animeCover: string;
  accentColor?: string;
  genres?: string[];
  studios?: string[];
  relations?: AnimeRelation[];
  format: string;
  episodeNumber: number;
  totalEpisodesAnnounced: number | null;
  airingAtUnix: number;             // UTC Unix timestamp
  airDateIso: string;               // ISO String
  localDateString: string;          // YYYY-MM-DD in target timezone
  localTimeString: string;          // HH:mm in target timezone
  jstTimeString: string;            // HH:mm in JST (e.g. 23:00 or 25:00 notation)
  certainty: ScheduleCertainty;
  isTracked: boolean;
  userWatched: boolean;
  statusText: string;               // e.g. "Airs in 2h 15m", "Aired 4h ago", "Delayed"
  isOverdue: boolean;
}

export interface DayScheduleGroup {
  date: string;                     // YYYY-MM-DD in selected timezone
  dayName: string;                  // Monday, Tuesday, etc.
  formattedDate: string;            // Oct 24, 2026
  isToday: boolean;
  events: ScheduleEvent[];
}

export type NotificationType =
  | 'EPISODE_AIRING'
  | 'SCHEDULE_CHANGE'
  | 'DELAY_ANNOUNCED'
  | 'COUNT_ANNOUNCED'
  | 'STATUS_CHANGE'
  | 'SERIES_FINISHED';

export interface AppNotification {
  id: string;
  userId: string;
  animeId: string;
  animeTitle: string;
  type: NotificationType;
  title: string;
  message: string;
  episodeNumber?: number;
  isRead: boolean;
  createdAt: string;
}

export interface SyncLogEntry {
  id: string;
  animeId: string;
  source: string;
  status: 'SUCCESS' | 'RATE_LIMITED' | 'FAILED' | 'UNCHANGED';
  changesDetected: string[];
  executionTimeMs: number;
  createdAt: string;
}
