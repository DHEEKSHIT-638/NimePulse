import { describe, it, expect } from 'vitest';
import {
  formatInTimezone,
  formatJST,
  parseJSTLateNight,
  groupEpisodesByDay,
  getScheduleWeekWindow
} from '@/lib/domain/timezone';
import { ScheduleEvent } from '@/lib/types/schedule';

describe('Timezone & Broadcast Schedule Conversions', () => {
  // Fixed timestamp: 2026-10-23T14:00:00Z (23:00 JST)
  const testUtcSec = 1792764000;

  it('converts UTC seconds into target local timezones correctly', () => {
    // Tokyo is UTC+9 -> 23:00 on Oct 23, 2026
    const tokyoTime = formatInTimezone(testUtcSec, 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
    expect(tokyoTime).toBe('2026-10-23 23:00');

    // New York is UTC-4 (EDT in late Oct) -> 10:00 on Oct 23, 2026
    const nyTime = formatInTimezone(testUtcSec, 'America/New_York', 'yyyy-MM-dd HH:mm');
    expect(nyTime).toBe('2026-10-23 10:00');

    // London is UTC+1 (BST in late Oct) -> 15:00 on Oct 23, 2026
    const londonTime = formatInTimezone(testUtcSec, 'Europe/London', 'yyyy-MM-dd HH:mm');
    expect(londonTime).toBe('2026-10-23 15:00');
  });

  it('formats Japan Standard Time (JST) with clear notation', () => {
    const formatted = formatJST(testUtcSec);
    expect(formatted.time).toBe('23:00');
    expect(formatted.date).toBe('2026-10-23');
    expect(formatted.label).toBe('23:00 JST');
  });

  it('handles Japanese late-night broadcast notation (e.g. 25:30 JST)', () => {
    // 25:30 on Friday Oct 23 in Japan is technically Saturday Oct 24 at 01:30 AM JST
    const converted = parseJSTLateNight('2026-10-23', '25:30');
    expect(converted.actualDate).toBe('2026-10-24');
    expect(converted.actualTime).toBe('01:30');
    expect(converted.jstDisplayNote).toBe('Fri 25:30 (Sat 01:30 JST)');
  });

  it('groups schedule events by date according to the user timezone', () => {
    const events: ScheduleEvent[] = [
      {
        episodeId: 'ep-1',
        animeId: 'al-1',
        animeTitle: 'Anime 1',
        animeCover: '',
        format: 'TV',
        episodeNumber: 1,
        totalEpisodesAnnounced: 12,
        airingAtUnix: testUtcSec, // 2026-10-23 10:00 EDT
        airDateIso: new Date(testUtcSec * 1000).toISOString(),
        localDateString: '2026-10-23',
        localTimeString: '10:00',
        jstTimeString: '23:00',
        certainty: 'CONFIRMED',
        isTracked: true,
        userWatched: false,
        statusText: 'Upcoming',
        isOverdue: false
      },
      {
        episodeId: 'ep-2',
        animeId: 'al-2',
        animeTitle: 'Anime 2',
        animeCover: '',
        format: 'TV',
        episodeNumber: 2,
        totalEpisodesAnnounced: null,
        airingAtUnix: testUtcSec + 86400, // 2026-10-24 10:00 EDT
        airDateIso: new Date((testUtcSec + 86400) * 1000).toISOString(),
        localDateString: '2026-10-24',
        localTimeString: '10:00',
        jstTimeString: '23:00',
        certainty: 'CONFIRMED',
        isTracked: false,
        userWatched: false,
        statusText: 'Upcoming',
        isOverdue: false
      }
    ];

    const grouped = groupEpisodesByDay(events, 'America/New_York');
    expect(grouped.length).toBe(2);
    expect(grouped[0].date).toBe('2026-10-23');
    expect(grouped[0].events.length).toBe(1);
    expect(grouped[1].date).toBe('2026-10-24');
    expect(grouped[1].events.length).toBe(1);
  });

  it('guarantees all 7 continuous days are constructed when ensureFullWeek is true', () => {
    const grouped = groupEpisodesByDay([], 'Asia/Tokyo', true);
    expect(grouped.length).toBe(7);

    // Each day has dayName, formattedDate, and events array
    for (const day of grouped) {
      expect(day.date).toBeDefined();
      expect(day.dayName).toBeDefined();
      expect(day.formattedDate).toBeDefined();
      expect(Array.isArray(day.events)).toBe(true);
    }

    // Exactly one day is marked as isToday
    const todayCount = grouped.filter((d) => d.isToday).length;
    expect(todayCount).toBe(1);
  });

  it('computes full 7-day local calendar window including month rollovers', () => {
    // 2026-11-25T11:00:00Z = 2026-11-25 16:30 IST; 7-day window is 2026-11-25 .. 2026-12-01
    const refDate = new Date('2026-11-25T11:00:00.000Z');
    const win = getScheduleWeekWindow('Asia/Kolkata', refDate);

    expect(win.startDateStr).toBe('2026-11-25');
    expect(win.endDateStr).toBe('2026-12-01');
    expect(formatInTimezone(win.startUnix, 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss')).toBe('2026-11-25 00:00:00');
    expect(formatInTimezone(win.endUnix, 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss')).toBe('2026-12-01 23:59:59');
  });
});
