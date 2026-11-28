import { fromZonedTime, toZonedTime, format as formatTz } from 'date-fns-tz';
import { parseISO, format as formatDate, addDays } from 'date-fns';
import { DayScheduleGroup, ScheduleEvent } from '../types/schedule';

export interface ScheduleWeekWindow {
  startUnix: number;
  endUnix: number;
  startDateStr: string;
  endDateStr: string;
}

/**
 * Computes the UTC Unix boundaries covering all 7 full local calendar days
 * [today 00:00:00 .. today+6 23:59:59] in the target IANA timezone.
 */
export function getScheduleWeekWindow(
  targetTimezone: string,
  referenceDate: Date = new Date()
): ScheduleWeekWindow {
  try {
    const nowZoned = toZonedTime(referenceDate, targetTimezone);
    const startDateStr = formatTz(nowZoned, 'yyyy-MM-dd', { timeZone: targetTimezone });
    const endDateStr = formatTz(addDays(nowZoned, 6), 'yyyy-MM-dd', { timeZone: targetTimezone });

    const startOfToday = fromZonedTime(`${startDateStr}T00:00:00`, targetTimezone);
    const endOfDay6 = fromZonedTime(`${endDateStr}T23:59:59`, targetTimezone);

    return {
      startUnix: Math.floor(startOfToday.getTime() / 1000),
      endUnix: Math.floor(endOfDay6.getTime() / 1000),
      startDateStr,
      endDateStr
    };
  } catch (err) {
    console.warn(`[timezone] Falling back to UTC week window for ${targetTimezone}:`, err);
    const nowUnix = Math.floor(referenceDate.getTime() / 1000);
    const todayStr = referenceDate.toISOString().slice(0, 10);
    const endStr = new Date(referenceDate.getTime() + 6 * 86400 * 1000).toISOString().slice(0, 10);
    return {
      startUnix: nowUnix - 43200,
      endUnix: nowUnix + 86400 * 7,
      startDateStr: todayStr,
      endDateStr: endStr
    };
  }
}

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

/**
 * Returns a human-friendly city/region and abbreviation for an IANA timezone string.
 * Specifically converts legacy IDs like "Asia/Calcutta" into "India (IST)".
 */
export function getTimezoneDisplay(ianaZone: string): { city: string; label: string; full: string } {
  if (!ianaZone) return { city: 'UTC', label: 'UTC', full: 'UTC' };

  const normalized = ianaZone.trim();
  if (normalized === 'Asia/Calcutta' || normalized === 'Asia/Kolkata') {
    return { city: 'India', label: 'IST', full: 'India (IST • UTC+5:30)' };
  }
  if (normalized === 'Asia/Tokyo') {
    return { city: 'Tokyo', label: 'JST', full: 'Tokyo (JST • UTC+9)' };
  }
  if (normalized === 'America/New_York') {
    return { city: 'New York', label: 'EDT', full: 'New York (EDT • UTC-4)' };
  }
  if (normalized === 'America/Los_Angeles') {
    return { city: 'Los Angeles', label: 'PDT', full: 'Los Angeles (PDT • UTC-7)' };
  }
  if (normalized === 'America/Chicago') {
    return { city: 'Chicago', label: 'CDT', full: 'Chicago (CDT • UTC-5)' };
  }
  if (normalized === 'Europe/London') {
    return { city: 'London', label: 'BST', full: 'London (BST • UTC+1)' };
  }
  if (normalized === 'Europe/Paris') {
    return { city: 'Paris', label: 'CET', full: 'Paris (CET • UTC+2)' };
  }
  if (normalized === 'Asia/Seoul') {
    return { city: 'Seoul', label: 'KST', full: 'Seoul (KST • UTC+9)' };
  }
  if (normalized === 'Australia/Sydney') {
    return { city: 'Sydney', label: 'AEST', full: 'Sydney (AEST • UTC+10)' };
  }
  if (normalized === 'UTC') {
    return { city: 'UTC', label: 'UTC', full: 'UTC (Coordinated Universal Time)' };
  }

  const cleanCity = normalized.split('/').pop()?.replace(/_/g, ' ') || normalized;
  return { city: cleanCity, label: cleanCity, full: normalized };
}

