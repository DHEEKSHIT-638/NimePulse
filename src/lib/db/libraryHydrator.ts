import { AnimeDatabase } from './index';
import { getProviderAggregator } from '../providers/aggregator';
import { AnimeWork } from '../types/anime';
import { UserTrackingRecord } from '../types/library';
import {
  isValidAnimeId,
  sanitizeIntRange,
  sanitizeScore,
  sanitizeText,
  sanitizeTrackingStatus
} from '../security/validators';

/**
 * Ingests client vault library entries (from Login/Register merge), preserving compact anime metadata
 * snapshots if valid and absent from local DB so tracked anime never render as orphaned IDs.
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

    // Seed anime metadata snapshot if the server DB doesn't have this show yet
    if (!db.anime.get(item.animeId) && item.anime && typeof item.anime === 'object') {
      const candidate = item.anime as Partial<AnimeWork>;
      if (
        candidate.id === item.animeId &&
        typeof candidate.canonicalTitle === 'string' &&
        candidate.canonicalTitle.trim().length > 0 &&
        candidate.coverImage &&
        typeof candidate.coverImage.large === 'string'
      ) {
        db.anime.upsert({
          ...(candidate as AnimeWork),
          id: item.animeId,
          canonicalTitle: candidate.canonicalTitle.trim().slice(0, 200),
          genres: Array.isArray(candidate.genres) ? candidate.genres.slice(0, 12) : [],
          studios: Array.isArray(candidate.studios) ? candidate.studios.slice(0, 6) : [],
          seasons: Array.isArray(candidate.seasons) ? candidate.seasons : [],
          episodes: [],
          relations: Array.isArray(candidate.relations) ? candidate.relations.slice(0, 25) : [],
          externalLinks: Array.isArray(candidate.externalLinks) ? candidate.externalLinks.slice(0, 10) : [],
          updatedAt: candidate.updatedAt || now,
          createdAt: candidate.createdAt || now
        });
      }
    }

    if (!db.library.get(userId, item.animeId)) {
      const rec: UserTrackingRecord = {
        id: `track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        userId,
        animeId: item.animeId,
        status: sanitizeTrackingStatus(item.status, 'WATCHING'),
        episodesWatched: sanitizeIntRange(item.episodesWatched, 0, 5000, 0),
        userScore: sanitizeScore(item.userScore),
        notes: sanitizeText(item.notes, 2000),
        startedAt: typeof item.startedAt === 'string' ? item.startedAt.slice(0, 64) : null,
        completedAt: typeof item.completedAt === 'string' ? item.completedAt.slice(0, 64) : null,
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
    records: db.library.getAll(userId),
    repairedCount
  };
}
