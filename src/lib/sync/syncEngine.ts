import { AnimeDatabase } from '../db';
import { ProviderAggregator } from '../providers/aggregator';
import { findUpcomingSequel, reconcileAnimeAiringState } from '../domain/airingStatus';
import { isWebPushConfigured, sendWebPushNotification } from '../push/webPush';
import { safeErrorMessage } from '../security/validators';
import { AppNotification } from '../types/schedule';

export interface SyncSingleResult {
  success: boolean;
  animeId: string;
  changesDetected: string[];
  error?: string;
}

export interface SyncAllResult {
  success: boolean;
  count: number;
  skippedDueToLock: boolean;
  results: SyncSingleResult[];
}

export class SyncEngine {
  private db: AnimeDatabase;
  private aggregator: ProviderAggregator;
  private locking: boolean = false;

  constructor(db: AnimeDatabase, aggregator: ProviderAggregator) {
    this.db = db;
    this.aggregator = aggregator;
  }

  public isSyncing(): boolean {
    return this.locking;
  }

  public async syncSingle(animeId: string, bypassCache: boolean = true): Promise<SyncSingleResult> {
    const startTime = Date.now();
    const existing = this.db.anime.get(animeId);
    const changes: string[] = [];

    try {
      const rawFresh = await this.aggregator.getById(animeId, bypassCache);
      if (!rawFresh) {
        this.db.syncLogs.add({
          id: `sync-${Date.now()}-${animeId}`,
          animeId,
          source: 'aggregator',
          status: 'UNCHANGED',
          changesDetected: [],
          executionTimeMs: Date.now() - startTime,
          createdAt: new Date().toISOString()
        });
        return { success: true, animeId, changesDetected: [] };
      }

      const fresh = reconcileAnimeAiringState(rawFresh);
      let transitionedToFinished = false;

      if (existing) {
        // 1. Detect schedule change / delay
        const oldAir = existing.nextEpisode?.airingAtUnix;
        const newAir = fresh.nextEpisode?.airingAtUnix;
        if (oldAir && newAir && oldAir !== newAir) {
          const isDelayed = newAir > oldAir;
          changes.push(
            isDelayed
              ? `Episode ${fresh.nextEpisode?.episodeNumber} delayed by ${Math.round((newAir - oldAir) / 3600)} hours`
              : `Episode ${fresh.nextEpisode?.episodeNumber} air date updated`
          );
        }

        // 2. Detect newly announced episode count
        if (existing.episodesAnnounced === null && fresh.episodesAnnounced !== null) {
          changes.push(`Total episode count announced: ${fresh.episodesAnnounced} episodes`);
        }

        // 3. Detect status change
        if (existing.status !== fresh.status) {
          changes.push(`Status changed from ${existing.status} to ${fresh.status}`);
          if (fresh.status === 'FINISHED') {
            transitionedToFinished = true;
          }
        }

        // 4. Detect new episode progression
        if (
          fresh.nextEpisode &&
          existing.nextEpisode &&
          fresh.nextEpisode.episodeNumber > existing.nextEpisode.episodeNumber
        ) {
          changes.push(`New Episode ${fresh.nextEpisode.episodeNumber} schedule announced`);
        }
      }

      // Upsert fresh data into database
      this.db.anime.upsert(fresh);

      // Fetch episodes and update
      const freshEpisodes = await this.aggregator.getEpisodes(animeId);
      if (freshEpisodes.length > 0) {
        this.db.episodes.upsertMany(animeId, freshEpisodes);
      }

      // If changes occurred, notify users tracking this anime
      if (transitionedToFinished) {
        const sequel = findUpcomingSequel(fresh);
        this.notifySeriesFinished(fresh.id, fresh.canonicalTitle, fresh.episodesAnnounced, sequel?.title);
      }
      const nonFinishChanges = transitionedToFinished
        ? changes.filter((c) => !c.includes('to FINISHED'))
        : changes;
      if (nonFinishChanges.length > 0) {
        this.notifyTrackers(fresh.id, fresh.canonicalTitle, nonFinishChanges);
      }

      this.db.syncLogs.add({
        id: `sync-${Date.now()}-${animeId}`,
        animeId,
        source: fresh.provenance.source,
        status: 'SUCCESS',
        changesDetected: changes,
        executionTimeMs: Date.now() - startTime,
        createdAt: new Date().toISOString()
      });

      return { success: true, animeId, changesDetected: changes };
    } catch (err: unknown) {
      this.db.syncLogs.add({
        id: `sync-${Date.now()}-${animeId}`,
        animeId,
        source: 'aggregator',
        status: 'FAILED',
        changesDetected: [],
        executionTimeMs: Date.now() - startTime,
        createdAt: new Date().toISOString()
      });

      return {
        success: false,
        animeId,
        changesDetected: [],
        error: safeErrorMessage(err, 'Sync failed')
      };
    }
  }

