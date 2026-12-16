import { UserTrackingRecord } from '../types/library';
import { AnimeWork } from '../types/anime';
import { pickFresherAnimeMetadata, reconcileAnimeAiringState } from '../domain/airingStatus';

const CLIENT_LIBRARY_KEY = 'nimepulse:client_library_v1';
const CLIENT_DELETED_KEY = 'nimepulse:client_deleted_ids_v1';

function readDeletedSet(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(CLIENT_DELETED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeDeletedSet(set: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLIENT_DELETED_KEY, JSON.stringify(Array.from(set).slice(-100)));
  } catch {
    // Ignore storage quota issues
  }
}

export function readClientLibrary(): UserTrackingRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CLIENT_LIBRARY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as UserTrackingRecord[]).map((rec) =>
      rec.anime ? { ...rec, anime: reconcileAnimeAiringState(rec.anime) } : rec
    );
  } catch {
    return [];
  }
}

export function writeClientLibrary(records: UserTrackingRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLIENT_LIBRARY_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota issues
  }
}

export function getClientTrackedIds(): Set<string> {
  return new Set(readClientLibrary().map((r) => r.animeId));
}

export function upsertClientTrack(
  record: UserTrackingRecord,
  animeFallback?: AnimeWork | null
): UserTrackingRecord[] {
  const existing = readClientLibrary();
  const mergedRecord: UserTrackingRecord = {
    ...record,
    anime: pickFresherAnimeMetadata(
      record.anime,
      animeFallback || existing.find((r) => r.animeId === record.animeId)?.anime
    )
  };

  const deleted = readDeletedSet();
  if (deleted.has(record.animeId)) {
    deleted.delete(record.animeId);
    writeDeletedSet(deleted);
  }

  const next = [mergedRecord, ...existing.filter((r) => r.animeId !== record.animeId)];
  writeClientLibrary(next);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nimepulse:library-changed', { detail: { animeId: record.animeId } }));
  }
  return next;
}

export function removeClientTrack(animeId: string): UserTrackingRecord[] {
  const existing = readClientLibrary();
  const next = existing.filter((r) => r.animeId !== animeId);
  writeClientLibrary(next);

  const deleted = readDeletedSet();
  deleted.add(animeId);
  writeDeletedSet(deleted);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nimepulse:library-changed', { detail: { animeId, deleted: true } }));
  }
  return next;
}

/**
 * Merges server records with client Vault mirror so tracked anime never vanish
 * when serverless containers (Vercel /tmp) cold-start or cycle between requests.
 */
export function mergeAndHealLibrary(serverRecords: UserTrackingRecord[]): {
  merged: UserTrackingRecord[];
  missingOnServer: UserTrackingRecord[];
} {
  const clientRecords = readClientLibrary();
  const deleted = readDeletedSet();

  const byId = new Map<string, UserTrackingRecord>();

  for (const s of serverRecords) {
    if (!deleted.has(s.animeId)) {
      byId.set(
        s.animeId,
        s.anime ? { ...s, anime: reconcileAnimeAiringState(s.anime) } : s
      );
    }
  }

  const missingOnServer: UserTrackingRecord[] = [];
  for (const c of clientRecords) {
    if (deleted.has(c.animeId)) continue;
    const existing = byId.get(c.animeId);
    if (!existing) {
      byId.set(
        c.animeId,
        c.anime ? { ...c, anime: reconcileAnimeAiringState(c.anime) } : c
      );
      missingOnServer.push(c);
    } else {
      // Preserve newer tracking progress while always picking whichever anime metadata snapshot is fresher
      const serverTs = new Date(existing.updatedAt || 0).getTime();
      const clientTs = new Date(c.updatedAt || 0).getTime();
      const freshestAnime = pickFresherAnimeMetadata(existing.anime, c.anime);
      if (clientTs > serverTs) {
        byId.set(c.animeId, { ...c, anime: freshestAnime });
        missingOnServer.push(c);
      } else {
        byId.set(c.animeId, { ...existing, anime: freshestAnime });
      }
    }
  }

  const merged = Array.from(byId.values());
  writeClientLibrary(merged);
  return { merged, missingOnServer };
}
