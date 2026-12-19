import { AnimeWork } from './anime';

export type UserTrackingStatus =
  | 'WATCHING'
  | 'COMPLETED'
  | 'PLANNING'
  | 'ON_HOLD'
  | 'DROPPED';

export interface UserTrackingRecord {
  id: string;                     // Primary key (UUID)
  userId: string;                 // Default 'local_user' for single user or authenticated user
  animeId: string;
  status: UserTrackingStatus;
  episodesWatched: number;
  userScore: number | null;       // 1 - 10 scale or null
  notes: string;
  startedAt: string | null;       // ISO date
  completedAt: string | null;     // ISO date
  updatedAt: string;              // ISO date
  createdAt: string;              // ISO date

  // Joined / hydrated anime work metadata for UI convenience
  anime?: AnimeWork;
}

export interface UserSettings {
  userId: string;
  preferredTimezone: string;      // e.g. "America/New_York", "Asia/Tokyo", "Europe/London"
  titleLanguage: 'romaji' | 'english' | 'native';
  defaultLibraryTab: UserTrackingStatus | 'ALL';
  theme: 'dark' | 'midnight' | 'system';
  enableAirAlerts: boolean;
  enableScheduleChangeAlerts: boolean;
  enableCountAnnouncementAlerts: boolean;
  enableSeriesFinishedAlerts?: boolean;
  notifyHoursBefore: number;     // e.g. 1 hour before
  updatedAt: string;
}
