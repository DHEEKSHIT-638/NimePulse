import { format as formatTz, toZonedTime } from 'date-fns-tz';
import { format as formatDate, addDays, parseISO } from 'date-fns';
import { DayScheduleGroup, ScheduleEvent } from '../types/schedule';

export function formatInTimezone(
  unixSec: number,
  targetTimezone: string,
  pattern: string = 'yyyy-MM-dd HH:mm'
): string {
  try {
    const date = new Date(unixSec * 1000);
    const zoned = toZonedTime(date, targetTimezone);
    return formatTz(zoned, pattern, { timeZone: targetTimezone });
  } catch (err) {
    // Fallback if timezone string is invalid
    const date = new Date(unixSec * 1000);
    return formatTz(date, pattern, { timeZone: 'UTC' });
  }
}

export function formatJST(unixSec: number): {
  date: string;
  time: string;
  label: string;
} {
  const dateStr = formatInTimezone(unixSec, 'Asia/Tokyo', 'yyyy-MM-dd');
  const timeStr = formatInTimezone(unixSec, 'Asia/Tokyo', 'HH:mm');

  return {
    date: dateStr,
    time: timeStr,
    label: `${timeStr} JST`
  };
}

export function parseJSTLateNight(
  dateString: string,
  jstTimeString: string
): {
  actualDate: string;
  actualTime: string;
  jstDisplayNote: string;
} {
  const [hourStr, minuteStr] = jstTimeString.split(':');
  const rawHour = parseInt(hourStr, 10);
  const minutes = minuteStr || '00';

  if (rawHour >= 24) {
    const rolledHour = rawHour - 24;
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
  targetTimezone: string
): DayScheduleGroup[] {
  // Sort events chronologically
  const sorted = [...events].sort((a, b) => a.airingAtUnix - b.airingAtUnix);

  const nowZoned = toZonedTime(new Date(), targetTimezone);
  const todayStr = formatTz(nowZoned, 'yyyy-MM-dd', { timeZone: targetTimezone });

  const groupsMap = new Map<string, ScheduleEvent[]>();

  for (const event of sorted) {
    const eventDateStr = formatInTimezone(event.airingAtUnix, targetTimezone, 'yyyy-MM-dd');
    if (!groupsMap.has(eventDateStr)) {
      groupsMap.set(eventDateStr, []);
    }
    groupsMap.get(eventDateStr)!.push(event);
  }

  const result: DayScheduleGroup[] = [];
  for (const [dateStr, dayEvents] of groupsMap.entries()) {
    const dateObj = parseISO(dateStr);
    const dayName = formatDate(dateObj, 'EEEE');
    const formattedDate = formatDate(dateObj, 'MMM d, yyyy');

    result.push({
      date: dateStr,
      dayName,
      formattedDate,
      isToday: dateStr === todayStr,
      events: dayEvents
    });
  }

  return result;
}
