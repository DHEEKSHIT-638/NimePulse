import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { formatInTimezone, formatJST, getScheduleWeekWindow, groupEpisodesByDay } from '@/lib/domain/timezone';
import { resolveDisplayTitle } from '@/lib/domain/titleResolver';
import { ScheduleEvent } from '@/lib/types/schedule';
import { getOrCreateUserId, attachSessionCookie } from '@/lib/auth/session';
import { isValidTimezone, safeErrorMessage } from '@/lib/security/validators';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const { userId, isNew } = getOrCreateUserId(request);
  const db = getDatabase();
  const settings = db.settings.get(userId);

  const requestedTz = searchParams.get('timezone');
  const timezone = isValidTimezone(requestedTz)
    ? requestedTz.trim()
    : settings.preferredTimezone || 'UTC';
  const trackedOnly = searchParams.get('trackedOnly') === 'true';
  const forceRefresh = searchParams.get('refresh') === '1';

  try {
    const aggregator = getProviderAggregator();
    const nowUnix = Math.floor(Date.now() / 1000);
    // Align query range cleanly to full 7 local calendar days [today 00:00 .. today+6 23:59:59]
    const { startUnix, endUnix, startDateStr, endDateStr } = getScheduleWeekWindow(timezone);

    const scheduleAnime = await aggregator.getWeeklySchedule({
      startUnix,
      endUnix,
      bypassCache: forceRefresh
    });
    const userLibrary = db.library.getAll(userId);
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

      let statusText = 'Upcoming';
      if (isOverdue) statusText = 'Airing Now / Verifying';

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

    // Pass ensureFullWeek = true so that all 7 consecutive days starting today exist
    const grouped = groupEpisodesByDay(events, timezone, true);

    const res = NextResponse.json(
      {
        days: grouped,
        totalEvents: events.length,
        timezone,
        userId
      },
      {
        headers: {
          'Cache-Control': 'no-store'
        }
      }
    );

    return isNew ? attachSessionCookie(res, userId) : res;
  } catch (error: unknown) {
    console.error('[API /api/schedule] Error:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve release schedule', message: safeErrorMessage(error, 'Failed to retrieve release schedule') },
      { status: 500 }
    );
  }
}
