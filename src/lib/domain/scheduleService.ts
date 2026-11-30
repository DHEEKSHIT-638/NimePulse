import { getDatabase } from '../db';
import { getProviderAggregator } from '../providers/aggregator';
import { formatInTimezone, formatJST, getScheduleWeekWindow, groupEpisodesByDay } from './timezone';
import { resolveDisplayTitle } from './titleResolver';
import { DayScheduleGroup, ScheduleEvent } from '../types/schedule';

export interface WeeklySchedulePayload {
  days: DayScheduleGroup[];
  totalEvents: number;
  timezone: string;
  userId: string;
}

export async function buildWeeklyScheduleData(options: {
  userId: string;
  timezone?: string;
  trackedOnly?: boolean;
  forceRefresh?: boolean;
}): Promise<WeeklySchedulePayload> {
  const db = getDatabase();
  const settings = db.settings.get(options.userId);
  const timezone = options.timezone || settings.preferredTimezone || 'UTC';
  const trackedOnly = Boolean(options.trackedOnly);
  const forceRefresh = Boolean(options.forceRefresh);

  const aggregator = getProviderAggregator();
  const nowUnix = Math.floor(Date.now() / 1000);
  const { startUnix, endUnix, startDateStr, endDateStr } = getScheduleWeekWindow(timezone);

  const scheduleAnime = await aggregator.getWeeklySchedule({
    startUnix,
    endUnix,
    bypassCache: forceRefresh
  });

  const userLibrary = db.library.getAll(options.userId);
  const libraryMap = new Map(userLibrary.map((item) => [item.animeId, item]));
  const events: ScheduleEvent[] = [];

  for (const anime of scheduleAnime) {
    if (!anime.nextEpisode) continue;

    const userTrack = libraryMap.get(anime.id);
    const isTracked = Boolean(userTrack);
    if (trackedOnly && !isTracked) continue;

    const airTime = anime.nextEpisode.airingAtUnix;
    const isOverdue = airTime < nowUnix;

    const jst = formatJST(airTime);
    const localDate = formatInTimezone(airTime, timezone, 'yyyy-MM-dd');
    const localTime = formatInTimezone(airTime, timezone, 'HH:mm');

    if (localDate < startDateStr || localDate > endDateStr) continue;

    const statusText = isOverdue ? 'Airing Now / Verifying' : 'Upcoming';
    const userWatched = Boolean(
      userTrack && userTrack.episodesWatched >= anime.nextEpisode.episodeNumber
    );

    events.push({
      episodeId: `ep-sched-${anime.id}-${anime.nextEpisode.episodeNumber}`,
      animeId: anime.id,
      animeTitle: resolveDisplayTitle(anime, settings.titleLanguage),
      animeTitles: anime.titles,
      animeCover: anime.coverImage.extraLarge || anime.coverImage.large,
      accentColor: anime.coverImage.color,
      genres: anime.genres,
      studios: anime.studios,
      relations: anime.relations,
      format: anime.format,
      episodeNumber: anime.nextEpisode.episodeNumber,
      totalEpisodesAnnounced: anime.episodesAnnounced,
      airingAtUnix: airTime,
      airDateIso: new Date(airTime * 1000).toISOString(),
      localDateString: localDate,
      localTimeString: localTime,
      jstTimeString: jst.time,
      certainty: anime.nextEpisode.certainty,
      isTracked,
      userWatched,
      statusText,
      isOverdue
    });
  }

  const days = groupEpisodesByDay(events, timezone, true);
  return {
    days,
    totalEvents: events.length,
    timezone,
    userId: options.userId
  };
}
