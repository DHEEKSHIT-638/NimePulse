import fs from 'fs';
import path from 'path';
import { AnimeWork, EpisodeItem } from '../types/anime';
import { UserSettings, UserTrackingRecord, UserTrackingStatus } from '../types/library';
import { AppNotification, SyncLogEntry } from '../types/schedule';

export interface DatabaseSchema {
  version: number;
  anime: Record<string, AnimeWork>;
  episodes: Record<string, EpisodeItem[]>; // Keyed by animeId
  library: Record<string, Record<string, UserTrackingRecord>>; // Keyed by userId -> animeId -> Record
  settings: Record<string, UserSettings>; // Keyed by userId
  notifications: Record<string, AppNotification[]>; // Keyed by userId
  syncLogs: SyncLogEntry[];
}

const DEFAULT_SETTINGS = (userId: string): UserSettings => ({
  userId,
  preferredTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  titleLanguage: 'romaji',
  defaultLibraryTab: 'ALL',
  theme: 'dark',
  enableAirAlerts: true,
  enableScheduleChangeAlerts: true,
  enableCountAnnouncementAlerts: true,
  notifyHoursBefore: 1,
  updatedAt: new Date().toISOString()
});

export class AnimeDatabase {
  private filePath: string;
  private data: DatabaseSchema;

  constructor(filePath?: string) {
    this.filePath = filePath || path.resolve(process.cwd(), process.env.DATABASE_PATH || 'data/chrono_anime.json');
    this.data = this.load();
  }

  public getRawData(): DatabaseSchema {
    return this.data;
  }

