import { ScheduleEvent } from '../types/schedule';

/**
 * Escapes text values according to RFC 5545 Section 3.3.11.
 */
function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Formats a Unix timestamp (seconds) as an RFC 5545 UTC DATE-TIME string (e.g. 20261219T143000Z).
 */
function formatIcsUtcDateTime(unixSec: number): string {
  const iso = new Date(unixSec * 1000).toISOString();
  return iso.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Folds lines longer than 75 octets per RFC 5545 Section 3.1.
 */
function foldIcsLine(line: string): string {
  if (Buffer.byteLength(line, 'utf8') <= 75) return line;
  const parts: string[] = [];
  let current = '';
  for (const ch of line) {
    const candidate = current + ch;
    if (Buffer.byteLength(candidate, 'utf8') > 75) {
      parts.push(current);
      current = ` ${ch}`;
    } else {
      current = candidate;
    }
  }
  if (current) parts.push(current);
  return parts.join('\r\n');
}

export interface CalendarExportOptions {
  calendarName?: string;
  siteUrl?: string;
  episodeDurationMinutes?: number;
  nowUnix?: number;
}

/**
 * Generates an RFC 5545 iCalendar (.ics) document from anime broadcast events.
 */
export function buildScheduleIcs(
  events: ScheduleEvent[],
  options: CalendarExportOptions = {}
): string {
  const calName = options.calendarName || 'NimePulse Tracked Anime';
  const siteUrl = (options.siteUrl || 'https://nimepulse.vercel.app').replace(/\/$/, '');
  const durationSec = (options.episodeDurationMinutes ?? 25) * 60;
  const stamp = formatIcsUtcDateTime(options.nowUnix ?? Math.floor(Date.now() / 1000));

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NimePulse//Anime Broadcast Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H'
  ];

  for (const ev of events) {
    if (!Number.isFinite(ev.airingAtUnix) || ev.airingAtUnix <= 0) continue;
    const summary = `${ev.animeTitle} — Episode ${ev.episodeNumber}`;
    const details = [
      `Episode ${ev.episodeNumber}${ev.totalEpisodesAnnounced ? ` of ${ev.totalEpisodesAnnounced}` : ''}`,
      `Format: ${ev.format}`,
      `Certainty: ${ev.certainty}`,
      `JST Broadcast: ${ev.jstTimeString} JST`,
      `Details: ${siteUrl}/anime/${ev.animeId}`
    ].join('\n');

    const safeUid = `${ev.animeId}-ep${ev.episodeNumber}-${ev.airingAtUnix}@nimepulse`;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeIcsText(safeUid)}`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART:${formatIcsUtcDateTime(ev.airingAtUnix)}`);
    lines.push(`DTEND:${formatIcsUtcDateTime(ev.airingAtUnix + durationSec)}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(details)}`);
    lines.push(`URL:${siteUrl}/anime/${ev.animeId}`);
    lines.push(`STATUS:${ev.certainty === 'CONFIRMED' ? 'CONFIRMED' : 'TENTATIVE'}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}
