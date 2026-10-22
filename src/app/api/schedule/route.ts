import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { formatInTimezone, formatJST, groupEpisodesByDay } from '@/lib/domain/timezone';
import { ScheduleEvent } from '@/lib/types/schedule';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const db = getDatabase();
  const settings = db.settings.get('local_user');

  const timezone = searchParams.get('timezone') || settings.preferredTimezone || 'UTC';
  const trackedOnly = searchParams.get('trackedOnly') === 'true';

  try {
    const aggregator = getProviderAggregator();
    const nowUnix = Math.floor(Date.now() / 1000);
    // 7 days range: 1 day past, 7 days future
    const startUnix = nowUnix - 86400;
    const endUnix = nowUnix + 86400 * 7;

    const scheduleAnime = await aggregator.getWeeklySchedule({ startUnix, endUnix });
    const userLibrary = db.library.getAll('local_user');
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

      let statusText = 'Upcoming';
      if (isOverdue) statusText = 'Airing Now / Verifying';

      const userWatched = Boolean(
        userTrack && userTrack.episodesWatched >= anime.nextEpisode.episodeNumber
      );

      events.push({
        episodeId: `ep-sched-${anime.id}-${anime.nextEpisode.episodeNumber}`,
        animeId: anime.id,
        animeTitle:
          settings.titleLanguage === 'english' && anime.titles.english
            ? anime.titles.english
            : anime.canonicalTitle,
        animeCover: anime.coverImage.large,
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

    const grouped = groupEpisodesByDay(events, timezone);

    return NextResponse.json({
      days: grouped,
      totalEvents: events.length,
      timezone
    });
  } catch (error: any) {
    console.error('[API /api/schedule] Error:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve release schedule', message: error.message },
      { status: 500 }
    );
  }
}