  public async syncAllTracked(userId?: string): Promise<SyncAllResult> {
    if (this.locking) {
      return {
        success: false,
        count: 0,
        skippedDueToLock: true,
        results: []
      };
    }

    this.locking = true;
    const results: SyncSingleResult[] = [];

    try {
      let uniqueAnimeIds: string[] = [];
      if (userId) {
        const tracked = this.db.library.getAll(userId);
        uniqueAnimeIds = Array.from(new Set(tracked.map((t) => t.animeId)));
      } else {
        const allUsers = Object.keys(this.db.getRawData().library);
        const set = new Set<string>();
        for (const u of allUsers) {
          for (const item of this.db.library.getAll(u)) {
            set.add(item.animeId);
          }
        }
        uniqueAnimeIds = Array.from(set);
        if (uniqueAnimeIds.length === 0) {
          // Fallback to local_user if no users registered yet
          const localTracked = this.db.library.getAll('local_user');
          uniqueAnimeIds = Array.from(new Set(localTracked.map((t) => t.animeId)));
        }
      }

      for (const animeId of uniqueAnimeIds) {
        const res = await this.syncSingle(animeId);
        results.push(res);
      }

      return {
        success: true,
        count: results.length,
        skippedDueToLock: false,
        results
      };
    } finally {
      this.locking = false;
    }
  }

  private notifySeriesFinished(
    animeId: string,
    animeTitle: string,
    totalEpisodes: number | null,
    sequelTitle?: string
  ): void {
    const rawDb = this.db.getRawData();
    const userIds = Object.keys(rawDb.library);
    if (!userIds.includes('local_user')) userIds.push('local_user');

    const epText = totalEpisodes ? `All ${totalEpisodes} episodes` : 'All episodes';
    const sequelNote = sequelTitle ? ` Upcoming sequel announced: ${sequelTitle}.` : '';
    for (const u of userIds) {
      const userTrack = this.db.library.get(u, animeId);
      if (!userTrack) continue;
      const settings = this.db.settings.get(u);
      if (settings.enableSeriesFinishedAlerts === false) continue;

      const notif: AppNotification = {
        id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        userId: u,
        animeId,
        animeTitle,
        type: 'SERIES_FINISHED',
        title: `Finished Airing: ${animeTitle}`,
        message: `${epText} of ${animeTitle} have finished airing. Find it in your Finished Airing filter.${sequelNote}`,
        isRead: false,
        createdAt: new Date().toISOString()
      };
      const created = this.db.notifications.add(notif);
      if (created) {
        void this.dispatchWebPush(u, notif.title, notif.message, '/library?tab=FULLY_AIRED', `fin-${animeId}`);
      }
    }
  }

  private async dispatchWebPush(
    userId: string,
    title: string,
    body: string,
    url: string,
    tag: string
  ): Promise<void> {
    if (!isWebPushConfigured()) return;
    const subs = this.db.pushSubscriptions.list(userId);
    if (subs.length === 0) return;
    let pruned = false;
    await Promise.allSettled(
      subs.map(async (sub) => {
        const res = await sendWebPushNotification(sub, { title, body, url, tag });
        if (res.gone) {
          this.db.pushSubscriptions.remove(userId, sub.endpoint);
          pruned = true;
        }
      })
    );
    if (pruned) {
      void this.db.syncUserToCloud(userId);
    }
  }

  private notifyTrackers(animeId: string, animeTitle: string, changes: string[]): void {
    const rawDb = this.db.getRawData();
    const userIds = Object.keys(rawDb.library);
    if (!userIds.includes('local_user')) userIds.push('local_user');

    for (const u of userIds) {
      const userTrack = this.db.library.get(u, animeId);
      if (userTrack) {
        const message = changes.join('; ');
        const notif: AppNotification = {
          id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          userId: u,
          animeId,
          animeTitle,
          type: changes.some((c) => c.includes('delayed')) ? 'DELAY_ANNOUNCED' : 'SCHEDULE_CHANGE',
          title: `Schedule Update: ${animeTitle}`,
          message,
          isRead: false,
          createdAt: new Date().toISOString()
        };
        const created = this.db.notifications.add(notif);
        if (created) {
          void this.dispatchWebPush(u, notif.title, notif.message, `/anime/${animeId}`, `sched-${animeId}`);
        }
      }
    }
  }
}
