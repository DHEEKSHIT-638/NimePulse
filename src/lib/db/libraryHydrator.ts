import { AnimeDatabase } from './index';
import { getProviderAggregator } from '../providers/aggregator';
import { findUpcomingSequel, needsAnimeMetadataRefresh, reconcileAnimeAiringState } from '../domain/airingStatus';
import { reconcileEpisodes } from '../domain/episodeReconciler';
import { UserTrackingRecord } from '../types/library';
import { AppNotification } from '../types/schedule';
import {
  isValidAnimeId,
  sanitizeIntRange,
  sanitizeIsoDate,
  sanitizeScore,
  sanitizeText,
  sanitizeTrackingStatus
} from '../security/validators';

/**
 * Ingests client vault tracking entries cleanly using strictly whitelisted fields.
 * Never trusts or stores client-supplied anime metadata objects into the shared server catalog cache
 * (prevents cross-user metadata poisoning / XSS / mass assignment); missing anime entries are
 * hydrated strictly from trusted upstream providers via `hydrateMissingLibraryMetadata`.
 */
export function ingestClientLibraryRecords(
  db: AnimeDatabase,
  userId: string,
  clientLibrary: unknown
): number {
  if (!Array.isArray(clientLibrary)) return 0;
  let mergedCount = 0;
  const now = new Date().toISOString();

  for (const rawItem of clientLibrary.slice(0, 200)) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const item = rawItem as Record<string, unknown>;
    if (!isValidAnimeId(item.animeId)) continue;

    if (!db.library.get(userId, item.animeId)) {
      const rec: UserTrackingRecord = {
        id: `track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        userId,
        animeId: item.animeId,
        status: sanitizeTrackingStatus(item.status, 'WATCHING'),
        episodesWatched: sanitizeIntRange(item.episodesWatched, 0, 5000, 0),
        userScore: sanitizeScore(item.userScore),
        notes: sanitizeText(item.notes, 2000),
        startedAt: sanitizeIsoDate(item.startedAt),
        completedAt: sanitizeIsoDate(item.completedAt),
        createdAt: now,
        updatedAt: now
      };
      db.library.upsert(rec);
      mergedCount++;
    }
  }

  return mergedCount;
}

/**
 * Ensures every tracked record in `db.library.getAll(userId)` has its `anime` metadata
 * populated by fetching missing IDs concurrently via ProviderAggregator (L1 + Upstash Redis).
 */
export async function hydrateMissingLibraryMetadata(
  db: AnimeDatabase,
  userId: string
): Promise<{ records: UserTrackingRecord[]; repairedCount: number }> {
  const initial = db.library.getAll(userId);
  const missingIds = Array.from(
    new Set(initial.filter((item) => !item.anime).map((item) => item.animeId))
  ).slice(0, 25);

  if (missingIds.length === 0) {
    return { records: initial, repairedCount: 0 };
  }

  const aggregator = getProviderAggregator();
  let repairedCount = 0;

  await Promise.all(
    missingIds.map(async (animeId) => {
      try {
        const fresh = await Promise.race([
          aggregator.getById(animeId),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500))
        ]);
        if (fresh) {
          db.anime.upsert(fresh);
          repairedCount++;
        }
      } catch {
        // Leave intact if upstream unavailable
      }
    })
  );

  return {
    records: db.library.getAll(userId).map((rec) =>
      rec.anime ? { ...rec, anime: reconcileAnimeAiringState(rec.anime) } : rec
    ),
    repairedCount
  };
}

/**
 * Refreshes active (RELEASING / NOT_YET_RELEASED) library anime whose broadcast
 * schedule is overdue or stale, and reconciles every record's airing state so
 * concluded series never remain stuck as RELEASING with "Airing Now / Verifying".
 */
export async function refreshStaleLibraryAnime(
  db: AnimeDatabase,
  userId: string,
  maxLiveRefreshes: number = 8
): Promise<{ records: UserTrackingRecord[]; refreshedCount: number }> {
  const current = db.library.getAll(userId);
  const nowMs = Date.now();

  const priorityRank: Record<'overdue' | 'missing_count' | 'stale_active', number> = {
    overdue: 0,
    missing_count: 1,
    stale_active: 2
  };

  const candidates = current
    .map((item) => {
      const decision = needsAnimeMetadataRefresh(item.anime, nowMs);
      return { item, decision };
    })
    .filter(
      (entry): entry is { item: UserTrackingRecord; decision: { refresh: true; bypassCache: boolean; reason: 'overdue' | 'missing_count' | 'stale_active' } } =>
        Boolean(
          entry.item.anime &&
            entry.decision.refresh &&
            (entry.decision.reason === 'overdue' ||
              entry.decision.reason === 'missing_count' ||
              entry.decision.reason === 'stale_active')
        )
    )
    .sort((a, b) => priorityRank[a.decision.reason] - priorityRank[b.decision.reason])
    .slice(0, maxLiveRefreshes);

  let refreshedCount = 0;

  if (candidates.length > 0) {
    const aggregator = getProviderAggregator();
    const userSettings = db.settings.get(userId);
    const notifyFinished = userSettings.enableSeriesFinishedAlerts !== false;
    await Promise.all(
      candidates.map(async ({ item, decision }) => {
        try {
          const previousStatus = item.anime?.status;
          const fresh = await Promise.race([
            aggregator.getById(item.animeId, decision.bypassCache),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 2800))
          ]);
          if (fresh) {
            const reconciled = reconcileAnimeAiringState(fresh);
            db.anime.upsert(reconciled);

            const storedEps = db.episodes.getByAnime(item.animeId);
            if (storedEps.length > 0) {
              db.episodes.upsertMany(item.animeId, reconcileEpisodes(reconciled, storedEps));
            }
            if (notifyFinished && previousStatus !== 'FINISHED' && reconciled.status === 'FINISHED') {
              const epText = reconciled.episodesAnnounced
                ? `All ${reconciled.episodesAnnounced} episodes`
                : 'All episodes';
              const sequel = findUpcomingSequel(reconciled);
              const sequelNote = sequel ? ` Upcoming sequel announced: ${sequel.title}.` : '';
              const notif: AppNotification = {
                id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
                userId,
                animeId: reconciled.id,
                animeTitle: reconciled.canonicalTitle,
                type: 'SERIES_FINISHED',
                title: `Finished Airing: ${reconciled.canonicalTitle}`,
                message: `${epText} of ${reconciled.canonicalTitle} have finished airing. Find it in your Finished Airing filter.${sequelNote}`,
                isRead: false,
                createdAt: new Date().toISOString()
              };
              db.notifications.add(notif);
            }
            refreshedCount++;
          }
        } catch {
          // Preserve existing cached record if upstream is temporarily unavailable
        }
      })
    );
  }

  const nowUnix = Math.floor(Date.now() / 1000);
  const finalRecords = db.library.getAll(userId).map((rec) =>
    rec.anime ? { ...rec, anime: reconcileAnimeAiringState(rec.anime, nowUnix) } : rec
  );

  return {
    records: finalRecords,
    refreshedCount
  };
}
