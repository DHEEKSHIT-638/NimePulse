import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { AnimeWork, EpisodeItem } from '../types/anime';
import { UserSettings, UserTrackingRecord, UserTrackingStatus } from '../types/library';
import { AppNotification, SyncLogEntry } from '../types/schedule';
import { extractEnglishFromSynonyms, isBrokenMockImageUrl } from '../domain/titleResolver';
import { isIncompleteEpisodeList } from '../domain/episodeReconciler';
import { isSafeIdentifier } from '../security/validators';

export interface DatabaseSchema {
  version: number;
  anime: Record<string, AnimeWork>;
  episodes: Record<string, EpisodeItem[]>; // Keyed by animeId
  library: Record<string, Record<string, UserTrackingRecord>>; // Keyed by userId -> animeId -> Record
  settings: Record<string, UserSettings>; // Keyed by userId
  notifications: Record<string, AppNotification[]>; // Keyed by userId
  syncLogs: SyncLogEntry[];
  vaultKeys?: Record<string, string>; // Private recoveryToken -> userId
  userVaultKeys?: Record<string, string>; // userId -> active recoveryToken
}

const DEFAULT_SETTINGS = (userId: string): UserSettings => ({
  userId,
  preferredTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  titleLanguage: 'english',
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
  private writeSeq = 0;

  constructor(filePath?: string) {
    if (filePath) {
      this.filePath = filePath;
    } else if (process.env.VERCEL === '1') {
      // Vercel serverless filesystem (/var/task) is read-only; /tmp is writable per runtime instance
      this.filePath = path.join(os.tmpdir(), 'nimepulse_data.json');
    } else {
      const configured = path.resolve(process.cwd(), process.env.DATABASE_PATH || 'data/chrono_anime.json');
      try {
        const dir = path.dirname(configured);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        fs.accessSync(dir, fs.constants.W_OK);
        this.filePath = configured;
      } catch {
        this.filePath = path.join(os.tmpdir(), 'nimepulse_data.json');
      }
    }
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
        const parsed = JSON.parse(raw) as DatabaseSchema;

        // Self-heal any poisoned mock image URLs or missing synonym English titles cached from earlier versions
        let mutated = false;
        if (parsed.anime) {
          for (const work of Object.values(parsed.anime)) {
            if (isBrokenMockImageUrl(work.coverImage?.large) || isBrokenMockImageUrl(work.bannerImage)) {
              // Mark stale so API routes immediately re-fetch fresh cover & banner artwork
              work.updatedAt = '1970-01-01T00:00:00.000Z';
              if (isBrokenMockImageUrl(work.coverImage?.large) && work.coverImage?.extraLarge && !isBrokenMockImageUrl(work.coverImage.extraLarge)) {
                work.coverImage.large = work.coverImage.extraLarge;
              }
              if (isBrokenMockImageUrl(work.bannerImage)) {
                work.bannerImage = null;
              }
              mutated = true;
            }
            if (!work.titles?.english && work.titles?.synonyms?.length) {
              const synEng = extractEnglishFromSynonyms(work.titles.synonyms, work.titles.romaji);
              if (synEng) {
                work.titles.english = synEng;
                work.canonicalTitle = synEng;
                mutated = true;
              }
            }
            if (Array.isArray(work.relations)) {
              const filteredRelations = work.relations.filter(
                (rel) =>
                  (rel.format as string) !== 'MANGA' &&
                  (rel.format as string) !== 'NOVEL' &&
                  (rel.format as string) !== 'ONE_SHOT'
              );
              if (filteredRelations.length !== work.relations.length) {
                work.relations = filteredRelations;
                mutated = true;
              }
            }
            const storedEps = parsed.episodes?.[work.id];
            if (storedEps && isIncompleteEpisodeList(storedEps, work)) {
              delete parsed.episodes[work.id];
              work.updatedAt = '1970-01-01T00:00:00.000Z';
              mutated = true;
            }
            // Self-heal cached releasing seasonal anime with missing episodesAnnounced (e.g. Black Clover S2)
            if (
              work.status === 'RELEASING' &&
              !work.episodesAnnounced &&
              (!work.nextEpisode || work.nextEpisode.episodeNumber < 50)
            ) {
              work.updatedAt = '1970-01-01T00:00:00.000Z';
              mutated = true;
            }
          }
        }
        if (!parsed.vaultKeys) parsed.vaultKeys = {};
        if (!parsed.userVaultKeys) parsed.userVaultKeys = {};
        if (mutated) {
          this.data = parsed;
          this.persist();
        }
        return parsed;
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
      syncLogs: [],
      vaultKeys: {},
      userVaultKeys: {}
    };
  }

  private persist(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const tempPath = `${this.filePath}.tmp.${process.pid}.${Date.now()}.${++this.writeSeq}`;
      fs.writeFileSync(tempPath, JSON.stringify(this.data), 'utf-8');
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
    hasUser: (userId: string): boolean => {
      if (!isSafeIdentifier(userId)) return false;
      return (
        Object.prototype.hasOwnProperty.call(this.data.library, userId) &&
        Object.keys(this.data.library[userId] || {}).length > 0
      );
    },
    getAll: (userId: string = 'local_user'): UserTrackingRecord[] => {
      if (!isSafeIdentifier(userId)) return [];
      const userMap = Object.prototype.hasOwnProperty.call(this.data.library, userId)
        ? this.data.library[userId]
        : {};
      return Object.values(userMap).map((record) => ({
        ...record,
        anime: this.data.anime[record.animeId]
      }));
    },
    get: (userId: string = 'local_user', animeId: string): UserTrackingRecord | null => {
      if (!isSafeIdentifier(userId) || !isSafeIdentifier(animeId)) return null;
      const userMap = Object.prototype.hasOwnProperty.call(this.data.library, userId)
        ? this.data.library[userId]
        : undefined;
      if (!userMap || !Object.prototype.hasOwnProperty.call(userMap, animeId)) return null;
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
      const userId = isSafeIdentifier(record.userId) ? record.userId : 'local_user';
      if (!isSafeIdentifier(record.animeId)) return;
      if (!Object.prototype.hasOwnProperty.call(this.data.library, userId)) {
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
      const safeUserId = isSafeIdentifier(userId) ? userId : 'local_user';
      if (!Object.prototype.hasOwnProperty.call(this.data.settings, safeUserId)) {
        this.data.settings[safeUserId] = DEFAULT_SETTINGS(safeUserId);
      }
      return this.data.settings[safeUserId];
    },
    update: (userId: string = 'local_user', patch: Partial<UserSettings>): UserSettings => {
      const safeUserId = isSafeIdentifier(userId) ? userId : 'local_user';
      const current = this.settings.get(safeUserId);
      const updated: UserSettings = {
        ...current,
        ...patch,
        userId: safeUserId,
        updatedAt: new Date().toISOString()
      };
      this.data.settings[safeUserId] = updated;
      this.persist();
      return updated;
    }
  };

  // Notifications Repository
  public notifications = {
    list: (userId: string = 'local_user'): AppNotification[] => {
      if (!isSafeIdentifier(userId)) return [];
      return Object.prototype.hasOwnProperty.call(this.data.notifications, userId)
        ? this.data.notifications[userId]
        : [];
    },
    getUnread: (userId: string = 'local_user'): AppNotification[] => {
      const list = this.notifications.list(userId);
      return list.filter((n) => !n.isRead);
    },
    add: (notification: AppNotification): void => {
      const userId = isSafeIdentifier(notification.userId) ? notification.userId : 'local_user';
      if (!Object.prototype.hasOwnProperty.call(this.data.notifications, userId)) {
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

  // Private Vault Recovery Key Repository (kept strictly separate from public share/[id] userIds)
  public vaults = {
    isValidKeyFormat: (token: unknown): token is string => {
      if (typeof token !== 'string') return false;
      return /^np_vault_[A-Za-z0-9_-]{20,64}$/.test(token.trim());
    },
    getOrCreateKey: (userId: string): string => {
      const safeUserId = isSafeIdentifier(userId) ? userId.trim() : 'local_user';
      if (!this.data.vaultKeys) this.data.vaultKeys = {};
      if (!this.data.userVaultKeys) this.data.userVaultKeys = {};

      const existing = Object.prototype.hasOwnProperty.call(this.data.userVaultKeys, safeUserId)
        ? this.data.userVaultKeys[safeUserId]
        : null;
      if (
        existing &&
        Object.prototype.hasOwnProperty.call(this.data.vaultKeys, existing) &&
        this.data.vaultKeys[existing] === safeUserId
      ) {
        return existing;
      }

      const token = `np_vault_${crypto.randomBytes(18).toString('base64url')}`;
      this.data.vaultKeys[token] = safeUserId;
      this.data.userVaultKeys[safeUserId] = token;
      this.persist();
      return token;
    },
    resolveUserId: (token: string): string | null => {
      if (!this.vaults.isValidKeyFormat(token) || !this.data.vaultKeys) return null;
      const trimmed = token.trim();
      if (!Object.prototype.hasOwnProperty.call(this.data.vaultKeys, trimmed)) return null;
      const resolved = this.data.vaultKeys[trimmed];
      return isSafeIdentifier(resolved) ? resolved : null;
    },
    rotateKey: (userId: string): string => {
      const safeUserId = isSafeIdentifier(userId) ? userId.trim() : 'local_user';
      if (!this.data.vaultKeys) this.data.vaultKeys = {};
      if (!this.data.userVaultKeys) this.data.userVaultKeys = {};

      const previous = Object.prototype.hasOwnProperty.call(this.data.userVaultKeys, safeUserId)
        ? this.data.userVaultKeys[safeUserId]
        : null;
      if (previous && Object.prototype.hasOwnProperty.call(this.data.vaultKeys, previous)) {
        delete this.data.vaultKeys[previous];
      }

      const nextToken = `np_vault_${crypto.randomBytes(18).toString('base64url')}`;
      this.data.vaultKeys[nextToken] = safeUserId;
      this.data.userVaultKeys[safeUserId] = nextToken;
      this.persist();
      return nextToken;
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