  private load(): DatabaseSchema {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        return JSON.parse(raw);
      }
    } catch (err) {
      console.warn(`[AnimeDatabase] Failed reading db at ${this.filePath}, initializing fresh store:`, err);
    }

    return {
      version: 1,
      anime: {},
      episodes: {},
      library: {},
      settings: {},
      notifications: {},
      syncLogs: []
    };
  }

  private persist(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const tempPath = `${this.filePath}.tmp.${Date.now()}`;
      fs.writeFileSync(tempPath, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tempPath, this.filePath);
    } catch (err) {
      console.error('[AnimeDatabase] Persistence write error:', err);
    }
  }

  // Anime Repository
  public anime = {
    get: (id: string): AnimeWork | null => {
      return this.data.anime[id] || null;
    },
    getByExternalId: (provider: 'anilist' | 'mal' | 'kitsu', extId: number): AnimeWork | null => {
      for (const work of Object.values(this.data.anime)) {
        if (work.externalIds[provider] === extId) return work;
      }
      return null;
    },
    upsert: (work: AnimeWork): void => {
      this.data.anime[work.id] = {
        ...work,
        updatedAt: new Date().toISOString()
      };
      this.persist();
    },
    getAll: (): AnimeWork[] => {
      return Object.values(this.data.anime);
    },
    searchLocal: (query: string): AnimeWork[] => {
      const q = query.toLowerCase().trim();
      if (!q) return [];
      return Object.values(this.data.anime).filter((work) => {
        const matchTitle =
          work.canonicalTitle.toLowerCase().includes(q) ||
          work.titles.romaji.toLowerCase().includes(q) ||
          (work.titles.english && work.titles.english.toLowerCase().includes(q)) ||
          (work.titles.native && work.titles.native.includes(q)) ||
          work.titles.synonyms.some((s) => s.toLowerCase().includes(q));
        return matchTitle;
      });
    }
  };

  // Episodes Repository
  public episodes = {
    getByAnime: (animeId: string): EpisodeItem[] => {
      return this.data.episodes[animeId] || [];
    },
    upsertMany: (animeId: string, items: EpisodeItem[]): void => {
      this.data.episodes[animeId] = items;
      this.persist();
    }
  };

  // User Library Repository
  public library = {
    getAll: (userId: string = 'local_user'): UserTrackingRecord[] => {
      const userMap = this.data.library[userId] || {};
      return Object.values(userMap).map((record) => ({
        ...record,
        anime: this.data.anime[record.animeId]
      }));
    },
    get: (userId: string = 'local_user', animeId: string): UserTrackingRecord | null => {
      const userMap = this.data.library[userId];
      if (!userMap || !userMap[animeId]) return null;
      return {
        ...userMap[animeId],
        anime: this.data.anime[animeId]
      };
    },
    getByStatus: (userId: string = 'local_user', status: UserTrackingStatus): UserTrackingRecord[] => {
      const all = this.library.getAll(userId);
      return all.filter((r) => r.status === status);
    },
    upsert: (record: UserTrackingRecord): void => {
      const userId = record.userId || 'local_user';
      if (!this.data.library[userId]) {
        this.data.library[userId] = {};
      }
      this.data.library[userId][record.animeId] = {
        ...record,
        userId,
        updatedAt: new Date().toISOString()
      };
      this.persist();
    },
    updateProgress: (userId: string = 'local_user', animeId: string, episodesWatched: number): UserTrackingRecord | null => {
      const existing = this.library.get(userId, animeId);
      if (!existing) return null;

      const anime = this.data.anime[animeId];
      let newStatus = existing.status;
      let completedAt = existing.completedAt;

      // Automatically transition to completed if total episodes are reached
      if (anime?.episodesAnnounced && episodesWatched >= anime.episodesAnnounced) {
        newStatus = 'COMPLETED';
        completedAt = new Date().toISOString();
      }

      const updated: UserTrackingRecord = {
        ...existing,
        episodesWatched,
        status: newStatus,
        completedAt,
        updatedAt: new Date().toISOString()
      };

      this.library.upsert(updated);
      return updated;
    },
    delete: (userId: string = 'local_user', animeId: string): boolean => {
      if (this.data.library[userId] && this.data.library[userId][animeId]) {
        delete this.data.library[userId][animeId];
        this.persist();
        return true;
      }
      return false;
    }
  };

  // User Settings Repository
  public settings = {
    get: (userId: string = 'local_user'): UserSettings => {
      if (!this.data.settings[userId]) {
        this.data.settings[userId] = DEFAULT_SETTINGS(userId);
        this.persist();
      }
      return this.data.settings[userId];
    },
    update: (userId: string = 'local_user', patch: Partial<UserSettings>): UserSettings => {
      const current = this.settings.get(userId);
      const updated: UserSettings = {
        ...current,
        ...patch,
        userId,
        updatedAt: new Date().toISOString()
      };
      this.data.settings[userId] = updated;
      this.persist();
      return updated;
    }
  };

  // Notifications Repository
  public notifications = {
    list: (userId: string = 'local_user'): AppNotification[] => {
      return this.data.notifications[userId] || [];
    },
    getUnread: (userId: string = 'local_user'): AppNotification[] => {
      const list = this.data.notifications[userId] || [];
      return list.filter((n) => !n.isRead);
    },
    add: (notification: AppNotification): void => {
      const userId = notification.userId || 'local_user';
      if (!this.data.notifications[userId]) {
        this.data.notifications[userId] = [];
      }
      // Deduplicate by type and animeId if created recently (<24h)
      const existing = this.data.notifications[userId].find(
        (n) =>
          n.animeId === notification.animeId &&
          n.type === notification.type &&
          n.episodeNumber === notification.episodeNumber
      );
      if (!existing) {
        this.data.notifications[userId].unshift(notification);
        // Keep maximum 100 notifications per user
        if (this.data.notifications[userId].length > 100) {
          this.data.notifications[userId] = this.data.notifications[userId].slice(0, 100);
        }
        this.persist();
      }
    },
    markAsRead: (notificationId: string, userId: string = 'local_user'): void => {
      const list = this.data.notifications[userId] || [];
      const notif = list.find((n) => n.id === notificationId);
      if (notif) {
        notif.isRead = true;
        this.persist();
      }
    },
    markAllAsRead: (userId: string = 'local_user'): void => {
      const list = this.data.notifications[userId] || [];
      list.forEach((n) => (n.isRead = true));
      this.persist();
    }
  };

  // Sync Logs Repository
  public syncLogs = {
    add: (entry: SyncLogEntry): void => {
      this.data.syncLogs.unshift(entry);
      if (this.data.syncLogs.length > 200) {
        this.data.syncLogs = this.data.syncLogs.slice(0, 200);
      }
      this.persist();
    },
    getRecent: (limit: number = 20): SyncLogEntry[] => {
      return this.data.syncLogs.slice(0, limit);
    }
  };
}

let dbInstance: AnimeDatabase | null = null;

export function getDatabase(): AnimeDatabase {
  if (!dbInstance) {
    dbInstance = new AnimeDatabase();
  }
  return dbInstance;
}
