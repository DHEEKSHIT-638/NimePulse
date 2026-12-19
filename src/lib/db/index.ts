import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { AnimeWork, EpisodeItem } from '../types/anime';
import { UserSettings, UserTrackingRecord, UserTrackingStatus } from '../types/library';
import { AppNotification, SyncLogEntry } from '../types/schedule';
import { extractEnglishFromSynonyms, isBrokenMockImageUrl } from '../domain/titleResolver';
import { isIncompleteEpisodeList } from '../domain/episodeReconciler';
import { matchesFuzzyAnimeFilter } from '../domain/searchMatcher';
import { dedupeHistoryList } from '../domain/searchHistory';
import { isSafeIdentifier, isValidAnimeId, sanitizeJsonObject } from '../security/validators';
import { StoredPushSubscription, isValidPushSubscription } from '../push/webPush';
import {
  CloudUserBundle,
  UserAccountRecord,
  isCloudKvEnabled,
  kvDelete,
  kvGetJson,
  kvSetJson
} from './cloudStore';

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
  shareKeys?: Record<string, string>; // Public shareId -> userId
  userShareKeys?: Record<string, string>; // userId -> public shareId
  users?: Record<string, UserAccountRecord>; // usernameLower -> UserAccountRecord
  userById?: Record<string, string>; // userId -> usernameLower
  searchHistory?: Record<string, string[]>; // userId -> recent search terms
  pushSubscriptions?: Record<string, StoredPushSubscription[]>; // userId -> Web Push subscriptions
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
  enableSeriesFinishedAlerts: true,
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
        const parsed = sanitizeJsonObject(JSON.parse(raw)) as DatabaseSchema;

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
            // Self-heal cached active/releasing anime whose episode count is missing or whose next broadcast is overdue
            const isOverdueActive =
              (work.status === 'RELEASING' || work.status === 'NOT_YET_RELEASED') &&
              Boolean(work.nextEpisode?.airingAtUnix && work.nextEpisode.airingAtUnix * 1000 <= Date.now());
            if (
              isOverdueActive ||
              (work.status === 'RELEASING' &&
                !work.episodesAnnounced &&
                (!work.nextEpisode || work.nextEpisode.episodeNumber < 50))
            ) {
              work.updatedAt = '1970-01-01T00:00:00.000Z';
              mutated = true;
            }
          }
        }
        if (!parsed.vaultKeys) parsed.vaultKeys = {};
        if (!parsed.userVaultKeys) parsed.userVaultKeys = {};
        if (!parsed.shareKeys) parsed.shareKeys = {};
        if (!parsed.userShareKeys) parsed.userShareKeys = {};
        if (!parsed.users) parsed.users = {};
        if (!parsed.userById) parsed.userById = {};
        if (!parsed.searchHistory) parsed.searchHistory = {};
        if (!parsed.pushSubscriptions) parsed.pushSubscriptions = {};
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
      userVaultKeys: {},
      shareKeys: {},
      userShareKeys: {},
      users: {},
      userById: {},
      searchHistory: {}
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
      if (!isValidAnimeId(id)) return null;
      return Object.prototype.hasOwnProperty.call(this.data.anime, id)
        ? this.data.anime[id]
        : null;
    },
    getByExternalId: (provider: 'anilist' | 'mal' | 'kitsu', extId: number): AnimeWork | null => {
      for (const work of Object.values(this.data.anime)) {
        if (work.externalIds[provider] === extId) return work;
      }
      return null;
    },
    upsert: (work: AnimeWork): void => {
      if (!isValidAnimeId(work.id)) return;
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
      return Object.values(this.data.anime).filter((work) => matchesFuzzyAnimeFilter(work, q));
    }
  };

  // Episodes Repository
  public episodes = {
    getByAnime: (animeId: string): EpisodeItem[] => {
      if (!isValidAnimeId(animeId)) return [];
      return Object.prototype.hasOwnProperty.call(this.data.episodes, animeId)
        ? this.data.episodes[animeId]
        : [];
    },
    upsertMany: (animeId: string, items: EpisodeItem[]): void => {
      if (!isValidAnimeId(animeId)) return;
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
        anime: Object.prototype.hasOwnProperty.call(this.data.anime, record.animeId)
          ? this.data.anime[record.animeId]
          : record.anime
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
        anime: Object.prototype.hasOwnProperty.call(this.data.anime, animeId)
          ? this.data.anime[animeId]
          : userMap[animeId].anime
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

      const anime = this.anime.get(animeId);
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
      if (!isSafeIdentifier(userId) || !isSafeIdentifier(animeId)) return false;
      if (
        Object.prototype.hasOwnProperty.call(this.data.library, userId) &&
        Object.prototype.hasOwnProperty.call(this.data.library[userId], animeId)
      ) {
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
    add: (notification: AppNotification): boolean => {
      const userId = isSafeIdentifier(notification.userId) ? notification.userId : 'local_user';
      if (!Object.prototype.hasOwnProperty.call(this.data.notifications, userId)) {
        this.data.notifications[userId] = [];
      }
      // Deduplicate by type, animeId, and episodeNumber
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
        return true;
      }
      return false;
    },
    markAsRead: (notificationId: string, userId: string = 'local_user'): void => {
      if (!isSafeIdentifier(userId)) return;
      const list = Object.prototype.hasOwnProperty.call(this.data.notifications, userId)
        ? this.data.notifications[userId]
        : [];
      const notif = list.find((n) => n.id === notificationId);
      if (notif) {
        notif.isRead = true;
        this.persist();
      }
    },
    markAllAsRead: (userId: string = 'local_user'): void => {
      if (!isSafeIdentifier(userId)) return;
      const list = Object.prototype.hasOwnProperty.call(this.data.notifications, userId)
        ? this.data.notifications[userId]
        : [];
      list.forEach((n) => (n.isRead = true));
      this.persist();
    },
    delete: (notificationId: string, userId: string = 'local_user'): boolean => {
      if (!isSafeIdentifier(userId)) return false;
      const list = Object.prototype.hasOwnProperty.call(this.data.notifications, userId)
        ? this.data.notifications[userId]
        : [];
      const next = list.filter((n) => n.id !== notificationId);
      if (next.length === list.length) return false;
      this.data.notifications[userId] = next;
      this.persist();
      return true;
    },
    clearRead: (userId: string = 'local_user'): number => {
      if (!isSafeIdentifier(userId)) return 0;
      const list = Object.prototype.hasOwnProperty.call(this.data.notifications, userId)
        ? this.data.notifications[userId]
        : [];
      const next = list.filter((n) => !n.isRead);
      const removed = list.length - next.length;
      if (removed > 0) {
        this.data.notifications[userId] = next;
        this.persist();
      }
      return removed;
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

  // Public Read-Only Share ID Repository (strictly separate from private userId & vault keys)
  public shares = {
    getOrCreateShareId: (userId: string): string => {
      const safeUserId = isSafeIdentifier(userId) ? userId.trim() : 'local_user';
      if (!this.data.shareKeys) this.data.shareKeys = {};
      if (!this.data.userShareKeys) this.data.userShareKeys = {};

      const existing = Object.prototype.hasOwnProperty.call(this.data.userShareKeys, safeUserId)
        ? this.data.userShareKeys[safeUserId]
        : null;
      if (
        existing &&
        Object.prototype.hasOwnProperty.call(this.data.shareKeys, existing) &&
        this.data.shareKeys[existing] === safeUserId
      ) {
        return existing;
      }

      const shareId = `shr_${crypto.randomBytes(12).toString('base64url')}`;
      this.data.shareKeys[shareId] = safeUserId;
      this.data.userShareKeys[safeUserId] = shareId;
      this.persist();
      return shareId;
    },
    resolveUserId: (shareId: string): string | null => {
      if (!isSafeIdentifier(shareId)) return null;
      const trimmed = shareId.trim();
      if (!trimmed.startsWith('shr_')) return null;
      if (
        this.data.shareKeys &&
        Object.prototype.hasOwnProperty.call(this.data.shareKeys, trimmed)
      ) {
        const mapped = this.data.shareKeys[trimmed];
        return isSafeIdentifier(mapped) ? mapped : null;
      }
      return null;
    }
  };

  // Web Push Subscriptions Repository (strictly capped per user)
  public pushSubscriptions = {
    list: (userId: string): StoredPushSubscription[] => {
      if (!isSafeIdentifier(userId) || !this.data.pushSubscriptions) return [];
      const list = Object.prototype.hasOwnProperty.call(this.data.pushSubscriptions, userId)
        ? this.data.pushSubscriptions[userId]
        : [];
      return Array.isArray(list) ? list : [];
    },
    upsert: (userId: string, sub: StoredPushSubscription): boolean => {
      if (!isSafeIdentifier(userId) || !isValidPushSubscription(sub)) return false;
      if (!this.data.pushSubscriptions) this.data.pushSubscriptions = {};
      const current = this.pushSubscriptions.list(userId).filter((s) => s.endpoint !== sub.endpoint);
      this.data.pushSubscriptions[userId] = [sub, ...current].slice(0, 5);
      this.persist();
      return true;
    },
    remove: (userId: string, endpoint: string): boolean => {
      if (!isSafeIdentifier(userId) || !this.data.pushSubscriptions) return false;
      const current = this.pushSubscriptions.list(userId);
      const next = current.filter((s) => s.endpoint !== endpoint);
      if (next.length === current.length) return false;
      this.data.pushSubscriptions[userId] = next;
      this.persist();
      return true;
    }
  };

  // Search History Repository (persisted under account/session so history survives cookie clears)
  public history = {
    get: (userId: string): string[] => {
      if (!isSafeIdentifier(userId) || !this.data.searchHistory) return [];
      const list = Object.prototype.hasOwnProperty.call(this.data.searchHistory, userId)
        ? this.data.searchHistory[userId]
        : [];
      return dedupeHistoryList(Array.isArray(list) ? list : []);
    },
    set: (userId: string, items: string[]): string[] => {
      if (!isSafeIdentifier(userId)) return [];
      if (!this.data.searchHistory) this.data.searchHistory = {};
      const clean = dedupeHistoryList(items);
      this.data.searchHistory[userId] = clean;
      this.persist();
      return clean;
    }
  };

  // Account Authentication Repository
  public accounts = {
    findByUsername: (username: string): UserAccountRecord | null => {
      if (!this.data.users || typeof username !== 'string') return null;
      const key = username.trim().toLowerCase();
      if (!key || !Object.prototype.hasOwnProperty.call(this.data.users, key)) return null;
      return this.data.users[key];
    },
    findByUserId: (userId: string): UserAccountRecord | null => {
      if (!isSafeIdentifier(userId) || !this.data.userById || !this.data.users) return null;
      if (!Object.prototype.hasOwnProperty.call(this.data.userById, userId)) return null;
      const key = this.data.userById[userId];
      if (!key || !Object.prototype.hasOwnProperty.call(this.data.users, key)) return null;
      return this.data.users[key];
    },
    create: (account: UserAccountRecord): void => {
      if (!this.data.users) this.data.users = {};
      if (!this.data.userById) this.data.userById = {};
      if (!this.data.shareKeys) this.data.shareKeys = {};
      if (!this.data.userShareKeys) this.data.userShareKeys = {};

      this.data.users[account.usernameLower] = account;
      this.data.userById[account.userId] = account.usernameLower;
      this.data.shareKeys[account.shareId] = account.userId;
      this.data.userShareKeys[account.userId] = account.shareId;
      this.persist();
    },
    mergeGuestIntoAccount: (guestUserId: string, accountUserId: string): number => {
      if (
        !isSafeIdentifier(guestUserId) ||
        !isSafeIdentifier(accountUserId) ||
        guestUserId === accountUserId
      ) {
        return 0;
      }

      let mergedCount = 0;
      const guestItems = this.library.getAll(guestUserId);
      for (const item of guestItems) {
        const existing = this.library.get(accountUserId, item.animeId);
        if (!existing) {
          this.library.upsert({ ...item, userId: accountUserId });
          mergedCount++;
        } else {
          const guestTs = Date.parse(item.updatedAt || '') || 0;
          const acctTs = Date.parse(existing.updatedAt || '') || 0;
          if (guestTs > acctTs) {
            this.library.upsert({ ...item, userId: accountUserId });
            mergedCount++;
          }
        }
      }

      // Merge search history cleanly (newest items first, deduplicated)
      const guestHistory = this.history.get(guestUserId);
      const acctHistory = this.history.get(accountUserId);
      if (guestHistory.length > 0) {
        this.history.set(accountUserId, [...acctHistory, ...guestHistory]);
      }

      // Preserve guest settings if account has no custom settings yet
      if (
        Object.prototype.hasOwnProperty.call(this.data.settings, guestUserId) &&
        !Object.prototype.hasOwnProperty.call(this.data.settings, accountUserId)
      ) {
        this.settings.update(accountUserId, this.data.settings[guestUserId]);
      }

      return mergedCount;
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

  // Optional Cloud KV Sync Helpers (active when KV_REST_API_URL / UPSTASH_REDIS_REST_URL is configured)
  public async hydrateUserFromCloud(userId: string): Promise<void> {
    if (!isCloudKvEnabled() || !isSafeIdentifier(userId)) return;
    const rawBundle = await kvGetJson<CloudUserBundle>(`np:userdata:${userId}`);
    if (!rawBundle) return;
    const bundle = sanitizeJsonObject(rawBundle);

    if (bundle.library && typeof bundle.library === 'object') {
      if (!Object.prototype.hasOwnProperty.call(this.data.library, userId)) {
        this.data.library[userId] = {};
      }
      for (const [animeId, rec] of Object.entries(bundle.library)) {
        if (!isValidAnimeId(animeId) || !rec) continue;
        if (rec.anime && isValidAnimeId(rec.anime.id)) {
          this.data.anime[rec.anime.id] = rec.anime;
        }
        this.data.library[userId][animeId] = { ...rec, userId };
      }
    }
    if (bundle.settings) {
      this.data.settings[userId] = { ...bundle.settings, userId };
    }
    if (Array.isArray(bundle.notifications)) {
      this.data.notifications[userId] = bundle.notifications.slice(0, 100);
    }
    if (Array.isArray(bundle.searchHistory)) {
      if (!this.data.searchHistory) this.data.searchHistory = {};
      this.data.searchHistory[userId] = dedupeHistoryList(bundle.searchHistory);
    }
    if (Array.isArray(bundle.pushSubscriptions)) {
      if (!this.data.pushSubscriptions) this.data.pushSubscriptions = {};
      this.data.pushSubscriptions[userId] = bundle.pushSubscriptions
        .filter((s) => isValidPushSubscription(s))
        .slice(0, 5);
    }
    if (bundle.shareId && isSafeIdentifier(bundle.shareId)) {
      if (!this.data.shareKeys) this.data.shareKeys = {};
      if (!this.data.userShareKeys) this.data.userShareKeys = {};
      this.data.shareKeys[bundle.shareId] = userId;
      this.data.userShareKeys[userId] = bundle.shareId;
    }
    if (bundle.vaultKey && this.vaults.isValidKeyFormat(bundle.vaultKey)) {
      if (!this.data.vaultKeys) this.data.vaultKeys = {};
      if (!this.data.userVaultKeys) this.data.userVaultKeys = {};
      this.data.vaultKeys[bundle.vaultKey] = userId;
      this.data.userVaultKeys[userId] = bundle.vaultKey;
    }
  }

  public async syncUserToCloud(userId: string, previousVaultKey?: string | null): Promise<void> {
    if (!isCloudKvEnabled() || !isSafeIdentifier(userId)) return;
    const userLib = Object.prototype.hasOwnProperty.call(this.data.library, userId)
      ? this.data.library[userId]
      : {};
    // Embed anime snapshot inside each tracking record so cold lambdas can render library immediately
    const enrichedLib: Record<string, UserTrackingRecord> = {};
    for (const [animeId, rec] of Object.entries(userLib)) {
      enrichedLib[animeId] = {
        ...rec,
        anime: this.anime.get(animeId) || rec.anime
      };
    }

    const shareId = this.shares.getOrCreateShareId(userId);
    const vaultKey =
      this.data.userVaultKeys && Object.prototype.hasOwnProperty.call(this.data.userVaultKeys, userId)
        ? this.data.userVaultKeys[userId]
        : undefined;

    const bundle: CloudUserBundle = {
      userId,
      library: enrichedLib,
      settings: Object.prototype.hasOwnProperty.call(this.data.settings, userId)
        ? this.data.settings[userId]
        : undefined,
      notifications: Object.prototype.hasOwnProperty.call(this.data.notifications, userId)
        ? this.data.notifications[userId]
        : undefined,
      searchHistory: this.history.get(userId),
      pushSubscriptions: this.pushSubscriptions.list(userId),
      shareId,
      vaultKey,
      updatedAt: new Date().toISOString()
    };

    const tasks: Promise<unknown>[] = [
      kvSetJson(`np:userdata:${userId}`, bundle),
      kvSetJson(`np:share:${shareId}`, userId)
    ];
    if (vaultKey) {
      tasks.push(kvSetJson(`np:vault:${vaultKey}`, userId));
    }
    if (previousVaultKey && previousVaultKey !== vaultKey) {
      tasks.push(kvDelete(`np:vault:${previousVaultKey}`));
    }
    await Promise.allSettled(tasks);
  }

  public async hydrateAccountFromCloud(username: string): Promise<UserAccountRecord | null> {
    const local = this.accounts.findByUsername(username);
    if (local) return local;
    if (!isCloudKvEnabled()) return null;

    const key = username.trim().toLowerCase();
    const remote = await kvGetJson<UserAccountRecord>(`np:account:${key}`);
    if (remote && isSafeIdentifier(remote.userId)) {
      this.accounts.create(remote);
      await this.hydrateUserFromCloud(remote.userId);
      return remote;
    }
    return null;
  }

  public async syncAccountToCloud(account: UserAccountRecord): Promise<void> {
    if (!isCloudKvEnabled()) return;
    await Promise.allSettled([
      kvSetJson(`np:account:${account.usernameLower}`, account),
      kvSetJson(`np:account_uid:${account.userId}`, account.usernameLower),
      this.syncUserToCloud(account.userId)
    ]);
  }

  public async hydrateAccountByUserIdFromCloud(userId: string): Promise<UserAccountRecord | null> {
    const local = this.accounts.findByUserId(userId);
    if (local) return local;
    if (!isCloudKvEnabled() || !isSafeIdentifier(userId)) return null;

    const usernameLower = await kvGetJson<string>(`np:account_uid:${userId}`);
    if (!usernameLower) return null;
    return this.hydrateAccountFromCloud(usernameLower);
  }

  public async resolveShareFromCloud(shareId: string): Promise<string | null> {
    if (!isSafeIdentifier(shareId) || !shareId.trim().startsWith('shr_')) return null;
    const local = this.shares.resolveUserId(shareId);
    if (local) return local;
    if (!isCloudKvEnabled()) return null;

    const mappedUserId = await kvGetJson<string>(`np:share:${shareId}`);
    if (mappedUserId && isSafeIdentifier(mappedUserId)) {
      await this.hydrateUserFromCloud(mappedUserId);
      return mappedUserId;
    }
    return null;
  }

  public async resolveVaultFromCloud(token: string): Promise<string | null> {
    const local = this.vaults.resolveUserId(token);
    if (local) return local;
    if (!isCloudKvEnabled() || !this.vaults.isValidKeyFormat(token)) return null;

    const mappedUserId = await kvGetJson<string>(`np:vault:${token.trim()}`);
    if (mappedUserId && isSafeIdentifier(mappedUserId)) {
      await this.hydrateUserFromCloud(mappedUserId);
      return mappedUserId;
    }
    return null;
  }
}

let dbInstance: AnimeDatabase | null = null;

export function getDatabase(): AnimeDatabase {
  if (!dbInstance) {
    dbInstance = new AnimeDatabase();
  }
  return dbInstance;
}
