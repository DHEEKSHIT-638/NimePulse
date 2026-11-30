import type { MetadataRoute } from 'next';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { getSiteUrl } from '@/lib/seo/siteUrl';
import { AnimeWork } from '@/lib/types/anime';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl();
  const now = new Date();

  const coreRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/schedule`,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 1.0
    },
    {
      url: `${baseUrl}/explore`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9
    }
  ];

  const byId = new Map<string, AnimeWork>();

  try {
    const db = getDatabase();
    for (const work of db.anime.getAll()) {
      byId.set(work.id, work);
    }
  } catch {
    // Ignore local DB errors during build/cold start
  }

  // Enrich sitemap dynamically on serverless cold starts so search bots discover active titles
  try {
    const aggregator = getProviderAggregator();
    const liveWorks = await Promise.race([
      Promise.all([
        aggregator.getExplore({ category: 'airing_now', limit: 25 }),
        aggregator.getExplore({ category: 'trending', limit: 25 })
      ]).then(([airing, trending]) => [...airing, ...trending]),
      new Promise<AnimeWork[]>((resolve) => setTimeout(() => resolve([]), 1800))
    ]);

    for (const work of liveWorks) {
      if (!byId.has(work.id)) {
        byId.set(work.id, work);
      }
    }
  } catch {
    // Keep local/core sitemap routes intact on upstream timeout
  }

  const animeRoutes: MetadataRoute.Sitemap = Array.from(byId.values())
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .slice(0, 250)
    .map((work) => ({
      url: `${baseUrl}/anime/${encodeURIComponent(work.id)}`,
      lastModified: work.updatedAt ? new Date(work.updatedAt) : now,
      changeFrequency: work.status === 'RELEASING' ? 'hourly' : 'weekly',
      priority: work.status === 'RELEASING' ? 0.85 : 0.7
    }));

  return [...coreRoutes, ...animeRoutes];
}
