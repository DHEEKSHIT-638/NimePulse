import { describe, it, expect } from 'vitest';
import {
  isSafeHttpUrl,
  isSafeIdentifier,
  isValidAnimeId,
  isValidTimezone,
  sanitizeCssUrl,
  sanitizeNotificationType,
  sanitizeScore,
  sanitizeSettingsPatch,
  sanitizeText
} from '@/lib/security/validators';

describe('Security Validators & Sanitizers', () => {
  it('blocks prototype pollution keys and malformed identifiers', () => {
    expect(isSafeIdentifier('usr_1234-abc')).toBe(true);
    expect(isSafeIdentifier('local_user')).toBe(true);
    expect(isSafeIdentifier('__proto__')).toBe(false);
    expect(isSafeIdentifier('constructor')).toBe(false);
    expect(isSafeIdentifier('prototype')).toBe(false);
    expect(isSafeIdentifier('../etc/passwd')).toBe(false);
    expect(isSafeIdentifier('')).toBe(false);

    expect(isValidAnimeId('al-195516')).toBe(true);
    expect(isValidAnimeId('kt-42')).toBe(true);
    expect(isValidAnimeId('al-195516/../../etc')).toBe(false);
    expect(isValidAnimeId('<script>')).toBe(false);
  });

  it('rejects javascript/data URIs and CSS injection vectors in URLs', () => {
    expect(isSafeHttpUrl('https://crunchyroll.com/series/123')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);

    expect(sanitizeCssUrl('https://s4.anilist.co/cover.jpg')).toBe('https://s4.anilist.co/cover.jpg');
    expect(sanitizeCssUrl('https://s4.anilist.co/x.jpg);background:red')).toBeNull();
  });

  it('whitelists settings fields and strips arbitrary properties', () => {
    const clean = sanitizeSettingsPatch({
      preferredTimezone: 'Asia/Tokyo',
      titleLanguage: 'english',
      notifyHoursBefore: 999,
      userId: 'hijacked_admin',
      __proto__: { polluted: true },
      extraUntrustedField: 'bad'
    });

    expect(clean.preferredTimezone).toBe('Asia/Tokyo');
    expect(clean.titleLanguage).toBe('english');
    expect(clean.notifyHoursBefore).toBe(72);
    expect((clean as any).userId).toBeUndefined();
    expect((clean as any).extraUntrustedField).toBeUndefined();
    expect(isValidTimezone('Invalid/Zone')).toBe(false);
    expect(sanitizeScore(11)).toBeNull();
    expect(sanitizeScore(9)).toBe(9);
    expect(sanitizeText('hi\u0000there', 10)).toBe('hithere');
    expect(sanitizeNotificationType('SERIES_FINISHED')).toBe('SERIES_FINISHED');
    expect(sanitizeSettingsPatch({ enableSeriesFinishedAlerts: false }).enableSeriesFinishedAlerts).toBe(false);
  });
});
