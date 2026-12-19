import { describe, it, expect } from 'vitest';
import { buildScheduleIcs } from '@/lib/domain/calendarExport';
import { ScheduleEvent } from '@/lib/types/schedule';

describe('RFC 5545 Calendar (.ics) Export', () => {
  it('generates valid CRLF-delimited VCALENDAR entries with escaped text and UTC timestamps', () => {
    const events: ScheduleEvent[] = [
      {
        episodeId: 'ep-sched-al-123-4',
        animeId: 'al-123',
        animeTitle: 'Solo, Leveling; Season 2',
        animeCover: 'https://s4.anilist.co/cover.jpg',
        format: 'TV',
        episodeNumber: 4,
        totalEpisodesAnnounced: 13,
        airingAtUnix: 1797690600, // 2026-12-19T14:30:00Z
        airDateIso: '2026-12-19T14:30:00.000Z',
        localDateString: '2026-12-19',
        localTimeString: '20:00',
        jstTimeString: '23:30',
        certainty: 'CONFIRMED',
        isTracked: true,
        userWatched: false,
        statusText: 'Upcoming',
        isOverdue: false
      }
    ];

    const ics = buildScheduleIcs(events, {
      calendarName: 'My Tracked Anime',
      siteUrl: 'https://nimepulse.vercel.app/',
      nowUnix: 1797690000
    });

    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('END:VCALENDAR\r\n');
    expect(ics).toContain('BEGIN:VEVENT\r\n');
    expect(ics).toContain('SUMMARY:Solo\\, Leveling\\; Season 2 — Episode 4');
    expect(ics).toContain('DTSTART:20261219T143000Z');
    expect(ics).toContain('DTEND:20261219T145500Z');
    expect(ics).toContain('STATUS:CONFIRMED');
    expect(ics).toContain('URL:https://nimepulse.vercel.app/anime/al-123');
    // Verify no bare LF exists
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('skips invalid timestamps safely', () => {
    const ics = buildScheduleIcs([
      {
        episodeId: 'bad',
        animeId: 'al-0',
        animeTitle: 'Invalid',
        animeCover: '',
        format: 'TV',
        episodeNumber: 1,
        totalEpisodesAnnounced: null,
        airingAtUnix: 0,
        airDateIso: '',
        localDateString: '',
        localTimeString: '',
        jstTimeString: '',
        certainty: 'UNANNOUNCED',
        isTracked: true,
        userWatched: false,
        statusText: '',
        isOverdue: false
      }
    ]);
    expect(ics).not.toContain('BEGIN:VEVENT');
  });
});
