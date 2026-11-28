import { TitleLanguagePreference } from '../types/anime';
import { UserSettings, UserTrackingStatus } from '../types/library';
import { NotificationType } from '../types/schedule';

const FORBIDDEN_OBJECT_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'toString',
  'valueOf',
  'hasOwnProperty'
]);

const VALID_TRACKING_STATUSES = new Set<UserTrackingStatus>([
  'WATCHING',
  'COMPLETED',
  'PLANNING',
  'ON_HOLD',
  'DROPPED'
]);

const VALID_TITLE_LANGUAGES = new Set<TitleLanguagePreference>([
  'romaji',
  'english',
  'native'
]);

const VALID_NOTIFICATION_TYPES = new Set<NotificationType>([
  'EPISODE_AIRING',
  'SCHEDULE_CHANGE',
  'DELAY_ANNOUNCED',
  'COUNT_ANNOUNCED',
  'STATUS_CHANGE'
]);

export function isSafeIdentifier(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || FORBIDDEN_OBJECT_KEYS.has(trimmed)) return false;
  return /^[a-zA-Z0-9_-]{3,64}$/.test(trimmed);
}

export function isValidAnimeId(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || FORBIDDEN_OBJECT_KEYS.has(trimmed)) return false;
  return /^(al-\d+|kt-\d+|\d+)$/.test(trimmed);
}

export function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || /[\r\n]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeCssUrl(url: unknown): string | null {
  if (!isSafeHttpUrl(url)) return null;
  if (/["'()\\]/.test(url)) return null;
  return url;
}

export function sanitizeText(value: unknown, maxLength: number = 500): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}

export function sanitizeTrackingStatus(
  value: unknown,
  fallback: UserTrackingStatus = 'WATCHING'
): UserTrackingStatus {
  if (typeof value === 'string' && VALID_TRACKING_STATUSES.has(value as UserTrackingStatus)) {
    return value as UserTrackingStatus;
  }
  return fallback;
}

export function sanitizeTitleLanguage(
  value: unknown,
  fallback: TitleLanguagePreference = 'romaji'
): TitleLanguagePreference {
  if (typeof value === 'string' && VALID_TITLE_LANGUAGES.has(value as TitleLanguagePreference)) {
    return value as TitleLanguagePreference;
  }
  return fallback;
}

export function sanitizeNotificationType(
  value: unknown,
  fallback: NotificationType = 'EPISODE_AIRING'
): NotificationType {
  if (typeof value === 'string' && VALID_NOTIFICATION_TYPES.has(value as NotificationType)) {
    return value as NotificationType;
  }
  return fallback;
}

export function isValidTimezone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz.trim() || tz.length > 64) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

export function sanitizeScore(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < 1 || rounded > 10) return null;
  return rounded;
}

export function sanitizeIntRange(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(num)));
}

export function sanitizeSettingsPatch(patch: unknown): Partial<UserSettings> {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return {};
  }
  const raw = patch as Record<string, unknown>;
  const clean: Partial<UserSettings> = {};

  if (isValidTimezone(raw.preferredTimezone)) {
    clean.preferredTimezone = raw.preferredTimezone.trim();
  }
  if (typeof raw.titleLanguage === 'string' && VALID_TITLE_LANGUAGES.has(raw.titleLanguage as TitleLanguagePreference)) {
    clean.titleLanguage = raw.titleLanguage as TitleLanguagePreference;
  }
  if (
    raw.defaultLibraryTab === 'ALL' ||
    (typeof raw.defaultLibraryTab === 'string' && VALID_TRACKING_STATUSES.has(raw.defaultLibraryTab as UserTrackingStatus))
  ) {
    clean.defaultLibraryTab = raw.defaultLibraryTab as UserSettings['defaultLibraryTab'];
  }
  if (raw.theme === 'dark' || raw.theme === 'midnight' || raw.theme === 'system') {
    clean.theme = raw.theme;
  }
  if (typeof raw.enableAirAlerts === 'boolean') {
    clean.enableAirAlerts = raw.enableAirAlerts;
  }
  if (typeof raw.enableScheduleChangeAlerts === 'boolean') {
    clean.enableScheduleChangeAlerts = raw.enableScheduleChangeAlerts;
  }
  if (typeof raw.enableCountAnnouncementAlerts === 'boolean') {
    clean.enableCountAnnouncementAlerts = raw.enableCountAnnouncementAlerts;
  }
  if (raw.notifyHoursBefore !== undefined) {
    clean.notifyHoursBefore = sanitizeIntRange(raw.notifyHoursBefore, 1, 72, 1);
  }

  return clean;
}

export function safeErrorMessage(error: unknown, fallback: string): string {
  if (process.env.NODE_ENV === 'production') {
    return fallback;
  }
  return error instanceof Error ? error.message : fallback;
}
