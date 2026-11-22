import { toZonedTime, format as formatTz } from 'date-fns-tz';
import { parseISO, format as formatDate, addDays } from 'date-fns';
import { DayScheduleGroup, ScheduleEvent } from '../types/schedule';

/**
 * Converts a UTC Unix timestamp (seconds) into a formatted string in the target timezone.
 */
export function formatInTimezone(
  utcSeconds: number,
  targetTimezone: string,
  formatPattern: string = 'yyyy-MM-dd HH:mm'
): string {
  try {
    const date = new Date(utcSeconds * 1000);
    const zonedDate = toZonedTime(date, targetTimezone);
    return formatTz(zonedDate, formatPattern, { timeZone: targetTimezone });
  } catch (err) {
    console.warn(`[timezone] Failed to format ${utcSeconds} for ${targetTimezone}:`, err);
    return new Date(utcSeconds * 1000).toISOString();
  }
}

/**
 * Returns the JST (Asia/Tokyo) broadcast representation for transparency.
 */
export function formatJST(utcSeconds: number): { time: string; date: string; label: string } {
  const time = formatInTimezone(utcSeconds, 'Asia/Tokyo', 'HH:mm');
  const date = formatInTimezone(utcSeconds, 'Asia/Tokyo', 'yyyy-MM-dd');
  return {
    time,
    date,
    label: `${time} JST`
  };
}

/**
 * Resolves Japanese late-night broadcast notation (e.g., "25:30 JST" on Friday)
 * into its actual astronomical Gregorian calendar date and time (Saturday 01:30 JST).
 */
export function parseJSTLateNight(
  dateString: string, // "YYYY-MM-DD"
  jstTimeString: string // e.g. "25:30" or "24:00"
): { actualDate: string; actualTime: string; jstDisplayNote: string } {
  const [hoursStr, minutesStr] = jstTimeString.split(':');
  const hours = parseInt(hoursStr, 10);
  const minutes = minutesStr || '00';

  if (hours >= 24) {
    const rolledHour = hours - 24;
    const baseDate = parseISO(dateString);
    const nextDay = addDays(baseDate, 1);
    const actualDate = formatDate(nextDay, 'yyyy-MM-dd');
    const actualTime = `${String(rolledHour).padStart(2, '0')}:${minutes}`;
    const baseDayName = formatDate(baseDate, 'EEE');
    const nextDayName = formatDate(nextDay, 'EEE');

    return {
      actualDate,
      actualTime,
      jstDisplayNote: `${baseDayName} ${jstTimeString} (${nextDayName} ${actualTime} JST)`
    };
  }

  return {
    actualDate: dateString,
    actualTime: jstTimeString,
    jstDisplayNote: `${jstTimeString} JST`
  };
}

export function groupEpisodesByDay(
  events: ScheduleEvent[],
  targetTimezone: string,
  ensureFullWeek: boolean = false
): DayScheduleGroup[] {
  // Sort events chronologically
  const sorted = [...events].sort((a, b) => a.airingAtUnix - b.airingAtUnix);

  const nowZoned = toZonedTime(new Date(), targetTimezone);
  const todayStr = formatTz(nowZoned, 'yyyy-MM-dd', { timeZone: targetTimezone });

  const groupsMap = new Map<string, ScheduleEvent[]>();

  // If ensureFullWeek is true, seed all 7 consecutive days starting from today in target timezone
  if (ensureFullWeek) {
    for (let i = 0; i < 7; i++) {
      const dayDate = addDays(nowZoned, i);
      const dayDateStr = formatTz(dayDate, 'yyyy-MM-dd', { timeZone: targetTimezone });
      groupsMap.set(dayDateStr, []);
    }
  }

  // Populate events into their respective dates
  for (const event of sorted) {
    const eventDateStr = formatInTimezone(event.airingAtUnix, targetTimezone, 'yyyy-MM-dd');
    if (!groupsMap.has(eventDateStr)) {
      groupsMap.set(eventDateStr, []);
    }
    groupsMap.get(eventDateStr)!.push(event);
  }

  const sortedDates = Array.from(groupsMap.keys()).sort();

  const result: DayScheduleGroup[] = [];
  for (const dateStr of sortedDates) {
    const dateObj = parseISO(dateStr);
    const dayName = formatDate(dateObj, 'EEEE');
    const formattedDate = formatDate(dateObj, 'MMM d, yyyy');

    result.push({
      date: dateStr,
      dayName,
      formattedDate,
      isToday: dateStr === todayStr,
      events: groupsMap.get(dateStr) || []
    });
  }

  return result;
}
