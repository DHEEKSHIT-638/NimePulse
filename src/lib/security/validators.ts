import { NextRequest } from 'next/server';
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
  'STATUS_CHANGE',
  'SERIES_FINISHED'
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
    if (parsed.username || parsed.password) return false;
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

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

export function sanitizeHexColor(value: unknown, fallback: string = '#06B6D4'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

export function sanitizeIsoDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, 64);
  if (!trimmed) return null;
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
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
  if (typeof raw.enableSeriesFinishedAlerts === 'boolean') {
    clean.enableSeriesFinishedAlerts = raw.enableSeriesFinishedAlerts;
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

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Recursively strips prototype-pollution keys (__proto__, constructor, prototype) from parsed JSON.
 */
export function sanitizeJsonObject<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeJsonObject(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (FORBIDDEN_OBJECT_KEYS.has(k)) continue;
      clean[k] = sanitizeJsonObject(v);
    }
    return clean as T;
  }
  return input;
}

/**
 * Safely parses a JSON object request body with a strict byte size limit.
 */
export async function readSafeJsonBody(
  request: NextRequest,
  maxBytes: number = 32_768
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number; error: string }
> {
  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return { ok: false, status: 413, error: 'Request payload too large' };
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return { ok: false, status: 400, error: 'Unable to read request body' };
  }

  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    return { ok: false, status: 413, error: 'Request payload too large' };
  }

  if (!rawText.trim()) {
    return { ok: true, data: {} };
  }

  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!isPlainObject(parsed)) {
      return { ok: false, status: 400, error: 'Request body must be a JSON object' };
    }
    return { ok: true, data: sanitizeJsonObject(parsed) };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON request body' };
  }
}

/**
 * Verifies same-origin for mutating requests (CSRF defense-in-depth alongside SameSite cookies).
 * Fails closed when Origin/Referer/Sec-Fetch-Site are all absent in non-test environments.
 */
export function verifySameOrigin(request: NextRequest): boolean {
  if (process.env.NODE_ENV === 'test') return true;
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  const secFetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  if (secFetchSite === 'cross-site' || secFetchSite === 'none') return false;

  const trustForwarded = process.env.VERCEL === '1' || process.env.TRUST_PROXY === 'true';
  const rawHost = trustForwarded
    ? request.headers.get('x-forwarded-host') || request.headers.get('host') || ''
    : request.headers.get('host') || '';
  const host = rawHost.split(',')[0]?.trim().toLowerCase() || '';

  if (!host) return false;

  const isHttpsRequest =
    request.nextUrl?.protocol === 'https:' ||
    process.env.VERCEL === '1' ||
    (trustForwarded && request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase() === 'https');

  const matchesExpectedOrigin = (candidateUrl: string): boolean => {
    try {
      const parsed = new URL(candidateUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      if (isHttpsRequest && parsed.protocol !== 'https:') return false;
      return parsed.host.toLowerCase() === host;
    } catch {
      return false;
    }
  };

  const origin = request.headers.get('origin')?.trim();
  if (origin) {
    return matchesExpectedOrigin(origin);
  }

  const referer = request.headers.get('referer')?.trim();
  if (referer) {
    return matchesExpectedOrigin(referer);
  }

  // Only allow missing Origin/Referer if modern browser explicitly asserts same-origin
  return secFetchSite === 'same-origin';
}
